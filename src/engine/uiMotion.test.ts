import test from 'node:test';
import assert from 'node:assert/strict';
import { SdfIconId } from './sdfBatch';
import {
  DirectionalSwapController,
  evaluateIconMotion,
  LiquidBarController,
} from './uiMotion';

test('LiquidBarController initializes cleanly, stretches mid-flight, and stays clamped inside bar bounds', () => {
  const bar = new LiquidBarController();
  const tab0 = { x: 20, y: 10, w: 90, h: 36 };
  const tab2 = { x: 208, y: 10, w: 90, h: 36 };

  // First call snaps immediately with zero jump
  const firstActive = bar.stepToRect(tab0, 1 / 60, false);
  assert.equal(firstActive, false);
  const idleCap = bar.getClampedCapsule(20, 392, 36, 120);
  assert.ok(Math.abs(idleCap.x - 20) < 0.01);
  assert.ok(Math.abs(idleCap.w - 90) < 0.01);

  // Switch to tab 2 (e.g., Lapis -> Kelir) and step 3 frames
  let active = false;
  for (let i = 0; i < 3; i++) {
    active = bar.stepToRect(tab2, 1 / 60, false);
  }
  assert.equal(active, true);
  const midCap = bar.getClampedCapsule(20, 392, 36, 120);
  assert.ok(midCap.w > 92, `expected mid-flight liquid stretch > 92, got ${midCap.w}`);
  assert.ok(midCap.x >= 20 && midCap.x + midCap.w <= 392, 'capsule must stay inside bar bounds');

  // Settle cleanly onto tab 2
  for (let i = 0; i < 120; i++) {
    bar.stepToRect(tab2, 1 / 60, false);
  }
  const endCap = bar.getClampedCapsule(20, 392, 36, 120);
  assert.ok(Math.abs(endCap.x - 208) < 0.5);
  assert.ok(Math.abs(endCap.w - 90) < 0.5);
});

test('DirectionalSwapController tracks forward/backward direction and smoothly converges to resting frame', () => {
  const swap = new DirectionalSwapController();

  // Initial key starts settled
  assert.equal(swap.setState('lapis', 0), false);
  const t0 = swap.getTransform(24, 6);
  assert.equal(t0.offsetX, 0);
  assert.equal(t0.alpha, 1);

  // Moving forward Lapis (0) -> Kelir (2) enters from +X
  assert.equal(swap.setState('kelir', 2), true);
  const startFwd = swap.getTransform(24, 6);
  assert.equal(startFwd.direction, 1);
  assert.ok(startFwd.offsetX > 18);
  assert.ok(startFwd.alpha < 0.1);

  // Stepping frames progresses smoothly toward resting state
  for (let i = 0; i < 4; i++) {
    swap.step(1 / 60, false);
  }
  const midFwd = swap.getTransform(24, 6);
  assert.ok(midFwd.progress > 0.15 && midFwd.progress < 0.99);
  assert.ok(midFwd.alpha > startFwd.alpha);

  // Moving backward Kelir (2) -> Luwes (1) enters from -X
  assert.equal(swap.setState('luwes', 1), true);
  const startBack = swap.getTransform(24, 6);
  assert.equal(startBack.direction, -1);
  assert.ok(startBack.offsetX < -18);

  // Settles back to exact resting origin
  for (let i = 0; i < 120; i++) {
    swap.step(1 / 60, false);
  }
  const end = swap.getTransform(24, 6);
  assert.ok(Math.abs(end.offsetX) < 0.2);
  assert.equal(end.alpha, 1);
});

test('evaluateIconMotion animates Download, GitHub, Play, Copy, Close, Glass, and Chevron vector icons on hover', () => {
  const icons = [
    SdfIconId.Download,
    SdfIconId.GitHub,
    SdfIconId.Play,
    SdfIconId.Glass,
    SdfIconId.Copy,
    SdfIconId.ExternalArrow,
    SdfIconId.ChevronRight,
    SdfIconId.Close,
    SdfIconId.Search,
    SdfIconId.Android,
    SdfIconId.Vulkan,
    SdfIconId.PhoneOutline,
  ];

  for (const id of icons) {
    const idle = evaluateIconMotion(id, 0, 0, 1.2, false);
    const hovered = evaluateIconMotion(id, 1, 0, 1.2, false);
    assert.equal(idle.param, 0, `idle param should be 0 for icon ${id}`);
    assert.ok(hovered.param > 0.5, `hovered param should animate for icon ${id}, got ${hovered.param}`);
    assert.ok(hovered.scale > 1.04, `hovered icon ${id} should scale subtly`);
  }

  // GitHub tail wag & Download bounce evolve continuously over time while hovered
  const ghA = evaluateIconMotion(SdfIconId.GitHub, 1, 0, 0.0, false);
  const ghB = evaluateIconMotion(SdfIconId.GitHub, 1, 0, 0.22, false);
  assert.notEqual(ghA.param, ghB.param, 'GitHub vector icon should have live hover wave');

  // Press compresses scale cleanly
  const dlHover = evaluateIconMotion(SdfIconId.Download, 1, 0, 0.5, false);
  const dlPress = evaluateIconMotion(SdfIconId.Download, 1, 1, 0.5, false);
  assert.ok(dlPress.scale < dlHover.scale, 'Press should tactilely compress icon scale');
});
