export interface BrandEasterEggState {
  taps: number;
  lastTapMs: number;
  unlockedCount: number;
}

export interface BrandEasterEggResult {
  readonly nextState: BrandEasterEggState;
  readonly triggered: boolean;
  readonly remaining: number;
  readonly toast: string | null;
}

export const BRAND_EASTER_EGG_TARGET_TAPS = 7;
export const BRAND_EASTER_EGG_WINDOW_MS = 2400;

export function createBrandEasterEggState(): BrandEasterEggState {
  return {
    taps: 0,
    lastTapMs: 0,
    unlockedCount: 0,
  };
}

export function resetBrandEasterEggTaps(state: BrandEasterEggState): BrandEasterEggState {
  if (state.taps === 0) return state;
  return {
    taps: 0,
    lastTapMs: 0,
    unlockedCount: state.unlockedCount,
  };
}

/**
 * Pure Android Settings Build-Number style 7-tap Easter egg state machine for the
 * `Yasvara AOSP` navbar brand wordmark:
 * - Taps 1..2: silent tactile bounce + ripple (avoids noisy toasts on casual double-clicks)
 * - Taps 3..6: authentic countdown toast ("4 taps away from Yasvara Mode", ...)
 * - Tap 7: triggers the Yasvara 17.0 Easter egg (theme wave + boot reveal + 3D phone spin)
 */
export function stepBrandEasterEgg(
  state: BrandEasterEggState,
  nowMs: number,
  atHomeTop: boolean,
): BrandEasterEggResult {
  if (!atHomeTop) {
    return {
      nextState: resetBrandEasterEggTaps(state),
      triggered: false,
      remaining: BRAND_EASTER_EGG_TARGET_TAPS,
      toast: null,
    };
  }

  const withinWindow = state.taps > 0 && nowMs - state.lastTapMs <= BRAND_EASTER_EGG_WINDOW_MS;
  const nextTaps = withinWindow ? state.taps + 1 : 1;

  if (nextTaps >= BRAND_EASTER_EGG_TARGET_TAPS) {
    return {
      nextState: {
        taps: 0,
        lastTapMs: 0,
        unlockedCount: state.unlockedCount + 1,
      },
      triggered: true,
      remaining: 0,
      toast: 'Yasvara 17.0 Easter Egg · CLO QSSI unlocked',
    };
  }

  const remaining = BRAND_EASTER_EGG_TARGET_TAPS - nextTaps;
  const toast =
    nextTaps >= 3
      ? `${remaining} ${remaining === 1 ? 'tap' : 'taps'} away from Yasvara Mode`
      : null;

  return {
    nextState: {
      taps: nextTaps,
      lastTapMs: nowMs,
      unlockedCount: state.unlockedCount,
    },
    triggered: false,
    remaining,
    toast,
  };
}
