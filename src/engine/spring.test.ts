import test from 'node:test';
import assert from 'node:assert/strict';
import { Spring, SPRING_PRESETS } from './spring';

test('expressiveSpatial spring converges smoothly to target and settles', () => {
  const s = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  s.setTarget(100);
  let active = true;
  for (let i = 0; i < 240; i++) {
    active = s.step(1 / 60);
    assert.ok(Number.isFinite(s.value), 'spring value must stay finite');
    if (!active) break;
  }
  assert.equal(active, false, 'spring should settle within 4 seconds');
  assert.equal(s.value, 100);
});

test('spring stays stable under large frame dt spikes (sub-stepping)', () => {
  const s = new Spring(0, SPRING_PRESETS.snappy);
  s.setTarget(1);
  for (let i = 0; i < 40; i++) {
    s.step(0.05);
    assert.ok(Math.abs(s.value) < 5, `spring diverged: ${s.value}`);
  }
  assert.ok(Math.abs(s.value - 1) < 0.01);
});

test('reducedMotion snaps spring immediately to target', () => {
  const s = new Spring(10, SPRING_PRESETS.liquidNav);
  s.setTarget(420);
  const moved = s.step(0.016, true);
  assert.equal(moved, true);
  assert.equal(s.value, 420);
  assert.equal(s.velocity, 0);
  assert.equal(s.step(0.016, true), false);
});

test('rubber and expressiveSpatial springs exhibit crisp elastic overshoot and settle cleanly', () => {
  for (const [name, cfg] of [
    ['rubber', SPRING_PRESETS.rubber],
    ['expressiveSpatial', SPRING_PRESETS.expressiveSpatial],
    ['liquidNav', SPRING_PRESETS.liquidNav],
  ] as const) {
    const s = new Spring(0, cfg);
    s.setTarget(1);
    let peak = 0;
    let active = true;
    for (let i = 0; i < 180; i++) {
      active = s.step(1 / 60);
      if (s.value > peak) peak = s.value;
      if (!active) break;
    }
    assert.ok(peak > 1.08 && peak < 1.35, `${name} should exhibit elastic rubber overshoot, got peak=${peak}`);
    assert.equal(active, false, `${name} should settle cleanly within 3s`);
    assert.equal(s.value, 1);
  }
});
