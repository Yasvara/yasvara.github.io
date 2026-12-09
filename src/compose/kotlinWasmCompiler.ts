/**
 * Universal Kotlin AST -> Native WebAssembly (.wasm) Compiler & SIMD64x2 Runtime
 * ------------------------------------------------------------------------------
 * Compiles ANY `UniversalComposeAppIR` into a validated, executable `.wasm` binary
 * containing:
 *   - Compiled pure numeric Kotlin functions from the app's AST (`kfn_*`)
 *   - Native WASM animation integrator (`step_anims`)
 *   - Native WASM SIMD128 4-wide hit tester (`hit_test_simd4`) & scalar fallback
 *   - Native WASM SIMD128 4-wide VNode frustum culler (`cull_vnodes_simd4`)
 *   - Native WASM SIMD64x2 64-bit scroll fling & gesture physics (`step_scroll_f64x2`)
 */

import type { KExpr, KFunDef, KStmt, UniversalComposeAppIR } from './composeIR';
import {
  ANIM_MODE_INFINITE_REVERSE,
  ANIM_MODE_SPRING,
  ANIM_MODE_TWEEN,
  BLOCK_VOID,
  buildCullVNodesSimd4Func,
  buildHitTestFunc,
  buildHitTestSimd4Func,
  buildStepAnimsFunc,
  buildStepScrollF64x2Func,
  encodeFuncBody,
  encodeSection,
  encodeStr,
  f32Const,
  OP_DROP,
  OP_ELSE,
  OP_END,
  OP_F32_ABS,
  OP_F32_ADD,
  OP_F32_CONVERT_I32_S,
  OP_F32_DIV,
  OP_F32_EQ,
  OP_F32_GE,
  OP_F32_GT,
  OP_F32_LE,
  OP_F32_LT,
  OP_F32_MAX,
  OP_F32_MIN,
  OP_F32_MUL,
  OP_F32_NE,
  OP_F32_NEG,
  OP_F32_SQRT,
  OP_F32_SUB,
  OP_IF,
  OP_LOCAL_GET,
  OP_LOCAL_SET,
  OP_RETURN,
  OP_SELECT,
  uleb128,
  VAL_F32,
  VAL_F64,
  VAL_I32,
  WASM_ANIM_BASE_BYTES,
  WASM_ANIM_MAX_SLOTS,
  WASM_ANIM_STRIDE_FLOATS,
  WASM_CULL_BASE_BYTES,
  WASM_CULL_GROUP_FLOATS,
  WASM_CULL_MASK_BASE_BYTES,
  WASM_CULL_MAX_GROUPS,
  WASM_HIT_BASE_BYTES,
  WASM_HIT_MAX_RECTS,
  WASM_MAX_MEMORY_PAGES,
  WASM_MEMORY_PAGES,
  WASM_SCROLL_F64_BASE_BYTES,
  WASM_SIMD_HIT_BASE_BYTES,
  WASM_SIMD_HIT_GROUP_FLOATS,
  WASM_SIMD_HIT_MAX_GROUPS,
} from './wasmBinaryEmitter';

export { ANIM_MODE_INFINITE_REVERSE, ANIM_MODE_SPRING, ANIM_MODE_TWEEN };

export interface CompiledKotlinWasmInfo {
  readonly appId: string;
  readonly byteLength: number;
  readonly validated: boolean;
  readonly simdEnabled: boolean;
  readonly compiledKotlinFunctions: readonly string[];
  readonly totalExportedFunctions: number;
}

export interface ComposeScrollPhysicsState {
  scrollY: number;
  sheetScrollY: number;
  scrollVel: number;
  sheetScrollVel: number;
  pullOffset: number;
  sheetDrag: number;
  pagerDrag: number;
}

// ---------------------------------------------------------------------------
// 1. Pure Kotlin AST -> WebAssembly f32 Bytecode Compiler
// ---------------------------------------------------------------------------

interface CompiledKotlinFn {
  readonly name: string;
  readonly paramCount: number;
  readonly bodyBytes: number[];
}

function compileKotlinNumericFn(fn: KFunDef): CompiledKotlinFn | null {
  if (fn.composable || fn.receiver || fn.body.length === 0 || fn.params.length > 6) return null;

  const locals = new Map<string, number>();
  for (let i = 0; i < fn.params.length; i++) {
    locals.set(fn.params[i].name, i);
  }
  let extraLocals = 0;
  const code: number[] = [];

  const getOrAllocLocal = (name: string): number => {
    const existing = locals.get(name);
    if (existing !== undefined) return existing;
    const idx = fn.params.length + extraLocals++;
    locals.set(name, idx);
    return idx;
  };

  const emitExpr = (e: KExpr): boolean => {
    switch (e.k) {
      case 'lit': {
        if (typeof e.v === 'number') {
          code.push(...f32Const(e.v));
          return true;
        }
        if (typeof e.v === 'boolean') {
          code.push(...f32Const(e.v ? 1 : 0));
          return true;
        }
        return false;
      }
      case 'ident': {
        const idx = locals.get(e.name);
        if (idx === undefined) return false;
        code.push(OP_LOCAL_GET, ...uleb128(idx));
        return true;
      }
      case 'unary': {
        if (!emitExpr(e.arg)) return false;
        if (e.op === '-') {
          code.push(OP_F32_NEG);
          return true;
        }
        if (e.op === '+') return true;
        if (e.op === '!') {
          code.push(...f32Const(0), OP_F32_EQ, OP_F32_CONVERT_I32_S);
          return true;
        }
        return false;
      }
      case 'bin': {
        if (!emitExpr(e.l) || !emitExpr(e.r)) return false;
        switch (e.op) {
          case '+': code.push(OP_F32_ADD); return true;
          case '-': code.push(OP_F32_SUB); return true;
          case '*': code.push(OP_F32_MUL); return true;
          case '/': code.push(OP_F32_DIV); return true;
          case '<': code.push(OP_F32_LT, OP_F32_CONVERT_I32_S); return true;
          case '<=': code.push(OP_F32_LE, OP_F32_CONVERT_I32_S); return true;
          case '>': code.push(OP_F32_GT, OP_F32_CONVERT_I32_S); return true;
          case '>=': code.push(OP_F32_GE, OP_F32_CONVERT_I32_S); return true;
          case '==': code.push(OP_F32_EQ, OP_F32_CONVERT_I32_S); return true;
          case '!=': code.push(OP_F32_NE, OP_F32_CONVERT_I32_S); return true;
          default: return false;
        }
      }
      case 'call': {
        if (e.lambda) return false;
        if (e.callee.k === 'ident') {
          const nm = e.callee.name;
          if (nm === 'abs' && e.args.length === 1) {
            if (!emitExpr(e.args[0].value)) return false;
            code.push(OP_F32_ABS);
            return true;
          }
          if (nm === 'sqrt' && e.args.length === 1) {
            if (!emitExpr(e.args[0].value)) return false;
            code.push(OP_F32_SQRT);
            return true;
          }
          if ((nm === 'min' || nm === 'max') && e.args.length === 2) {
            if (!emitExpr(e.args[0].value) || !emitExpr(e.args[1].value)) return false;
            code.push(nm === 'min' ? OP_F32_MIN : OP_F32_MAX);
            return true;
          }
        }
        if (e.callee.k === 'member') {
          const m = e.callee.prop;
          if (m === 'coerceIn' && e.args.length === 2) {
            if (!emitExpr(e.callee.obj) || !emitExpr(e.args[0].value)) return false;
            code.push(OP_F32_MAX);
            if (!emitExpr(e.args[1].value)) return false;
            code.push(OP_F32_MIN);
            return true;
          }
          if (m === 'coerceAtLeast' && e.args.length === 1) {
            if (!emitExpr(e.callee.obj) || !emitExpr(e.args[0].value)) return false;
            code.push(OP_F32_MAX);
            return true;
          }
          if (m === 'coerceAtMost' && e.args.length === 1) {
            if (!emitExpr(e.callee.obj) || !emitExpr(e.args[0].value)) return false;
            code.push(OP_F32_MIN);
            return true;
          }
          if ((m === 'toFloat' || m === 'toDouble' || m === 'toInt') && e.args.length === 0) {
            return emitExpr(e.callee.obj);
          }
        }
        return false;
      }
      case 'if': {
        if (!e.elseB || e.thenB.length !== 1 || e.elseB.length !== 1) return false;
        const tStmt = e.thenB[0];
        const eStmt = e.elseB[0];
        if (tStmt.k !== 'expr' || eStmt.k !== 'expr') return false;
        if (!emitExpr(tStmt.expr) || !emitExpr(eStmt.expr) || !emitExpr(e.cond)) return false;
        code.push(...f32Const(0), OP_F32_NE, OP_SELECT);
        return true;
      }
      default:
        return false;
    }
  };

  const emitStmt = (s: KStmt, isLast: boolean): boolean => {
    if (s.k === 'decl') {
      if (s.names.length !== 1 || !emitExpr(s.init)) return false;
      const idx = getOrAllocLocal(s.names[0]);
      code.push(OP_LOCAL_SET, ...uleb128(idx));
      if (isLast) code.push(...f32Const(0));
      return true;
    }
    if (s.k === 'assign' && s.op === '=' && s.target.k === 'ident') {
      const idx = locals.get(s.target.name);
      if (idx === undefined || !emitExpr(s.value)) return false;
      code.push(OP_LOCAL_SET, ...uleb128(idx));
      if (isLast) code.push(...f32Const(0));
      return true;
    }
    if (s.k === 'return') {
      if (s.value) {
        if (!emitExpr(s.value)) return false;
      } else {
        code.push(...f32Const(0));
      }
      code.push(OP_RETURN);
      if (isLast) code.push(...f32Const(0));
      return true;
    }
    if (s.k === 'expr') {
      if (!emitExpr(s.expr)) return false;
      if (!isLast) code.push(OP_DROP);
      return true;
    }
    if (s.k === 'if' && !isLast) {
      if (!emitExpr(s.cond)) return false;
      code.push(...f32Const(0), OP_F32_NE, OP_IF, BLOCK_VOID);
      for (const st of s.thenB) {
        if (!emitStmt(st, false)) return false;
      }
      if (s.elseB && s.elseB.length > 0) {
        code.push(OP_ELSE);
        for (const st of s.elseB) {
          if (!emitStmt(st, false)) return false;
        }
      }
      code.push(OP_END);
      return true;
    }
    return false;
  };

  for (let i = 0; i < fn.body.length; i++) {
    if (!emitStmt(fn.body[i], i === fn.body.length - 1)) return null;
  }

  return {
    name: fn.name,
    paramCount: fn.params.length,
    bodyBytes: encodeFuncBody(extraLocals > 0 ? [[extraLocals, VAL_F32]] : [], code),
  };
}

// ---------------------------------------------------------------------------
// 2. Full Module Assembler (Built-in SIMD128/SIMD64x2 + Compiled Kotlin Fns)
// ---------------------------------------------------------------------------

export function compileAppToWasmModule(
  appIR: UniversalComposeAppIR,
  enableSimd = true,
): { bytes: Uint8Array; info: CompiledKotlinWasmInfo } {
  const compiledKotlinFns: CompiledKotlinFn[] = [];
  for (const fn of Object.values(appIR.functions)) {
    const compiled = compileKotlinNumericFn(fn);
    if (compiled) compiledKotlinFns.push(compiled);
  }

  // Type table:
  // 0: (i32, f32) -> i32             [step_anims]
  // 1: (f32, f32, i32) -> i32        [hit_test, hit_test_simd4]
  // 2: (i32, f32, f32) -> i32        [cull_vnodes_simd4]
  // 3: (f64, f64, f64) -> i32        [step_scroll_f64x2]
  // 4+: (f32 * arity) -> f32         [compiled Kotlin functions]
  const typeEntries: number[][] = [
    [0x60, 2, VAL_I32, VAL_F32, 1, VAL_I32],
    [0x60, 3, VAL_F32, VAL_F32, VAL_I32, 1, VAL_I32],
    [0x60, 3, VAL_I32, VAL_F32, VAL_F32, 1, VAL_I32],
    [0x60, 3, VAL_F64, VAL_F64, VAL_F64, 1, VAL_I32],
  ];
  const arityTypeIdx = new Map<number, number>();
  const getKotlinTypeIdx = (arity: number): number => {
    let idx = arityTypeIdx.get(arity);
    if (idx === undefined) {
      idx = typeEntries.length;
      typeEntries.push([0x60, arity, ...Array(arity).fill(VAL_F32), 1, VAL_F32]);
      arityTypeIdx.set(arity, idx);
    }
    return idx;
  };

  const funcTypeIndices: number[] = [0, 1];
  const exportsList: Array<[string, number, number]> = [
    ['memory', 0x02, 0],
    ['step_anims', 0x00, 0],
    ['hit_test', 0x00, 1],
  ];
  const codeBodies: number[][] = [buildStepAnimsFunc(), buildHitTestFunc()];

  if (enableSimd) {
    funcTypeIndices.push(1, 2, 3);
    exportsList.push(
      ['hit_test_simd4', 0x00, 2],
      ['cull_vnodes_simd4', 0x00, 3],
      ['step_scroll_f64x2', 0x00, 4],
    );
    codeBodies.push(
      buildHitTestSimd4Func(),
      buildCullVNodesSimd4Func(),
      buildStepScrollF64x2Func(),
    );
  }

  for (const kfn of compiledKotlinFns) {
    const fIdx = funcTypeIndices.length;
    funcTypeIndices.push(getKotlinTypeIdx(kfn.paramCount));
    exportsList.push([`kfn_${kfn.name}`, 0x00, fIdx]);
    codeBodies.push(kfn.bodyBytes);
  }

  const typePayload = [...uleb128(typeEntries.length), ...typeEntries.flat()];
  const funcPayload = [...uleb128(funcTypeIndices.length), ...funcTypeIndices.flatMap((i) => uleb128(i))];
  const memPayload = [1, 0x01, ...uleb128(WASM_MEMORY_PAGES), ...uleb128(WASM_MAX_MEMORY_PAGES)];
  const exportPayload = [
    ...uleb128(exportsList.length),
    ...exportsList.flatMap(([name, kind, idx]) => [...encodeStr(name), kind, ...uleb128(idx)]),
  ];
  const codePayload = [...uleb128(codeBodies.length), ...codeBodies.flat()];

  const bytes = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d,
    0x01, 0x00, 0x00, 0x00,
    ...encodeSection(1, typePayload),
    ...encodeSection(3, funcPayload),
    ...encodeSection(5, memPayload),
    ...encodeSection(7, exportPayload),
    ...encodeSection(10, codePayload),
  ]);

  const validated = WebAssembly.validate(bytes as BufferSource);
  return {
    bytes,
    info: {
      appId: appIR.appId,
      byteLength: bytes.byteLength,
      validated,
      simdEnabled: enableSimd && validated,
      compiledKotlinFunctions: compiledKotlinFns.map((f) => f.name),
      totalExportedFunctions: funcTypeIndices.length,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Live WebAssembly App Runtime (Animations + SIMD128 Culling/Hit + SIMD64x2 Scroll)
// ---------------------------------------------------------------------------

interface CompiledAppWasmExports {
  memory: WebAssembly.Memory;
  step_anims: (count: number, dt: number) => number;
  hit_test: (px: number, py: number, count: number) => number;
  hit_test_simd4?: (px: number, py: number, groups: number) => number;
  cull_vnodes_simd4?: (groups: number, viewTop: number, viewBot: number) => number;
  step_scroll_f64x2?: (dt: number, flingDecay: number, springDecay: number) => number;
  [k: string]: unknown;
}

export class KotlinWasmRuntime {
  public readonly info: CompiledKotlinWasmInfo;
  public readonly simdEnabled: boolean;
  private readonly exports: CompiledAppWasmExports;
  private readonly animMem: Float32Array;
  private readonly hitMem: Float32Array;
  private readonly simdHitMem: Float32Array;
  private readonly cullMem: Float32Array;
  private readonly cullMaskMem: Uint32Array;
  private readonly scrollF64Mem: Float64Array;
  private readonly slotKeyToIdx = new Map<string, number>();
  private readonly slotKinds = new Map<number, number>();
  private nextSlotIdx = 0;

  constructor(appIR: UniversalComposeAppIR) {
    let compiled = compileAppToWasmModule(appIR, true);
    if (!compiled.info.validated) {
      compiled = compileAppToWasmModule(appIR, false);
    }
    this.info = compiled.info;
    this.simdEnabled = compiled.info.simdEnabled;

    const mod = new WebAssembly.Module(compiled.bytes as BufferSource);
    const inst = new WebAssembly.Instance(mod);
    this.exports = inst.exports as unknown as CompiledAppWasmExports;

    const buf = this.exports.memory.buffer;
    this.animMem = new Float32Array(buf, WASM_ANIM_BASE_BYTES, WASM_ANIM_MAX_SLOTS * WASM_ANIM_STRIDE_FLOATS);
    this.hitMem = new Float32Array(buf, WASM_HIT_BASE_BYTES, WASM_HIT_MAX_RECTS * 4);
    this.simdHitMem = new Float32Array(buf, WASM_SIMD_HIT_BASE_BYTES, WASM_SIMD_HIT_MAX_GROUPS * WASM_SIMD_HIT_GROUP_FLOATS);
    this.cullMem = new Float32Array(buf, WASM_CULL_BASE_BYTES, WASM_CULL_MAX_GROUPS * WASM_CULL_GROUP_FLOATS);
    this.cullMaskMem = new Uint32Array(buf, WASM_CULL_MASK_BASE_BYTES, WASM_CULL_MAX_GROUPS);
    this.scrollF64Mem = new Float64Array(buf, WASM_SCROLL_F64_BASE_BYTES, 8);
  }

  public tryCallKotlinWasm(fnName: string, args: number[]): number | undefined {
    const fn = this.exports[`kfn_${fnName}`];
    if (typeof fn !== 'function') return undefined;
    return Number((fn as (...a: number[]) => number)(...args));
  }

  public ensureAnimSlot(
    key: string,
    initialValue: number,
    mode: number = ANIM_MODE_SPRING,
    stiffness = 380,
    damping = 28,
    durationSec = 0.28,
  ): number {
    const existing = this.slotKeyToIdx.get(key);
    if (existing !== undefined) return existing;
    const idx = this.nextSlotIdx % WASM_ANIM_MAX_SLOTS;
    this.nextSlotIdx++;
    this.slotKeyToIdx.set(key, idx);
    this.slotKinds.set(idx, mode);
    const o = idx * WASM_ANIM_STRIDE_FLOATS;
    this.animMem[o + 0] = initialValue;
    this.animMem[o + 1] = 0;
    this.animMem[o + 2] = initialValue;
    this.animMem[o + 3] = initialValue;
    this.animMem[o + 4] = stiffness;
    this.animMem[o + 5] = damping;
    this.animMem[o + 6] = durationSec;
    this.animMem[o + 7] = 0;
    this.animMem[o + 8] = mode;
    this.animMem[o + 9] = mode === ANIM_MODE_INFINITE_REVERSE ? 1 : 0;
    return idx;
  }

  public setAnimTarget(
    idx: number,
    target: number,
    mode?: number,
    stiffness?: number,
    damping?: number,
    durationSec?: number,
  ): void {
    const o = idx * WASM_ANIM_STRIDE_FLOATS;
    if (mode !== undefined) {
      this.animMem[o + 8] = mode;
      this.slotKinds.set(idx, mode);
    }
    if (stiffness !== undefined) this.animMem[o + 4] = stiffness;
    if (damping !== undefined) this.animMem[o + 5] = damping;
    if (durationSec !== undefined) this.animMem[o + 6] = durationSec;

    const activeMode = this.animMem[o + 8];
    if (activeMode === ANIM_MODE_INFINITE_REVERSE) {
      this.animMem[o + 2] = target;
      this.animMem[o + 9] = 1;
      return;
    }
    if (Math.abs(this.animMem[o + 2] - target) > 1e-4) {
      this.animMem[o + 3] = this.animMem[o + 0];
      this.animMem[o + 2] = target;
      this.animMem[o + 7] = 0;
      this.animMem[o + 9] = 1;
    }
  }

  public snapAnimSlot(idx: number, value: number): void {
    const o = idx * WASM_ANIM_STRIDE_FLOATS;
    this.animMem[o + 0] = value;
    this.animMem[o + 1] = 0;
    this.animMem[o + 2] = value;
    this.animMem[o + 3] = value;
    this.animMem[o + 7] = 0;
    this.animMem[o + 9] = 0;
  }

  public getAnimValue(idx: number): number {
    return this.animMem[idx * WASM_ANIM_STRIDE_FLOATS];
  }

  public getExistingAnimValue(key: string): number {
    const idx = this.slotKeyToIdx.get(key);
    return idx === undefined ? 0 : this.animMem[idx * WASM_ANIM_STRIDE_FLOATS];
  }

  public stepAnimations(dtSec: number): number {
    const count = Math.min(this.nextSlotIdx, WASM_ANIM_MAX_SLOTS);
    if (count === 0) return 0;
    return this.exports.step_anims(count, dtSec);
  }

  public getActiveAnimationCount(): number {
    const count = Math.min(this.nextSlotIdx, WASM_ANIM_MAX_SLOTS);
    let active = 0;
    for (let i = 0; i < count; i++) {
      if (this.animMem[i * WASM_ANIM_STRIDE_FLOATS + 9] !== 0) active++;
    }
    return active;
  }

  /**
   * Returns count of active finite (spring/tween) animations, excluding infinite
   * ambient Canvas transitions so scroll frames can safely reuse the measured VNode tree!
   */
  public getFiniteActiveAnimationCount(): number {
    const count = Math.min(this.nextSlotIdx, WASM_ANIM_MAX_SLOTS);
    let active = 0;
    for (let i = 0; i < count; i++) {
      const o = i * WASM_ANIM_STRIDE_FLOATS;
      if (this.animMem[o + 9] !== 0 && this.animMem[o + 8] !== ANIM_MODE_INFINITE_REVERSE) {
        active++;
      }
    }
    return active;
  }

  public getAllocatedSlotCount(): number {
    return Math.min(this.nextSlotIdx, WASM_ANIM_MAX_SLOTS);
  }

  /**
   * 4-wide native WASM SIMD128 reverse-Z hit tester (automatic scalar fallback).
   */
  public hitTestRects(
    px: number,
    py: number,
    rects: readonly { x: number; y: number; w: number; h: number }[],
  ): number {
    const n = Math.min(rects.length, WASM_HIT_MAX_RECTS);
    if (n <= 0) return -1;

    if (this.exports.hit_test_simd4 && n >= 4) {
      const groups = Math.min(Math.ceil(n / 4), WASM_SIMD_HIT_MAX_GROUPS);
      const sm = this.simdHitMem;
      for (let g = 0; g < groups; g++) {
        const base = g * WASM_SIMD_HIT_GROUP_FLOATS;
        for (let lane = 0; lane < 4; lane++) {
          const idx = g * 4 + lane;
          if (idx < n) {
            const r = rects[idx];
            sm[base + lane] = r.x;
            sm[base + 4 + lane] = r.y;
            sm[base + 8 + lane] = r.x + r.w;
            sm[base + 12 + lane] = r.y + r.h;
          } else {
            sm[base + lane] = 1e9;
            sm[base + 4 + lane] = 1e9;
            sm[base + 8 + lane] = -1e9;
            sm[base + 12 + lane] = -1e9;
          }
        }
      }
      return this.exports.hit_test_simd4(px, py, groups);
    }

    const hm = this.hitMem;
    for (let i = 0; i < n; i++) {
      const r = rects[i];
      const o = i * 4;
      hm[o] = r.x;
      hm[o + 1] = r.y;
      hm[o + 2] = r.x + r.w;
      hm[o + 3] = r.y + r.h;
    }
    return this.exports.hit_test(px, py, n);
  }

  /**
   * 4-wide native WASM SIMD128 VNode frustum culler (`cull_vnodes_simd4`).
   * Packs 4-bit visibility masks per group into `cullMaskMem` in a single WASM call.
   */
  public cullVNodesSimd4(
    yMins: readonly number[],
    yMaxs: readonly number[],
    count: number,
    viewTop: number,
    viewBot: number,
  ): { masks: Uint32Array; visibleCount: number } | null {
    if (!this.exports.cull_vnodes_simd4 || count <= 0) return null;
    const n = Math.min(count, WASM_CULL_MAX_GROUPS * 4);
    const groups = Math.ceil(n / 4);
    const cm = this.cullMem;
    for (let g = 0; g < groups; g++) {
      const base = g * WASM_CULL_GROUP_FLOATS;
      for (let lane = 0; lane < 4; lane++) {
        const idx = g * 4 + lane;
        if (idx < n) {
          cm[base + lane] = yMins[idx];
          cm[base + 4 + lane] = yMaxs[idx];
        } else {
          // Inactive tail lane guaranteed outside viewport
          cm[base + lane] = 1e9;
          cm[base + 4 + lane] = -1e9;
        }
      }
    }
    const visibleCount = this.exports.cull_vnodes_simd4(groups, viewTop, viewBot);
    return { masks: this.cullMaskMem, visibleCount };
  }

  /**
   * 64-bit dual-lane native WASM SIMD64x2 (`f64x2`) Compose scroll fling & gesture spring-back.
   */
  public stepScrollPhysicsF64x2(
    state: ComposeScrollPhysicsState,
    dtSec: number,
    maxScrollY: number,
    maxSheetScrollY: number,
    isDragging: boolean,
  ): boolean {
    if (isDragging) return false;
    const dt = Math.max(0.001, Math.min(0.05, dtSec));
    const flingDecay = Math.exp(-5.4 * dt);
    const springDecay = Math.exp(-15.5 * dt);

    let active: boolean;
    if (this.exports.step_scroll_f64x2) {
      const m = this.scrollF64Mem;
      m[0] = state.scrollY;
      m[1] = state.sheetScrollY;
      m[2] = state.scrollVel;
      m[3] = state.sheetScrollVel;
      m[4] = state.pullOffset;
      m[5] = state.sheetDrag;
      m[6] = state.pagerDrag;
      m[7] = 0;
      active = this.exports.step_scroll_f64x2(dt, flingDecay, springDecay) !== 0;
      state.scrollY = m[0];
      state.sheetScrollY = m[1];
      state.scrollVel = m[2];
      state.sheetScrollVel = m[3];
      state.pullOffset = m[4];
      state.sheetDrag = m[5];
      state.pagerDrag = m[6];
    } else {
      state.scrollY += state.scrollVel * dt;
      state.sheetScrollY += state.sheetScrollVel * dt;
      state.scrollVel *= flingDecay;
      state.sheetScrollVel *= flingDecay;
      if (Math.abs(state.scrollVel) <= 4) state.scrollVel = 0;
      if (Math.abs(state.sheetScrollVel) <= 4) state.sheetScrollVel = 0;
      state.pullOffset *= springDecay;
      state.sheetDrag *= springDecay;
      state.pagerDrag *= springDecay;
      if (Math.abs(state.pullOffset) <= 0.25) state.pullOffset = 0;
      if (Math.abs(state.sheetDrag) <= 0.25) state.sheetDrag = 0;
      if (Math.abs(state.pagerDrag) <= 0.25) state.pagerDrag = 0;
      active =
        state.scrollVel !== 0 ||
        state.sheetScrollVel !== 0 ||
        state.pullOffset !== 0 ||
        state.sheetDrag !== 0 ||
        state.pagerDrag !== 0;
    }

    // Clamp scroll bounds and stop velocity at bounds
    if (state.scrollY < 0) {
      state.scrollY = 0;
      state.scrollVel = 0;
    } else if (state.scrollY > maxScrollY) {
      state.scrollY = maxScrollY;
      state.scrollVel = 0;
    }
    if (state.sheetScrollY < 0) {
      state.sheetScrollY = 0;
      state.sheetScrollVel = 0;
    } else if (state.sheetScrollY > maxSheetScrollY) {
      state.sheetScrollY = maxSheetScrollY;
      state.sheetScrollVel = 0;
    }
    return active;
  }
}
