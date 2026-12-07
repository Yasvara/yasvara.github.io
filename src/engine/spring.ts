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

export class Spring {
  public value: number;
  public velocity: number;
  public target: number;
  public config: SpringConfig;

  constructor(initial: number, config: SpringConfig = SPRING_PRESETS.expressiveSpatial) {
    this.value = initial;
    this.target = initial;
    this.velocity = 0;
    this.config = config;
  }

  public setTarget(target: number): void {
    this.target = target;
  }

  public snap(value: number): void {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }

  public step(rawDt: number, reducedMotion = false): boolean {
    if (reducedMotion) {
      const moved = Math.abs(this.value - this.target) > 1e-5 || Math.abs(this.velocity) > 1e-5;
      this.value = this.target;
      this.velocity = 0;
      return moved;
    }

    const totalDt = clamp(rawDt, 0, 0.05);
    if (totalDt <= 0) return false;

    const { stiffness, damping, mass } = this.config;
    const steps = totalDt > 0.012 ? Math.ceil(totalDt / 0.008) : 1;
    const dt = totalDt / steps;

    for (let i = 0; i < steps; i++) {
      const displacement = this.value - this.target;
      const force = -stiffness * displacement - damping * this.velocity;
      const accel = force / mass;
      this.velocity += accel * dt;
      this.value += this.velocity * dt;
    }

    if (this.isSettled()) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }
    return true;
  }

  public isSettled(epsilon = 0.0008): boolean {
    return (
      Math.abs(this.value - this.target) < epsilon &&
      Math.abs(this.velocity) < epsilon * 2.5
    );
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
