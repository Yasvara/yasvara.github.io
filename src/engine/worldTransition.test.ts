import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMaxCornerRadius,
  createWorldWaveState,
  evaluateWorldWaveMetrics,
  stepWorldWave,
} from './worldTransition';

test('computeMaxCornerRadius always covers farthest viewport corner plus margin', () => {
  const r = computeMaxCornerRadius(360, 26, 390, 844, 96);
  const farthest = Math.hypot(360, 844 - 26);
  assert.ok(r >= farthest + 95, `expected ${r} >= ${farthest + 95}`);
});

test('stepWorldWave expands monotonically from tap origin and settles cleanly', () => {
  const st = createWorldWaveState(340, 28, 390, 844);
  let prevR = st.radius;
  let steps = 0;
  while (st.active && steps < 200) {
    stepWorldWave(st, 1 / 60);
    assert.ok(st.radius >= prevR, 'radius must expand monotonically');
    assert.ok(Number.isFinite(st.radius) && Number.isFinite(st.progress));
    prevR = st.radius;
    steps++;
  }
  assert.equal(st.active, false, 'wave must terminate cleanly');
  assert.equal(st.progress, 1);
  assert.ok(steps >= 18 && steps <= 120, `expected smooth ~0.3s-2s duration, got ${steps} frames`);
});

test('evaluateWorldWaveMetrics vanishes cleanly at endpoints and peaks smoothly mid-transition', () => {
  const start = evaluateWorldWaveMetrics(0);
  const mid = evaluateWorldWaveMetrics(0.45);
  const end = evaluateWorldWaveMetrics(1);

  assert.equal(start.rippleAmpPx, 0);
  assert.equal(start.refractionStrength, 0);
  assert.equal(start.causticAlpha, 0);

  assert.ok(mid.rippleAmpPx > 10, 'organic fluid wave should be expressive mid-transition');
  assert.ok(mid.refractionStrength > 0.7, 'optical lens refraction should peak mid-transition');
  assert.ok(mid.chromaStrength > 0.6, 'curved meniscus prism dispersion should peak mid-transition');
  assert.ok(mid.causticAlpha > 0.6, 'caustic rim should illuminate transition boundary');

  assert.equal(end.rippleAmpPx, 0);
  assert.equal(end.refractionStrength, 0);
  assert.equal(end.causticAlpha, 0);
});
