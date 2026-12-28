import { Rect } from './layout';
import { RGBA } from './m3Color';
import { clamp } from './spring';

/**
 * Linear interpolation between two scalars, clamped to [0, 1].
 */
export function lerpScalar(a: number, b: number, t: number): number {
  const u = clamp(t, 0, 1);
  return a + (b - a) * u;
}

/**
 * Smoothstep interpolation between edge0 and edge1.
 */
export function smoothstep01(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const u = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return u * u * (3 - 2 * u);
}

/**
 * Continuous RGBA interpolation — eliminates binary `hover > 0.2 ? a : b` color snapping.
 */
export function lerpRgba(a: RGBA, b: RGBA, t: number): RGBA {
  const u = clamp(t, 0, 1);
  if (u <= 0.0005) return a;
  if (u >= 0.9995) return b;
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
    a[3] + (b[3] - a[3]) * u,
  ];
}

export interface NavScrollMorph {
  /** Smooth 0..1 morph progress for glass veil, shadow, and refraction. */
  readonly progress: number;
  /** Pill surface fill alpha multiplier (0 at scroll top -> 1 fully scrolled). */
  readonly pillAlpha: number;
  /** Kaca glass strength passed to SDF batch (0 at top -> 0.96 scrolled). */
  readonly glassStrength: number;
  /** Crisp border outline opacity multiplier. */
  readonly borderAlpha: number;
  /** Subtle horizontal contraction per side in CSS px (tightens header into a poised pill). */
  readonly insetPx: number;
  /** Subtle vertical tightening in CSS px. */
  readonly heightDeltaPx: number;
  /** Whether the stacked refractive blur pass should be active (skips work at scroll top). */
  readonly blurActive: boolean;
}

/**
 * Computes scroll-driven target progress [0, 1] for the floating header morph.
 * Smoothly transitions over the first `morphRangePx` (default 56px) instead of snapping at 12px.
 */
export function computeNavScrollTarget(scrollY: number, morphRangePx = 56): number {
  if (morphRangePx <= 0) return scrollY > 0 ? 1 : 0;
  return clamp(scrollY / morphRangePx, 0, 1);
}

/**
 * Evaluates continuous header morph parameters from spring-smoothed progress [0, 1].
 */
export function computeNavScrollMorph(springValue: number, compact = false): NavScrollMorph {
  const p = clamp(springValue, 0, 1);
  const eased = smoothstep01(0.01, 0.98, p);
  const maxInset = compact ? 4 : 10;
  return {
    progress: p,
    pillAlpha: eased,
    glassStrength: eased * 0.96,
    borderAlpha: eased,
    insetPx: eased * maxInset,
    heightDeltaPx: eased * (compact ? 1.5 : 2.5),
    blurActive: p > 0.015,
  };
}

export interface LiquidCapsuleGeometry {
  readonly x: number;
  readonly w: number;
  readonly h: number;
  readonly stretchRatio: number;
}

/**
 * Computes a Material 3 Expressive liquid squash-and-stretch capsule from paired lead/trail springs.
 * While traveling between targets, `leadX` races ahead of `trailX`, stretching the capsule across
 * the motion bridge and slightly slimming height to preserve perceived liquid volume.
 */
export function computeLiquidCapsule(
  leadCenterX: number,
  trailCenterX: number,
  baseWidth: number,
  baseHeight: number,
  maxStretchPx = 120,
): LiquidCapsuleGeometry {
  const delta = leadCenterX - trailCenterX;
  const absDelta = Math.abs(delta);
  const clampedSpan = Math.min(absDelta, maxStretchPx);

  const leftEdge = Math.min(leadCenterX, trailCenterX) - baseWidth * 0.5;
  const rightEdge = Math.max(leadCenterX, trailCenterX) + baseWidth * 0.5;
  const rawW = rightEdge - leftEdge;
  const w = Math.min(rawW, baseWidth + clampedSpan);
  const centerX = (leadCenterX + trailCenterX) * 0.5;
  const x = centerX - w * 0.5;

  const stretchRatio = clampedSpan / Math.max(1, baseWidth);
  // Expressive volume-conserving liquid squash (up to 28% thinner while stretching mid-flight)
  const squash = 1 - Math.min(0.28, stretchRatio * 0.22);
  const h = Math.max(2, baseHeight * squash);

  return { x, w, h, stretchRatio };
}

export interface TactileTransform {
  readonly rect: Rect;
  readonly radius: number;
  readonly scale: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

/**
 * Computes rubbery volume-conserving squash-and-stretch press compression,
 * negative release rebound pop, M3 Expressive corner-radius morph, and springy hover lift.
 */
export function computeTactileTransform(
  rect: Rect,
  hover01: number,
  press01: number,
  baseRadius: number,
  liftPx = 1.8,
): TactileTransform {
  const h = clamp(hover01, -0.25, 1.28);
  const p = clamp(press01, -0.35, 1.28);
  const pPos = clamp(p, 0, 1);

  // Springy hover lift (-liftPx) that compresses downward on press and pops on negative release recoil
  const liftY = -h * liftPx * (1 - pPos) + p * 1.1;
  // Anisotropic rubber squash-and-stretch: squashes wider-than-tall on press, springs plump & taller on release
  const hoverSwell = h * (1 - pPos);
  const scaleX = 1 - p * 0.014 + hoverSwell * 0.014;
  const scaleY = 1 - p * 0.064 + hoverSwell * 0.012;
  const scale = (scaleX + scaleY) * 0.5;

  const w = rect.w * scaleX;
  const ht = rect.h * scaleY;
  const x = rect.x + (rect.w - w) * 0.5;
  const y = rect.y + (rect.h - ht) * 0.5 + liftY;

  // M3 Expressive shape morph: corners tighten into a squircle on press and briefly plump on release
  const maxR = Math.min(w, ht) * 0.5;
  const radius = Math.min(maxR, Math.max(4, baseRadius * (1 - p * 0.18)));

  return {
    rect: { x, y, w, h: ht },
    radius,
    scale,
    scaleX,
    scaleY,
  };
}

/**
 * Evaluates cubic ease-out ripple progress from normalized lifetime t in [0, 1].
 */
export function evaluateRippleCurve(t01: number, maxRadius: number): { radius: number; alpha: number } {
  const t = clamp(t01, 0, 1);
  const inv = 1 - t;
  const easeOut = 1 - inv * inv * inv;
  const radius = 8 + (maxRadius - 8) * easeOut;
  // Soft fade-out curve (stays visible during initial bloom, dissipates gently)
  const alpha = 0.28 * Math.pow(1 - t, 1.45);
  return { radius, alpha };
}

/**
 * Rolling timestamped velocity estimator for mobile touch scrolling.
 * Fixes the single-frame `deltaY * 52` bug where lift-off jitter (deltaY = 0)
 * killed fling momentum on real iOS/Android touchscreens.
 */
export class TouchVelocityTracker {
  private readonly capacity = 16;
  private readonly deltas = new Float64Array(16);
  private readonly timestamps = new Float64Array(16);
  private head = 0;
  private count = 0;
  private lastSampleTs = 0;

  public reset(): void {
    this.head = 0;
    this.count = 0;
    this.lastSampleTs = 0;
  }

  public push(deltaY: number, nowMs: number): void {
    // Ignore exact 0-delta synthetic noise samples at the same timestamp
    if (deltaY === 0 && this.count > 0 && nowMs - this.lastSampleTs < 18) {
      return;
    }
    this.deltas[this.head] = deltaY;
    this.timestamps[this.head] = nowMs;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) {
      this.count++;
    }
    this.lastSampleTs = nowMs;
  }

  /**
   * Computes smoothed fling velocity in CSS px / second using samples within the
   * trailing 95 ms window. Returns 0 if the finger paused (> 85 ms) before release.
   */
  public computeVelocity(nowMs: number): number {
    if (this.count === 0) return 0;
    if (nowMs - this.lastSampleTs > 85) {
      // User held finger stationary before lifting — no accidental fling
      return 0;
    }

    const windowMs = 95;
    let totalDelta = 0;
    let earliestTs = nowMs;
    let latestTs = -Infinity;
    let used = 0;

    for (let i = 0; i < this.count; i++) {
      const idx = (this.head - 1 - i + this.capacity) % this.capacity;
      const ts = this.timestamps[idx];
      if (nowMs - ts > windowMs) break;
      const d = this.deltas[idx];
      // Skip a single trailing 0-delta lift-off event so it doesn't distort span
      if (i === 0 && Math.abs(d) < 0.05 && this.count > 1) {
        continue;
      }
      totalDelta += d;
      if (ts < earliestTs) earliestTs = ts;
      if (ts > latestTs) latestTs = ts;
      used++;
    }

    if (used === 0 || Math.abs(totalDelta) < 0.5) return 0;

    // For single-sample quick flicks, assume a nominal 16.67ms frame slice
    const spanMs = Math.max(14, latestTs > earliestTs ? latestTs - earliestTs : Math.max(14, nowMs - earliestTs));
    const velocityPxPerSec = (totalDelta / spanMs) * 1000;
    return clamp(velocityPxPerSec, -5200, 5200);
  }
}

export interface InertialFlingState {
  y: number;
  velocity: number;
  overshoot: number;
  active: boolean;
}

/**
 * Native-grade exponential inertial scroll deceleration (matching iOS UIScrollView / Android OverScroller)
 * with elastic boundary absorption into `overshoot`.
 */
export function stepInertialFling(
  state: InertialFlingState,
  dtSec: number,
  maxScroll: number,
  decelRatePer60Hz = 0.946,
): boolean {
  const dt = clamp(dtSec, 0.001, 0.05);
  if (!state.active) return false;

  if (maxScroll <= 0) {
    state.y = 0;
    state.velocity = 0;
    state.active = false;
    return false;
  }

  const nextY = state.y + state.velocity * dt;
  if (nextY < 0) {
    const excess = nextY;
    state.y = 0;
    state.overshoot = clamp(state.overshoot + excess * 0.34, -44, 0);
    // Quickly bleed momentum into elastic edge resistance
    state.velocity *= Math.pow(0.58, dt * 60);
    if (Math.abs(state.velocity) < 35) {
      state.velocity = 0;
      state.active = false;
      return false;
    }
    return true;
  }

  if (nextY > maxScroll) {
    const excess = nextY - maxScroll;
    state.y = maxScroll;
    state.overshoot = clamp(state.overshoot + excess * 0.34, 0, 44);
    state.velocity *= Math.pow(0.58, dt * 60);
    if (Math.abs(state.velocity) < 35) {
      state.velocity = 0;
      state.active = false;
      return false;
    }
    return true;
  }

  state.y = nextY;
  // Exponential velocity decay calibrated per 60 Hz frame (frame-rate independent for 60/90/120 Hz!)
  state.velocity *= Math.pow(decelRatePer60Hz, dt * 60);

  if (Math.abs(state.velocity) < 16) {
    state.velocity = 0;
    state.active = false;
    return false;
  }
  return true;
}
