import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeHeroDoodleBounds,
  createHeroDoodleState,
  HERO_DOODLE_MORPH_COUNT,
  stepHeroDoodleState,
  triggerHeroDoodleMorph,
} from './heroDoodle';

test('triggerHeroDoodleMorph cycles all 4 Material 3 Expressive shapes and clamps click origin', () => {
  let state = createHeroDoodleState();
  assert.equal(state.morphIndex, 0);

  for (let i = 1; i <= HERO_DOODLE_MORPH_COUNT; i++) {
    state = triggerHeroDoodleMorph(state, 1.4, -0.3);
    assert.equal(state.morphIndex, i % HERO_DOODLE_MORPH_COUNT);
    assert.equal(state.pulseAge, 0);
    assert.equal(state.pulseOriginX, 0.95);
    assert.equal(state.pulseOriginY, 0.05);
  }
});

test('stepHeroDoodleState advances wave/spin faster on hover and settles cursor magnetism', () => {
  const idle = createHeroDoodleState();
  const hovered = createHeroDoodleState();

  for (let i = 0; i < 30; i++) {
    stepHeroDoodleState(idle, 1 / 60, 0, 0, 0, false);
    stepHeroDoodleState(hovered, 1 / 60, 1, 0.8, -0.5, false);
  }

  assert.ok(hovered.wavePhase > idle.wavePhase * 1.5);
  assert.ok(hovered.spinAngle > idle.spinAngle * 1.5);
  assert.ok(Math.abs(hovered.cursorNormX - 0.8) < 0.05);
  assert.ok(Math.abs(hovered.cursorNormY - -0.5) < 0.05);

  // Reduced motion zeroes magnetism immediately
  stepHeroDoodleState(hovered, 1 / 60, 1, 0.8, -0.5, true);
  assert.equal(hovered.cursorNormX, 0);
  assert.equal(hovered.cursorNormY, 0);
});

test('computeHeroDoodleBounds provides generous unclipped bleed while anchoring underline above subtitle', () => {
  const desktop = computeHeroDoodleBounds(170, 160, 68, 430, 248);
  // Generous unclipped shockwave canvas around title
  assert.ok(desktop.x <= 170 - 140);
  assert.ok(desktop.y <= 160 - 140);
  assert.ok(desktop.y + desktop.h >= 248 + 140);
  // Wordmark bottom anchor remains strictly above subtitle
  const bottomAnchorY = desktop.y + desktop.wordmarkBottomNorm * desktop.h;
  assert.ok(bottomAnchorY < 245);
  assert.ok(desktop.wordmarkLeftNorm > 0 && desktop.wordmarkRightNorm < 1);
});
