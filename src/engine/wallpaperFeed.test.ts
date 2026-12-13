import assert from 'node:assert/strict';
import test from 'node:test';
import { WALLPAPER_ENGINES } from './wallpaperEngine';
import {
  appendWallpaperFeedBatch,
  createInitialWallpaperFeed,
  getStyleCountForFilter,
  WALLPAPER_EXPLORE_PALETTES,
  WALLPAPER_FEED_BATCH_COUNT,
  WALLPAPER_FEED_FILTERS,
  WALLPAPER_FEED_INITIAL_COUNT,
  WALLPAPER_VIEW_MODES,
} from './wallpaperFeed';

test('default Explore feed curates Genesis, Nusantara & Atelier showcase spanning diverse families across 15 filters & 13 colorways', () => {
  assert.deepEqual(
    WALLPAPER_VIEW_MODES.map((m) => m.id),
    ['explore', 'studio'],
  );
  assert.equal(WALLPAPER_FEED_FILTERS.length, 15);
  assert.equal(WALLPAPER_EXPLORE_PALETTES.length, 13);
  assert.equal(getStyleCountForFilter('all'), 130);
  assert.ok(getStyleCountForFilter('nusantara') >= 33);

  const feed = createInitialWallpaperFeed('all', 0, WALLPAPER_FEED_INITIAL_COUNT);
  assert.equal(feed.length, 12);

  const themeIds = new Set(feed.map((item) => item.themeId));
  assert.equal(themeIds.size, 12, 'first 12 wallpapers should all be distinct styles');
  assert.ok(themeIds.has('gen-infinite-dna'));
  assert.ok(themeIds.has('gen-csg-sculpture'));
  assert.ok(themeIds.has('gen-turing-coral'));
  assert.ok(themeIds.has('btk-parang-rusak'));
  assert.ok(themeIds.has('atl-domain-alchemy'));
  assert.ok(themeIds.has('sur-dream-portal'));
  assert.ok(themeIds.has('arc-raja-ampat'));
});

test('Explore colorway and tone overrides apply cleanly to all generated cards', () => {
  const feed = createInitialWallpaperFeed('nusantara', 0, 12, 'banda', 'light');
  assert.equal(feed.length, 12);
  assert.ok(feed.every((item) => item.config.paletteId === 'banda'));
  assert.ok(feed.every((item) => item.config.toneOverride === 'light'));
  assert.ok(feed.every((item) => item.id.endsWith('-banda-light')));
});

test('every one of the 10 family filters restricts feed exclusively to that family across all 10 variants', () => {
  for (const eng of WALLPAPER_ENGINES) {
    const feed = createInitialWallpaperFeed(eng.id, 0, 12);
    assert.equal(feed.length, 12);
    assert.equal(getStyleCountForFilter(eng.id), 10);
    assert.ok(feed.every((item) => item.config.engine === eng.id));
    const variants = new Set(feed.slice(0, 10).map((item) => item.config.variant));
    assert.equal(variants.size, 10, `${eng.id} filter should cover all 10 variants in first 10 cards`);
  }
});

test('appendWallpaperFeedBatch grows feed seamlessly with unique IDs and distinct variations beyond 100 styles', () => {
  const initial = createInitialWallpaperFeed('all', 0, 12);
  const batch1 = appendWallpaperFeedBatch(initial, 'all', 0, WALLPAPER_FEED_BATCH_COUNT);
  assert.equal(batch1.length, 12 + WALLPAPER_FEED_BATCH_COUNT);
  const batch2 = appendWallpaperFeedBatch(batch1, 'all', 0, WALLPAPER_FEED_BATCH_COUNT);
  assert.equal(batch2.length, 12 + WALLPAPER_FEED_BATCH_COUNT * 2);

  const uniqueIds = new Set(batch2.map((i) => i.id));
  assert.equal(uniqueIds.size, batch2.length, 'every endless card should have a unique cache ID');

  const big = appendWallpaperFeedBatch(initial, 'all', 0, 100);
  assert.equal(big.length, 112);
  assert.notEqual(big[0].seedCode, big[100].seedCode);
});

test('shuffling with a non-zero session seed produces fresh non-default compositions', () => {
  const defaultFeed = createInitialWallpaperFeed('all', 0, 12);
  const shuffledFeed = createInitialWallpaperFeed('all', 0x77b4c9, 12);
  assert.notDeepEqual(
    defaultFeed.map((i) => i.seedCode),
    shuffledFeed.map((i) => i.seedCode),
  );
});
