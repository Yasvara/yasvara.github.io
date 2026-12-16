import assert from 'node:assert/strict';
import test from 'node:test';
import { generateM3Palette } from './m3Color';
import {
  buildThemePreviewConfig,
  buildWallpaperFilename,
  clampExportDimensions,
  compileDnaStyleModule,
  computePreviewFrameRect,
  computeSeamlessLoopState,
  createConfigForTheme,
  decodeDnaChromosome,
  decodeSeedCode,
  DEFAULT_WALLPAPER_CONFIG,
  deriveWallpaperShaderParams,
  deserializeWallpaperConfig,
  DNA_TOTAL_GRAPH_TOPOLOGIES,
  encodeSeedCode,
  formatAspectRatio,
  getNusantaraThemes,
  getStyleModule,
  getThemesForEngine,
  isRuntimeDnaStyle,
  matchSizePreset,
  nextRandomWallpaperSeed,
  resolveWallpaperPalette,
  serializeWallpaperConfig,
  WALLPAPER_ENGINES,
  WALLPAPER_PALETTES,
  WALLPAPER_SLIDERS,
  WALLPAPER_THEMES,
} from './wallpaperEngine';
import { composeStyleFragmentShader } from '../wallpaper/gl/shaderComposer';
import { WALLPAPER_STYLE_MODULES } from '../wallpaper/registry';

test('v4 modular shader catalog exposes 15 families, 174 distinct shaders (77+ Nusantara), 12 colorways, and 6 sliders', () => {
  assert.equal(WALLPAPER_ENGINES.length, 15);
  assert.equal(WALLPAPER_THEMES.length, 174);
  assert.ok(getNusantaraThemes().length >= 77, `expected at least 77 Nusantara shaders, got ${getNusantaraThemes().length}`);
  assert.equal(WALLPAPER_PALETTES.length, 12);
  assert.equal(WALLPAPER_SLIDERS.length, 6);

  const ids = new Set<string>();
  for (const eng of WALLPAPER_ENGINES) {
    const familyThemes = getThemesForEngine(eng.id);
    const expectedCount = eng.id === 'batik' || eng.id === 'archipelago' ? 22 : 10;
    assert.equal(familyThemes.length, expectedCount, `${eng.id} must have exactly ${expectedCount} shader styles`);
    for (let v = 0; v < expectedCount; v++) {
      assert.equal(familyThemes[v].variant, v);
      assert.ok(!ids.has(familyThemes[v].id), `duplicate theme id ${familyThemes[v].id}`);
      ids.add(familyThemes[v].id);
    }
  }
  assert.equal(ids.size, 174);

  // Every single modular shader must compose into a complete GLSL ES 3.00 fragment shader
  assert.equal(WALLPAPER_STYLE_MODULES.length, 174);
  for (const s of WALLPAPER_STYLE_MODULES) {
    const src = composeStyleFragmentShader(s);
    assert.ok(src.startsWith('#version 300 es'), `${s.spec.id} missing GLSL 300 es header`);
    assert.ok(src.includes('uniform vec4 uLoop;'), `${s.spec.id} missing uLoop seamless loop uniform`);
    assert.ok(src.includes('uniform vec4 uGenomeA;'), `${s.spec.id} missing uGenomeA codec genome uniform`);
    assert.ok(src.includes('uniform vec4 uGenomeB;'), `${s.spec.id} missing uGenomeB codec genome uniform`);
    assert.equal(
      src.match(/uniform\s+sampler2D\s+uSimTex\s*;/g)?.length ?? 0,
      1,
      `${s.spec.id} must declare uniform sampler2D uSimTex exactly once`,
    );
    assert.equal(
      /^\s*(?:float|int|vec[234])\s+(?:t|p|surf|surfLow|surfCont|priCol|priCont|secCont|terCol|terCont|outVar|isD)\b/m.test(
        s.glslBody,
      ),
      false,
      `${s.spec.id} must not redeclare renderWallpaperStyle parameter names in glslBody`,
    );
    assert.ok(src.includes('void main()'), `${s.spec.id} missing main()`);
  }
});

test('Runtime GLSL DNA Compiler deterministically synthesizes diverse valid GLSL ES 3.00 shader graphs across 82,944 topologies', () => {
  assert.equal(DNA_TOTAL_GRAPH_TOPOLOGIES, 82944);
  assert.equal(isRuntimeDnaStyle('genesis', 0), true);
  assert.equal(isRuntimeDnaStyle('genesis', 3), true);
  assert.equal(isRuntimeDnaStyle('genesis', 7), true);
  assert.equal(isRuntimeDnaStyle('genesis', 1), false);
  assert.equal(isRuntimeDnaStyle('batik', 0), false);

  const baseSpec = getStyleModule('genesis', 0).spec;
  const cA = decodeDnaChromosome(0x7c3aed, 0);
  const cB = decodeDnaChromosome(0x7c3aed, 0);
  assert.deepEqual(cA, cB, 'DNA chromosome decoding must be strictly deterministic');

  const graphKeys = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const seed = (0x104291 + i * 0x1a7f3d) & 0xffffff;
    const compiled = compileDnaStyleModule(seed, 0, baseSpec);
    graphKeys.add(compiled.chromosome.graphKey);
    const glsl = composeStyleFragmentShader(compiled.module);
    assert.ok(glsl.startsWith('#version 300 es'));
    assert.ok(glsl.includes(compiled.chromosome.graphKey));
    assert.ok(glsl.includes('vec2 dp ='));
    assert.ok(glsl.includes('float fVal ='));
    assert.ok(glsl.includes('return clamp(col, 0.0, 1.0);'));
  }
  assert.ok(graphKeys.size >= 18, `expected diverse DNA graph topologies across 20 seeds, got ${graphKeys.size}`);
});

test('v4 seed code encode/decode round-trips across all 15 families (including Wayang W, Pusaka U, 2-digit variants & Genesis Z) and supports v1/v2 legacy codes', () => {
  const codeBatik = encodeSeedCode('batik', 0x4db6ac, 2);
  assert.equal(codeBatik, 'YSV-B2-4DB6AC');
  assert.deepEqual(decodeSeedCode(codeBatik), { engine: 'batik', variant: 2, seed: 0x4db6ac });

  const codeBatik2Digit = encodeSeedCode('batik', 0xc4922f, 15);
  assert.equal(codeBatik2Digit, 'YSV-B15-C4922F');
  assert.deepEqual(decodeSeedCode(codeBatik2Digit), { engine: 'batik', variant: 15, seed: 0xc4922f });

  const codeArchipelago = encodeSeedCode('archipelago', 0x1a9888, 21);
  assert.equal(codeArchipelago, 'YSV-A21-1A9888');
  assert.deepEqual(decodeSeedCode(codeArchipelago), { engine: 'archipelago', variant: 21, seed: 0x1a9888 });

  const codeWayang = encodeSeedCode('wayang', 0xf08c2b, 0);
  assert.equal(codeWayang, 'YSV-W0-F08C2B');
  assert.deepEqual(decodeSeedCode(codeWayang), { engine: 'wayang', variant: 0, seed: 0xf08c2b });

  const codePusaka = encodeSeedCode('pusaka', 0x94b211, 9);
  assert.equal(codePusaka, 'YSV-U9-94B211');
  assert.deepEqual(decodeSeedCode(codePusaka), { engine: 'pusaka', variant: 9, seed: 0x94b211 });

  const codeGenesis = encodeSeedCode('genesis', 0x7c3aed, 0);
  assert.equal(codeGenesis, 'YSV-Z0-7C3AED');
  assert.deepEqual(decodeSeedCode(codeGenesis), { engine: 'genesis', variant: 0, seed: 0x7c3aed });
  assert.deepEqual(decodeSeedCode('YSV-Z7-D97706'), { engine: 'genesis', variant: 7, seed: 0xd97706 });

  assert.deepEqual(decodeSeedCode('  ysv-g4-00ff12 '), { engine: 'glass', variant: 4, seed: 0x00ff12 });
  assert.deepEqual(decodeSeedCode('YSV-S5-E66834'), { engine: 'sculpture', variant: 5, seed: 0xe66834 });
  assert.deepEqual(decodeSeedCode('YSV-L7-C0FFEE'), { engine: 'celestial', variant: 7, seed: 0xc0ffee });
  assert.deepEqual(decodeSeedCode('YSV-X2-3B82F6'), { engine: 'atelier', variant: 2, seed: 0x3b82f6 });
  assert.deepEqual(decodeSeedCode('YSV-M8-10B981'), { engine: 'surreal', variant: 8, seed: 0x10b981 });

  // v1 legacy single-letter format
  assert.deepEqual(decodeSeedCode('YSV-G-9F4C2A'), { engine: 'glass', variant: 0, seed: 0x9f4c2a });
  assert.deepEqual(decodeSeedCode('9f4c2a', 'caustic', 4), { engine: 'caustic', variant: 4, seed: 0x9f4c2a });
  assert.equal(decodeSeedCode('not-a-seed'), null);
});

test('computeSeamlessLoopState guarantees mathematically exact C-infinity start=end periodicity', () => {
  const staticState = computeSeamlessLoopState(3.75, 6, 'static');
  assert.equal(staticState.phase01, 0);
  assert.equal(staticState.cosPhase, 1);
  assert.equal(staticState.sinPhase, 0);
  assert.equal(staticState.motionFactor, 0);

  for (const dur of [4, 6, 8] as const) {
    const start = computeSeamlessLoopState(0, dur, 'loop');
    const end = computeSeamlessLoopState(dur, dur, 'loop');
    const twice = computeSeamlessLoopState(dur * 2, dur, 'loop');
    assert.equal(start.motionFactor, 1);
    assert.ok(Math.abs(start.cosPhase - end.cosPhase) < 1e-12, `${dur}s loop cos(0) === cos(T)`);
    assert.ok(Math.abs(start.sinPhase - end.sinPhase) < 1e-12, `${dur}s loop sin(0) === sin(T)`);
    assert.ok(Math.abs(start.cosPhase - twice.cosPhase) < 1e-12, `${dur}s loop cos(0) === cos(2T)`);

    const mid = computeSeamlessLoopState(dur * 0.5, dur, 'loop');
    assert.ok(Math.abs(mid.phase01 - 0.5) < 1e-12);
    assert.ok(Math.abs(mid.cosPhase - -1) < 1e-12);
  }
});

test('deriveWallpaperShaderParams is deterministic and activates pure-codec genome variation on non-default seeds', () => {
  const megaMendung = WALLPAPER_THEMES.find((t) => t.id === 'btk-mega-mendung')!;
  const cfgA = createConfigForTheme(megaMendung);
  const p1 = deriveWallpaperShaderParams(cfgA, megaMendung.defaultSeed);
  const p2 = deriveWallpaperShaderParams({ ...cfgA }, megaMendung.defaultSeed);
  assert.equal(p1.engineIndex, 0);
  assert.equal(p1.variantIndex, 2);
  assert.deepEqual(Array.from(p1.seedA), Array.from(p2.seedA));
  assert.deepEqual(Array.from(p1.extra), Array.from(p2.extra));
  assert.equal(p1.genomeB[3], 0, 'curated default hero seed keeps exact studio composition (variationMix = 0)');

  const nextSeed = nextRandomWallpaperSeed(cfgA.seed, 0.42);
  assert.notEqual(nextSeed, cfgA.seed);
  const p3 = deriveWallpaperShaderParams({ ...cfgA, seed: nextSeed }, megaMendung.defaultSeed);
  assert.notDeepEqual(Array.from(p1.seedA), Array.from(p3.seedA));
  assert.equal(p3.genomeB[3], 1, 'non-default codec seed unlocks full generative genome variation');
  assert.notDeepEqual(Array.from(p1.genomeA), Array.from(p3.genomeA));
});

test('resolveWallpaperPalette derives Nusantara & studio colorways and respects dark/light toneOverride', () => {
  const siteDark = generateM3Palette('rimba', 'dark');
  assert.equal(resolveWallpaperPalette('site', siteDark, 'auto'), siteDark);

  const siteForcedLight = resolveWallpaperPalette('site', siteDark, 'light');
  assert.equal(siteForcedLight.mode, 'light');

  const soganDark = resolveWallpaperPalette('sogan', siteDark, 'dark');
  const soganLight = resolveWallpaperPalette('sogan', siteDark, 'light');
  assert.equal(soganDark.mode, 'dark');
  assert.equal(soganLight.mode, 'light');
  assert.notDeepEqual(soganDark.surface, soganLight.surface);

  const mono = resolveWallpaperPalette('mono', siteDark, 'dark');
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

test('serialization round-trips v3 configs (including loop & toneOverride) and upgrades v1/v2 JSON', () => {
  const liveCfg = {
    ...DEFAULT_WALLPAPER_CONFIG,
    paletteId: 'sogan' as const,
    toneOverride: 'light' as const,
    motionMode: 'loop' as const,
    loopDuration: 8 as const,
  };
  const json = serializeWallpaperConfig(liveCfg);
  const parsed = deserializeWallpaperConfig(json);
  assert.ok(parsed);
  assert.equal(parsed.engine, liveCfg.engine);
  assert.equal(parsed.variant, liveCfg.variant);
  assert.equal(parsed.paletteId, 'sogan');
  assert.equal(parsed.toneOverride, 'light');
  assert.equal(parsed.motionMode, 'loop');
  assert.equal(parsed.loopDuration, 8);

  const v1 = deserializeWallpaperConfig(
    JSON.stringify({ v: 1, engine: 'glass', seed: 0x9f4c2a, complexity: 0.6, refraction: 0.8, scale: 0.5, colorShift: 0 }),
  );
  assert.ok(v1);
  assert.equal(v1.engine, 'glass');
  assert.equal(v1.variant, 0);
  assert.equal(v1.paletteId, 'site');
  assert.equal(v1.toneOverride, 'auto');
  assert.equal(v1.motionMode, 'static');

  assert.equal(deserializeWallpaperConfig('{bad json'), null);
  assert.ok(buildWallpaperFilename(DEFAULT_WALLPAPER_CONFIG, 1280, 2772, 'png').endsWith('-1280x2772.png'));
  assert.ok(buildWallpaperFilename(liveCfg, 1280, 2772, 'webm').endsWith('-1280x2772.webm'));
});

test('buildThemePreviewConfig mirrors active config on selected theme and preserves colorway & tone across previews', () => {
  const customActive = {
    ...DEFAULT_WALLPAPER_CONFIG,
    engine: 'batik' as const,
    variant: 2,
    seed: 0x84c270,
    paletteId: 'indigo' as const,
    toneOverride: 'light' as const,
    complexity: 0.82,
  };
  const megaMendung = WALLPAPER_THEMES.find((t) => t.engine === 'batik' && t.variant === 2)!;
  const parang = WALLPAPER_THEMES.find((t) => t.engine === 'batik' && t.variant === 0)!;

  assert.equal(buildThemePreviewConfig(megaMendung, customActive), customActive);

  const otherPreview = buildThemePreviewConfig(parang, customActive);
  assert.equal(otherPreview.engine, 'batik');
  assert.equal(otherPreview.variant, 0);
  assert.equal(otherPreview.seed, parang.defaultSeed);
  assert.equal(otherPreview.paletteId, 'indigo');
  assert.equal(otherPreview.toneOverride, 'light');
  assert.equal(otherPreview.complexity, parang.defaultComplexity);
});
