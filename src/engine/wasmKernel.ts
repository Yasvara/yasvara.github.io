/**
 * Yasvara OS — Zero-Dependency Hand-Written WAT + SIMD 128-bit Raw WebAssembly Kernel
 *
 * Encodes src/engine/yasvaraKernel.wat 1:1 into a verified ~1.4 KiB .wasm binary
 * with real W3C 128-bit SIMD (v128 / f32x4) instructions and automatic scalar fallback.
 *
 * Shared 6-page (384 KiB) linear WebAssembly.Memory map:
 *   - 0x00000: 512 scalar harmonic springs (32 B each)
 *   - 0x04000: Inertial scroll & rubber-band physics state
 *   - 0x05000: 1024 scalar AABB hit-test rects
 *   - 0x09000: SIMD 4-wide Spring SoA bank (64 groups x 4 springs = 256 vector springs)
 *   - 0x0C000: SIMD 4-wide AABB Hit-Test SoA bank (128 groups x 4 rects = 512 rects)
 *   - 0x0E000: SIMD 4-wide Oklab -> Linear RGB batch scratch (4 Material You colors/pass)
 *   - 0x10000: Zero-copy WebGL2 SDF instance buffer (2048 x 28 f32 -> gl.bufferSubData)
 */

export const WASM_MEMORY_PAGES = 6;
export const SPRING_BANK_OFFSET = 0x00000;
export const MAX_WASM_SPRINGS = 512;
export const SPRING_STRIDE_FLOATS = 8;

export const SCROLL_STATE_OFFSET = 0x04000;
export const SCROLL_F64_OFFSET = 0x04100; // 6 x f64: [curY, overshoot, tgtY, 0, velY, dt]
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

// ---- Minimal Binary WebAssembly + SIMD 128-bit Encoder Primitives ----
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
const OP_F64_ADD = 0xa0;
const OP_F64_SUB = 0xa1;
const OP_F64_MUL = 0xa2;
const OP_F64_DIV = 0xa3;
const OP_I32_TRUNC_F32_S = 0xa8;
const OP_F32_CONVERT_I32_S = 0xb2;
const OP_F64_PROMOTE_F32 = 0xbb;

// W3C WebAssembly SIMD 128-bit & 64x2 prefix (0xfd) + sub-opcodes
const OP_SIMD = 0xfd;
const SIMD_V128_LOAD = 0x00;
const SIMD_V128_STORE = 0x0b;
const SIMD_F32X4_SPLAT = 0x13;
const SIMD_F64X2_SPLAT = 0x14;
const SIMD_F64X2_EXTRACT_LANE = 0x21;
const SIMD_F32X4_LT = 0x43;
const SIMD_F32X4_LE = 0x45;
const SIMD_F32X4_GE = 0x46;
const SIMD_F64X2_GT = 0x4a;
const SIMD_V128_AND = 0x4e;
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
 * Assembles the exact binary representation of src/engine/yasvaraKernel.wat.
 * When includeSimd = true, appends 128-bit v128 SIMD kernels (step_springs_simd4,
 * hit_test_simd4, oklab_to_linear_simd4).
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
  // Locals: 2=g(i32), 3=addr(i32), 4=steps(i32), 5=i(i32), 6=anyActive(i32),
  //         7=dt(f32),
  //         8=vDt, 9=val, 10=vel, 11=tgt, 12=k, 13=d, 14=m (all v128)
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
            // vel += ((-k * (val - tgt) - d * vel) / m) * vDt
            OP_LOCAL_GET, 10,
            OP_LOCAL_GET, 12, ...simd(SIMD_F32X4_NEG), OP_LOCAL_GET, 9, OP_LOCAL_GET, 11, ...simd(SIMD_F32X4_SUB), ...simd(SIMD_F32X4_MUL),
            OP_LOCAL_GET, 13, OP_LOCAL_GET, 10, ...simd(SIMD_F32X4_MUL),
            ...simd(SIMD_F32X4_SUB),
            OP_LOCAL_GET, 14, ...simd(SIMD_F32X4_DIV),
            OP_LOCAL_GET, 8, ...simd(SIMD_F32X4_MUL),
            ...simd(SIMD_F32X4_ADD), OP_LOCAL_SET, 10,

            // val += vel * vDt
            OP_LOCAL_GET, 9, OP_LOCAL_GET, 10, OP_LOCAL_GET, 8, ...simd(SIMD_F32X4_MUL), ...simd(SIMD_F32X4_ADD), OP_LOCAL_SET, 9,

            OP_LOCAL_GET, 5, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 5,
            OP_LOCAL_GET, 5, OP_LOCAL_GET, 4, OP_I32_LT_S, OP_BR_IF, 0,
          OP_END,

          // settled if all 4 lanes satisfy |val - tgt| < 0.0008 && |vel| < 0.002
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
  // Locals: 3=g(i32), 4=addr(i32), 5=mask(i32), 6=vPx(v128), 7=vPy(v128)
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
  // Locals: 0=L, 1=a, 2=b, 3=l, 4=m, 5=s (v128), 6=base (i32)
  const fnOklabSimd4 = encodeFuncBody(
    [[6, VAL_V128], [1, VAL_I32]],
    [
      ...i32Const(SIMD_OKLAB_OFFSET), OP_LOCAL_SET, 6,
      OP_LOCAL_GET, 6, ...v128Load(0), OP_LOCAL_SET, 0,
      OP_LOCAL_GET, 6, ...v128Load(16), OP_LOCAL_SET, 1,
      OP_LOCAL_GET, 6, ...v128Load(32), OP_LOCAL_SET, 2,

      // l = (L + 0.39633778*a + 0.21580376*b)^3
      OP_LOCAL_GET, 0,
      ...f32x4SplatConst(0.39633778), OP_LOCAL_GET, 1, ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(0.21580376), OP_LOCAL_GET, 2, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_ADD), ...simd(SIMD_F32X4_ADD), OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 3, OP_LOCAL_GET, 3, OP_LOCAL_GET, 3, ...simd(SIMD_F32X4_MUL), ...simd(SIMD_F32X4_MUL), OP_LOCAL_SET, 3,

      // m = (L - 0.10556135*a - 0.06385417*b)^3
      OP_LOCAL_GET, 0,
      ...f32x4SplatConst(0.10556135), OP_LOCAL_GET, 1, ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(0.06385417), OP_LOCAL_GET, 2, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_ADD), ...simd(SIMD_F32X4_SUB), OP_LOCAL_SET, 4,
      OP_LOCAL_GET, 4, OP_LOCAL_GET, 4, OP_LOCAL_GET, 4, ...simd(SIMD_F32X4_MUL), ...simd(SIMD_F32X4_MUL), OP_LOCAL_SET, 4,

      // s = (L - 0.08948418*a - 1.2914855*b)^3
      OP_LOCAL_GET, 0,
      ...f32x4SplatConst(0.08948418), OP_LOCAL_GET, 1, ...simd(SIMD_F32X4_MUL),
      ...f32x4SplatConst(1.2914855), OP_LOCAL_GET, 2, ...simd(SIMD_F32X4_MUL),
      ...simd(SIMD_F32X4_ADD), ...simd(SIMD_F32X4_SUB), OP_LOCAL_SET, 5,
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 5, OP_LOCAL_GET, 5, ...simd(SIMD_F32X4_MUL), ...simd(SIMD_F32X4_MUL), OP_LOCAL_SET, 5,

      // R, G, B stores via local base pointer (saves 18 bytes!)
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

  // ---- SIMD 64x2 Function 7: step_scroll_f64x2(dt: f64, stiffness: f64) -> i32 ----
  // Dual-lane 64-bit IEEE-754 floating-point scroll + overshoot integrator (zero 120Hz/240Hz jitter).
  // Params: 0=dt (f64), 1=stiffness (f64)
  // Locals: 2=cur (v128), 3=tgt (v128), 4=delta (v128), 5=next (v128), 6=mask (v128), 7=base (i32), 8=active (i32)
  const f64FromF32 = (v: number) => [...f32Const(v), OP_F64_PROMOTE_F32];
  const fnStepScrollF64x2 = encodeFuncBody(
    [[5, VAL_V128], [2, VAL_I32]],
    [
      ...i32Const(SCROLL_F64_OFFSET), OP_LOCAL_SET, 7,
      OP_LOCAL_GET, 7, ...v128Load(0), OP_LOCAL_SET, 2,
      OP_LOCAL_GET, 7, ...v128Load(16), OP_LOCAL_SET, 3,

      // k = 1.0 - 1.0 / (1.0 + dt * stiffness) (implicit Euler decay, unconditionally stable)
      OP_LOCAL_GET, 3, OP_LOCAL_GET, 2, ...simd(SIMD_F64X2_SUB),
      ...f64FromF32(1.0),
      ...f64FromF32(1.0),
      ...f64FromF32(1.0), OP_LOCAL_GET, 0, OP_LOCAL_GET, 1, OP_F64_MUL, OP_F64_ADD,
      OP_F64_DIV,
      OP_F64_SUB,
      ...simd(SIMD_F64X2_SPLAT),
      ...simd(SIMD_F64X2_MUL),
      OP_LOCAL_SET, 4,

      // next = cur + delta
      OP_LOCAL_GET, 2, OP_LOCAL_GET, 4, ...simd(SIMD_F64X2_ADD), OP_LOCAL_SET, 5,

      // mask = |tgt - next| > 0.12
      OP_LOCAL_GET, 3, OP_LOCAL_GET, 5, ...simd(SIMD_F64X2_SUB), ...simd(SIMD_F64X2_ABS),
      ...f64FromF32(0.12), ...simd(SIMD_F64X2_SPLAT),
      ...simd(SIMD_F64X2_GT),
      OP_LOCAL_SET, 6,

      // Store bitselect(next, tgt, mask) -> exact settle snap in 1 SIMD op
      OP_LOCAL_GET, 7,
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 3, OP_LOCAL_GET, 6, ...simd(SIMD_V128_BITSELECT),
      ...v128Store(0),

      // active = i64x2.bitmask(mask) != 0
      OP_LOCAL_GET, 6, ...simd(SIMD_I64X2_BITMASK), ...i32Const(0), OP_I32_NE, OP_LOCAL_SET, 8,

      // Store velocity (0.0 when settled, deltaY / dt when active)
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

  // Types:
  // 0: (i32, f32, i32) -> (i32)  [step_spring]
  // 1: (f32, f32, i32) -> (i32)  [step_scroll, hit_test, hit_test_simd4]
  // 2: (i32, i32, i32) -> (i32)  [saring_hash32]
  // 3: (i32, f32) -> (i32)       [step_springs_simd4]
  // 4: () -> ()                  [oklab_to_linear_simd4]
  // 5: (f64, f64) -> (i32)       [step_scroll_f64x2]
  const typeSection = section(1, [
    6,
    0x60, 3, VAL_I32, VAL_F32, VAL_I32, 1, VAL_I32,
    0x60, 3, VAL_F32, VAL_F32, VAL_I32, 1, VAL_I32,
    0x60, 3, VAL_I32, VAL_I32, VAL_I32, 1, VAL_I32,
    0x60, 2, VAL_I32, VAL_F32, 1, VAL_I32,
    0x60, 0, 0,
    0x60, 2, VAL_F64, VAL_F64, 1, VAL_I32,
  ]);
  const funcSection = section(3, [8, 0, 1, 1, 2, 3, 1, 4, 5]);
  const memSection = section(5, [1, 0x01, ...uleb(WASM_MEMORY_PAGES), ...uleb(WASM_MEMORY_PAGES)]);
  const exportSection = section(7, [
    9,
    ...strBytes('memory'), 0x02, 0,
    ...strBytes('step_spring'), 0x00, 0,
    ...strBytes('step_scroll'), 0x00, 1,
    ...strBytes('hit_test'), 0x00, 2,
    ...strBytes('saring_hash32'), 0x00, 3,
    ...strBytes('step_springs_simd4'), 0x00, 4,
    ...strBytes('hit_test_simd4'), 0x00, 5,
    ...strBytes('oklab_to_linear_simd4'), 0x00, 6,
    ...strBytes('step_scroll_f64x2'), 0x00, 7,
  ]);
  const codeSection = section(10, [
    8,
    ...fnStepSpring,
    ...fnStepScroll,
    ...fnHitTest,
    ...fnSaringHash,
    ...fnStepSpringsSimd4,
    ...fnHitTestSimd4,
    ...fnOklabSimd4,
    ...fnStepScrollF64x2,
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
}

export class YasvaraWasmKernel {
  public readonly binaryBytes: Uint8Array;
  public readonly byteLength: number;
  public readonly simdEnabled: boolean;
  public readonly memory: WebAssembly.Memory;
  public readonly springMem: Float32Array;
  public readonly scrollMem: Float32Array;
  public readonly scrollMemF64: Float64Array;
  public readonly hitMem: Float32Array;
  public readonly simdSpringMem: Float32Array;
  public readonly simdHitMem: Float32Array;
  public readonly simdOklabMem: Float32Array;
  public readonly sdfBuffer: Float32Array;

  private readonly exports: YasvaraWasmExports;
  private nextSpringSlot = 0;

  constructor() {
    const simdCandidate = assembleYasvaraWasm(true);
    const hasSimd = WebAssembly.validate(simdCandidate as BufferSource);
    this.simdEnabled = hasSimd;
    this.binaryBytes = hasSimd ? simdCandidate : assembleYasvaraWasm(false);
    this.byteLength = this.binaryBytes.byteLength;

    const mod = new WebAssembly.Module(this.binaryBytes as BufferSource);
    const inst = new WebAssembly.Instance(mod);
    this.exports = inst.exports as unknown as YasvaraWasmExports;
    this.memory = this.exports.memory;

    const buf = this.memory.buffer;
    this.springMem = new Float32Array(buf, SPRING_BANK_OFFSET, MAX_WASM_SPRINGS * SPRING_STRIDE_FLOATS);
    this.scrollMem = new Float32Array(buf, SCROLL_STATE_OFFSET, 16);
    this.scrollMemF64 = new Float64Array(buf, SCROLL_F64_OFFSET, 6);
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
   * 64-bit dual-lane SIMD (`f64x2`) scroll + rubber-band integrator for zero-jitter 120Hz/240Hz scrolling.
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

  public hitTest(px: number, py: number, count: number): number {
    return this.exports.hit_test(px, py, Math.min(count, MAX_WASM_HIT_RECTS));
  }

  /**
   * 4-wide SIMD AABB hit-tester (falls back to scalar WAT if SIMD unavailable).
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
