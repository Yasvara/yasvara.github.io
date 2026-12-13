/**
 * Yasvara OS — Zero-Dependency Hand-Written WAT + Native W3C SIMD 128-bit Raw WebAssembly Kernel
 *
 * Encodes real W3C WebAssembly 128-bit SIMD (`v128`: `f32x4`, `f64x2`, `i32x4`, `i8x16.shuffle`)
 * directly into a compact ~3.4 KiB `.wasm` binary mapped onto native CPU SSE/AVX & ARM64 NEON
 * 128-bit vector registers, with automatic scalar fallback.
 *
 * Shared 6-page (384 KiB) linear WebAssembly.Memory map:
 *   - 0x00000: 512 scalar harmonic springs (32 B each)
 *   - 0x04000: Inertial scroll & rubber-band physics state (f32)
 *   - 0x04100: Dual-lane 64-bit SIMD (`f64x2`) scroll + overshoot state
 *   - 0x04200: Dual-lane 64-bit SIMD (`f64x2`) Optical Crystal Cursor spring + morph bank
 *   - 0x04300: Dual-lane 64-bit SIMD (`f64x2`) Kaca optical parallax + specular pointer bank
 *   - 0x04400: Dual-lane 64-bit SIMD (`f64x2`) dynamic Kaca dual-lobe light vector
 *   - 0x04500: 4-wide 128-bit SIMD (`f32x4`) Kaca optical formation & craft uniform block
 *   - 0x05000: 1024 scalar AABB hit-test rects
 *   - 0x09000: SIMD128 4-wide Spring SoA bank (64 groups x 4 springs = 256 vector springs)
 *   - 0x0C000: SIMD128 4-wide AABB Hit-Test SoA bank (128 groups x 4 rects = 512 rects)
 *   - 0x0E000: SIMD128 4-wide Oklab -> Linear RGB batch scratch (4 Material You colors/pass)
 *   - 0x10000: Zero-copy WebGL2 SDF instance buffer (2048 x 28 f32), 128-bit SIMD frustum-culled
 *              & `v128`-compacted in-place right before `gl.bufferSubData`!
 */

export const WASM_MEMORY_PAGES = 6;
export const SPRING_BANK_OFFSET = 0x00000;
export const MAX_WASM_SPRINGS = 512;
export const SPRING_STRIDE_FLOATS = 8;

export const SCROLL_STATE_OFFSET = 0x04000;
export const SCROLL_F64_OFFSET = 0x04100; // 6 x f64: [curY, overshoot, tgtY, 0, velY, dt]
export const CURSOR_F64_OFFSET = 0x04200; // 14 x f64: [lensX, lensY, velX, velY, tgtX, tgtY, rad, alpha, tgtRad, tgtAlpha, press, modeMorph, tgtPress, tgtModeMorph]
export const KACA_PARALLAX_F64_OFFSET = 0x04300; // 12 x f64: [parX, parY, tgtX, tgtY, ptrX, ptrY, tgtPtrX, tgtPtrY, ptrA, 0, tgtPtrA, 0]
export const KACA_LIGHT_F64_OFFSET = 0x04400; // 4 x f64: [lightDirX, lightDirY, invLen, 0]
export const KACA_UNIFORM_F32_OFFSET = 0x04500; // 8 x f32: [unfold, widthGrow, foldGrow, zRise, twistIn, glassMix, 0, 0]
export const HIT_TABLE_OFFSET = 0x05000;
export const MAX_WASM_HIT_RECTS = 1024;

export const SIMD_SPRING_OFFSET = 0x09000;
export const SIMD_SPRING_MAX_GROUPS = 64; // 256 springs
export const SIMD_SPRING_GROUP_FLOATS = 24; // 6 x f32x4

export const SIMD_HIT_OFFSET = 0x0c000;
export const SIMD_HIT_MAX_GROUPS = 128; // 512 rects
export const SIMD_HIT_GROUP_FLOATS = 16; // 4 x f32x4 (x0, y0, x1, y1)

export const SIMD_OKLAB_OFFSET = 0x0e000; // 24 floats (L,a,b -> R,G,B)

export const SDF_BUFFER_OFFSET = 0x10000;
export const SDF_MAX_INSTANCES = 2048;
export const SDF_FLOATS_PER_INSTANCE = 28;

// ---- Minimal Binary WebAssembly + Native W3C SIMD 128-bit Encoder Primitives ----
const VAL_I32 = 0x7f;
const VAL_F32 = 0x7d;
const VAL_F64 = 0x7c;
const VAL_V128 = 0x7b;
const BLOCK_VOID = 0x40;

const OP_BLOCK = 0x02;
const OP_LOOP = 0x03;
const OP_IF = 0x04;
const OP_ELSE = 0x05;
const OP_END = 0x0b;
const OP_BR = 0x0c;
const OP_BR_IF = 0x0d;
const OP_RETURN = 0x0f;
const OP_LOCAL_GET = 0x20;
const OP_LOCAL_SET = 0x21;
const OP_F32_LOAD = 0x2a;
const OP_F32_STORE = 0x38;
const OP_F64_STORE = 0x39;
const OP_I32_CONST = 0x41;
const OP_F32_CONST = 0x43;
const OP_I32_NE = 0x47;
const OP_I32_LT_S = 0x48;
const OP_I32_GE_S = 0x4e;
const OP_F32_LT = 0x5d;
const OP_F32_GT = 0x5e;
const OP_F32_LE = 0x5f;
const OP_F32_GE = 0x60;
const OP_I32_ADD = 0x6a;
const OP_I32_SUB = 0x6b;
const OP_I32_MUL = 0x6c;
const OP_I32_AND = 0x71;
const OP_I32_OR = 0x72;
const OP_I32_XOR = 0x73;
const OP_I32_SHL = 0x74;
const OP_I32_SHR_U = 0x76;
const OP_F32_ABS = 0x8b;
const OP_F32_NEG = 0x8c;
const OP_F32_CEIL = 0x8d;
const OP_F32_ADD = 0x92;
const OP_F32_SUB = 0x93;
const OP_F32_MUL = 0x94;
const OP_F32_DIV = 0x95;
const OP_F64_SQRT = 0x9f;
const OP_F64_ADD = 0xa0;
const OP_F64_SUB = 0xa1;
const OP_F64_MUL = 0xa2;
const OP_F64_DIV = 0xa3;
const OP_I32_TRUNC_F32_S = 0xa8;
const OP_F32_CONVERT_I32_S = 0xb2;
const OP_F64_PROMOTE_F32 = 0xbb;

// W3C WebAssembly SIMD 128-bit prefix (0xfd) + vector sub-opcodes
const OP_SIMD = 0xfd;
const SIMD_V128_LOAD = 0x00;
const SIMD_V128_STORE = 0x0b;
const SIMD_V128_CONST = 0x0c;
const SIMD_I8X16_SHUFFLE = 0x0d;
const SIMD_F32X4_SPLAT = 0x13;
const SIMD_F64X2_SPLAT = 0x14;
const SIMD_F32X4_REPLACE_LANE = 0x20;
const SIMD_F64X2_EXTRACT_LANE = 0x21;
const SIMD_F64X2_REPLACE_LANE = 0x22;
const SIMD_F32X4_LT = 0x43;
const SIMD_F32X4_LE = 0x45;
const SIMD_F32X4_GE = 0x46;
const SIMD_F64X2_GT = 0x4a;
const SIMD_V128_AND = 0x4e;
const SIMD_V128_OR = 0x50;
const SIMD_V128_BITSELECT = 0x52;
const SIMD_I32X4_ALL_TRUE = 0xa3;
const SIMD_I32X4_BITMASK = 0xa4;
const SIMD_I64X2_BITMASK = 0xc4;
const SIMD_F32X4_ABS = 0xe0;
const SIMD_F32X4_NEG = 0xe1;
const SIMD_F32X4_ADD = 0xe4;
const SIMD_F32X4_SUB = 0xe5;
const SIMD_F32X4_MUL = 0xe6;
const SIMD_F32X4_DIV = 0xe7;
const SIMD_F32X4_MIN = 0xe8;
const SIMD_F32X4_MAX = 0xe9;
const SIMD_F64X2_ABS = 0xec;
const SIMD_F64X2_ADD = 0xf0;
const SIMD_F64X2_SUB = 0xf1;
const SIMD_F64X2_MUL = 0xf2;

function uleb(v: number): number[] {
  const out: number[] = [];
  let n = v >>> 0;
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n !== 0) b |= 0x80;
    out.push(b);
  } while (n !== 0);
  return out;
}

function sleb(v: number): number[] {
  const out: number[] = [];
  let n = v | 0;
  let more = true;
  while (more) {
    let b = n & 0x7f;
    n >>= 7;
    if ((n === 0 && (b & 0x40) === 0) || (n === -1 && (b & 0x40) !== 0)) {
      more = false;
    } else {
      b |= 0x80;
    }
    out.push(b);
  }
  return out;
}

const F32_SCRATCH = new ArrayBuffer(4);
const F32_VIEW = new Float32Array(F32_SCRATCH);
const U8_VIEW = new Uint8Array(F32_SCRATCH);

function f32Bytes(v: number): number[] {
  F32_VIEW[0] = v;
  return [U8_VIEW[0], U8_VIEW[1], U8_VIEW[2], U8_VIEW[3]];
}

function v128F32x4Const(a: number, b: number, c: number, d: number): number[] {
  return [
    OP_SIMD,
    SIMD_V128_CONST,
    ...f32Bytes(a),
    ...f32Bytes(b),
    ...f32Bytes(c),
    ...f32Bytes(d),
  ];
}

function i8x16Shuffle(lanes: number[]): number[] {
  return [OP_SIMD, SIMD_I8X16_SHUFFLE, ...lanes];
}

function strBytes(s: string): number[] {
  const bytes: number[] = [s.length];
  for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  return bytes;
}

function section(id: number, payload: number[]): number[] {
  return [id, ...uleb(payload.length), ...payload];
}

function encodeFuncBody(locals: [number, number][], code: number[]): number[] {
  const body: number[] = [...uleb(locals.length)];
  for (const [count, type] of locals) {
    body.push(...uleb(count), type);
  }
  body.push(...code, OP_END);
  return [...uleb(body.length), ...body];
}

function i32Const(v: number): number[] {
  return [OP_I32_CONST, ...sleb(v)];
}

function f32Const(v: number): number[] {
  return [OP_F32_CONST, ...f32Bytes(v)];
}

function f32Load(offset: number): number[] {
  return [OP_F32_LOAD, 0x02, ...uleb(offset)];
}

function f32Store(offset: number): number[] {
  return [OP_F32_STORE, 0x02, ...uleb(offset)];
}

function simd(subOp: number): number[] {
  return [OP_SIMD, ...uleb(subOp)];
}

function v128Load(offset: number): number[] {
  return [OP_SIMD, SIMD_V128_LOAD, 0x02, ...uleb(offset)];
}

function v128Store(offset: number): number[] {
  return [OP_SIMD, SIMD_V128_STORE, 0x02, ...uleb(offset)];
}

function f32x4SplatConst(v: number): number[] {
  return [...f32Const(v), ...simd(SIMD_F32X4_SPLAT)];
}

function emitExpNeg(localX: number, localOut: number): number[] {
  return [
    ...f32Const(1.0),
    ...f32Const(1.0),
    OP_LOCAL_GET, localX,
    OP_F32_ADD,
    ...f32Const(0.5),
    OP_LOCAL_GET, localX,
    OP_LOCAL_GET, localX,
    OP_F32_MUL,
    OP_F32_MUL,
    ...f32Const(0.16666667),
    OP_LOCAL_GET, localX,
    OP_LOCAL_GET, localX,
    OP_LOCAL_GET, localX,
    OP_F32_MUL,
    OP_F32_MUL,
    OP_F32_MUL,
    OP_F32_ADD,
    OP_F32_ADD,
    OP_F32_DIV,
    OP_LOCAL_SET, localOut,
  ];
}

/**
 * Assembles the exact binary WebAssembly module.
 * When `includeSimd = true`, appends all 9 native W3C 128-bit `v128` SIMD kernels:
 *   4. `step_springs_simd4`         (f32x4 — 4 harmonic springs/pass)
 *   5. `hit_test_simd4`             (f32x4 + i32x4.bitmask — 4 AABBs/pass)
 *   6. `oklab_to_linear_simd4`      (f32x4 — 4 Material You Oklab colors/pass)
 *   7. `step_scroll_f64x2`          (f64x2 — 64-bit scroll + rubber-band)
 *   8. `step_cursor_f64x2`          (f64x2 — implicit backward-Euler optical cursor + morph)
 *   9. `step_kaca_parallax_f64x2`   (f64x2 — 3-pair Kaca parallax & specular pointer smoother)
 *  10. `compute_kaca_light_f64x2`   (f64x2 — dynamic dual-lobe specular light direction)
 *  11. `cull_and_pack_sdf_simd128`  (f32x4 + i8x16.shuffle + 7x v128 memcpy — GPU SDF compactor)
 *  12. `solve_kaca_craft_simd128`   (f32x4 — vectorized formation curves into GPU uniform block)
 */
export function assembleYasvaraWasm(includeSimd = true): Uint8Array {
  // ---- Scalar Functions 0..3 ----
  const fnStepSpring = encodeFuncBody(
    [
      [4, VAL_I32],
      [7, VAL_F32],
    ],
    [
      OP_LOCAL_GET, 0, ...i32Const(5), OP_I32_SHL, OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 3, ...f32Load(0), OP_LOCAL_SET, 7,
      OP_LOCAL_GET, 3, ...f32Load(4), OP_LOCAL_SET, 8,
      OP_LOCAL_GET, 3, ...f32Load(8), OP_LOCAL_SET, 9,

      OP_LOCAL_GET, 2, OP_IF, BLOCK_VOID,
        OP_LOCAL_GET, 7, OP_LOCAL_GET, 9, OP_F32_SUB, OP_F32_ABS, ...f32Const(0.00001), OP_F32_GT,
        OP_LOCAL_GET, 8, OP_F32_ABS, ...f32Const(0.00001), OP_F32_GT,
        OP_I32_OR, OP_LOCAL_SET, 6,
        OP_LOCAL_GET, 3, OP_LOCAL_GET, 9, ...f32Store(0),
        OP_LOCAL_GET, 3, ...f32Const(0.0), ...f32Store(4),
        OP_LOCAL_GET, 6, OP_RETURN,
      OP_END,

      OP_LOCAL_GET, 1, ...f32Const(0.0), OP_F32_LE, OP_IF, BLOCK_VOID,
        ...i32Const(0), OP_RETURN,
      OP_END,
      OP_LOCAL_GET, 1, ...f32Const(0.05), OP_F32_GT, OP_IF, BLOCK_VOID,
        ...f32Const(0.05), OP_LOCAL_SET, 1,
      OP_END,

      OP_LOCAL_GET, 3, ...f32Load(12), OP_LOCAL_SET, 10,
      OP_LOCAL_GET, 3, ...f32Load(16), OP_LOCAL_SET, 11,
      OP_LOCAL_GET, 3, ...f32Load(20), OP_LOCAL_SET, 12,

      OP_LOCAL_GET, 1, ...f32Const(0.012), OP_F32_GT, OP_IF, BLOCK_VOID,
        OP_LOCAL_GET, 1, ...f32Const(0.008), OP_F32_DIV, OP_F32_CEIL, OP_I32_TRUNC_F32_S, OP_LOCAL_SET, 4,
      OP_ELSE,
        ...i32Const(1), OP_LOCAL_SET, 4,
      OP_END,

      OP_LOCAL_GET, 1, OP_LOCAL_GET, 4, OP_F32_CONVERT_I32_S, OP_F32_DIV, OP_LOCAL_SET, 13,

      OP_LOOP, BLOCK_VOID,
        OP_LOCAL_GET, 8,
        OP_LOCAL_GET, 10, OP_F32_NEG, OP_LOCAL_GET, 7, OP_LOCAL_GET, 9, OP_F32_SUB, OP_F32_MUL,
        OP_LOCAL_GET, 11, OP_LOCAL_GET, 8, OP_F32_MUL,
        OP_F32_SUB,
        OP_LOCAL_GET, 12, OP_F32_DIV,
        OP_LOCAL_GET, 13, OP_F32_MUL,
        OP_F32_ADD, OP_LOCAL_SET, 8,
        OP_LOCAL_GET, 7, OP_LOCAL_GET, 8, OP_LOCAL_GET, 13, OP_F32_MUL, OP_F32_ADD, OP_LOCAL_SET, 7,
        OP_LOCAL_GET, 5, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 5,
        OP_LOCAL_GET, 5, OP_LOCAL_GET, 4, OP_I32_LT_S, OP_BR_IF, 0,
      OP_END,

      OP_LOCAL_GET, 7, OP_LOCAL_GET, 9, OP_F32_SUB, OP_F32_ABS, ...f32Const(0.0008), OP_F32_LT,
      OP_LOCAL_GET, 8, OP_F32_ABS, ...f32Const(0.002), OP_F32_LT,
      OP_I32_AND, OP_IF, BLOCK_VOID,
        OP_LOCAL_GET, 3, OP_LOCAL_GET, 9, ...f32Store(0),
        OP_LOCAL_GET, 3, ...f32Const(0.0), ...f32Store(4),
        ...i32Const(0), OP_RETURN,
      OP_END,

      OP_LOCAL_GET, 3, OP_LOCAL_GET, 7, ...f32Store(0),
      OP_LOCAL_GET, 3, OP_LOCAL_GET, 8, ...f32Store(4),
      ...i32Const(1),
    ],
  );

  const fnStepScroll = encodeFuncBody(
    [
      [1, VAL_I32],
      [9, VAL_F32],
    ],
    [
      ...i32Const(SCROLL_STATE_OFFSET), ...f32Load(0), OP_LOCAL_SET, 4,
      ...i32Const(SCROLL_STATE_OFFSET), ...f32Load(4), OP_LOCAL_SET, 5,
      ...i32Const(SCROLL_STATE_OFFSET), ...f32Load(12), OP_LOCAL_SET, 7,

      OP_LOCAL_GET, 2, OP_IF, BLOCK_VOID,
        OP_LOCAL_GET, 4, OP_LOCAL_GET, 5, OP_F32_SUB, OP_F32_ABS, ...f32Const(0.5), OP_F32_GT,
        OP_LOCAL_GET, 7, OP_F32_ABS, ...f32Const(0.5), OP_F32_GT,
        OP_I32_OR, OP_LOCAL_SET, 3,
        ...i32Const(SCROLL_STATE_OFFSET), OP_LOCAL_GET, 5, ...f32Store(0),
        ...i32Const(SCROLL_STATE_OFFSET), ...f32Const(0.0), ...f32Store(8),
        ...i32Const(SCROLL_STATE_OFFSET), ...f32Const(0.0), ...f32Store(12),
        OP_LOCAL_GET, 3, OP_RETURN,
      OP_END,

      OP_LOCAL_GET, 0, OP_LOCAL_SET, 8,
      OP_LOCAL_GET, 8, ...f32Const(0.001), OP_F32_LT, OP_IF, BLOCK_VOID,
        ...f32Const(0.001), OP_LOCAL_SET, 8,
      OP_END,
      OP_LOCAL_GET, 8, ...f32Const(0.05), OP_F32_GT, OP_IF, BLOCK_VOID,
        ...f32Const(0.05), OP_LOCAL_SET, 8,
      OP_END,

      OP_LOCAL_GET, 1, OP_LOCAL_GET, 8, OP_F32_MUL, OP_LOCAL_SET, 9,
      ...emitExpNeg(9, 10),

      OP_LOCAL_GET, 5, OP_LOCAL_GET, 4, OP_F32_SUB, OP_LOCAL_SET, 11,
      OP_LOCAL_GET, 11, OP_F32_ABS, ...f32Const(0.25), OP_F32_GT, OP_IF, BLOCK_VOID,
        OP_LOCAL_GET, 4, OP_LOCAL_SET, 12,
        OP_LOCAL_GET, 4, OP_LOCAL_GET, 11, ...f32Const(1.0), OP_LOCAL_GET, 10, OP_F32_SUB, OP_F32_MUL, OP_F32_ADD, OP_LOCAL_SET, 4,
        OP_LOCAL_GET, 4, OP_LOCAL_GET, 12, OP_F32_SUB, OP_LOCAL_GET, 8, OP_F32_DIV, OP_LOCAL_SET, 6,
        ...i32Const(1), OP_LOCAL_SET, 3,
      OP_ELSE,
        OP_LOCAL_GET, 5, OP_LOCAL_SET, 4,
        ...f32Const(0.0), OP_LOCAL_SET, 6,
      OP_END,

      OP_LOCAL_GET, 7, OP_F32_ABS, ...f32Const(0.2), OP_F32_GT, OP_IF, BLOCK_VOID,
        ...f32Const(14.0), OP_LOCAL_GET, 8, OP_F32_MUL, OP_LOCAL_SET, 9,
        ...emitExpNeg(9, 10),
        OP_LOCAL_GET, 7, OP_LOCAL_GET, 10, OP_F32_MUL, OP_LOCAL_SET, 7,
        ...i32Const(1), OP_LOCAL_SET, 3,
      OP_ELSE,
        ...f32Const(0.0), OP_LOCAL_SET, 7,
      OP_END,

      ...i32Const(SCROLL_STATE_OFFSET), OP_LOCAL_GET, 4, ...f32Store(0),
      ...i32Const(SCROLL_STATE_OFFSET), OP_LOCAL_GET, 6, ...f32Store(8),
      ...i32Const(SCROLL_STATE_OFFSET), OP_LOCAL_GET, 7, ...f32Store(12),
      OP_LOCAL_GET, 3,
    ],
  );

  const fnHitTest = encodeFuncBody(
    [
      [2, VAL_I32],
      [2, VAL_F32],
    ],
    [
      OP_LOCAL_GET, 2, ...i32Const(1), OP_I32_SUB, OP_LOCAL_SET, 3,
      OP_BLOCK, BLOCK_VOID,
        OP_LOOP, BLOCK_VOID,
          OP_LOCAL_GET, 3, ...i32Const(0), OP_I32_LT_S, OP_BR_IF, 1,
          ...i32Const(HIT_TABLE_OFFSET), OP_LOCAL_GET, 3, ...i32Const(4), OP_I32_SHL, OP_I32_ADD, OP_LOCAL_SET, 4,
          OP_LOCAL_GET, 4, ...f32Load(0), OP_LOCAL_SET, 5,
          OP_LOCAL_GET, 4, ...f32Load(4), OP_LOCAL_SET, 6,

          OP_LOCAL_GET, 0, OP_LOCAL_GET, 5, OP_F32_GE,
          OP_LOCAL_GET, 0, OP_LOCAL_GET, 5, OP_LOCAL_GET, 4, ...f32Load(8), OP_F32_ADD, OP_F32_LE,
          OP_I32_AND,
          OP_LOCAL_GET, 1, OP_LOCAL_GET, 6, OP_F32_GE,
          OP_LOCAL_GET, 1, OP_LOCAL_GET, 6, OP_LOCAL_GET, 4, ...f32Load(12), OP_F32_ADD, OP_F32_LE,
          OP_I32_AND,
          OP_I32_AND,
          OP_IF, BLOCK_VOID,
            OP_LOCAL_GET, 3, OP_RETURN,
          OP_END,

          OP_LOCAL_GET, 3, ...i32Const(1), OP_I32_SUB, OP_LOCAL_SET, 3,
          OP_BR, 0,
        OP_END,
      OP_END,
      ...i32Const(-1),
    ],
  );

  const fnSaringHash = encodeFuncBody(
    [[1, VAL_I32]],
    [
      OP_LOCAL_GET, 0, OP_LOCAL_GET, 2, OP_I32_XOR, OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 3, OP_LOCAL_GET, 3, ...i32Const(16), OP_I32_SHR_U, OP_I32_XOR,
      ...i32Const(0x7feb352d), OP_I32_MUL, OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 3, OP_LOCAL_GET, 1, OP_I32_XOR,
      OP_LOCAL_GET, 3, ...i32Const(15), OP_I32_SHR_U, OP_I32_XOR,
      ...i32Const(-2073254261), OP_I32_MUL, OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 3, OP_LOCAL_GET, 3, ...i32Const(16), OP_I32_SHR_U, OP_I32_XOR,
      ...i32Const(255), OP_I32_AND,
    ],
  );

  if (!includeSimd) {
    const typeSection = section(1, [
      3,
      0x60, 3, VAL_I32, VAL_F32, VAL_I32, 1, VAL_I32,
      0x60, 3, VAL_F32, VAL_F32, VAL_I32, 1, VAL_I32,
      0x60, 3, VAL_I32, VAL_I32, VAL_I32, 1, VAL_I32,
    ]);
    const funcSection = section(3, [4, 0, 1, 1, 2]);
    const memSection = section(5, [1, 0x01, ...uleb(WASM_MEMORY_PAGES), ...uleb(WASM_MEMORY_PAGES)]);
    const exportSection = section(7, [
      5,
      ...strBytes('memory'), 0x02, 0,
      ...strBytes('step_spring'), 0x00, 0,
      ...strBytes('step_scroll'), 0x00, 1,
      ...strBytes('hit_test'), 0x00, 2,
      ...strBytes('saring_hash32'), 0x00, 3,
    ]);
    const codeSection = section(10, [4, ...fnStepSpring, ...fnStepScroll, ...fnHitTest, ...fnSaringHash]);
    return new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...typeSection, ...funcSection, ...memSection, ...exportSection, ...codeSection]);
  }

  // ---- SIMD 128-bit Function 4: step_springs_simd4(groups=0:i32, rawDt=1:f32) -> i32 ----
  const fnStepSpringsSimd4 = encodeFuncBody(
    [
      [5, VAL_I32],
      [1, VAL_F32],
      [7, VAL_V128],
    ],
    [
      OP_LOCAL_GET, 1, ...f32Const(0.0), OP_F32_LE, OP_IF, BLOCK_VOID, ...i32Const(0), OP_RETURN, OP_END,
      OP_LOCAL_GET, 1, ...f32Const(0.05), OP_F32_GT, OP_IF, BLOCK_VOID, ...f32Const(0.05), OP_LOCAL_SET, 1, OP_END,
      OP_LOCAL_GET, 1, ...f32Const(0.012), OP_F32_GT, OP_IF, BLOCK_VOID,
        OP_LOCAL_GET, 1, ...f32Const(0.008), OP_F32_DIV, OP_F32_CEIL, OP_I32_TRUNC_F32_S, OP_LOCAL_SET, 4,
      OP_ELSE,
        ...i32Const(1), OP_LOCAL_SET, 4,
      OP_END,
      OP_LOCAL_GET, 1, OP_LOCAL_GET, 4, OP_F32_CONVERT_I32_S, OP_F32_DIV, OP_LOCAL_SET, 7,
      OP_LOCAL_GET, 7, ...simd(SIMD_F32X4_SPLAT), OP_LOCAL_SET, 8,

      OP_BLOCK, BLOCK_VOID,
        OP_LOOP, BLOCK_VOID,
          OP_LOCAL_GET, 2, OP_LOCAL_GET, 0, OP_I32_GE_S, OP_BR_IF, 1,
          ...i32Const(SIMD_SPRING_OFFSET), OP_LOCAL_GET, 2, ...i32Const(96), OP_I32_MUL, OP_I32_ADD, OP_LOCAL_SET, 3,
          OP_LOCAL_GET, 3, ...v128Load(0), OP_LOCAL_SET, 9,
          OP_LOCAL_GET, 3, ...v128Load(16), OP_LOCAL_SET, 10,
          OP_LOCAL_GET, 3, ...v128Load(32), OP_LOCAL_SET, 11,
          OP_LOCAL_GET, 3, ...v128Load(48), OP_LOCAL_SET, 12,
          OP_LOCAL_GET, 3, ...v128Load(64), OP_LOCAL_SET, 13,
          OP_LOCAL_GET, 3, ...v128Load(80), OP_LOCAL_SET, 14,
          ...i32Const(0), OP_LOCAL_SET, 5,

          OP_LOOP, BLOCK_VOID,
            OP_LOCAL_GET, 10,
            OP_LOCAL_GET, 12, ...simd(SIMD_F32X4_NEG), OP_LOCAL_GET, 9, OP_LOCAL_GET, 11, ...simd(SIMD_F32X4_SUB), ...simd(SIMD_F32X4_MUL),
            OP_LOCAL_GET, 13, OP_LOCAL_GET, 10, ...simd(SIMD_F32X4_MUL),
            ...simd(SIMD_F32X4_SUB),
            OP_LOCAL_GET, 14, ...simd(SIMD_F32X4_DIV),
            OP_LOCAL_GET, 8, ...simd(SIMD_F32X4_MUL),
            ...simd(SIMD_F32X4_ADD), OP_LOCAL_SET, 10,

            OP_LOCAL_GET, 9, OP_LOCAL_GET, 10, OP_LOCAL_GET, 8, ...simd(SIMD_F32X4_MUL), ...simd(SIMD_F32X4_ADD), OP_LOCAL_SET, 9,

            OP_LOCAL_GET, 5, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 5,
            OP_LOCAL_GET, 5, OP_LOCAL_GET, 4, OP_I32_LT_S, OP_BR_IF, 0,
          OP_END,

          OP_LOCAL_GET, 9, OP_LOCAL_GET, 11, ...simd(SIMD_F32X4_SUB), ...simd(SIMD_F32X4_ABS), ...f32x4SplatConst(0.0008), ...simd(SIMD_F32X4_LT),
          OP_LOCAL_GET, 10, ...simd(SIMD_F32X4_ABS), ...f32x4SplatConst(0.002), ...simd(SIMD_F32X4_LT),
          ...simd(SIMD_V128_AND),
          ...simd(SIMD_I32X4_ALL_TRUE),
          OP_IF, BLOCK_VOID,
            OP_LOCAL_GET, 3, OP_LOCAL_GET, 11, ...v128Store(0),
            OP_LOCAL_GET, 3, ...f32x4SplatConst(0.0), ...v128Store(16),
          OP_ELSE,
            OP_LOCAL_GET, 3, OP_LOCAL_GET, 9, ...v128Store(0),
            OP_LOCAL_GET, 3, OP_LOCAL_GET, 10, ...v128Store(16),
            ...i32Const(1), OP_LOCAL_SET, 6,
          OP_END,

          OP_LOCAL_GET, 2, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 2,
          OP_BR, 0,
        OP_END,
      OP_END,
      OP_LOCAL_GET, 6,
    ],
  );

  // ---- SIMD 128-bit Function 5: hit_test_simd4(px=0:f32, py=1:f32, groups=2:i32) -> i32 ----
  const fnHitTestSimd4 = encodeFuncBody(
    [
      [3, VAL_I32],
      [2, VAL_V128],
    ],
    [
      OP_LOCAL_GET, 0, ...simd(SIMD_F32X4_SPLAT), OP_LOCAL_SET, 6,
      OP_LOCAL_GET, 1, ...simd(SIMD_F32X4_SPLAT), OP_LOCAL_SET, 7,
      OP_LOCAL_GET, 2, ...i32Const(1), OP_I32_SUB, OP_LOCAL_SET, 3,

      OP_BLOCK, BLOCK_VOID,
        OP_LOOP, BLOCK_VOID,
          OP_LOCAL_GET, 3, ...i32Const(0), OP_I32_LT_S, OP_BR_IF, 1,
          ...i32Const(SIMD_HIT_OFFSET), OP_LOCAL_GET, 3, ...i32Const(6), OP_I32_SHL, OP_I32_ADD, OP_LOCAL_SET, 4,

          OP_LOCAL_GET, 6, OP_LOCAL_GET, 4, ...v128Load(0), ...simd(SIMD_F32X4_GE),
          OP_LOCAL_GET, 6, OP_LOCAL_GET, 4, ...v128Load(32), ...simd(SIMD_F32X4_LE),
          ...simd(SIMD_V128_AND),
          OP_LOCAL_GET, 7, OP_LOCAL_GET, 4, ...v128Load(16), ...simd(SIMD_F32X4_GE),
          OP_LOCAL_GET, 7, OP_LOCAL_GET, 4, ...v128Load(48), ...simd(SIMD_F32X4_LE),
          ...simd(SIMD_V128_AND),
          ...simd(SIMD_V128_AND),
          ...simd(SIMD_I32X4_BITMASK),
          OP_LOCAL_SET, 5,

          OP_LOCAL_GET, 5, OP_IF, BLOCK_VOID,
            OP_LOCAL_GET, 5, ...i32Const(8), OP_I32_AND, OP_IF, BLOCK_VOID,
              OP_LOCAL_GET, 3, ...i32Const(2), OP_I32_SHL, ...i32Const(3), OP_I32_ADD, OP_RETURN,
            OP_END,
            OP_LOCAL_GET, 5, ...i32Const(4), OP_I32_AND, OP_IF, BLOCK_VOID,
              OP_LOCAL_GET, 3, ...i32Const(2), OP_I32_SHL, ...i32Const(2), OP_I32_ADD, OP_RETURN,
            OP_END,
            OP_LOCAL_GET, 5, ...i32Const(2), OP_I32_AND, OP_IF, BLOCK_VOID,
              OP_LOCAL_GET, 3, ...i32Const(2), OP_I32_SHL, ...i32Const(1), OP_I32_ADD, OP_RETURN,
            OP_END,
            OP_LOCAL_GET, 3, ...i32Const(2), OP_I32_SHL, OP_RETURN,
          OP_END,

          OP_LOCAL_GET, 3, ...i32Const(1), OP_I32_SUB, OP_LOCAL_SET, 3,
          OP_BR, 0,
        OP_END,
      OP_END,
      ...i32Const(-1),
    ],
  );

  // ---- SIMD 128-bit Function 6: oklab_to_linear_simd4() -> void ----
  const fnOklabSimd4 = encodeFuncBody(
    [[6, VAL_V128], [1, VAL_I32]],
    [
      ...i32Const(SIMD_OKLAB_OFFSET), OP_LOCAL_SET, 6,
      OP_LOCAL_GET, 6, ...v128Load(0), OP_LOCAL_SET, 0,
      OP_LOCAL_GET, 6, ...v128Load(16), OP_LOCAL_SET, 1,
      OP_LOCAL_GET, 6, ...v128Load(32), OP_LOCAL_SET, 2,

      OP_LOCAL_GET, 0,
      ...f32x4SplatConst(0.39633778), OP_LOCAL_GET, 1, ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(0.21580376), OP_LOCAL_GET, 2, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_ADD), ...simd(SIMD_F32X4_ADD), OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 3, OP_LOCAL_GET, 3, OP_LOCAL_GET, 3, ...simd(SIMD_F32X4_MUL), ...simd(SIMD_F32X4_MUL), OP_LOCAL_SET, 3,

      OP_LOCAL_GET, 0,
      ...f32x4SplatConst(0.10556135), OP_LOCAL_GET, 1, ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(0.06385417), OP_LOCAL_GET, 2, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_ADD), ...simd(SIMD_F32X4_SUB), OP_LOCAL_SET, 4,
      OP_LOCAL_GET, 4, OP_LOCAL_GET, 4, OP_LOCAL_GET, 4, ...simd(SIMD_F32X4_MUL), ...simd(SIMD_F32X4_MUL), OP_LOCAL_SET, 4,

      OP_LOCAL_GET, 0,
      ...f32x4SplatConst(0.08948418), OP_LOCAL_GET, 1, ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(1.2914855), OP_LOCAL_GET, 2, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_ADD), ...simd(SIMD_F32X4_SUB), OP_LOCAL_SET, 5,
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 5, OP_LOCAL_GET, 5, ...simd(SIMD_F32X4_MUL), ...simd(SIMD_F32X4_MUL), OP_LOCAL_SET, 5,

      OP_LOCAL_GET, 6,
      ...f32x4SplatConst(4.0767417), OP_LOCAL_GET, 3, ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(3.3077116), OP_LOCAL_GET, 4, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_SUB),
      ...f32x4SplatConst(0.23096993), OP_LOCAL_GET, 5, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_ADD),
      ...v128Store(48),

      OP_LOCAL_GET, 6,
      ...f32x4SplatConst(2.6097574), OP_LOCAL_GET, 4, ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(1.2684380), OP_LOCAL_GET, 3, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_SUB),
      ...f32x4SplatConst(0.34131939), OP_LOCAL_GET, 5, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_SUB),
      ...v128Store(64),

      OP_LOCAL_GET, 6,
      ...f32x4SplatConst(1.7076147), OP_LOCAL_GET, 5, ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(0.7034186), OP_LOCAL_GET, 4, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_SUB),
      ...f32x4SplatConst(0.00419609), OP_LOCAL_GET, 3, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_SUB),
      ...v128Store(80),
    ],
  );

  // Helper: promote f32 constant to f64
  const f64FromF32 = (v: number) => [...f32Const(v), OP_F64_PROMOTE_F32];

  // ---- SIMD 128-bit (`f64x2`) Function 7: step_scroll_f64x2(dt: f64, stiffness: f64) -> i32 ----
  const fnStepScrollF64x2 = encodeFuncBody(
    [[5, VAL_V128], [2, VAL_I32]],
    [
      ...i32Const(SCROLL_F64_OFFSET), OP_LOCAL_SET, 7,
      OP_LOCAL_GET, 7, ...v128Load(0), OP_LOCAL_SET, 2,
      OP_LOCAL_GET, 7, ...v128Load(16), OP_LOCAL_SET, 3,

      OP_LOCAL_GET, 3, OP_LOCAL_GET, 2, ...simd(SIMD_F64X2_SUB),
      ...f64FromF32(1.0),
      ...f64FromF32(1.0),
      ...f64FromF32(1.0), OP_LOCAL_GET, 0, OP_LOCAL_GET, 1, OP_F64_MUL, OP_F64_ADD,
      OP_F64_DIV,
      OP_F64_SUB,
      ...simd(SIMD_F64X2_SPLAT),
      ...simd(SIMD_F64X2_MUL),
      OP_LOCAL_SET, 4,

      OP_LOCAL_GET, 2, OP_LOCAL_GET, 4, ...simd(SIMD_F64X2_ADD), OP_LOCAL_SET, 5,

      OP_LOCAL_GET, 3, OP_LOCAL_GET, 5, ...simd(SIMD_F64X2_SUB), ...simd(SIMD_F64X2_ABS),
      ...f64FromF32(0.12), ...simd(SIMD_F64X2_SPLAT),
      ...simd(SIMD_F64X2_GT),
      OP_LOCAL_SET, 6,

      OP_LOCAL_GET, 7,
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 3, OP_LOCAL_GET, 6, ...simd(SIMD_V128_BITSELECT),
      ...v128Store(0),

      OP_LOCAL_GET, 6, ...simd(SIMD_I64X2_BITMASK), ...i32Const(0), OP_I32_NE, OP_LOCAL_SET, 8,

      OP_LOCAL_GET, 7,
      OP_LOCAL_GET, 8, OP_IF, VAL_F64,
        OP_LOCAL_GET, 4, ...simd(SIMD_F64X2_EXTRACT_LANE), 0, OP_LOCAL_GET, 0, OP_F64_DIV,
      OP_ELSE,
        ...f64FromF32(0.0),
      OP_END,
      OP_F64_STORE, 0x03, ...uleb(32),

      OP_LOCAL_GET, 8,
    ],
  );

  // ---- SIMD 128-bit (`f64x2`) Function 8: step_cursor_f64x2(dt: f64, stiffness: f64, damping: f64) -> i32 ----
  // Unconditionally stable implicit backward-Euler 2D optical crystal lens spring + dual morph vector smoother.
  // Params: 0=dt (f64), 1=stiffness (f64), 2=damping (f64)
  // Locals: 3=pos, 4=vel, 5=tgt, 6=nextPos, 7=nextVel, 8=maskPos, 9=maskM1, 10=maskM2 (v128); 11=base (i32); 12=invDenom (f64)
  const implicitDecayF64x2 = (rate: number) => [
    ...f64FromF32(1.0),
    ...f64FromF32(1.0),
    ...f64FromF32(1.0), OP_LOCAL_GET, 0, ...f64FromF32(rate), OP_F64_MUL, OP_F64_ADD,
    OP_F64_DIV,
    OP_F64_SUB,
    ...simd(SIMD_F64X2_SPLAT),
  ];

  const fnStepCursorF64x2 = encodeFuncBody(
    [[8, VAL_V128], [1, VAL_I32], [1, VAL_F64]],
    [
      ...i32Const(CURSOR_F64_OFFSET), OP_LOCAL_SET, 11,
      OP_LOCAL_GET, 11, ...v128Load(0), OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 11, ...v128Load(16), OP_LOCAL_SET, 4,
      OP_LOCAL_GET, 11, ...v128Load(32), OP_LOCAL_SET, 5,

      // invDenom = 1.0 / (1.0 + damping*dt + stiffness*dt*dt)
      ...f64FromF32(1.0),
      ...f64FromF32(1.0),
      OP_LOCAL_GET, 2, OP_LOCAL_GET, 0, OP_F64_MUL, OP_F64_ADD,
      OP_LOCAL_GET, 1, OP_LOCAL_GET, 0, OP_F64_MUL, OP_LOCAL_GET, 0, OP_F64_MUL, OP_F64_ADD,
      OP_F64_DIV,
      OP_LOCAL_SET, 12,

      // nextVel = (vel + (tgt - pos) * (stiffness * dt)) * invDenom
      OP_LOCAL_GET, 4,
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 3, ...simd(SIMD_F64X2_SUB),
      OP_LOCAL_GET, 1, OP_LOCAL_GET, 0, OP_F64_MUL, ...simd(SIMD_F64X2_SPLAT),
      ...simd(SIMD_F64X2_MUL),
      ...simd(SIMD_F64X2_ADD),
      OP_LOCAL_GET, 12, ...simd(SIMD_F64X2_SPLAT),
      ...simd(SIMD_F64X2_MUL),
      OP_LOCAL_SET, 7,

      // nextPos = pos + nextVel * dt
      OP_LOCAL_GET, 3,
      OP_LOCAL_GET, 7, OP_LOCAL_GET, 0, ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_MUL),
      ...simd(SIMD_F64X2_ADD),
      OP_LOCAL_SET, 6,

      // maskPos = (|tgt - nextPos| > 0.08) | (|nextVel| > 0.5)
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 6, ...simd(SIMD_F64X2_SUB), ...simd(SIMD_F64X2_ABS),
      ...f64FromF32(0.08), ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_GT),
      OP_LOCAL_GET, 7, ...simd(SIMD_F64X2_ABS),
      ...f64FromF32(0.5), ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_GT),
      ...simd(SIMD_V128_OR),
      OP_LOCAL_SET, 8,

      // Snap settled lanes branchlessly via v128.bitselect
      OP_LOCAL_GET, 11, OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, OP_LOCAL_GET, 8, ...simd(SIMD_V128_BITSELECT), ...v128Store(0),
      OP_LOCAL_GET, 11, OP_LOCAL_GET, 7, ...f64FromF32(0.0), ...simd(SIMD_F64X2_SPLAT), OP_LOCAL_GET, 8, ...simd(SIMD_V128_BITSELECT), ...v128Store(16),

      // Morph Pair 1: [radius, alpha] at offset 48 (target at 64)
      OP_LOCAL_GET, 11, ...v128Load(48), OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 11, ...v128Load(64), OP_LOCAL_SET, 5,
      OP_LOCAL_GET, 3,
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 3, ...simd(SIMD_F64X2_SUB),
      ...implicitDecayF64x2(18.0),
      ...simd(SIMD_F64X2_MUL), ...simd(SIMD_F64X2_ADD),
      OP_LOCAL_SET, 6,
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 6, ...simd(SIMD_F64X2_SUB), ...simd(SIMD_F64X2_ABS),
      ...f64FromF32(0.004), ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_GT),
      OP_LOCAL_SET, 9,
      OP_LOCAL_GET, 11, OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, OP_LOCAL_GET, 9, ...simd(SIMD_V128_BITSELECT), ...v128Store(48),

      // Morph Pair 2: [press, modeMorph] at offset 80 (target at 96)
      OP_LOCAL_GET, 11, ...v128Load(80), OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 11, ...v128Load(96), OP_LOCAL_SET, 5,
      OP_LOCAL_GET, 3,
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 3, ...simd(SIMD_F64X2_SUB),
      ...implicitDecayF64x2(22.0),
      ...simd(SIMD_F64X2_MUL), ...simd(SIMD_F64X2_ADD),
      OP_LOCAL_SET, 6,
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 6, ...simd(SIMD_F64X2_SUB), ...simd(SIMD_F64X2_ABS),
      ...f64FromF32(0.004), ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_GT),
      OP_LOCAL_SET, 10,
      OP_LOCAL_GET, 11, OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, OP_LOCAL_GET, 10, ...simd(SIMD_V128_BITSELECT), ...v128Store(80),

      // Active flag: OR-reduce all 3 v128 masks into 1 branchless bitmask
      OP_LOCAL_GET, 8, OP_LOCAL_GET, 9, ...simd(SIMD_V128_OR), OP_LOCAL_GET, 10, ...simd(SIMD_V128_OR),
      ...simd(SIMD_I64X2_BITMASK), ...i32Const(0), OP_I32_NE,
    ],
  );

  // ---- SIMD 128-bit (`f64x2`) Function 9: step_kaca_parallax_f64x2(dt: f64) -> i32 ----
  // Locals: 1=cur, 2=tgt, 3=next, 4=mask0, 5=mask1, 6=mask2 (v128); 7=base (i32)
  const fnStepKacaParallaxF64x2 = encodeFuncBody(
    [[6, VAL_V128], [1, VAL_I32]],
    [
      ...i32Const(KACA_PARALLAX_F64_OFFSET), OP_LOCAL_SET, 7,

      // Pair 0: Parallax (x, y)
      OP_LOCAL_GET, 7, ...v128Load(0), OP_LOCAL_SET, 1,
      OP_LOCAL_GET, 7, ...v128Load(16), OP_LOCAL_SET, 2,
      OP_LOCAL_GET, 1,
      OP_LOCAL_GET, 2, OP_LOCAL_GET, 1, ...simd(SIMD_F64X2_SUB),
      ...implicitDecayF64x2(10.5),
      ...simd(SIMD_F64X2_MUL), ...simd(SIMD_F64X2_ADD),
      OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 2, OP_LOCAL_GET, 3, ...simd(SIMD_F64X2_SUB), ...simd(SIMD_F64X2_ABS),
      ...f64FromF32(0.0008), ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_GT),
      OP_LOCAL_SET, 4,
      OP_LOCAL_GET, 7, OP_LOCAL_GET, 3, OP_LOCAL_GET, 2, OP_LOCAL_GET, 4, ...simd(SIMD_V128_BITSELECT), ...v128Store(0),

      // Pair 1: Specular Pointer (pxX, pxY)
      OP_LOCAL_GET, 7, ...v128Load(32), OP_LOCAL_SET, 1,
      OP_LOCAL_GET, 7, ...v128Load(48), OP_LOCAL_SET, 2,
      OP_LOCAL_GET, 1,
      OP_LOCAL_GET, 2, OP_LOCAL_GET, 1, ...simd(SIMD_F64X2_SUB),
      ...implicitDecayF64x2(20.0),
      ...simd(SIMD_F64X2_MUL), ...simd(SIMD_F64X2_ADD),
      OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 2, OP_LOCAL_GET, 3, ...simd(SIMD_F64X2_SUB), ...simd(SIMD_F64X2_ABS),
      ...f64FromF32(0.25), ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_GT),
      OP_LOCAL_SET, 5,
      OP_LOCAL_GET, 7, OP_LOCAL_GET, 3, OP_LOCAL_GET, 2, OP_LOCAL_GET, 5, ...simd(SIMD_V128_BITSELECT), ...v128Store(32),

      // Pair 2: Pointer Alpha (alpha, 0)
      OP_LOCAL_GET, 7, ...v128Load(64), OP_LOCAL_SET, 1,
      OP_LOCAL_GET, 7, ...v128Load(80), OP_LOCAL_SET, 2,
      OP_LOCAL_GET, 1,
      OP_LOCAL_GET, 2, OP_LOCAL_GET, 1, ...simd(SIMD_F64X2_SUB),
      ...implicitDecayF64x2(14.0),
      ...simd(SIMD_F64X2_MUL), ...simd(SIMD_F64X2_ADD),
      OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 2, OP_LOCAL_GET, 3, ...simd(SIMD_F64X2_SUB), ...simd(SIMD_F64X2_ABS),
      ...f64FromF32(0.002), ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_GT),
      OP_LOCAL_SET, 6,
      OP_LOCAL_GET, 7, OP_LOCAL_GET, 3, OP_LOCAL_GET, 2, OP_LOCAL_GET, 6, ...simd(SIMD_V128_BITSELECT), ...v128Store(64),

      OP_LOCAL_GET, 4, OP_LOCAL_GET, 5, ...simd(SIMD_V128_OR), OP_LOCAL_GET, 6, ...simd(SIMD_V128_OR),
      ...simd(SIMD_I64X2_BITMASK), ...i32Const(0), OP_I32_NE,
    ],
  );

  // ---- SIMD 128-bit (`f64x2`) Function 10: compute_kaca_light_f64x2(parX: f64, parY: f64) -> void ----
  // Params: 0=parX (f64), 1=parY (f64)
  // Locals: 2=lx, 3=ly, 4=invLen (f64); 5=base (i32); 6=vLight (v128)
  const fnComputeKacaLightF64x2 = encodeFuncBody(
    [[3, VAL_F64], [1, VAL_I32], [1, VAL_V128]],
    [
      ...i32Const(KACA_LIGHT_F64_OFFSET), OP_LOCAL_SET, 5,
      // vLight = [0.8660254 + parX*0.42, 0.5 + parY*0.42]
      ...f64FromF32(0.8660254), OP_LOCAL_GET, 0, ...f64FromF32(0.42), OP_F64_MUL, OP_F64_ADD, OP_LOCAL_SET, 2,
      ...f64FromF32(0.5),       OP_LOCAL_GET, 1, ...f64FromF32(0.42), OP_F64_MUL, OP_F64_ADD, OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 2, ...simd(SIMD_F64X2_SPLAT),
      OP_LOCAL_GET, 3, ...simd(SIMD_F64X2_REPLACE_LANE), 1,
      OP_LOCAL_SET, 6,

      // invLen = 1.0 / sqrt(lx*lx + ly*ly + 1e-6)
      ...f64FromF32(1.0),
      OP_LOCAL_GET, 2, OP_LOCAL_GET, 2, OP_F64_MUL,
      OP_LOCAL_GET, 3, OP_LOCAL_GET, 3, OP_F64_MUL,
      OP_F64_ADD,
      ...f64FromF32(0.000001), OP_F64_ADD,
      OP_F64_SQRT,
      OP_F64_DIV,
      OP_LOCAL_SET, 4,

      // Normalize both lanes in 1 SIMD64 multiply and store directly to KACA_LIGHT_F64_OFFSET
      OP_LOCAL_GET, 5,
      OP_LOCAL_GET, 6,
      OP_LOCAL_GET, 4, ...simd(SIMD_F64X2_SPLAT),
      ...simd(SIMD_F64X2_MUL),
      ...v128Store(0),
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 4, OP_F64_STORE, 0x03, ...uleb(16),
    ],
  );

  // ---- SIMD 128-bit (`f32x4` + `i8x16.shuffle`) Function 11: cull_and_pack_sdf_simd128(count: i32, vpW: f32, vpH: f32, margin: f32) -> i32 ----
  // Performs 4-plane branchless SIMD128 viewport frustum culling + 7x v128 (112-byte) stream compaction
  // directly inside zero-copy WebAssembly.Memory before WebGL2 `gl.bufferSubData`!
  // Params: 0=count(i32), 1=vpW(f32), 2=vpH(f32), 3=margin(f32)
  // Locals: 4=i(i32), 5=src(i32), 6=dst(i32), 7=outCount(i32),
  //         8=vBounds(v128), 9=vZero(v128), 10=vSign(v128), 11=vRect(v128)
  const fnCullAndPackSdfSimd128 = encodeFuncBody(
    [[4, VAL_I32], [4, VAL_V128]],
    [
      // vZero = [0, 0, 0, 0], vSign = [1, 1, -1, -1]
      ...v128F32x4Const(0.0, 0.0, 0.0, 0.0), OP_LOCAL_SET, 9,
      ...v128F32x4Const(1.0, 1.0, -1.0, -1.0), OP_LOCAL_SET, 10,

      // vBounds = [-margin, -margin, -(vpW + margin), -(vpH + margin)]
      OP_LOCAL_GET, 3, OP_F32_NEG, ...simd(SIMD_F32X4_SPLAT),
      OP_LOCAL_GET, 1, OP_LOCAL_GET, 3, OP_F32_ADD, OP_F32_NEG, ...simd(SIMD_F32X4_REPLACE_LANE), 2,
      OP_LOCAL_GET, 2, OP_LOCAL_GET, 3, OP_F32_ADD, OP_F32_NEG, ...simd(SIMD_F32X4_REPLACE_LANE), 3,
      OP_LOCAL_SET, 8,

      ...i32Const(SDF_BUFFER_OFFSET), OP_LOCAL_SET, 5, // src
      ...i32Const(SDF_BUFFER_OFFSET), OP_LOCAL_SET, 6, // dst
      ...i32Const(0), OP_LOCAL_SET, 4, // i
      ...i32Const(0), OP_LOCAL_SET, 7, // outCount

      OP_BLOCK, BLOCK_VOID,
        OP_LOOP, BLOCK_VOID,
          OP_LOCAL_GET, 4, OP_LOCAL_GET, 0, OP_I32_GE_S, OP_BR_IF, 1,

          // Load [x, y, w, h] in 1 v128.load
          OP_LOCAL_GET, 5, ...v128Load(0), OP_LOCAL_SET, 11,

          // xyxy = [x, y, x, y], wh00 = [w, h, 0, 0]
          // testVec = xyxy * [1, 1, -1, -1] + wh00 = [x+w, y+h, -x, -y]
          OP_LOCAL_GET, 11, OP_LOCAL_GET, 11,
          ...i8x16Shuffle([0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7]),
          OP_LOCAL_GET, 10, ...simd(SIMD_F32X4_MUL),
          OP_LOCAL_GET, 11, OP_LOCAL_GET, 9,
          ...i8x16Shuffle([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]),
          ...simd(SIMD_F32X4_ADD),

          // All 4 planes visible? f32x4.ge(testVec, vBounds) & i32x4.all_true
          OP_LOCAL_GET, 8, ...simd(SIMD_F32X4_GE),
          ...simd(SIMD_I32X4_ALL_TRUE),
          OP_IF, BLOCK_VOID,
            // Compact in-place via 7x 128-bit v128 vector moves (112 bytes/instance) when dst != src
            OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, OP_I32_NE, OP_IF, BLOCK_VOID,
              OP_LOCAL_GET, 6, OP_LOCAL_GET, 11, ...v128Store(0),
              OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, ...v128Load(16), ...v128Store(16),
              OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, ...v128Load(32), ...v128Store(32),
              OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, ...v128Load(48), ...v128Store(48),
              OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, ...v128Load(64), ...v128Store(64),
              OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, ...v128Load(80), ...v128Store(80),
              OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, ...v128Load(96), ...v128Store(96),
            OP_END,
            OP_LOCAL_GET, 6, ...i32Const(112), OP_I32_ADD, OP_LOCAL_SET, 6,
            OP_LOCAL_GET, 7, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 7,
          OP_END,

          OP_LOCAL_GET, 5, ...i32Const(112), OP_I32_ADD, OP_LOCAL_SET, 5,
          OP_LOCAL_GET, 4, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 4,
          OP_BR, 0,
        OP_END,
      OP_END,

      OP_LOCAL_GET, 7,
    ],
  );

  // ---- SIMD 128-bit (`f32x4`) Function 12: solve_kaca_craft_simd128(craft: f32, glassMix: f32) -> void ----
  // Evaluates the 4-lane sculptural glass formation curve [unfold, widthGrow, foldGrow, zRise]
  // in parallel 128-bit `f32x4` SIMD (branchless smoothstep + mix) directly into KACA_UNIFORM_F32_OFFSET!
  // Params: 0=craft(f32), 1=glassMix(f32)
  // Locals: 2=unfold(f32), 3=cInv(f32), 4=vT(v128), 5=vSmooth(v128), 6=base(i32)
  const fnSolveKacaCraftSimd128 = encodeFuncBody(
    [[2, VAL_F32], [2, VAL_V128], [1, VAL_I32]],
    [
      // Clamp craft to [0, 1] and compute cubic ease-out unfold = 1 - (1 - craft)^3
      ...f32Const(0.0), OP_LOCAL_GET, 0, OP_F32_LT, OP_IF, VAL_F32, OP_LOCAL_GET, 0, OP_ELSE, ...f32Const(0.0), OP_END,
      OP_LOCAL_SET, 0,
      OP_LOCAL_GET, 0, ...f32Const(1.0), OP_F32_GT, OP_IF, BLOCK_VOID, ...f32Const(1.0), OP_LOCAL_SET, 0, OP_END,
      ...f32Const(1.0), OP_LOCAL_GET, 0, OP_F32_SUB, OP_LOCAL_SET, 3, // cInv = 1 - craft
      ...f32Const(1.0),
      OP_LOCAL_GET, 3, OP_LOCAL_GET, 3, OP_F32_MUL, OP_LOCAL_GET, 3, OP_F32_MUL,
      OP_F32_SUB, OP_LOCAL_SET, 2, // unfold

      // Vector smoothstep across 4 lanes simultaneously:
      // lane0: smoothstep(0.0, 1.0, unfold)  -> unfold
      // lane1: smoothstep(0.0, 0.82, unfold) -> widthGrow factor
      // lane2: smoothstep(0.08, 0.95, unfold)-> foldGrow factor
      // lane3: smoothstep(0.0, 1.0, 1-unfold)-> zRise/twist factor
      OP_LOCAL_GET, 2, ...simd(SIMD_F32X4_SPLAT),
      ...f32Const(1.0), OP_LOCAL_GET, 2, OP_F32_SUB, ...simd(SIMD_F32X4_REPLACE_LANE), 3,
      ...v128F32x4Const(0.0, 0.0, 0.08, 0.0), ...simd(SIMD_F32X4_SUB),
      ...v128F32x4Const(1.0, 1.0 / 0.82, 1.0 / 0.87, 1.0), ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(0.0), ...simd(SIMD_F32X4_MAX),
      ...f32x4SplatConst(1.0), ...simd(SIMD_F32X4_MIN),
      OP_LOCAL_SET, 4,

      // vSmooth = t*t*(3 - 2*t) in 3 v128 instructions
      OP_LOCAL_GET, 4, OP_LOCAL_GET, 4, ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(3.0),
      ...f32x4SplatConst(2.0), OP_LOCAL_GET, 4, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_SUB),
      ...simd(SIMD_F32X4_MUL),
      OP_LOCAL_SET, 5,

      // Map [unfold, widthGrow, foldGrow, zRise] = a + b * [unfold, s1, s2, (1-unfold)]
      ...i32Const(KACA_UNIFORM_F32_OFFSET), OP_LOCAL_SET, 6,
      OP_LOCAL_GET, 6,
      ...v128F32x4Const(0.0, 0.14, 0.28, 0.0),
      ...v128F32x4Const(1.0, 0.86, 0.72, 0.65),
      OP_LOCAL_GET, 5,
      OP_LOCAL_GET, 2, ...simd(SIMD_F32X4_REPLACE_LANE), 0,
      ...f32Const(1.0), OP_LOCAL_GET, 2, OP_F32_SUB, ...simd(SIMD_F32X4_REPLACE_LANE), 3,
      ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_ADD),
      ...v128Store(0),

      // Store [twistIn = (1 - unfold)*0.52, glassMix, 0, 0] at offset 16
      OP_LOCAL_GET, 6,
      ...f32Const(1.0), OP_LOCAL_GET, 2, OP_F32_SUB, ...f32Const(0.52), OP_F32_MUL, ...f32Store(16),
      OP_LOCAL_GET, 6, OP_LOCAL_GET, 1, ...f32Store(20),
    ],
  );

  // Types:
  //  0: (i32, f32, i32) -> (i32)       [step_spring]
  //  1: (f32, f32, i32) -> (i32)       [step_scroll, hit_test, hit_test_simd4]
  //  2: (i32, i32, i32) -> (i32)       [saring_hash32]
  //  3: (i32, f32) -> (i32)            [step_springs_simd4]
  //  4: () -> ()                       [oklab_to_linear_simd4]
  //  5: (f64, f64) -> (i32)            [step_scroll_f64x2]
  //  6: (f64, f64, f64) -> (i32)       [step_cursor_f64x2]
  //  7: (f64) -> (i32)                 [step_kaca_parallax_f64x2]
  //  8: (f64, f64) -> ()               [compute_kaca_light_f64x2]
  //  9: (i32, f32, f32, f32) -> (i32)  [cull_and_pack_sdf_simd128]
  // 10: (f32, f32) -> ()               [solve_kaca_craft_simd128]
  const typeSection = section(1, [
    11,
    0x60, 3, VAL_I32, VAL_F32, VAL_I32, 1, VAL_I32,
    0x60, 3, VAL_F32, VAL_F32, VAL_I32, 1, VAL_I32,
    0x60, 3, VAL_I32, VAL_I32, VAL_I32, 1, VAL_I32,
    0x60, 2, VAL_I32, VAL_F32, 1, VAL_I32,
    0x60, 0, 0,
    0x60, 2, VAL_F64, VAL_F64, 1, VAL_I32,
    0x60, 3, VAL_F64, VAL_F64, VAL_F64, 1, VAL_I32,
    0x60, 1, VAL_F64, 1, VAL_I32,
    0x60, 2, VAL_F64, VAL_F64, 0,
    0x60, 4, VAL_I32, VAL_F32, VAL_F32, VAL_F32, 1, VAL_I32,
    0x60, 2, VAL_F32, VAL_F32, 0,
  ]);
  const funcSection = section(3, [13, 0, 1, 1, 2, 3, 1, 4, 5, 6, 7, 8, 9, 10]);
  const memSection = section(5, [1, 0x01, ...uleb(WASM_MEMORY_PAGES), ...uleb(WASM_MEMORY_PAGES)]);
  const exportSection = section(7, [
    14,
    ...strBytes('memory'), 0x02, 0,
    ...strBytes('step_spring'), 0x00, 0,
    ...strBytes('step_scroll'), 0x00, 1,
    ...strBytes('hit_test'), 0x00, 2,
    ...strBytes('saring_hash32'), 0x00, 3,
    ...strBytes('step_springs_simd4'), 0x00, 4,
    ...strBytes('hit_test_simd4'), 0x00, 5,
    ...strBytes('oklab_to_linear_simd4'), 0x00, 6,
    ...strBytes('step_scroll_f64x2'), 0x00, 7,
    ...strBytes('step_cursor_f64x2'), 0x00, 8,
    ...strBytes('step_kaca_parallax_f64x2'), 0x00, 9,
    ...strBytes('compute_kaca_light_f64x2'), 0x00, 10,
    ...strBytes('cull_and_pack_sdf_simd128'), 0x00, 11,
    ...strBytes('solve_kaca_craft_simd128'), 0x00, 12,
  ]);
  const codeSection = section(10, [
    13,
    ...fnStepSpring,
    ...fnStepScroll,
    ...fnHitTest,
    ...fnSaringHash,
    ...fnStepSpringsSimd4,
    ...fnHitTestSimd4,
    ...fnOklabSimd4,
    ...fnStepScrollF64x2,
    ...fnStepCursorF64x2,
    ...fnStepKacaParallaxF64x2,
    ...fnComputeKacaLightF64x2,
    ...fnCullAndPackSdfSimd128,
    ...fnSolveKacaCraftSimd128,
  ]);

  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d,
    0x01, 0x00, 0x00, 0x00,
    ...typeSection,
    ...funcSection,
    ...memSection,
    ...exportSection,
    ...codeSection,
  ]);
}

interface YasvaraWasmExports {
  memory: WebAssembly.Memory;
  step_spring: (slot: number, rawDt: number, reduced: number) => number;
  step_scroll: (rawDt: number, stiffness: number, reduced: number) => number;
  hit_test: (px: number, py: number, count: number) => number;
  saring_hash32: (a: number, b: number, seed: number) => number;
  step_springs_simd4?: (groups: number, rawDt: number) => number;
  hit_test_simd4?: (px: number, py: number, groups: number) => number;
  oklab_to_linear_simd4?: () => void;
  step_scroll_f64x2?: (dt: number, stiffness: number) => number;
  step_cursor_f64x2?: (dt: number, stiffness: number, damping: number) => number;
  step_kaca_parallax_f64x2?: (dt: number) => number;
  compute_kaca_light_f64x2?: (parX: number, parY: number) => void;
  cull_and_pack_sdf_simd128?: (count: number, vpW: number, vpH: number, margin: number) => number;
  solve_kaca_craft_simd128?: (craft: number, glassMix: number) => void;
}

function createJsFallbackExports(buf: ArrayBuffer): YasvaraWasmExports {
  const springMem = new Float32Array(buf, SPRING_BANK_OFFSET, MAX_WASM_SPRINGS * SPRING_STRIDE_FLOATS);
  const scrollMem = new Float32Array(buf, SCROLL_STATE_OFFSET, 16);
  const hitMem = new Float32Array(buf, HIT_TABLE_OFFSET, MAX_WASM_HIT_RECTS * 4);
  const memory = { buffer: buf } as unknown as WebAssembly.Memory;

  return {
    memory,
    step_spring(slot: number, rawDt: number, reduced: number): number {
      const o = (slot % MAX_WASM_SPRINGS) * SPRING_STRIDE_FLOATS;
      const val = springMem[o];
      const vel = springMem[o + 1];
      const tgt = springMem[o + 2];
      if (reduced !== 0) {
        const moved = Math.abs(val - tgt) > 0.0008 ? 1 : 0;
        springMem[o] = tgt;
        springMem[o + 1] = 0;
        return moved;
      }
      const dt = Math.max(0.001, Math.min(0.05, rawDt));
      const stiffness = springMem[o + 3];
      const damping = springMem[o + 4];
      const mass = Math.max(0.05, springMem[o + 5]);
      const force = (tgt - val) * stiffness - vel * damping;
      const nextVel = vel + (force / mass) * dt;
      const nextVal = val + nextVel * dt;
      if (Math.abs(tgt - nextVal) < 0.0008 && Math.abs(nextVel) < 0.002) {
        springMem[o] = tgt;
        springMem[o + 1] = 0;
        return 0;
      }
      springMem[o] = nextVal;
      springMem[o + 1] = nextVel;
      return 1;
    },
    step_scroll(rawDt: number, stiffness: number, reduced: number): number {
      const curY = scrollMem[0];
      const tgtY = scrollMem[1];
      const overs = scrollMem[3];
      if (reduced !== 0) {
        const moved = Math.abs(curY - tgtY) > 0.12 || Math.abs(overs) > 0.12 ? 1 : 0;
        scrollMem[0] = tgtY;
        scrollMem[2] = 0;
        scrollMem[3] = 0;
        return moved;
      }
      const dt = Math.max(0.001, Math.min(0.05, rawDt));
      const k = 1 - 1 / (1 + dt * stiffness);
      const nextY = curY + (tgtY - curY) * k;
      const nextOvers = overs * (1 - k);
      const vel = (nextY - curY) / dt;
      if (Math.abs(tgtY - nextY) < 0.12 && Math.abs(nextOvers) < 0.12) {
        scrollMem[0] = tgtY;
        scrollMem[2] = 0;
        scrollMem[3] = 0;
        return 0;
      }
      scrollMem[0] = nextY;
      scrollMem[2] = vel;
      scrollMem[3] = nextOvers;
      return 1;
    },
    hit_test(px: number, py: number, count: number): number {
      const n = Math.min(count, MAX_WASM_HIT_RECTS);
      for (let i = 0; i < n; i++) {
        const o = i * 4;
        const x = hitMem[o];
        const y = hitMem[o + 1];
        const w = hitMem[o + 2];
        const h = hitMem[o + 3];
        if (px >= x && px <= x + w && py >= y && py <= y + h) {
          return i;
        }
      }
      return -1;
    },
    saring_hash32(a: number, b: number, seed: number): number {
      let h = (a ^ (b * 0x9e3779b1) ^ seed) | 0;
      h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
      h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
      return (h ^ (h >>> 16)) >>> 0;
    },
  };
}

export class YasvaraWasmKernel {
  public readonly binaryBytes: Uint8Array;
  public readonly byteLength: number;
  public readonly simdEnabled: boolean;
  public readonly memory: WebAssembly.Memory;
  public readonly springMem: Float32Array;
  public readonly scrollMem: Float32Array;
  public readonly scrollMemF64: Float64Array;
  public readonly cursorMemF64: Float64Array;
  public readonly kacaParallaxMemF64: Float64Array;
  public readonly kacaLightMemF64: Float64Array;
  public readonly kacaUniformMemF32: Float32Array;
  public readonly hitMem: Float32Array;
  public readonly simdSpringMem: Float32Array;
  public readonly simdHitMem: Float32Array;
  public readonly simdOklabMem: Float32Array;
  public readonly sdfBuffer: Float32Array;

  private readonly exports: YasvaraWasmExports;
  private nextSpringSlot = 0;

  constructor() {
    let exportsObj: YasvaraWasmExports | null = null;
    let simd = false;
    let bytes: Uint8Array = new Uint8Array(0);

    try {
      if (typeof WebAssembly !== 'undefined' && typeof WebAssembly.Module === 'function') {
        const simdCandidate = assembleYasvaraWasm(true);
        const hasSimd = WebAssembly.validate(simdCandidate as BufferSource);
        simd = hasSimd;
        bytes = hasSimd ? simdCandidate : assembleYasvaraWasm(false);
        const mod = new WebAssembly.Module(bytes as BufferSource);
        const inst = new WebAssembly.Instance(mod);
        exportsObj = inst.exports as unknown as YasvaraWasmExports;
      }
    } catch {
      // Brave Shields JIT-less / strict WebAssembly environments fall back cleanly to JS
      exportsObj = null;
      simd = false;
      bytes = new Uint8Array(0);
    }

    if (!exportsObj) {
      const fallbackBuf = new ArrayBuffer(WASM_MEMORY_PAGES * 65536);
      exportsObj = createJsFallbackExports(fallbackBuf);
    }

    this.simdEnabled = simd;
    this.binaryBytes = bytes;
    this.byteLength = bytes.byteLength;
    this.exports = exportsObj;
    this.memory = this.exports.memory;

    const buf = this.memory.buffer;
    this.springMem = new Float32Array(buf, SPRING_BANK_OFFSET, MAX_WASM_SPRINGS * SPRING_STRIDE_FLOATS);
    this.scrollMem = new Float32Array(buf, SCROLL_STATE_OFFSET, 16);
    this.scrollMemF64 = new Float64Array(buf, SCROLL_F64_OFFSET, 6);
    this.cursorMemF64 = new Float64Array(buf, CURSOR_F64_OFFSET, 14);
    this.kacaParallaxMemF64 = new Float64Array(buf, KACA_PARALLAX_F64_OFFSET, 12);
    this.kacaLightMemF64 = new Float64Array(buf, KACA_LIGHT_F64_OFFSET, 4);
    this.kacaUniformMemF32 = new Float32Array(buf, KACA_UNIFORM_F32_OFFSET, 8);
    this.hitMem = new Float32Array(buf, HIT_TABLE_OFFSET, MAX_WASM_HIT_RECTS * 4);
    this.simdSpringMem = new Float32Array(buf, SIMD_SPRING_OFFSET, SIMD_SPRING_MAX_GROUPS * SIMD_SPRING_GROUP_FLOATS);
    this.simdHitMem = new Float32Array(buf, SIMD_HIT_OFFSET, SIMD_HIT_MAX_GROUPS * SIMD_HIT_GROUP_FLOATS);
    this.simdOklabMem = new Float32Array(buf, SIMD_OKLAB_OFFSET, 24);
    this.sdfBuffer = new Float32Array(buf, SDF_BUFFER_OFFSET, SDF_MAX_INSTANCES * SDF_FLOATS_PER_INSTANCE);
  }

  public allocSpringSlot(initial: number, stiffness: number, damping: number, mass: number): number {
    const slot = this.nextSpringSlot % MAX_WASM_SPRINGS;
    this.nextSpringSlot++;
    const o = slot * SPRING_STRIDE_FLOATS;
    this.springMem[o + 0] = initial;
    this.springMem[o + 1] = 0;
    this.springMem[o + 2] = initial;
    this.springMem[o + 3] = stiffness;
    this.springMem[o + 4] = damping;
    this.springMem[o + 5] = mass;
    return slot;
  }

  public stepSpring(slot: number, dt: number, reducedMotion: boolean): boolean {
    return this.exports.step_spring(slot, dt, reducedMotion ? 1 : 0) !== 0;
  }

  public stepSpringsSimd4(groupCount: number, dt: number): boolean {
    if (this.exports.step_springs_simd4) {
      return this.exports.step_springs_simd4(Math.min(groupCount, SIMD_SPRING_MAX_GROUPS), dt) !== 0;
    }
    return false;
  }

  public stepScroll(dt: number, stiffness: number, reducedMotion: boolean): boolean {
    return this.exports.step_scroll(dt, stiffness, reducedMotion ? 1 : 0) !== 0;
  }

  /**
   * 64-bit dual-lane SIMD128 (`f64x2`) scroll + rubber-band integrator for zero-jitter 120Hz/240Hz scrolling.
   */
  public stepScrollF64x2(dt: number, stiffness: number, reducedMotion: boolean): boolean {
    if (reducedMotion) {
      const moved =
        Math.abs(this.scrollMemF64[0] - this.scrollMemF64[2]) > 0.12 ||
        Math.abs(this.scrollMemF64[1]) > 0.12;
      this.scrollMemF64[0] = this.scrollMemF64[2];
      this.scrollMemF64[1] = 0;
      this.scrollMemF64[4] = 0;
      return moved;
    }
    if (this.exports.step_scroll_f64x2) {
      const clampedDt = Math.max(0.001, Math.min(0.05, dt));
      return this.exports.step_scroll_f64x2(clampedDt, stiffness) !== 0;
    }
    const sm = this.scrollMem;
    sm[0] = this.scrollMemF64[0];
    sm[1] = this.scrollMemF64[2];
    sm[2] = this.scrollMemF64[4];
    sm[3] = this.scrollMemF64[1];
    const active = this.exports.step_scroll(dt, stiffness, 0) !== 0;
    this.scrollMemF64[0] = sm[0];
    this.scrollMemF64[1] = sm[3];
    this.scrollMemF64[4] = active ? sm[2] : 0;
    return active;
  }

  /**
   * Unconditionally stable 128-bit SIMD (`f64x2`) Optical Crystal Cursor spring + morph integrator.
   */
  public stepCursorF64x2(dt: number, stiffness: number, damping: number, reducedMotion: boolean): boolean {
    const cm = this.cursorMemF64;
    if (reducedMotion) {
      const moved =
        Math.abs(cm[0] - cm[4]) > 0.08 ||
        Math.abs(cm[1] - cm[5]) > 0.08 ||
        Math.abs(cm[6] - cm[8]) > 0.004 ||
        Math.abs(cm[7] - cm[9]) > 0.004;
      cm[0] = cm[4]; cm[1] = cm[5];
      cm[2] = 0; cm[3] = 0;
      cm[6] = cm[8]; cm[7] = cm[9];
      cm[10] = cm[12]; cm[11] = cm[13];
      return moved;
    }
    const clampedDt = Math.max(0.001, Math.min(0.05, dt));
    if (this.exports.step_cursor_f64x2) {
      return this.exports.step_cursor_f64x2(clampedDt, stiffness, damping) !== 0;
    }
    const invDenom = 1 / (1 + damping * clampedDt + stiffness * clampedDt * clampedDt);
    let active = false;
    for (let i = 0; i < 2; i++) {
      const nextVel = (cm[2 + i] + (cm[4 + i] - cm[i]) * (stiffness * clampedDt)) * invDenom;
      const nextPos = cm[i] + nextVel * clampedDt;
      if (Math.abs(cm[4 + i] - nextPos) > 0.08 || Math.abs(nextVel) > 0.5) {
        cm[i] = nextPos;
        cm[2 + i] = nextVel;
        active = true;
      } else {
        cm[i] = cm[4 + i];
        cm[2 + i] = 0;
      }
    }
    const k1 = 1 - 1 / (1 + clampedDt * 18.0);
    for (let i = 0; i < 2; i++) {
      const next = cm[6 + i] + (cm[8 + i] - cm[6 + i]) * k1;
      if (Math.abs(cm[8 + i] - next) > 0.004) {
        cm[6 + i] = next;
        active = true;
      } else {
        cm[6 + i] = cm[8 + i];
      }
    }
    const k2 = 1 - 1 / (1 + clampedDt * 22.0);
    for (let i = 0; i < 2; i++) {
      const next = cm[10 + i] + (cm[12 + i] - cm[10 + i]) * k2;
      if (Math.abs(cm[12 + i] - next) > 0.004) {
        cm[10 + i] = next;
        active = true;
      } else {
        cm[10 + i] = cm[12 + i];
      }
    }
    return active;
  }

  /**
   * 128-bit SIMD (`f64x2`) Kaca optical parallax + specular pointer smoother (3 vectorized pairs).
   */
  public stepKacaParallaxF64x2(dt: number, reducedMotion: boolean): boolean {
    const pm = this.kacaParallaxMemF64;
    if (reducedMotion) {
      const moved =
        Math.abs(pm[0]) > 0.001 ||
        Math.abs(pm[1]) > 0.001 ||
        Math.abs(pm[8]) > 0.002;
      pm[0] = 0; pm[1] = 0;
      pm[4] = pm[6]; pm[5] = pm[7];
      pm[8] = 0;
      return moved;
    }
    const clampedDt = Math.max(0.001, Math.min(0.05, dt));
    if (this.exports.step_kaca_parallax_f64x2) {
      return this.exports.step_kaca_parallax_f64x2(clampedDt) !== 0;
    }
    let active = false;
    const pairs: Array<[number, number, number, number]> = [
      [0, 2, 10.5, 0.0008],
      [4, 6, 20.0, 0.25],
      [8, 10, 14.0, 0.002],
    ];
    for (const [cIdx, tIdx, rate, eps] of pairs) {
      const k = 1 - 1 / (1 + clampedDt * rate);
      for (let lane = 0; lane < 2; lane++) {
        const next = pm[cIdx + lane] + (pm[tIdx + lane] - pm[cIdx + lane]) * k;
        if (Math.abs(pm[tIdx + lane] - next) > eps) {
          pm[cIdx + lane] = next;
          active = true;
        } else {
          pm[cIdx + lane] = pm[tIdx + lane];
        }
      }
    }
    return active;
  }

  /**
   * 128-bit SIMD (`f64x2`) normalized Kaca dual-lobe specular light vector solver.
   */
  public computeKacaLightF64x2(parX: number, parY: number): void {
    if (this.exports.compute_kaca_light_f64x2) {
      this.exports.compute_kaca_light_f64x2(parX, parY);
      return;
    }
    const lx = 0.8660254 + parX * 0.42;
    const ly = 0.5 + parY * 0.42;
    const inv = 1 / Math.sqrt(lx * lx + ly * ly + 1e-6);
    this.kacaLightMemF64[0] = lx * inv;
    this.kacaLightMemF64[1] = ly * inv;
    this.kacaLightMemF64[2] = inv;
  }

  /**
   * 128-bit SIMD (`f32x4` + `i8x16.shuffle` + 7x `v128` memcpy) in-place GPU SDF frustum culler & compactor.
   * Returns exact visible instance count written compactly to the start of `sdfBuffer`.
   */
  public cullAndPackSdfSimd128(count: number, vpW: number, vpH: number, margin = 36): number {
    if (count <= 0) return 0;
    const clampedCount = Math.min(count, SDF_MAX_INSTANCES);
    if (this.exports.cull_and_pack_sdf_simd128) {
      return this.exports.cull_and_pack_sdf_simd128(clampedCount, vpW, vpH, margin);
    }
    const d = this.sdfBuffer;
    let out = 0;
    for (let i = 0; i < clampedCount; i++) {
      const src = i * SDF_FLOATS_PER_INSTANCE;
      const x = d[src];
      const y = d[src + 1];
      const w = d[src + 2];
      const h = d[src + 3];
      if (x + w >= -margin && y + h >= -margin && x <= vpW + margin && y <= vpH + margin) {
        if (out !== i) {
          d.copyWithin(out * SDF_FLOATS_PER_INSTANCE, src, src + SDF_FLOATS_PER_INSTANCE);
        }
        out++;
      }
    }
    return out;
  }

  /**
   * 128-bit SIMD (`f32x4`) sculptural glass formation curve solver -> `kacaUniformMemF32[0..5]`.
   */
  public solveKacaCraftSimd128(craft: number, glassMix: number): void {
    if (this.exports.solve_kaca_craft_simd128) {
      this.exports.solve_kaca_craft_simd128(craft, glassMix);
      return;
    }
    const c = Math.max(0, Math.min(1, craft));
    const cInv = 1 - c;
    const unfold = 1 - cInv * cInv * cInv;
    const ss = (e0: number, e1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };
    const u = this.kacaUniformMemF32;
    u[0] = unfold;
    u[1] = 0.14 + 0.86 * ss(0.0, 0.82, unfold);
    u[2] = 0.28 + 0.72 * ss(0.08, 0.95, unfold);
    u[3] = (1 - unfold) * 0.65;
    u[4] = (1 - unfold) * 0.52;
    u[5] = glassMix;
  }

  public hitTest(px: number, py: number, count: number): number {
    return this.exports.hit_test(px, py, Math.min(count, MAX_WASM_HIT_RECTS));
  }

  /**
   * 4-wide SIMD128 AABB hit-tester (falls back to scalar WAT if SIMD unavailable).
   */
  public hitTestSimd4(px: number, py: number, count: number): number {
    if (count <= 0) return -1;
    if (!this.exports.hit_test_simd4) {
      return this.hitTest(px, py, count);
    }
    const groups = Math.min(Math.ceil(count / 4), SIMD_HIT_MAX_GROUPS);
    return this.exports.hit_test_simd4(px, py, groups);
  }

  /**
   * Converts 4 Material You Oklab colors -> Linear RGB in 1 vectorized v128 pass.
   */
  public oklabToLinearSimd4(): void {
    this.exports.oklab_to_linear_simd4?.();
  }

  public saringHash32(a: number, b: number, seed: number): number {
    return this.exports.saring_hash32(a | 0, b | 0, seed | 0);
  }
}

let sharedKernel: YasvaraWasmKernel | null = null;

export function getYasvaraWasmKernel(): YasvaraWasmKernel {
  if (!sharedKernel) {
    sharedKernel = new YasvaraWasmKernel();
  }
  return sharedKernel;
}
