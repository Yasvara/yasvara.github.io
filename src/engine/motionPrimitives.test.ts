import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeLiquidCapsule,
  computeNavScrollMorph,
  computeNavScrollTarget,
  computeTactileTransform,
  evaluateRippleCurve,
  lerpRgba,
  stepInertialFling,
  TouchVelocityTracker,
} from './motionPrimitives';

test('lerpRgba smoothly interpolates colors without binary snapping', () => {
  const a = [0.2, 0.4, 0.6, 0.5] as const;
  const b = [0.8, 0.8, 1.0, 1.0] as const;
  const mid = lerpRgba(a, b, 0.5);
  assert.ok(Math.abs(mid[0] - 0.5) < 1e-6);
  assert.ok(Math.abs(mid[1] - 0.6) < 1e-6);
  assert.ok(Math.abs(mid[2] - 0.8) < 1e-6);
  assert.ok(Math.abs(mid[3] - 0.75) < 1e-6);
  assert.deepEqual(lerpRgba(a, b, 0), a);
  assert.deepEqual(lerpRgba(a, b, 1), b);
});

test('computeNavScrollMorph transitions continuously from 0 to 1 without popping at 12px', () => {
  const t0 = computeNavScrollTarget(0);
  const t12 = computeNavScrollTarget(12);
  const t28 = computeNavScrollTarget(28);
  const t80 = computeNavScrollTarget(80);

  assert.equal(t0, 0);
  assert.ok(t12 > 0.15 && t12 < 0.3, `Expected gentle morph at 12px, got ${t12}`);
  assert.ok(t28 > 0.45 && t28 < 0.55);
  assert.equal(t80, 1);

  const m0 = computeNavScrollMorph(t0);
  const mMid = computeNavScrollMorph(t28);
  const mFull = computeNavScrollMorph(t80);

  assert.equal(m0.blurActive, false);
  assert.equal(m0.pillAlpha, 0);
  assert.equal(mMid.blurActive, true);
  assert.ok(mMid.pillAlpha > 0.35 && mMid.pillAlpha < 0.65);
  assert.ok(mMid.glassStrength > 0.35 && mMid.glassStrength < 0.65);
  assert.ok(mFull.pillAlpha > 0.99);
  assert.ok(mFull.insetPx > mMid.insetPx && mMid.insetPx > m0.insetPx);
});

test('computeLiquidCapsule stretches across lead/trail gap and conserves volume', () => {
  const rest = computeLiquidCapsule(100, 100, 24, 6);
  assert.equal(rest.w, 24);
  assert.equal(rest.h, 6);
  assert.equal(rest.x, 88);

  const moving = computeLiquidCapsule(160, 110, 24, 6);
  assert.ok(moving.w > rest.w, 'Capsule should stretch when lead pulls ahead of trail');
  assert.ok(moving.h < rest.h, 'Capsule height should slim slightly during stretch');
  assert.ok(moving.stretchRatio > 0);
});

test('computeTactileTransform compresses scale with anisotropic rubber squash and pops on release rebound', () => {
  const rect = { x: 40, y: 80, w: 160, h: 48 };
  const rest = computeTactileTransform(rect, 0, 0, 24);
  const hovered = computeTactileTransform(rect, 1, 0, 24);
  const pressed = computeTactileTransform(rect, 1, 1, 24);
  const rebound = computeTactileTransform(rect, 1, -0.22, 24);

  assert.equal(rest.scale, 1);
  assert.ok(hovered.rect.y < rest.rect.y, 'Hover should apply subtle upward lift');
  assert.ok(pressed.scale < 0.98, 'Press should compress scale tactilely');
  assert.ok(pressed.scaleX > pressed.scaleY, 'Press should squash wider-than-tall like soft rubber');
  assert.ok(pressed.radius < rest.radius, 'Press should morph corners subtly tighter');
  assert.ok(rebound.scaleY > 1.01, 'Negative release spring overshoot should pop taller before settling');
});

test('evaluateRippleCurve expands with ease-out deceleration and fades smoothly', () => {
  const rStart = evaluateRippleCurve(0, 200);
  const rMid = evaluateRippleCurve(0.4, 200);
  const rEnd = evaluateRippleCurve(1, 200);
  assert.ok(rMid.radius > 140, 'Cubic ease-out should expand briskly early on');
  assert.ok(rMid.alpha < rStart.alpha && rMid.alpha > 0);
  assert.equal(rEnd.alpha, 0);
});

test('TouchVelocityTracker preserves fling velocity even with trailing 0-delta lift-off sample', () => {
  const tracker = new TouchVelocityTracker();
  tracker.push(14, 100);
  tracker.push(18, 116);
  tracker.push(22, 132);
  tracker.push(0, 142); // Android/iOS lift-off jitter sample

  const vel = tracker.computeVelocity(146);
  assert.ok(vel > 900, `Expected strong fling velocity despite trailing 0 sample, got ${vel}`);
});

test('TouchVelocityTracker returns 0 when finger pauses before lifting', () => {
  const tracker = new TouchVelocityTracker();
  tracker.push(20, 100);
  tracker.push(24, 116);

  const vel = tracker.computeVelocity(260); // 144ms stationary hold
  assert.equal(vel, 0);
});

test('stepInertialFling glides smoothly with exponential friction and triggers elastic edge bounce', () => {
  const state = { y: 100, velocity: 1400, overshoot: 0, active: true };
  let frames = 0;
  while (state.active && frames < 240) {
    stepInertialFling(state, 1 / 60, 2000);
    frames++;
  }
  assert.ok(state.y > 450, `Expected natural inertial glide distance, got y=${state.y}`);
  assert.equal(state.active, false);

  // Test hitting bottom boundary creates elastic overshoot
  const edgeState = { y: 1960, velocity: 1800, overshoot: 0, active: true };
  stepInertialFling(edgeState, 1 / 60, 2000);
  stepInertialFling(edgeState, 1 / 60, 2000);
  assert.equal(edgeState.y, 2000);
  assert.ok(edgeState.overshoot > 0, 'Hitting maxScroll during fling should transfer into elastic overshoot');
});
