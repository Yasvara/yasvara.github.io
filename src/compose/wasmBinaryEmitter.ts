/**
 * Native W3C WebAssembly Binary + SIMD128 & SIMD64x2 Kernel Emitter
 * -----------------------------------------------------------------
 * Emits validated `.wasm` bytecode modules containing:
 *   1. Native Compose animation integrator (`step_anims`: spring + cubic-bezier tween + infinite ping-pong)
 *   2. Native scalar & 4-wide SIMD128 (`f32x4`) reverse-Z hit tester (`hit_test`, `hit_test_simd4`)
 *   3. Native 4-wide SIMD128 (`f32x4` + `i32.popcnt`) VNode frustum culler (`cull_vnodes_simd4`)
 *   4. Native 64-bit dual-lane SIMD64x2 (`f64x2`) Compose scroll fling & gesture spring-back (`step_scroll_f64x2`)
 *   5. Any compiled pure Kotlin AST functions emitted by `kotlinWasmCompiler.ts`
 *
 * Shared 3-page (192 KiB) linear WebAssembly.Memory map:
 *   - 0x00000 (0 B):      512 animation slots x 16 f32 (32 KiB)
 *   - 0x08000 (32768 B):  2048 scalar hit rects x 4 f32 (32 KiB)
 *   - 0x10000 (65536 B):  512 SIMD128 hit rect groups x 16 f32 (32 KiB, 2048 rects)
 *   - 0x18000 (98304 B):  512 SIMD128 VNode cull groups x 8 f32 (16 KiB, 2048 nodes)
 *   - 0x1C000 (114688 B): 512 SIMD128 packed 4-bit visibility masks x u32 (2 KiB)
 *   - 0x1E000 (122880 B): 8 x f64 SIMD64x2 scroll/gesture state (64 B)
 */

export const WASM_MEMORY_PAGES = 3;
export const WASM_MAX_MEMORY_PAGES = 6;

export const WASM_ANIM_BASE_BYTES = 0;
export const WASM_ANIM_MAX_SLOTS = 512;
export const WASM_ANIM_STRIDE_FLOATS = 16;

export const WASM_HIT_BASE_BYTES = 32768;
export const WASM_HIT_MAX_RECTS = 2048;

export const WASM_SIMD_HIT_BASE_BYTES = 65536;
export const WASM_SIMD_HIT_MAX_GROUPS = 512;
export const WASM_SIMD_HIT_GROUP_FLOATS = 16; // x0[4], y0[4], x1[4], y1[4]

export const WASM_CULL_BASE_BYTES = 98304;
export const WASM_CULL_MAX_GROUPS = 512;
export const WASM_CULL_GROUP_FLOATS = 8; // yMin[4], yMax[4]
export const WASM_CULL_MASK_BASE_BYTES = 114688;

export const WASM_SCROLL_F64_BASE_BYTES = 122880; // 8 x f64

export const ANIM_MODE_SPRING = 0;
export const ANIM_MODE_TWEEN = 1;
export const ANIM_MODE_INFINITE_REVERSE = 2;

// Standard WebAssembly value types & opcodes
export const VAL_I32 = 0x7f;
export const VAL_F32 = 0x7d;
export const VAL_F64 = 0x7c;
export const VAL_V128 = 0x7b;
export const BLOCK_VOID = 0x40;

export const OP_BLOCK = 0x02;
export const OP_LOOP = 0x03;
export const OP_IF = 0x04;
export const OP_ELSE = 0x05;
export const OP_END = 0x0b;
export const OP_BR = 0x0c;
export const OP_BR_IF = 0x0d;
export const OP_RETURN = 0x0f;
export const OP_DROP = 0x1a;
export const OP_SELECT = 0x1b;
export const OP_LOCAL_GET = 0x20;
export const OP_LOCAL_SET = 0x21;
export const OP_LOCAL_TEE = 0x22;
export const OP_F32_LOAD = 0x2a;
export const OP_I32_STORE = 0x36;
export const OP_F32_STORE = 0x38;
export const OP_I32_CONST = 0x41;
export const OP_F32_CONST = 0x43;
export const OP_F64_CONST = 0x44;
export const OP_I32_EQZ = 0x45;
export const OP_I32_EQ = 0x46;
export const OP_I32_NE = 0x47;
export const OP_I32_LT_S = 0x48;
export const OP_I32_GE_S = 0x4e;
export const OP_F32_EQ = 0x5b;
export const OP_F32_NE = 0x5c;
export const OP_F32_LT = 0x5d;
export const OP_F32_GT = 0x5e;
export const OP_F32_LE = 0x5f;
export const OP_F32_GE = 0x60;
export const OP_I32_POPCNT = 0x69;
export const OP_I32_ADD = 0x6a;
export const OP_I32_SUB = 0x6b;
export const OP_I32_MUL = 0x6c;
export const OP_I32_AND = 0x71;
export const OP_I32_OR = 0x72;
export const OP_I32_SHL = 0x74;
export const OP_F32_ABS = 0x8b;
export const OP_F32_NEG = 0x8c;
export const OP_F32_SQRT = 0x91;
export const OP_F32_ADD = 0x92;
export const OP_F32_SUB = 0x93;
export const OP_F32_MUL = 0x94;
export const OP_F32_DIV = 0x95;
export const OP_F32_MIN = 0x96;
export const OP_F32_MAX = 0x97;
export const OP_I32_TRUNC_F32_S = 0xa8;
export const OP_F32_CONVERT_I32_S = 0xb2;
export const OP_F64_PROMOTE_F32 = 0xbb;

// W3C SIMD128 & SIMD64x2 prefix + sub-opcodes
const OP_SIMD = 0xfd;
const SIMD_V128_LOAD = 0x00;
const SIMD_V128_STORE = 0x0b;
const SIMD_F32X4_SPLAT = 0x13;
const SIMD_F64X2_SPLAT = 0x14;
const SIMD_F32X4_LE = 0x45;
const SIMD_F32X4_GE = 0x46;
const SIMD_F64X2_GT = 0x4a;
const SIMD_V128_AND = 0x4e;
const SIMD_V128_BITSELECT = 0x52;
const SIMD_I32X4_BITMASK = 0xa4;
const SIMD_I64X2_BITMASK = 0xc4;
const SIMD_F64X2_ABS = 0xec;
const SIMD_F64X2_ADD = 0xf0;
const SIMD_F64X2_MUL = 0xf2;

export function uleb128(v: number): number[] {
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

export function sleb128(v: number): number[] {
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

export function f32Bytes(v: number): number[] {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, v, true);
  return Array.from(new Uint8Array(buf));
}

export function f64Bytes(v: number): number[] {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setFloat64(0, v, true);
  return Array.from(new Uint8Array(buf));
}

export function i32Const(v: number): number[] {
  return [OP_I32_CONST, ...sleb128(v)];
}

export function f32Const(v: number): number[] {
  return [OP_F32_CONST, ...f32Bytes(v)];
}

export function f64Const(v: number): number[] {
  return [OP_F64_CONST, ...f64Bytes(v)];
}

export function f32Load(offset = 0): number[] {
  return [OP_F32_LOAD, 0x02, ...uleb128(offset)];
}

export function f32Store(offset = 0): number[] {
  return [OP_F32_STORE, 0x02, ...uleb128(offset)];
}

function i32Store(offset = 0): number[] {
  return [OP_I32_STORE, 0x02, ...uleb128(offset)];
}

function simd(sub: number): number[] {
  return [OP_SIMD, ...uleb128(sub)];
}

function v128Load(offset = 0): number[] {
  return [OP_SIMD, ...uleb128(SIMD_V128_LOAD), 0x04, ...uleb128(offset)];
}

function v128Store(offset = 0): number[] {
  return [OP_SIMD, ...uleb128(SIMD_V128_STORE), 0x04, ...uleb128(offset)];
}

export function encodeStr(s: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(s));
  return [...uleb128(bytes.length), ...bytes];
}

export function encodeSection(id: number, payload: number[]): number[] {
  return [id, ...uleb128(payload.length), ...payload];
}

export function encodeFuncBody(locals: Array<[number, number]>, code: number[]): number[] {
  const body: number[] = [...uleb128(locals.length)];
  for (const [count, valType] of locals) {
    body.push(...uleb128(count), valType);
  }
  body.push(...code, OP_END);
  return [...uleb128(body.length), ...body];
}

/**
 * Built-in Function 0: `step_anims(count: i32, dt: f32) -> i32`
 * Integrates up to 512 native Compose animations in linear memory:
 *   - mode 0 (Spring): semi-implicit Euler harmonic spring with automatic settle snap
 *   - mode 1 (Tween): FastOutSlowIn cubic-bezier ease
 *   - mode 2 (InfiniteReverse): smooth cosine ping-pong oscillation
 *
 * Slot layout (16 x f32 = 64 bytes):
 *   [0] value, [1] velocity, [2] target, [3] start,
 *   [4] stiffness, [5] damping, [6] duration, [7] elapsed,
 *   [8] mode (0/1/2), [9] active (0/1)
 */
export function buildStepAnimsFunc(): number[] {
  // Params: 0=count(i32), 1=dt(f32)
  // Locals: 2=i(i32), 3=base(i32), 4=activeCount(i32), 5=mode(i32),
  //         6=val(f32), 7=vel(f32), 8=tgt(f32), 9=k(f32), 10=d(f32), 11=t(f32), 12=u(f32)
  return encodeFuncBody(
    [[4, VAL_I32], [7, VAL_F32]],
    [
      // Clamp dt to [0.001, 0.05]
      OP_LOCAL_GET, 1, ...f32Const(0.001), OP_F32_MAX, ...f32Const(0.05), OP_F32_MIN, OP_LOCAL_SET, 1,
      ...i32Const(0), OP_LOCAL_SET, 2,
      ...i32Const(0), OP_LOCAL_SET, 4,

      OP_BLOCK, BLOCK_VOID,
        OP_LOOP, BLOCK_VOID,
          OP_LOCAL_GET, 2, OP_LOCAL_GET, 0, OP_I32_GE_S, OP_BR_IF, 1,

          // base = i * 64
          OP_LOCAL_GET, 2, ...i32Const(6), OP_I32_SHL, OP_LOCAL_SET, 3,

          // if (mem[base + 36] == 0.0) continue
          OP_LOCAL_GET, 3, ...f32Load(36), ...f32Const(0), OP_F32_NE, OP_IF, BLOCK_VOID,
            OP_LOCAL_GET, 3, ...f32Load(32), OP_I32_TRUNC_F32_S, OP_LOCAL_SET, 5,

            // --- MODE 0: SPRING ---
            OP_LOCAL_GET, 5, OP_I32_EQZ, OP_IF, BLOCK_VOID,
              OP_LOCAL_GET, 3, ...f32Load(0), OP_LOCAL_SET, 6,  // val
              OP_LOCAL_GET, 3, ...f32Load(4), OP_LOCAL_SET, 7,  // vel
              OP_LOCAL_GET, 3, ...f32Load(8), OP_LOCAL_SET, 8,  // tgt
              OP_LOCAL_GET, 3, ...f32Load(16), OP_LOCAL_SET, 9, // stiffness
              OP_LOCAL_GET, 3, ...f32Load(20), OP_LOCAL_SET, 10,// damping

              // Substep x2 for high stiffness stability at 60/120Hz
              OP_LOCAL_GET, 1, ...f32Const(0.5), OP_F32_MUL, OP_LOCAL_SET, 11,
              // step 1
              OP_LOCAL_GET, 7,
              OP_LOCAL_GET, 8, OP_LOCAL_GET, 6, OP_F32_SUB, OP_LOCAL_GET, 9, OP_F32_MUL,
              OP_LOCAL_GET, 7, OP_LOCAL_GET, 10, OP_F32_MUL, OP_F32_SUB,
              OP_LOCAL_GET, 11, OP_F32_MUL, OP_F32_ADD, OP_LOCAL_SET, 7,
              OP_LOCAL_GET, 6, OP_LOCAL_GET, 7, OP_LOCAL_GET, 11, OP_F32_MUL, OP_F32_ADD, OP_LOCAL_SET, 6,
              // step 2
              OP_LOCAL_GET, 7,
              OP_LOCAL_GET, 8, OP_LOCAL_GET, 6, OP_F32_SUB, OP_LOCAL_GET, 9, OP_F32_MUL,
              OP_LOCAL_GET, 7, OP_LOCAL_GET, 10, OP_F32_MUL, OP_F32_SUB,
              OP_LOCAL_GET, 11, OP_F32_MUL, OP_F32_ADD, OP_LOCAL_SET, 7,
              OP_LOCAL_GET, 6, OP_LOCAL_GET, 7, OP_LOCAL_GET, 11, OP_F32_MUL, OP_F32_ADD, OP_LOCAL_SET, 6,

              // Settle check: |tgt - val| < 0.002 && |vel| < 0.01
              OP_LOCAL_GET, 8, OP_LOCAL_GET, 6, OP_F32_SUB, OP_F32_ABS, ...f32Const(0.002), OP_F32_LT,
              OP_LOCAL_GET, 7, OP_F32_ABS, ...f32Const(0.01), OP_F32_LT,
              OP_I32_AND, OP_IF, BLOCK_VOID,
                OP_LOCAL_GET, 3, OP_LOCAL_GET, 8, ...f32Store(0),
                OP_LOCAL_GET, 3, ...f32Const(0), ...f32Store(4),
                OP_LOCAL_GET, 3, ...f32Const(0), ...f32Store(36),
              OP_ELSE,
                OP_LOCAL_GET, 3, OP_LOCAL_GET, 6, ...f32Store(0),
                OP_LOCAL_GET, 3, OP_LOCAL_GET, 7, ...f32Store(4),
                OP_LOCAL_GET, 4, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 4,
              OP_END,
            OP_ELSE,
              // --- MODE 1: TWEEN ---
              OP_LOCAL_GET, 5, ...i32Const(1), OP_I32_EQ, OP_IF, BLOCK_VOID,
                OP_LOCAL_GET, 3, ...f32Load(28), OP_LOCAL_GET, 1, OP_F32_ADD, OP_LOCAL_TEE, 6, // elapsed
                OP_LOCAL_GET, 3, ...f32Load(24), ...f32Const(0.001), OP_F32_MAX, OP_LOCAL_TEE, 7, // dur
                OP_F32_DIV, ...f32Const(1), OP_F32_MIN, OP_LOCAL_SET, 11, // t in [0,1]

                // Store elapsed
                OP_LOCAL_GET, 3, OP_LOCAL_GET, 6, ...f32Store(28),

                // Smoothstep / FastOutSlowIn ease: t*t*(3 - 2*t)
                OP_LOCAL_GET, 11, OP_LOCAL_GET, 11, OP_F32_MUL,
                ...f32Const(3), ...f32Const(2), OP_LOCAL_GET, 11, OP_F32_MUL, OP_F32_SUB,
                OP_F32_MUL, OP_LOCAL_SET, 12,

                // val = start + (target - start) * ease
                OP_LOCAL_GET, 3,
                OP_LOCAL_GET, 3, ...f32Load(12),
                OP_LOCAL_GET, 3, ...f32Load(8), OP_LOCAL_GET, 3, ...f32Load(12), OP_F32_SUB,
                OP_LOCAL_GET, 12, OP_F32_MUL, OP_F32_ADD,
                ...f32Store(0),

                OP_LOCAL_GET, 11, ...f32Const(1), OP_F32_GE, OP_IF, BLOCK_VOID,
                  OP_LOCAL_GET, 3, OP_LOCAL_GET, 3, ...f32Load(8), ...f32Store(0),
                  OP_LOCAL_GET, 3, ...f32Const(0), ...f32Store(36),
                OP_ELSE,
                  OP_LOCAL_GET, 4, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 4,
                OP_END,
              OP_ELSE,
                // --- MODE 2: INFINITE REVERSE PING-PONG ---
                OP_LOCAL_GET, 3, ...f32Load(28), OP_LOCAL_GET, 1, OP_F32_ADD, OP_LOCAL_SET, 6, // elapsed
                OP_LOCAL_GET, 3, ...f32Load(24), ...f32Const(0.05), OP_F32_MAX, OP_LOCAL_SET, 7, // dur (half-cycle)
                // Wrap elapsed into [0, 2*dur]
                OP_LOCAL_GET, 6, OP_LOCAL_GET, 7, ...f32Const(2), OP_F32_MUL, OP_F32_GE, OP_IF, BLOCK_VOID,
                  OP_LOCAL_GET, 6, OP_LOCAL_GET, 7, ...f32Const(2), OP_F32_MUL, OP_F32_SUB, OP_LOCAL_SET, 6,
                OP_END,
                OP_LOCAL_GET, 3, OP_LOCAL_GET, 6, ...f32Store(28),

                // Triangle wave u in [0, 1]
                OP_LOCAL_GET, 6, OP_LOCAL_GET, 7, OP_F32_DIV, OP_LOCAL_SET, 11,
                OP_LOCAL_GET, 11, ...f32Const(1), OP_F32_GT, OP_IF, BLOCK_VOID,
                  ...f32Const(2), OP_LOCAL_GET, 11, OP_F32_SUB, OP_LOCAL_SET, 11,
                OP_END,
                // Smoothstep ping-pong ease
                OP_LOCAL_GET, 11, OP_LOCAL_GET, 11, OP_F32_MUL,
                ...f32Const(3), ...f32Const(2), OP_LOCAL_GET, 11, OP_F32_MUL, OP_F32_SUB,
                OP_F32_MUL, OP_LOCAL_SET, 12,

                OP_LOCAL_GET, 3,
                OP_LOCAL_GET, 3, ...f32Load(12),
                OP_LOCAL_GET, 3, ...f32Load(8), OP_LOCAL_GET, 3, ...f32Load(12), OP_F32_SUB,
                OP_LOCAL_GET, 12, OP_F32_MUL, OP_F32_ADD,
                ...f32Store(0),
                OP_LOCAL_GET, 4, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 4,
              OP_END,
            OP_END,
          OP_END,

          OP_LOCAL_GET, 2, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 2,
          OP_BR, 0,
        OP_END,
      OP_END,

      OP_LOCAL_GET, 4,
    ],
  );
}

/**
 * Built-in Function 1: `hit_test(px: f32, py: f32, count: i32) -> i32`
 * Reverse-Z scalar hit test over linear memory at WASM_HIT_BASE_BYTES.
 */
export function buildHitTestFunc(): number[] {
  // Params: 0=px(f32), 1=py(f32), 2=count(i32)
  // Locals: 3=i(i32), 4=base(i32)
  return encodeFuncBody(
    [[2, VAL_I32]],
    [
      OP_LOCAL_GET, 2, ...i32Const(1), OP_I32_SUB, OP_LOCAL_SET, 3,
      OP_BLOCK, BLOCK_VOID,
        OP_LOOP, BLOCK_VOID,
          OP_LOCAL_GET, 3, ...i32Const(0), OP_I32_LT_S, OP_BR_IF, 1,
          ...i32Const(WASM_HIT_BASE_BYTES), OP_LOCAL_GET, 3, ...i32Const(4), OP_I32_SHL, OP_I32_ADD, OP_LOCAL_SET, 4,

          OP_LOCAL_GET, 0, OP_LOCAL_GET, 4, ...f32Load(0), OP_F32_GE,
          OP_LOCAL_GET, 0, OP_LOCAL_GET, 4, ...f32Load(8), OP_F32_LE,
          OP_I32_AND,
          OP_LOCAL_GET, 1, OP_LOCAL_GET, 4, ...f32Load(4), OP_F32_GE,
          OP_I32_AND,
          OP_LOCAL_GET, 1, OP_LOCAL_GET, 4, ...f32Load(12), OP_F32_LE,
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
}

/**
 * Built-in SIMD128 Function: `hit_test_simd4(px: f32, py: f32, groups: i32) -> i32`
 * Scans 4 Compose hit rects per v128 vector instruction in reverse-Z top-most order.
 */
export function buildHitTestSimd4Func(): number[] {
  // Params: 0=px(f32), 1=py(f32), 2=groups(i32)
  // Locals: 3=g(i32), 4=base(i32), 5=mask(i32), 6=vpx(v128), 7=vpy(v128)
  return encodeFuncBody(
    [[3, VAL_I32], [2, VAL_V128]],
    [
      OP_LOCAL_GET, 0, ...simd(SIMD_F32X4_SPLAT), OP_LOCAL_SET, 6,
      OP_LOCAL_GET, 1, ...simd(SIMD_F32X4_SPLAT), OP_LOCAL_SET, 7,
      OP_LOCAL_GET, 2, ...i32Const(1), OP_I32_SUB, OP_LOCAL_SET, 3,

      OP_BLOCK, BLOCK_VOID,
        OP_LOOP, BLOCK_VOID,
          OP_LOCAL_GET, 3, ...i32Const(0), OP_I32_LT_S, OP_BR_IF, 1,
          ...i32Const(WASM_SIMD_HIT_BASE_BYTES), OP_LOCAL_GET, 3, ...i32Const(6), OP_I32_SHL, OP_I32_ADD, OP_LOCAL_SET, 4,

          // mask = bitmask((px >= x0) & (px <= x1) & (py >= y0) & (py <= y1))
          OP_LOCAL_GET, 6, OP_LOCAL_GET, 4, ...v128Load(0), ...simd(SIMD_F32X4_GE),
          OP_LOCAL_GET, 6, OP_LOCAL_GET, 4, ...v128Load(32), ...simd(SIMD_F32X4_LE),
          ...simd(SIMD_V128_AND),
          OP_LOCAL_GET, 7, OP_LOCAL_GET, 4, ...v128Load(16), ...simd(SIMD_F32X4_GE),
          ...simd(SIMD_V128_AND),
          OP_LOCAL_GET, 7, OP_LOCAL_GET, 4, ...v128Load(48), ...simd(SIMD_F32X4_LE),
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
}

/**
 * Built-in SIMD128 Function: `cull_vnodes_simd4(groups: i32, viewTop: f32, viewBot: f32) -> i32`
 * Frustum-culls 4 Compose VNodes per v128 vector instruction (`yMax >= viewTop && yMin <= viewBot`),
 * writes packed 4-bit visibility masks into WASM_CULL_MASK_BASE_BYTES, and returns total visible count via `i32.popcnt`.
 */
export function buildCullVNodesSimd4Func(): number[] {
  // Params: 0=groups(i32), 1=viewTop(f32), 2=viewBot(f32)
  // Locals: 3=g(i32), 4=base(i32), 5=mask(i32), 6=visCount(i32), 7=vTop(v128), 8=vBot(v128)
  return encodeFuncBody(
    [[4, VAL_I32], [2, VAL_V128]],
    [
      OP_LOCAL_GET, 1, ...simd(SIMD_F32X4_SPLAT), OP_LOCAL_SET, 7,
      OP_LOCAL_GET, 2, ...simd(SIMD_F32X4_SPLAT), OP_LOCAL_SET, 8,
      ...i32Const(0), OP_LOCAL_SET, 3,
      ...i32Const(0), OP_LOCAL_SET, 6,

      OP_BLOCK, BLOCK_VOID,
        OP_LOOP, BLOCK_VOID,
          OP_LOCAL_GET, 3, OP_LOCAL_GET, 0, OP_I32_GE_S, OP_BR_IF, 1,
          // base = WASM_CULL_BASE_BYTES + g * 32
          ...i32Const(WASM_CULL_BASE_BYTES), OP_LOCAL_GET, 3, ...i32Const(5), OP_I32_SHL, OP_I32_ADD, OP_LOCAL_SET, 4,

          // visible = (yMax >= viewTop) & (yMin <= viewBot)
          OP_LOCAL_GET, 4, ...v128Load(16), OP_LOCAL_GET, 7, ...simd(SIMD_F32X4_GE),
          OP_LOCAL_GET, 4, ...v128Load(0), OP_LOCAL_GET, 8, ...simd(SIMD_F32X4_LE),
          ...simd(SIMD_V128_AND),
          ...simd(SIMD_I32X4_BITMASK),
          OP_LOCAL_SET, 5,

          // Store 4-bit visibility mask at WASM_CULL_MASK_BASE_BYTES + g * 4
          ...i32Const(WASM_CULL_MASK_BASE_BYTES), OP_LOCAL_GET, 3, ...i32Const(2), OP_I32_SHL, OP_I32_ADD,
          OP_LOCAL_GET, 5,
          ...i32Store(0),

          // visCount += popcnt(mask)
          OP_LOCAL_GET, 6, OP_LOCAL_GET, 5, OP_I32_POPCNT, OP_I32_ADD, OP_LOCAL_SET, 6,

          OP_LOCAL_GET, 3, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 3,
          OP_BR, 0,
        OP_END,
      OP_END,

      OP_LOCAL_GET, 6,
    ],
  );
}

/**
 * Built-in SIMD64x2 Function: `step_scroll_f64x2(dt: f64, flingDecay: f64, springDecay: f64) -> i32`
 * Integrates Compose inertial scroll fling `[scrollY, sheetScrollY]` + velocities `[scrollVel, sheetScrollVel]`
 * and gesture spring-backs `[pullOffset, sheetDrag]` + `[pagerDrag, 0]` in parallel 64-bit IEEE-754 SIMD!
 */
export function buildStepScrollF64x2Func(): number[] {
  // Params: 0=dt(f64), 1=flingDecay(f64), 2=springDecay(f64)
  // Locals: 3=base(i32), 4=vZero(v128), 5=vVel(v128), 6=vMaskVel(v128),
  //         7=vDragA(v128), 8=vMaskA(v128), 9=vDragB(v128), 10=vMaskB(v128)
  return encodeFuncBody(
    [[1, VAL_I32], [7, VAL_V128]],
    [
      ...i32Const(WASM_SCROLL_F64_BASE_BYTES), OP_LOCAL_SET, 3,
      ...f64Const(0.0), ...simd(SIMD_F64X2_SPLAT), OP_LOCAL_SET, 4,

      // 1. Load vel = [scrollVel, sheetScrollVel]
      OP_LOCAL_GET, 3, ...v128Load(16), OP_LOCAL_SET, 5,

      // 2. Advance pos = pos + vel * dt and store at +0
      OP_LOCAL_GET, 3,
      OP_LOCAL_GET, 3, ...v128Load(0),
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 0, ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_MUL),
      ...simd(SIMD_F64X2_ADD),
      ...v128Store(0),

      // 3. Decay vel = vel * flingDecay; zero lanes where |vel| <= 4.0
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 1, ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_MUL), OP_LOCAL_SET, 5,
      OP_LOCAL_GET, 5, ...simd(SIMD_F64X2_ABS), ...f64Const(4.0), ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_GT), OP_LOCAL_SET, 6,
      OP_LOCAL_GET, 3,
      OP_LOCAL_GET, 5, OP_LOCAL_GET, 4, OP_LOCAL_GET, 6, ...simd(SIMD_V128_BITSELECT),
      ...v128Store(16),

      // 4. Decay dragA = [pullOffset, sheetDrag] * springDecay; zero where |d| <= 0.25
      OP_LOCAL_GET, 3, ...v128Load(32), OP_LOCAL_GET, 2, ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_MUL), OP_LOCAL_SET, 7,
      OP_LOCAL_GET, 7, ...simd(SIMD_F64X2_ABS), ...f64Const(0.25), ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_GT), OP_LOCAL_SET, 8,
      OP_LOCAL_GET, 3,
      OP_LOCAL_GET, 7, OP_LOCAL_GET, 4, OP_LOCAL_GET, 8, ...simd(SIMD_V128_BITSELECT),
      ...v128Store(32),

      // 5. Decay dragB = [pagerDrag, 0] * springDecay; zero where |d| <= 0.25
      OP_LOCAL_GET, 3, ...v128Load(48), OP_LOCAL_GET, 2, ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_MUL), OP_LOCAL_SET, 9,
      OP_LOCAL_GET, 9, ...simd(SIMD_F64X2_ABS), ...f64Const(0.25), ...simd(SIMD_F64X2_SPLAT), ...simd(SIMD_F64X2_GT), OP_LOCAL_SET, 10,
      OP_LOCAL_GET, 3,
      OP_LOCAL_GET, 9, OP_LOCAL_GET, 4, OP_LOCAL_GET, 10, ...simd(SIMD_V128_BITSELECT),
      ...v128Store(48),

      // Return 1 if any velocity or gesture spring-back lane is still active
      OP_LOCAL_GET, 6, ...simd(SIMD_I64X2_BITMASK),
      OP_LOCAL_GET, 8, ...simd(SIMD_I64X2_BITMASK),
      OP_I32_OR,
      OP_LOCAL_GET, 10, ...simd(SIMD_I64X2_BITMASK),
      OP_I32_OR,
      ...i32Const(0), OP_I32_NE,
    ],
  );
}
