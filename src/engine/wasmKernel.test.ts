import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleYasvaraWasm,
  SDF_FLOATS_PER_INSTANCE,
  SIMD_HIT_GROUP_FLOATS,
  SIMD_SPRING_GROUP_FLOATS,
  YasvaraWasmKernel,
} from './wasmKernel';

test('hand-written WAT scalar kernel validates and stays under 1 KiB', () => {
  const bytes = assembleYasvaraWasm(false);
  assert.equal(WebAssembly.validate(bytes as BufferSource), true, 'Scalar WASM binary must pass WebAssembly.validate');
  assert.ok(bytes.byteLength > 200 && bytes.byteLength < 1024, `expected scalar WAT binary < 1 KiB, got ${bytes.byteLength}B`);
});

test('hand-written WAT SIMD 128-bit kernel validates and stays compact under 4 KiB', () => {
  const bytes = assembleYasvaraWasm(true);
  assert.equal(WebAssembly.validate(bytes as BufferSource), true, 'SIMD 128-bit WASM binary must pass WebAssembly.validate');
  assert.ok(bytes.byteLength > 1500 && bytes.byteLength < 4096, `expected SIMD128 WAT binary < 4 KiB, got ${bytes.byteLength}B`);
  const k = new YasvaraWasmKernel();
  assert.equal(k.simdEnabled, true, 'runtime should enable W3C SIMD 128-bit path');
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

test('WAT SIMD step_springs_simd4 converges 4 springs in parallel', () => {
  const k = new YasvaraWasmKernel();
  assert.equal(k.simdEnabled, true);
  const mem = k.simdSpringMem;
  const targets = [1.0, -0.5, 2.5, 0.25];
  mem.set([0, 0, 0, 0], 0);
  mem.set([0, 0, 0, 0], 4);
  mem.set(targets, 8);
  mem.set([320, 280, 360, 300], 12);
  mem.set([26, 24, 28, 25], 16);
  mem.set([1, 1, 1, 1], 20);
  assert.equal(SIMD_SPRING_GROUP_FLOATS, 24);

  let active = true;
  let steps = 0;
  while (active && steps < 300) {
    active = k.stepSpringsSimd4(1, 1 / 60);
    steps++;
  }
  assert.equal(active, false, 'SIMD 4-wide springs should settle cleanly');
  for (let i = 0; i < 4; i++) {
    assert.ok(Math.abs(mem[i] - targets[i]) < 1e-4, `lane ${i} converged to ${mem[i]}, expected ${targets[i]}`);
    assert.equal(mem[4 + i], 0, `lane ${i} velocity zeroed on settle`);
  }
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

test('WAT SIMD128 step_scroll_f64x2 eases 64-bit scroll and overshoot in parallel', () => {
  const k = new YasvaraWasmKernel();
  assert.equal(k.simdEnabled, true);
  k.scrollMemF64[0] = 0;
  k.scrollMemF64[1] = 48;
  k.scrollMemF64[2] = 1280;
  k.scrollMemF64[3] = 0;
  k.scrollMemF64[4] = 0;

  let active = true;
  let steps = 0;
  while (active && steps < 480) {
    active = k.stepScrollF64x2(1 / 120, 13.5, false);
    steps++;
  }
  assert.equal(active, false, 'SIMD64x2 scroll should settle cleanly');
  assert.equal(k.scrollMemF64[0], 1280);
  assert.equal(k.scrollMemF64[1], 0);
  assert.equal(k.scrollMemF64[4], 0);
});

test('WAT SIMD128 step_cursor_f64x2 stays unconditionally stable at both 120Hz and 25fps', () => {
  const k = new YasvaraWasmKernel();
  assert.equal(k.simdEnabled, true);
  for (const dt of [1 / 120, 1 / 25]) {
    k.cursorMemF64.set([0, 0, 0, 0, 640, 360, 14, 0, 20, 1, 0, 0, 1, 1], 0);
    let active = true;
    let steps = 0;
    while (active && steps < 300) {
      active = k.stepCursorF64x2(dt, 620, 44, false);
      steps++;
    }
    assert.equal(active, false, `cursor spring must settle cleanly at dt=${dt}`);
    assert.equal(k.cursorMemF64[0], 640);
    assert.equal(k.cursorMemF64[1], 360);
    assert.equal(k.cursorMemF64[6], 20);
    assert.equal(k.cursorMemF64[7], 1);
    assert.equal(k.cursorMemF64[10], 1);
  }
});

test('WAT SIMD128 step_kaca_parallax_f64x2 and compute_kaca_light_f64x2 settle and normalize accurately', () => {
  const k = new YasvaraWasmKernel();
  assert.equal(k.simdEnabled, true);
  k.kacaParallaxMemF64.set([0, 0, 0.75, -0.5, 0, 0, 400, 250, 0, 0, 1, 0], 0);

  let active = true;
  let steps = 0;
  while (active && steps < 400) {
    active = k.stepKacaParallaxF64x2(1 / 60, false);
    steps++;
  }
  assert.equal(active, false);
  assert.equal(k.kacaParallaxMemF64[0], 0.75);
  assert.equal(k.kacaParallaxMemF64[1], -0.5);
  assert.equal(k.kacaParallaxMemF64[4], 400);
  assert.equal(k.kacaParallaxMemF64[5], 250);
  assert.equal(k.kacaParallaxMemF64[8], 1);

  k.computeKacaLightF64x2(0.5, -0.25);
  const lx = k.kacaLightMemF64[0];
  const ly = k.kacaLightMemF64[1];
  assert.ok(Math.abs(Math.hypot(lx, ly) - 1.0) < 1e-5, 'light vector must be unit normalized');
});

test('WAT SIMD128 cull_and_pack_sdf_simd128 culls offscreen instances and compacts 112B structs via v128', () => {
  const k = new YasvaraWasmKernel();
  assert.equal(k.simdEnabled, true);
  const buf = k.sdfBuffer;
  buf.fill(0);

  const writeInst = (idx: number, x: number, y: number, w: number, h: number, tag: number) => {
    const o = idx * SDF_FLOATS_PER_INSTANCE;
    buf[o + 0] = x;
    buf[o + 1] = y;
    buf[o + 2] = w;
    buf[o + 3] = h;
    buf[o + 27] = tag; // last float of 112-byte instance to verify full 7x v128 copy
  };

  writeInst(0, -400, 100, 100, 50, 101); // offscreen left -> CULLED
  writeInst(1, 120, 200, 300, 80, 202);  // visible -> KEPT at slot 0
  writeInst(2, 100, -300, 100, 50, 303); // offscreen top -> CULLED
  writeInst(3, 1600, 200, 120, 60, 404); // offscreen right -> CULLED
  writeInst(4, 500, 1100, 120, 60, 505); // offscreen bottom -> CULLED
  writeInst(5, 1410, 880, 100, 50, 606); // barely inside +36 margin -> KEPT at slot 1

  const visible = k.cullAndPackSdfSimd128(6, 1440, 900, 36);
  assert.equal(visible, 2, 'exactly 2 of 6 instances should survive SIMD128 frustum culling');
  assert.equal(buf[0 * SDF_FLOATS_PER_INSTANCE + 0], 120);
  assert.equal(buf[0 * SDF_FLOATS_PER_INSTANCE + 27], 202);
  assert.equal(buf[1 * SDF_FLOATS_PER_INSTANCE + 0], 1410);
  assert.equal(buf[1 * SDF_FLOATS_PER_INSTANCE + 27], 606);
});

test('WAT SIMD128 solve_kaca_craft_simd128 evaluates 4-lane formation curves in f32x4', () => {
  const k = new YasvaraWasmKernel();
  assert.equal(k.simdEnabled, true);

  k.solveKacaCraftSimd128(0.0, 1.0);
  assert.ok(Math.abs(k.kacaUniformMemF32[0] - 0.0) < 1e-5);
  assert.ok(Math.abs(k.kacaUniformMemF32[1] - 0.14) < 1e-4);
  assert.ok(Math.abs(k.kacaUniformMemF32[2] - 0.28) < 1e-4);
  assert.ok(Math.abs(k.kacaUniformMemF32[3] - 0.65) < 1e-4);

  k.solveKacaCraftSimd128(1.0, 1.0);
  assert.ok(Math.abs(k.kacaUniformMemF32[0] - 1.0) < 1e-5);
  assert.ok(Math.abs(k.kacaUniformMemF32[1] - 1.0) < 1e-4);
  assert.ok(Math.abs(k.kacaUniformMemF32[2] - 1.0) < 1e-4);
  assert.ok(Math.abs(k.kacaUniformMemF32[3] - 0.0) < 1e-5);
  assert.ok(Math.abs(k.kacaUniformMemF32[4] - 0.0) < 1e-5);
});

test('WAT scalar hit_test returns top-most overlapping rect index or -1', () => {
  const k = new YasvaraWasmKernel();
  k.hitMem.set([10, 10, 100, 100, 50, 50, 100, 100], 0);
  assert.equal(k.hitTest(20, 20, 2), 0);
  assert.equal(k.hitTest(60, 60, 2), 1);
  assert.equal(k.hitTest(200, 200, 2), -1);
});

test('WAT SIMD hit_test_simd4 scans 4 AABBs per v128 vector in top-most order', () => {
  const k = new YasvaraWasmKernel();
  assert.equal(k.simdEnabled, true);
  assert.equal(SIMD_HIT_GROUP_FLOATS, 16);
  const m = k.simdHitMem;
  m.fill(0);

  m.set([10, 50, 200, 250], 0);
  m.set([10, 50, 10, 10], 4);
  m.set([110, 150, 300, 350], 8);
  m.set([110, 150, 110, 110], 12);

  m.set([60, 1e9, 1e9, 1e9], 16);
  m.set([60, 1e9, 1e9, 1e9], 20);
  m.set([90, -1e9, -1e9, -1e9], 24);
  m.set([90, -1e9, -1e9, -1e9], 28);

  assert.equal(k.hitTestSimd4(20, 20, 5), 0);
  assert.equal(k.hitTestSimd4(120, 120, 5), 1);
  assert.equal(k.hitTestSimd4(75, 75, 5), 4);
  assert.equal(k.hitTestSimd4(220, 50, 5), 2);
  assert.equal(k.hitTestSimd4(280, 50, 5), 3);
  assert.equal(k.hitTestSimd4(500, 500, 5), -1);
});

test('WAT SIMD oklab_to_linear_simd4 converts 4 Material You Oklab colors accurately', () => {
  const k = new YasvaraWasmKernel();
  assert.equal(k.simdEnabled, true);
  const L = [0.65, 0.45, 0.85, 0.55];
  const a = [-0.08, 0.09, -0.02, -0.05];
  const b = [0.06, -0.07, 0.04, -0.06];

  k.simdOklabMem.set(L, 0);
  k.simdOklabMem.set(a, 4);
  k.simdOklabMem.set(b, 8);
  k.oklabToLinearSimd4();

  for (let i = 0; i < 4; i++) {
    const l_ = L[i] + 0.3963377774 * a[i] + 0.2158037573 * b[i];
    const m_ = L[i] - 0.1055613458 * a[i] - 0.0638541728 * b[i];
    const s_ = L[i] - 0.0894841775 * a[i] - 1.2914855480 * b[i];
    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;
    const refR = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    const refG = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    const refB = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

    assert.ok(Math.abs(k.simdOklabMem[12 + i] - refR) < 1e-4, `lane ${i} R mismatch`);
    assert.ok(Math.abs(k.simdOklabMem[16 + i] - refG) < 1e-4, `lane ${i} G mismatch`);
    assert.ok(Math.abs(k.simdOklabMem[20 + i] - refB) < 1e-4, `lane ${i} B mismatch`);
  }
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
