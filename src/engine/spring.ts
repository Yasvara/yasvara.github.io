import { getYasvaraWasmKernel, SPRING_STRIDE_FLOATS } from './wasmKernel';

export interface SpringConfig {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
}

export const SPRING_PRESETS = {
  /** M3 Expressive spatial spring: responsive with subtle overshoot */
  expressiveSpatial: { stiffness: 320, damping: 26, mass: 1.0 },
  /** M3 Expressive effects spring: critically damped, zero bounce */
  expressiveEffects: { stiffness: 440, damping: 42, mass: 1.0 },
  /** Fast interactive pill/button hover morph */
  snappy: { stiffness: 520, damping: 36, mass: 0.9 },
  /** Liquid metaball nav indicator */
  liquidNav: { stiffness: 290, damping: 25, mass: 1.0 },
  /** Radial Material You color-wave expansion */
  colorWave: { stiffness: 120, damping: 22, mass: 1.0 },
  /** Shared-element card expand/collapse */
  sharedElement: { stiffness: 280, damping: 27, mass: 1.0 },
} as const satisfies Record<string, SpringConfig>;

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Harmonic spring backed directly by a 32-byte slot inside the hand-written WAT
 * WebAssembly.Memory spring bank and integrated via native WAT f32 instructions.
 */
export class Spring {
  private readonly slot: number;
  private readonly baseOffset: number;
  private _config: SpringConfig;

  constructor(initial: number, config: SpringConfig = SPRING_PRESETS.expressiveSpatial) {
    this._config = config;
    const kernel = getYasvaraWasmKernel();
    this.slot = kernel.allocSpringSlot(initial, config.stiffness, config.damping, config.mass);
    this.baseOffset = this.slot * SPRING_STRIDE_FLOATS;
  }

  public get value(): number {
    return getYasvaraWasmKernel().springMem[this.baseOffset + 0];
  }

  public set value(v: number) {
    getYasvaraWasmKernel().springMem[this.baseOffset + 0] = v;
  }

  public get velocity(): number {
    return getYasvaraWasmKernel().springMem[this.baseOffset + 1];
  }

  public set velocity(v: number) {
    getYasvaraWasmKernel().springMem[this.baseOffset + 1] = v;
  }

  public get target(): number {
    return getYasvaraWasmKernel().springMem[this.baseOffset + 2];
  }

  public set target(v: number) {
    getYasvaraWasmKernel().springMem[this.baseOffset + 2] = v;
  }

  public get config(): SpringConfig {
    return this._config;
  }

  public set config(cfg: SpringConfig) {
    this._config = cfg;
    const mem = getYasvaraWasmKernel().springMem;
    mem[this.baseOffset + 3] = cfg.stiffness;
    mem[this.baseOffset + 4] = cfg.damping;
    mem[this.baseOffset + 5] = cfg.mass;
  }

  public setTarget(target: number): void {
    getYasvaraWasmKernel().springMem[this.baseOffset + 2] = target;
  }

  public snap(value: number): void {
    const mem = getYasvaraWasmKernel().springMem;
    mem[this.baseOffset + 0] = value;
    mem[this.baseOffset + 1] = 0;
    mem[this.baseOffset + 2] = value;
  }

  public step(rawDt: number, reducedMotion = false): boolean {
    return getYasvaraWasmKernel().stepSpring(this.slot, rawDt, reducedMotion);
  }

  public isSettled(epsilon = 0.0008): boolean {
    const mem = getYasvaraWasmKernel().springMem;
    const val = mem[this.baseOffset + 0];
    const vel = mem[this.baseOffset + 1];
    const tgt = mem[this.baseOffset + 2];
    return Math.abs(val - tgt) < epsilon && Math.abs(vel) < epsilon * 2.5;
  }
}

export class Spring2D {
  public readonly x: Spring;
  public readonly y: Spring;

  constructor(x: number, y: number, config: SpringConfig = SPRING_PRESETS.expressiveSpatial) {
    this.x = new Spring(x, config);
    this.y = new Spring(y, config);
  }

  public setTarget(x: number, y: number): void {
    this.x.setTarget(x);
    this.y.setTarget(y);
  }

  public snap(x: number, y: number): void {
    this.x.snap(x);
    this.y.snap(y);
  }

  public step(dt: number, reducedMotion = false): boolean {
    const a = this.x.step(dt, reducedMotion);
    const b = this.y.step(dt, reducedMotion);
    return a || b;
  }

  public isSettled(epsilon = 0.0008): boolean {
    return this.x.isSettled(epsilon) && this.y.isSettled(epsilon);
  }
}
