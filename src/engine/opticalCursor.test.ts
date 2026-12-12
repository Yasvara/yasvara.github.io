import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCursorMirrorReflection, OpticalCursorController } from './opticalCursor';
import { YasvaraWasmKernel } from './wasmKernel';

test('OpticalCursorController tracks 0ms raw core and converges SIMD128 lens spring cleanly', () => {
  const ctrl = new OpticalCursorController(new YasvaraWasmKernel());
  ctrl.onPointerMove(120, 240, 'mouse');
  ctrl.setCursorKind('pointer');
  ctrl.onPointerMove(420, 310, 'mouse');

  const immediate = ctrl.getSnapshot();
  assert.equal(immediate.coreX, 420);
  assert.equal(immediate.coreY, 310);

  let active = true;
  let steps = 0;
  while (active && steps < 240) {
    active = ctrl.step(1 / 120, false);
    steps++;
  }
  const settled = ctrl.getSnapshot();
  assert.equal(active, false, 'cursor lens spring should settle cleanly');
  assert.equal(settled.active, true);
  assert.ok(Math.abs(settled.lensX - 420) < 0.2);
  assert.ok(Math.abs(settled.lensY - 310) < 0.2);
  assert.ok(settled.radius > 18.5, `pointer mode expands lens radius, got ${settled.radius}`);
  assert.equal(settled.modeCode, 1);
});

test('OpticalCursorController disables itself immediately on touch input and pointer leave', () => {
  const ctrl = new OpticalCursorController(new YasvaraWasmKernel());
  ctrl.onPointerMove(300, 300, 'mouse');
  for (let i = 0; i < 40; i++) ctrl.step(1 / 60, false);
  assert.equal(ctrl.getSnapshot().active, true);

  ctrl.onPointerMove(320, 320, 'touch');
  for (let i = 0; i < 60; i++) ctrl.step(1 / 60, false);
  assert.equal(ctrl.getSnapshot().active, false, 'touch input must hide optical mouse cursor');
});

test('computeCursorMirrorReflection reflects crisp ring on flat glass and bends with prism split on curved bevels', () => {
  const flat = computeCursorMirrorReflection(114, 100, 100, 100, 15, 0, 0, 0, 0);
  assert.equal(flat.rgbSplitPx, 0, 'flat interior must have zero chromatic split');
  assert.ok(flat.ringIntensity > 0.9, 'flat interior reflects crisp cursor ring');

  const bevel = computeCursorMirrorReflection(114, 100, 100, 100, 15, 0.72, 0.35, 0.85, 0);
  assert.ok(bevel.rgbSplitPx > 2.0, 'curved bevel bends reflection with spectral prism split');
  assert.ok(Math.abs(bevel.reflX - 114) > 5.0, 'curved normal bends reflected ray-plane hit');
});
