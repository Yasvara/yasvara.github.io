/**
 * Yasvara OS — Zero-Dependency Hand-Written WAT -> Raw WebAssembly Binary Kernel
 *
 * Encodes src/engine/yasvaraKernel.wat 1:1 into a verified ~600-byte .wasm binary
 * with a shared 6-page (384 KiB) linear WebAssembly.Memory backing:
 *   - 0x00000: 512 harmonic springs (32 B each) stepped natively in WAT
 *   - 0x04000: Inertial scroll & rubber-band physics state stepped natively in WAT
 *   - 0x05000: 1024 spatial AABB hit-test rects scanned natively in WAT
 *   - 0x10000: Zero-copy WebGL2 SDF instance buffer (2048 x 28 f32) uploaded via gl.bufferSubData
 */

export const WASM_MEMORY_PAGES = 6;
export const SPRING_BANK_OFFSET = 0x00000;
export const MAX_WASM_SPRINGS = 512;
export const SPRING_STRIDE_FLOATS = 8; // 32 bytes per spring

export const SCROLL_STATE_OFFSET = 0x04000;
export const HIT_TABLE_OFFSET = 0x05000;
export const MAX_WASM_HIT_RECTS = 1024;

export const SDF_BUFFER_OFFSET = 0x10000;
export const SDF_MAX_INSTANCES = 2048;
export const SDF_FLOATS_PER_INSTANCE = 28;

// ---- Minimal Binary WebAssembly Encoder Primitives ----
const VAL_I32 = 0x7f;
const VAL_F32 = 0x7d;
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
const OP_I32_CONST = 0x41;
const OP_F32_CONST = 0x43;
const OP_I32_LT_S = 0x48;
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
const OP_I32_TRUNC_F32_S = 0xa8;
const OP_F32_CONVERT_I32_S = 0xb2;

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

function emitExpNeg(localX: number, localOut: number): number[] {
  // exp(-x) ~= 1 / (1 + x + 0.5*x^2 + (1/6)*x^3)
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
 */
export function assembleYasvaraWasm(): Uint8Array {
  // ---- Section 1: Types ----
  // Type 0: (i32, f32, i32) -> (i32)  [step_spring]
  // Type 1: (f32, f32, i32) -> (i32)  [step_scroll, hit_test]
  // Type 2: (i32, i32, i32) -> (i32)  [saring_hash32]
  const typeSection = section(1, [
    3,
    0x60, 3, VAL_I32, VAL_F32, VAL_I32, 1, VAL_I32,
    0x60, 3, VAL_F32, VAL_F32, VAL_I32, 1, VAL_I32,
    0x60, 3, VAL_I32, VAL_I32, VAL_I32, 1, VAL_I32,
  ]);

  // ---- Section 3: Functions ----
  const funcSection = section(3, [4, 0, 1, 1, 2]);

  // ---- Section 5: Memory (6 pages min, 6 pages max = 384 KiB) ----
  const memSection = section(5, [1, 0x01, ...uleb(WASM_MEMORY_PAGES), ...uleb(WASM_MEMORY_PAGES)]);

  // ---- Section 7: Exports ----
  const exportSection = section(7, [
    5,
    ...strBytes('memory'), 0x02, 0,
    ...strBytes('step_spring'), 0x00, 0,
    ...strBytes('step_scroll'), 0x00, 1,
    ...strBytes('hit_test'), 0x00, 2,
    ...strBytes('saring_hash32'), 0x00, 3,
  ]);

  // ---- Function 0: step_spring(slot=0, rawDt=1, reduced=2) -> i32 ----
  // Locals: 3=addr(i32), 4=steps(i32), 5=i(i32), 6=moved(i32),
  //         7=val(f32), 8=vel(f32), 9=tgt(f32), 10=k(f32), 11=d(f32), 12=m(f32), 13=dt(f32)
  const fnStepSpring = encodeFuncBody(
    [
      [4, VAL_I32],
      [7, VAL_F32],
    ],
    [
      // addr = slot << 5
      OP_LOCAL_GET, 0, ...i32Const(5), OP_I32_SHL, OP_LOCAL_SET, 3,
      OP_LOCAL_GET, 3, ...f32Load(0), OP_LOCAL_SET, 7,
      OP_LOCAL_GET, 3, ...f32Load(4), OP_LOCAL_SET, 8,
      OP_LOCAL_GET, 3, ...f32Load(8), OP_LOCAL_SET, 9,

      // if (reduced)
      OP_LOCAL_GET, 2, OP_IF, BLOCK_VOID,
        OP_LOCAL_GET, 7, OP_LOCAL_GET, 9, OP_F32_SUB, OP_F32_ABS, ...f32Const(0.00001), OP_F32_GT,
        OP_LOCAL_GET, 8, OP_F32_ABS, ...f32Const(0.00001), OP_F32_GT,
        OP_I32_OR, OP_LOCAL_SET, 6,
        OP_LOCAL_GET, 3, OP_LOCAL_GET, 9, ...f32Store(0),
        OP_LOCAL_GET, 3, ...f32Const(0.0), ...f32Store(4),
        OP_LOCAL_GET, 6, OP_RETURN,
      OP_END,

      // if (rawDt <= 0) return 0
      OP_LOCAL_GET, 1, ...f32Const(0.0), OP_F32_LE, OP_IF, BLOCK_VOID,
        ...i32Const(0), OP_RETURN,
      OP_END,
      // if (rawDt > 0.05) rawDt = 0.05
      OP_LOCAL_GET, 1, ...f32Const(0.05), OP_F32_GT, OP_IF, BLOCK_VOID,
        ...f32Const(0.05), OP_LOCAL_SET, 1,
      OP_END,

      OP_LOCAL_GET, 3, ...f32Load(12), OP_LOCAL_SET, 10,
      OP_LOCAL_GET, 3, ...f32Load(16), OP_LOCAL_SET, 11,
      OP_LOCAL_GET, 3, ...f32Load(20), OP_LOCAL_SET, 12,

      // steps = rawDt > 0.012 ? ceil(rawDt / 0.008) : 1
      OP_LOCAL_GET, 1, ...f32Const(0.012), OP_F32_GT, OP_IF, BLOCK_VOID,
        OP_LOCAL_GET, 1, ...f32Const(0.008), OP_F32_DIV, OP_F32_CEIL, OP_I32_TRUNC_F32_S, OP_LOCAL_SET, 4,
      OP_ELSE,
        ...i32Const(1), OP_LOCAL_SET, 4,
      OP_END,

      // dt = rawDt / f32(steps)
      OP_LOCAL_GET, 1, OP_LOCAL_GET, 4, OP_F32_CONVERT_I32_S, OP_F32_DIV, OP_LOCAL_SET, 13,

      // loop sub-steps
      OP_LOOP, BLOCK_VOID,
        // vel += ((-k * (val - tgt) - d * vel) / m) * dt
        OP_LOCAL_GET, 8,
        OP_LOCAL_GET, 10, OP_F32_NEG, OP_LOCAL_GET, 7, OP_LOCAL_GET, 9, OP_F32_SUB, OP_F32_MUL,
        OP_LOCAL_GET, 11, OP_LOCAL_GET, 8, OP_F32_MUL,
        OP_F32_SUB,
        OP_LOCAL_GET, 12, OP_F32_DIV,
        OP_LOCAL_GET, 13, OP_F32_MUL,
        OP_F32_ADD, OP_LOCAL_SET, 8,

        // val += vel * dt
        OP_LOCAL_GET, 7, OP_LOCAL_GET, 8, OP_LOCAL_GET, 13, OP_F32_MUL, OP_F32_ADD, OP_LOCAL_SET, 7,

        // i++; if (i < steps) br 0
        OP_LOCAL_GET, 5, ...i32Const(1), OP_I32_ADD, OP_LOCAL_SET, 5,
        OP_LOCAL_GET, 5, OP_LOCAL_GET, 4, OP_I32_LT_S, OP_BR_IF, 0,
      OP_END,

      // settled check: |val - tgt| < 0.0008 && |vel| < 0.002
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

  // ---- Function 1: step_scroll(rawDt=0, stiffness=1, reduced=2) -> i32 ----
  // Locals: 3=active(i32), 4=y, 5=tgt, 6=vel, 7=over, 8=dt, 9=x, 10=expNeg, 11=diff, 12=prev (all f32)
  const fnStepScroll = encodeFuncBody(
    [
      [1, VAL_I32],
      [9, VAL_F32],
    ],
    [
      ...i32Const(SCROLL_STATE_OFFSET), ...f32Load(0), OP_LOCAL_SET, 4,
      ...i32Const(SCROLL_STATE_OFFSET), ...f32Load(4), OP_LOCAL_SET, 5,
      ...i32Const(SCROLL_STATE_OFFSET), ...f32Load(12), OP_LOCAL_SET, 7,

      // if (reduced)
      OP_LOCAL_GET, 2, OP_IF, BLOCK_VOID,
        OP_LOCAL_GET, 4, OP_LOCAL_GET, 5, OP_F32_SUB, OP_F32_ABS, ...f32Const(0.5), OP_F32_GT,
        OP_LOCAL_GET, 7, OP_F32_ABS, ...f32Const(0.5), OP_F32_GT,
        OP_I32_OR, OP_LOCAL_SET, 3,
        ...i32Const(SCROLL_STATE_OFFSET), OP_LOCAL_GET, 5, ...f32Store(0),
        ...i32Const(SCROLL_STATE_OFFSET), ...f32Const(0.0), ...f32Store(8),
        ...i32Const(SCROLL_STATE_OFFSET), ...f32Const(0.0), ...f32Store(12),
        OP_LOCAL_GET, 3, OP_RETURN,
      OP_END,

      // dt = clamp(rawDt, 0.001, 0.05)
      OP_LOCAL_GET, 0, OP_LOCAL_SET, 8,
      OP_LOCAL_GET, 8, ...f32Const(0.001), OP_F32_LT, OP_IF, BLOCK_VOID,
        ...f32Const(0.001), OP_LOCAL_SET, 8,
      OP_END,
      OP_LOCAL_GET, 8, ...f32Const(0.05), OP_F32_GT, OP_IF, BLOCK_VOID,
        ...f32Const(0.05), OP_LOCAL_SET, 8,
      OP_END,

      // x = stiffness * dt; expNeg = exp(-x)
      OP_LOCAL_GET, 1, OP_LOCAL_GET, 8, OP_F32_MUL, OP_LOCAL_SET, 9,
      ...emitExpNeg(9, 10),

      // diff = tgt - y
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

      // Overshoot decay exp(-14 * dt)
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

  // ---- Function 2: hit_test(px=0, py=1, count=2) -> i32 ----
  // Locals: 3=i(i32), 4=addr(i32), 5=rx(f32), 6=ry(f32)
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

  // ---- Function 3: saring_hash32(a=0, b=1, seed=2) -> i32 ----
  // Local: 3=h(i32)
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

  const codeSection = section(10, [4, ...fnStepSpring, ...fnStepScroll, ...fnHitTest, ...fnSaringHash]);

  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, // \0asm
    0x01, 0x00, 0x00, 0x00, // version 1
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
}

export class YasvaraWasmKernel {
  public readonly binaryBytes: Uint8Array;
  public readonly byteLength: number;
  public readonly memory: WebAssembly.Memory;
  public readonly springMem: Float32Array;
  public readonly scrollMem: Float32Array;
  public readonly hitMem: Float32Array;
  public readonly sdfBuffer: Float32Array;

  private readonly exports: YasvaraWasmExports;
  private nextSpringSlot = 0;

  constructor() {
    this.binaryBytes = assembleYasvaraWasm();
    this.byteLength = this.binaryBytes.byteLength;
    const mod = new WebAssembly.Module(this.binaryBytes as BufferSource);
    const inst = new WebAssembly.Instance(mod);
    this.exports = inst.exports as unknown as YasvaraWasmExports;
    this.memory = this.exports.memory;

    const buf = this.memory.buffer;
    this.springMem = new Float32Array(buf, SPRING_BANK_OFFSET, MAX_WASM_SPRINGS * SPRING_STRIDE_FLOATS);
    this.scrollMem = new Float32Array(buf, SCROLL_STATE_OFFSET, 16);
    this.hitMem = new Float32Array(buf, HIT_TABLE_OFFSET, MAX_WASM_HIT_RECTS * 4);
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

  public stepScroll(dt: number, stiffness: number, reducedMotion: boolean): boolean {
    return this.exports.step_scroll(dt, stiffness, reducedMotion ? 1 : 0) !== 0;
  }

  public hitTest(px: number, py: number, count: number): number {
    return this.exports.hit_test(px, py, Math.min(count, MAX_WASM_HIT_RECTS));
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
