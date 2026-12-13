/**
 * Pure physics & optical envelope model for the Before -> After "World Change"
 * theme transition. Decoupled from WebGL2 so expansion dynamics and optical
 * envelopes stay deterministic and unit-testable.
 */

export interface WorldWaveState {
  active: boolean;
  originX: number;
  originY: number;
  radius: number;
  maxRadius: number;
  velocity: number;
  progress: number;
  elapsed: number;
}

export interface WorldWaveMetrics {
  /** Organic wave-front angular modulation amplitude in CSS px (0 at start & end). */
  readonly rippleAmpPx: number;
  /** Width of the refractive lens meniscus band in CSS px. */
  readonly bandWidthPx: number;
  /** Radial UV lensing displacement strength [0..1]. */
  readonly refractionStrength: number;
  /** Chromatic dispersion strength strictly on the curved meniscus [0..1]. */
  readonly chromaStrength: number;
  /** Luminous caustic rim intensity [0..1]. */
  readonly causticAlpha: number;
}

export function computeMaxCornerRadius(
  originX: number,
  originY: number,
  viewportW: number,
  viewportH: number,
  paddingPx = 96,
): number {
  const d1 = Math.hypot(originX, originY);
  const d2 = Math.hypot(viewportW - originX, originY);
  const d3 = Math.hypot(originX, viewportH - originY);
  const d4 = Math.hypot(viewportW - originX, viewportH - originY);
  return Math.max(1, Math.max(d1, d2, d3, d4) + paddingPx);
}

export function createWorldWaveState(
  originX: number,
  originY: number,
  viewportW: number,
  viewportH: number,
): WorldWaveState {
  const maxRadius = computeMaxCornerRadius(originX, originY, viewportW, viewportH, 96);
  return {
    active: true,
    originX,
    originY,
    radius: 6,
    maxRadius,
    velocity: Math.max(680, maxRadius * 0.95),
    progress: 0,
    elapsed: 0,
  };
}

/**
 * Advances the Before -> After world-change shockwave with smooth expressive
 * launch acceleration and graceful full-viewport settlement (~0.72s total).
 */
export function stepWorldWave(state: WorldWaveState, dtSec: number): boolean {
  if (!state.active) return false;
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  state.elapsed += dt;

  // Expressive spring-damped expansion: energetic launch -> fluid mid-flight glide -> clean finish
  const remaining = Math.max(0, state.maxRadius - state.radius);
  const targetSpeed = Math.max(540, state.maxRadius * 1.48);
  const cruiseBoost = Math.sin(Math.min(1, state.progress) * Math.PI) * state.maxRadius * 0.65;
  const accel = remaining * 16.0 + (targetSpeed + cruiseBoost - state.velocity) * 6.5;
  state.velocity = Math.max(480, Math.min(state.maxRadius * 3.2, state.velocity + accel * dt));
  state.radius += state.velocity * dt;
  state.progress = Math.max(0, Math.min(1, state.radius / Math.max(1, state.maxRadius)));

  if (state.radius >= state.maxRadius) {
    state.radius = state.maxRadius;
    state.progress = 1;
    state.active = false;
    return false;
  }
  return true;
}

/**
 * Computes smooth optical portal envelopes that peak mid-transition and
 * cleanly collapse to 0 at both endpoints (no abrupt pop on start or finish).
 */
export function evaluateWorldWaveMetrics(progress: number): WorldWaveMetrics {
  const p = Math.max(0, Math.min(1, progress));
  // Asymmetric smooth bell: fast bloom on tap, silky tail settle as world finishes morphing
  const rampIn = Math.min(1, p / 0.14);
  const rampOut = Math.min(1, (1 - p) / 0.24);
  const smoothIn = rampIn * rampIn * (3 - 2 * rampIn);
  const smoothOut = rampOut * rampOut * (3 - 2 * rampOut);
  const env = smoothIn * smoothOut;

  return {
    rippleAmpPx: env * 16.5,
    bandWidthPx: 26 + env * 44,
    refractionStrength: env * 0.92,
    chromaStrength: env * 0.85,
    causticAlpha: env * 0.88,
  };
}
