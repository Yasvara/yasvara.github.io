import assert from 'node:assert/strict';
import test from 'node:test';
import { generateM3Palette } from './m3Color';
import {
  buildThemePreviewConfig,
  buildWallpaperFilename,
  clampExportDimensions,
  computePreviewFrameRect,
  createConfigForTheme,
  decodeSeedCode,
  DEFAULT_WALLPAPER_CONFIG,
  deriveWallpaperShaderParams,
  deserializeWallpaperConfig,
  encodeSeedCode,
  formatAspectRatio,
  getThemesForEngine,
  matchSizePreset,
  nextRandomWallpaperSeed,
  resolveWallpaperPalette,
  serializeWallpaperConfig,
  WALLPAPER_ENGINES,
  WALLPAPER_PALETTES,
  WALLPAPER_SLIDERS,
  WALLPAPER_THEMES,
} from './wallpaperEngine';

test('v2 engine catalog exposes 4 engines, 24 distinct themes (6 per engine), 6 colorways, and 6 sliders', () => {
  assert.equal(WALLPAPER_ENGINES.length, 4);
  assert.equal(WALLPAPER_THEMES.length, 24);
  assert.equal(WALLPAPER_PALETTES.length, 6);
  assert.equal(WALLPAPER_SLIDERS.length, 6);

  assert.equal(getThemesForEngine('expressive').length, 6);
  assert.equal(getThemesForEngine('paper').length, 6);
  assert.equal(getThemesForEngine('glass').length, 6);
  assert.equal(getThemesForEngine('caustic').length, 6);
});

test('v2 seed code encode/decode round-trips with variant and supports v1 legacy codes', () => {
  const code = encodeSeedCode('paper', 0x4db6ac, 5);
  assert.equal(code, 'YSV-P5-4DB6AC');
  assert.deepEqual(decodeSeedCode(code), { engine: 'paper', variant: 5, seed: 0x4db6ac });
  assert.deepEqual(decodeSeedCode('  ysv-g4-00ff12 '), { engine: 'glass', variant: 4, seed: 0x00ff12 });
  assert.deepEqual(decodeSeedCode('YSV-C5-E66834'), { engine: 'caustic', variant: 5, seed: 0xe66834 });

  assert.deepEqual(decodeSeedCode('YSV-G-9F4C2A'), { engine: 'glass', variant: 0, seed: 0x9f4c2a });
  assert.deepEqual(decodeSeedCode('9f4c2a', 'caustic', 4), { engine: 'caustic', variant: 4, seed: 0x9f4c2a });
  assert.equal(decodeSeedCode('not-a-seed'), null);
});

test('deriveWallpaperShaderParams is deterministic and distinguishes themes and seeds', () => {
  const floraTheme = WALLPAPER_THEMES.find((t) => t.id === 'exp-nusantara-flora')!;
  const cfgA = createConfigForTheme(floraTheme);
  const p1 = deriveWallpaperShaderParams(cfgA);
  const p2 = deriveWallpaperShaderParams({ ...cfgA });
  assert.equal(p1.engineIndex, 0);
  assert.equal(p1.variantIndex, 1);
  assert.deepEqual(Array.from(p1.seedA), Array.from(p2.seedA));
  assert.deepEqual(Array.from(p1.extra), Array.from(p2.extra));

  const nextSeed = nextRandomWallpaperSeed(cfgA.seed, 0.42);
  assert.notEqual(nextSeed, cfgA.seed);
  const p3 = deriveWallpaperShaderParams({ ...cfgA, seed: nextSeed });
  assert.notDeepEqual(Array.from(p1.seedA), Array.from(p3.seedA));
});

test('resolveWallpaperPalette derives distinct colorways and preserves site mode', () => {
  const siteDark = generateM3Palette('rimba', 'dark');
  assert.equal(resolveWallpaperPalette('site', siteDark), siteDark);
  const cobalt = resolveWallpaperPalette('cobalt', siteDark);
  assert.equal(cobalt.mode, 'dark');
  assert.notDeepEqual(cobalt.primary, siteDark.primary);
  const mono = resolveWallpaperPalette('mono', siteDark);
  assert.ok(Math.abs(mono.primary[0] - mono.primary[2]) < 0.12);
});

test('export dimension clamping, aspect ratio, and preview framing stay within bounds', () => {
  assert.deepEqual(clampExportDimensions(120, 9000), { width: 320, height: 4096 });
  assert.equal(matchSizePreset(1280, 2772), 'poco-f7');
  assert.equal(matchSizePreset(1080, 1920), 'custom');
  assert.equal(formatAspectRatio(1280, 2772), '9:19.5');
  assert.equal(formatAspectRatio(3840, 2160), '16:9');
  assert.equal(formatAspectRatio(2208, 2208), '1:1');

  const frame = computePreviewFrameRect({ x: 40, y: 100, w: 600, h: 560 }, 1280, 2772, 24);
  assert.ok(frame.x >= 64 && frame.y >= 124);
  assert.ok(Math.abs(frame.w / frame.h - 1280 / 2772) < 0.02);
});

test('serialization round-trips v2 configs and safely upgrades v1 JSON', () => {
  const json = serializeWallpaperConfig(DEFAULT_WALLPAPER_CONFIG);
  const parsed = deserializeWallpaperConfig(json);
  assert.ok(parsed);
  assert.equal(parsed.engine, DEFAULT_WALLPAPER_CONFIG.engine);
  assert.equal(parsed.variant, DEFAULT_WALLPAPER_CONFIG.variant);
  assert.equal(parsed.paletteId, DEFAULT_WALLPAPER_CONFIG.paletteId);
  assert.equal(parsed.seed, DEFAULT_WALLPAPER_CONFIG.seed);

  const v1 = deserializeWallpaperConfig(
    JSON.stringify({ v: 1, engine: 'glass', seed: 0x9f4c2a, complexity: 0.6, refraction: 0.8, scale: 0.5, colorShift: 0 }),
  );
  assert.ok(v1);
  assert.equal(v1.engine, 'glass');
  assert.equal(v1.variant, 0);
  assert.equal(v1.paletteId, 'site');

  assert.equal(deserializeWallpaperConfig('{bad json'), null);
  assert.equal(
    buildWallpaperFilename(DEFAULT_WALLPAPER_CONFIG, 1280, 2772),
    'yasvara-exp-capsule-stack-ysv-e0-2a8f54-1280x2772.png',
  );
});

test('buildThemePreviewConfig mirrors active config on selected theme and applies active colorway to all theme previews', () => {
  const customActive = {
    ...DEFAULT_WALLPAPER_CONFIG,
    engine: 'expressive' as const,
    variant: 4,
    seed: 0x84c270,
    paletteId: 'mint' as const,
    complexity: 0.82,
  };
  const pixelSweep = WALLPAPER_THEMES.find((t) => t.engine === 'expressive' && t.variant === 4)!;
  const capsuleStack = WALLPAPER_THEMES.find((t) => t.engine === 'expressive' && t.variant === 0)!;

  assert.equal(buildThemePreviewConfig(pixelSweep, customActive), customActive);

  const otherPreview = buildThemePreviewConfig(capsuleStack, customActive);
  assert.equal(otherPreview.engine, 'expressive');
  assert.equal(otherPreview.variant, 0);
  assert.equal(otherPreview.seed, capsuleStack.defaultSeed);
  assert.equal(otherPreview.paletteId, 'mint');
  assert.equal(otherPreview.complexity, capsuleStack.defaultComplexity);
});
