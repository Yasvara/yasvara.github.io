import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleYasvaraWasm, YasvaraWasmKernel } from './wasmKernel';

test('hand-written WAT kernel validates as standard WebAssembly and stays under 1 KiB', () => {
  const bytes = assembleYasvaraWasm();
  assert.equal(WebAssembly.validate(bytes as BufferSource), true, 'WASM binary must pass WebAssembly.validate');
  assert.ok(bytes.byteLength > 200 && bytes.byteLength < 1024, `expected compact WAT binary < 1 KiB, got ${bytes.byteLength}B`);
});

test('WAT step_spring converges smoothly and settles to idle', () => {
  const k = new YasvaraWasmKernel();
  const slot = k.allocSpringSlot(0, 320, 26, 1.0);
  k.springMem[slot * 8 + 2] = 1.0;

  let active = true;
  let steps = 0;
  while (active && steps < 240) {
    active = k.stepSpring(slot, 1 / 60, false);
    steps++;
  }
  assert.equal(active, false, 'WAT spring should settle cleanly');
  assert.ok(Math.abs(k.springMem[slot * 8 + 0] - 1.0) < 1e-4);
  assert.equal(k.springMem[slot * 8 + 1], 0);
});

test('WAT step_scroll eases smoothly and decays overshoot to zero', () => {
  const k = new YasvaraWasmKernel();
  k.scrollMem[0] = 0;
  k.scrollMem[1] = 800;
  k.scrollMem[2] = 0;
  k.scrollMem[3] = 40;

  let active = true;
  let steps = 0;
  while (active && steps < 240) {
    active = k.stepScroll(1 / 60, 13.5, false);
    steps++;
  }
  assert.equal(active, false);
  assert.equal(k.scrollMem[0], 800);
  assert.equal(k.scrollMem[3], 0);
});

test('WAT hit_test returns top-most overlapping rect index or -1', () => {
  const k = new YasvaraWasmKernel();
  // Rect 0: [10, 10, 100, 100], Rect 1: [50, 50, 100, 100]
  k.hitMem.set([10, 10, 100, 100, 50, 50, 100, 100], 0);
  assert.equal(k.hitTest(20, 20, 2), 0);
  assert.equal(k.hitTest(60, 60, 2), 1);
  assert.equal(k.hitTest(200, 200, 2), -1);
});

test('WAT saring_hash32 produces deterministic 8-bit XOR-8 fingerprints', () => {
  const k = new YasvaraWasmKernel();
  const h1 = k.saringHash32(0x6164732e, 0x636f6d00, 0x9e3779b9);
  const h2 = k.saringHash32(0x6164732e, 0x636f6d00, 0x9e3779b9);
  const h3 = k.saringHash32(0x79617376, 0x61726100, 0x9e3779b9);
  assert.equal(h1, h2);
  assert.ok(h1 >= 0 && h1 <= 255);
  assert.ok(h3 >= 0 && h3 <= 255);
  assert.notEqual(h1, h3);
});
