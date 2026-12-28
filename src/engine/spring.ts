import { getYasvaraWasmKernel, SPRING_STRIDE_FLOATS } from './wasmKernel';

export interface SpringConfig {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
}

export const SPRING_PRESETS = {
  /** M3 Expressive spatial spring: lively underdamped elastic bounce (~15% overshoot, settles fast) */
  expressiveSpatial: { stiffness: 360, damping: 19.5, mass: 1.0 },
  /** M3 Expressive effects spring: critically damped, zero flicker for pure alpha fades */
  expressiveEffects: { stiffness: 440, damping: 42, mass: 1.0 },
  /** Crisp springy interactive pill/button hover morph (~12.5% elastic pop) */
  snappy: { stiffness: 540, damping: 23.5, mass: 0.85 },
  /** Tactile rubber/gel spring for press recoil, popovers, icon/brand bounces & pill width pop (~22% elastic rebound) */
  rubber: { stiffness: 470, damping: 17.2, mass: 0.86 },
  /** Liquid metaball nav indicator with juicy stretch-and-rebound (~17% overshoot) */
  liquidNav: { stiffness: 265, damping: 16.0, mass: 1.0 },
  /** Radial Material You color-wave expansion */
  colorWave: { stiffness: 120, damping: 22, mass: 1.0 },
  /** Shared-element card expand/collapse with elastic rubber bloom (~15% overshoot) */
  sharedElement: { stiffness: 310, damping: 18.0, mass: 1.0 },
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
