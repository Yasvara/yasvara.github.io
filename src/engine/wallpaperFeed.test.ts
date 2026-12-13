import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendWallpaperFeedBatch,
  createInitialWallpaperFeed,
  WALLPAPER_FEED_BATCH_COUNT,
  WALLPAPER_FEED_FILTERS,
  WALLPAPER_FEED_INITIAL_COUNT,
  WALLPAPER_VIEW_MODES,
} from './wallpaperFeed';

test('default Explore feed curates 12 diverse wallpapers spanning all 4 engines and new themes', () => {
  assert.deepEqual(
    WALLPAPER_VIEW_MODES.map((m) => m.id),
    ['explore', 'studio'],
  );
  assert.equal(WALLPAPER_FEED_FILTERS.length, 5);

  const feed = createInitialWallpaperFeed('all', 0, WALLPAPER_FEED_INITIAL_COUNT);
  assert.equal(feed.length, 12);

  const engines = new Set(feed.map((item) => item.config.engine));
  assert.deepEqual(Array.from(engines).sort(), ['caustic', 'expressive', 'glass', 'paper']);

  const themeIds = new Set(feed.map((item) => item.themeId));
  assert.equal(themeIds.size, 12, 'first 12 wallpapers should all be distinct themes');
  assert.ok(themeIds.has('pap-origami-fold'));
  assert.ok(themeIds.has('gls-dichroic-lens'));
  assert.ok(themeIds.has('cau-bio-reef'));
});

test('engine filter restricts feed exclusively to that engine across all 6 variants', () => {
  for (const engine of ['expressive', 'paper', 'glass', 'caustic'] as const) {
    const feed = createInitialWallpaperFeed(engine, 0, 12);
    assert.equal(feed.length, 12);
    assert.ok(feed.every((item) => item.config.engine === engine));
    const variants = new Set(feed.slice(0, 6).map((item) => item.config.variant));
    assert.equal(variants.size, 6, `${engine} filter should cover all 6 variants in first 6 cards`);
  }
});

test('appendWallpaperFeedBatch grows feed endlessly with unique IDs and distinct subsequent variations', () => {
  const initial = createInitialWallpaperFeed('all', 0, 12);
  const batch1 = appendWallpaperFeedBatch(initial, 'all', 0, WALLPAPER_FEED_BATCH_COUNT);
  assert.equal(batch1.length, 20);
  const batch2 = appendWallpaperFeedBatch(batch1, 'all', 0, WALLPAPER_FEED_BATCH_COUNT);
  assert.equal(batch2.length, 28);

  const uniqueIds = new Set(batch2.map((i) => i.id));
  assert.equal(uniqueIds.size, 28, 'every endless card should have a unique cache ID');

  // After first 24 curated themes, pass 2 generates fresh randomized seeds
  const card0 = batch2[0];
  const card24 = batch2[24];
  assert.notEqual(card0.id, card24.id);
  assert.notEqual(card0.seedCode, card24.seedCode);
});

test('shuffling with a non-zero session seed produces fresh non-default compositions', () => {
  const defaultFeed = createInitialWallpaperFeed('all', 0, 12);
  const shuffledFeed = createInitialWallpaperFeed('all', 0x77b4c9, 12);
  assert.notDeepEqual(
    defaultFeed.map((i) => i.seedCode),
    shuffledFeed.map((i) => i.seedCode),
  );
});
