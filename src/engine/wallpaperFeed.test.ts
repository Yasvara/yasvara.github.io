import assert from 'node:assert/strict';
import test from 'node:test';
import { getThemesForEngine, WALLPAPER_ENGINES } from './wallpaperEngine';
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

test('default Explore feed curates Nusantara, Genesis & Atelier showcase spanning diverse families across 17 filters & 13 colorways', () => {
  assert.deepEqual(
    WALLPAPER_VIEW_MODES.map((m) => m.id),
    ['explore', 'studio'],
  );
  assert.equal(WALLPAPER_FEED_FILTERS.length, 17);
  assert.equal(WALLPAPER_EXPLORE_PALETTES.length, 13);
  assert.equal(getStyleCountForFilter('all'), 174);
  assert.ok(getStyleCountForFilter('nusantara') >= 77);

  const feed = createInitialWallpaperFeed('all', 0, WALLPAPER_FEED_INITIAL_COUNT);
  assert.equal(feed.length, 12);

  const themeIds = new Set(feed.map((item) => item.themeId));
  assert.equal(themeIds.size, 12, 'first 12 wallpapers should all be distinct styles');
  assert.ok(themeIds.has('way-garuda-wisnu-3d'));
  assert.ok(themeIds.has('pus-surya-majapahit'));
  assert.ok(themeIds.has('arc-kawah-ijen-bluefire'));
  assert.ok(themeIds.has('gen-infinite-dna'));
  assert.ok(themeIds.has('btk-parang-rusak'));
  assert.ok(themeIds.has('atl-domain-alchemy'));
  assert.ok(themeIds.has('arc-raja-ampat'));
});

test('Explore colorway and tone overrides apply cleanly to all generated cards', () => {
  const feed = createInitialWallpaperFeed('nusantara', 0, 12, 'banda', 'light');
  assert.equal(feed.length, 12);
  assert.ok(feed.every((item) => item.config.paletteId === 'banda'));
  assert.ok(feed.every((item) => item.config.toneOverride === 'light'));
  assert.ok(feed.every((item) => item.id.endsWith('-banda-light')));
});

test('every one of the 15 family filters restricts feed exclusively to that family across all its variants', () => {
  for (const eng of WALLPAPER_ENGINES) {
    const expectedCount = getThemesForEngine(eng.id).length;
    const feed = createInitialWallpaperFeed(eng.id, 0, expectedCount);
    assert.equal(feed.length, expectedCount);
    assert.equal(getStyleCountForFilter(eng.id), expectedCount);
    assert.ok(feed.every((item) => item.config.engine === eng.id));
    const variants = new Set(feed.map((item) => item.config.variant));
    assert.equal(variants.size, expectedCount, `${eng.id} filter should cover all ${expectedCount} variants`);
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

test('Explore search query and saved-favorites filters match cleanly without duplicating or dividing by zero', () => {
  const borobudur = createInitialWallpaperFeed('all', 0, 12, 'curated', 'auto', 'borobudur');
  assert.ok(borobudur.length >= 2, 'borobudur search should match multiple heritage shaders');
  assert.ok(borobudur.every((item) => `${item.themeLabel} ${item.themeId}`.toLowerCase().includes('borobudur')));
  // Appending to a fully satisfied search result must not duplicate items
  const afterAppend = appendWallpaperFeedBatch(borobudur, 'all', 0, 8, 'curated', 'auto', 'borobudur');
  assert.equal(afterAppend.length, borobudur.length);

  const empty = createInitialWallpaperFeed('all', 0, 12, 'curated', 'auto', 'zzzxxyyynomatch');
  assert.equal(empty.length, 0);
  assert.equal(getStyleCountForFilter('all', 'zzzxxyyynomatch'), 0);

  const saved = new Set(['way-garuda-wisnu-3d', 'arc-kawah-ijen-bluefire']);
  const savedFeed = createInitialWallpaperFeed('all', 0, 12, 'curated', 'auto', '', true, saved);
  assert.equal(savedFeed.length, 2);
  assert.deepEqual(
    savedFeed.map((i) => i.themeId).sort(),
    ['arc-kawah-ijen-bluefire', 'way-garuda-wisnu-3d'],
  );
  assert.equal(getStyleCountForFilter('all', '', true, saved), 2);
});

