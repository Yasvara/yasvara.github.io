import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRAND_EASTER_EGG_WINDOW_MS,
  createBrandEasterEggState,
  stepBrandEasterEgg,
} from './brandEasterEgg';

test('stepBrandEasterEgg follows AOSP 7-tap Build Number countdown and triggers cleanly on tap 7', () => {
  let state = createBrandEasterEggState();
  let t = 1000;

  // Taps 1 & 2 are silent
  for (let i = 1; i <= 2; i++) {
    const res = stepBrandEasterEgg(state, t, true);
    state = res.nextState;
    assert.equal(res.triggered, false);
    assert.equal(res.toast, null);
    assert.equal(state.taps, i);
    t += 220;
  }

  // Taps 3..6 emit exact countdown toasts
  const expectedToasts = [
    '4 taps away from Yasvara Mode',
    '3 taps away from Yasvara Mode',
    '2 taps away from Yasvara Mode',
    '1 tap away from Yasvara Mode',
  ];
  for (let i = 0; i < expectedToasts.length; i++) {
    const res = stepBrandEasterEgg(state, t, true);
    state = res.nextState;
    assert.equal(res.triggered, false);
    assert.equal(res.toast, expectedToasts[i]);
    t += 250;
  }

  // Tap 7 unlocks the Yasvara Easter egg and resets streak
  const unlock = stepBrandEasterEgg(state, t, true);
  assert.equal(unlock.triggered, true);
  assert.equal(unlock.remaining, 0);
  assert.match(unlock.toast ?? '', /Yasvara 17\.0 Easter Egg/);
  assert.equal(unlock.nextState.taps, 0);
  assert.equal(unlock.nextState.unlockedCount, 1);
});

test('stepBrandEasterEgg resets streak after timeout or when not at top of Home', () => {
  let state = createBrandEasterEggState();
  state = stepBrandEasterEgg(state, 1000, true).nextState;
  state = stepBrandEasterEgg(state, 1200, true).nextState;
  state = stepBrandEasterEgg(state, 1400, true).nextState;
  assert.equal(state.taps, 3);

  // Exceeding tap window restarts cleanly at tap 1
  const expired = stepBrandEasterEgg(state, 1400 + BRAND_EASTER_EGG_WINDOW_MS + 100, true);
  assert.equal(expired.nextState.taps, 1);
  assert.equal(expired.toast, null);

  // Navigating from another tab or scrolled page resets streak to 0
  const away = stepBrandEasterEgg(expired.nextState, 5000, false);
  assert.equal(away.nextState.taps, 0);
  assert.equal(away.triggered, false);
});
