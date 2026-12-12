export const HERO_DOODLE_MORPH_COUNT = 4;

export interface HeroDoodleState {
  morphIndex: number;
  pulseAge: number;
  pulseOriginX: number; // normalized 0..1 within doodle canvas
  pulseOriginY: number; // normalized 0..1 within doodle canvas
  spinAngle: number;
  wavePhase: number;
  cursorNormX: number; // -1..1 relative to title center
  cursorNormY: number; // -1..1 relative to title center
}

export interface HeroDoodleBounds {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly wordmarkLeftNorm: number;
  readonly wordmarkRightNorm: number;
  readonly wordmarkMidYNorm: number;
  readonly wordmarkBottomNorm: number;
}

export function createHeroDoodleState(): HeroDoodleState {
  return {
    morphIndex: 0,
    pulseAge: 5.0,
    pulseOriginX: 0.5,
    pulseOriginY: 0.5,
    spinAngle: 0,
    wavePhase: 0,
    cursorNormX: 0,
    cursorNormY: 0,
  };
}

/**
 * Cycles through the 4 signature Material 3 Expressive sculptural shape states
 * (0 = 8-Lobe Scallop Cookie, 1 = 4-Petal Clover, 2 = 12-Lobe Sunny Burst, 3 = Soft Arch Gem)
 * and fires an expanding shockwave pulse at the normalized click origin.
 */
export function triggerHeroDoodleMorph(
  state: HeroDoodleState,
  normX: number,
  normY: number,
): HeroDoodleState {
  return {
    ...state,
    morphIndex: (state.morphIndex + 1) % HERO_DOODLE_MORPH_COUNT,
    pulseAge: 0,
    pulseOriginX: Math.max(0.05, Math.min(0.95, normX)),
    pulseOriginY: Math.max(0.05, Math.min(0.95, normY)),
  };
}

/**
 * Advances continuous M3 Expressive doodle orbital spin, Android-style travelling wave phase,
 * click shockwave decay, and damped cursor-magnetism.
 */
export function stepHeroDoodleState(
  state: HeroDoodleState,
  dtSec: number,
  hoverAmount: number,
  targetCursorNormX: number,
  targetCursorNormY: number,
  reducedMotion: boolean,
): boolean {
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  if (reducedMotion) {
    const moved = state.pulseAge < 2.0 || Math.abs(state.cursorNormX) > 0.01 || Math.abs(state.cursorNormY) > 0.01;
    state.pulseAge = 5.0;
    state.cursorNormX = 0;
    state.cursorNormY = 0;
    return moved;
  }

  const h = Math.max(0, Math.min(1, hoverAmount));
  const pulseBoost = state.pulseAge < 1.2 ? (1.2 - state.pulseAge) * 2.2 : 0;

  state.spinAngle = (state.spinAngle + dt * (0.28 + h * 0.65 + pulseBoost * 1.1)) % (Math.PI * 200);
  state.wavePhase = (state.wavePhase + dt * (1.85 + h * 2.6 + pulseBoost * 3.0)) % (Math.PI * 200);

  if (state.pulseAge < 2.2) {
    state.pulseAge += dt;
  }

  const cx = Math.max(-1, Math.min(1, targetCursorNormX));
  const cy = Math.max(-1, Math.min(1, targetCursorNormY));
  const damp = 1 - Math.exp(-dt * 11.0);
  state.cursorNormX += (cx - state.cursorNormX) * damp;
  state.cursorNormY += (cy - state.cursorNormY) * damp;

  return true;
}

/**
 * Computes the padded WebGL2 quad rect and normalized wordmark anchors so the M3 Expressive
 * doodle accents frame `Yasvara AOSP` accurately at Desktop (68px), Tablet (52px), and Mobile (40px)
 * without clipping or colliding with the subtitle below.
 */
export function computeHeroDoodleBounds(
  headX: number,
  headY: number,
  fontSize: number,
  wordmarkWidth: number,
  subY: number,
): HeroDoodleBounds {
  // Generous unclipped bleed in all 4 directions so click shockwaves & burst particles expand freely
  // across the Hero without ever clipping against the quad edges!
  const padLeft = Math.round(fontSize * 2.4);
  const padRight = Math.round(fontSize * 2.8);
  const padTop = Math.round(fontSize * 2.4);
  const padBottom = Math.round(fontSize * 2.6);

  const x = headX - padLeft;
  const y = headY - padTop;
  const w = Math.max(320, Math.round(wordmarkWidth + padLeft + padRight));
  const wordmarkBottomPx = Math.min(headY + Math.round(fontSize * 0.96), subY - Math.round(fontSize * 0.14)) - y;
  const h = Math.max(240, Math.round(padTop + fontSize + padBottom));

  return {
    x,
    y,
    w,
    h,
    wordmarkLeftNorm: padLeft / w,
    wordmarkRightNorm: (padLeft + wordmarkWidth) / w,
    wordmarkMidYNorm: (padTop + fontSize * 0.48) / h,
    wordmarkBottomNorm: wordmarkBottomPx / h,
  };
}
