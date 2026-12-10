import test from 'node:test';
import assert from 'node:assert/strict';
import { FEATURE_CATALOG, filterFeatures, isFeatureSearchActive } from './featureSearch';

test('FEATURE_CATALOG indexes framefx, core, subsystem, and security entries', () => {
  assert.ok(FEATURE_CATALOG.length >= 16);
  const categories = new Set(FEATURE_CATALOG.map((f) => f.category));
  assert.deepEqual([...categories].sort(), ['core', 'framefx', 'security', 'subsystem']);
});

test('filterFeatures matches multi-token queries across framefx, games, audio, and privacy', () => {
  const luwes = filterFeatures('luwes');
  assert.ok(luwes.length >= 1);
  assert.equal(luwes[0].id, 'framefx-luwes');

  const genshin = filterFeatures('genshin 120');
  assert.ok(genshin.some((f) => f.id === 'framefx-lepas'));

  const audio = filterFeatures('audio', 'subsystem');
  assert.ok(audio.some((f) => f.id === 'bento-nada'));
  assert.ok(audio.every((f) => f.category === 'subsystem'));

  const empty = filterFeatures('xyznonexistenttoken123');
  assert.equal(empty.length, 0);
});

test('isFeatureSearchActive accurately reflects query and category chip state', () => {
  assert.equal(isFeatureSearchActive('', 'all'), false);
  assert.equal(isFeatureSearchActive('   ', 'all'), false);
  assert.equal(isFeatureSearchActive('rust', 'all'), true);
  assert.equal(isFeatureSearchActive('', 'framefx'), true);
});
