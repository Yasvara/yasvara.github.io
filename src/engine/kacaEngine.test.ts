import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeAdaptiveInkColor,
  computeLayerParallaxPx,
  createParallaxState,
  evaluateStaggerReveal,
  getSeedMotifIndex,
  KACA_ARCHETYPE_SPECS,
  KacaArchetype,
  KacaShaderPath,
  parseKacaArchetype,
  planKacaPyramid,
  solveKacaUniforms,
  stepParallaxState,
} from './kacaEngine';
import { generateM3Palette, YASVARA_SEEDS } from './m3Color';

test('parseKacaArchetype mirrors YasKacaArchetypes Kotlin/Rust numeric and string codes', () => {
  assert.equal(parseKacaArchetype(0), KacaArchetype.Off);
  assert.equal(parseKacaArchetype(1), KacaArchetype.StockAosp);
  assert.equal(parseKacaArchetype('frosted_haze'), KacaArchetype.FrostedHaze);
  assert.equal(parseKacaArchetype('hyperos4'), KacaArchetype.HyperFrost);
  assert.equal(parseKacaArchetype('liquid_glass_regular'), KacaArchetype.LiquidRegular);
  assert.equal(parseKacaArchetype('liquid_clear'), KacaArchetype.LiquidClear);
  assert.equal(parseKacaArchetype('fluent_acrylic'), KacaArchetype.FluentAcrylic);
  assert.equal(parseKacaArchetype('prismatic_crown'), KacaArchetype.PrismaticCrown);
  assert.equal(parseKacaArchetype('unknown_value', KacaArchetype.LiquidClear), KacaArchetype.LiquidClear);
});

test('solveKacaUniforms produces distinct optical paths across all Kaca archetypes', () => {
  const light = generateM3Palette(YASVARA_SEEDS[0].id, 'light');
  const dark = generateM3Palette(YASVARA_SEEDS[0].id, 'dark');

  const stock = solveKacaUniforms(KacaArchetype.StockAosp, light);
  assert.equal(stock.shaderPath, KacaShaderPath.Stock);
  assert.equal(stock.blurRadiusPx, 0);

  const hyper = solveKacaUniforms(KacaArchetype.HyperFrost, dark);
  assert.equal(hyper.shaderPath, KacaShaderPath.Frost);
  assert.equal(hyper.labClampMix, 1.0);
  assert.ok(hyper.linearLightRgba[3] > 0.2);

  const liquid = solveKacaUniforms(KacaArchetype.LiquidRegular, light);
  assert.equal(liquid.shaderPath, KacaShaderPath.LiquidGlass);
  assert.equal(liquid.cornerExponent, 4.0);
  assert.ok(liquid.refractionPx > 15);
  assert.ok(liquid.rimIntensity > 0.7);

  const prismatic = solveKacaUniforms(KacaArchetype.PrismaticCrown, light);
  assert.equal(prismatic.shaderPath, KacaShaderPath.LiquidGlass);
  assert.ok(prismatic.dispersion > liquid.dispersion * 2.0);

  const clear = solveKacaUniforms(KacaArchetype.LiquidClear, light);
  assert.ok(clear.tintAlpha < liquid.tintAlpha);
  assert.ok(clear.rimIntensity >= liquid.rimIntensity);

  assert.equal(KACA_ARCHETYPE_SPECS.length, 7);
});

test('planKacaPyramid uses zero-drift ceil-halving matching Rust lib.rs', () => {
  const plan = planKacaPyramid(1220, 2712, 38);
  assert.deepEqual(plan.levelWidths, [610, 305, 153, 77]);
  assert.deepEqual(plan.levelHeights, [1356, 678, 339, 170]);
  assert.equal(plan.activeLevels, 4);
  assert.equal(plan.blurMix, 1);

  const stockPlan = planKacaPyramid(1440, 900, 0);
  assert.equal(stockPlan.activeLevels, 0);
  assert.equal(stockPlan.blurMix, 0);
});

test('WallpaperParallax smoother and staggered reveal converge cleanly', () => {
  const st = createParallaxState();
  st.targetX = 0.8;
  st.targetY = -0.5;
  for (let i = 0; i < 40; i++) {
    stepParallaxState(st, 1 / 60, false);
  }
  assert.ok(Math.abs(st.x - 0.8) < 0.02);
  assert.ok(Math.abs(st.y - -0.5) < 0.02);

  const far = computeLayerParallaxPx(st.x, st.y, -1.0, 20);
  const near = computeLayerParallaxPx(st.x, st.y, 0.5, 20);
  assert.ok(far.dx < 0 && near.dx > 0);

  const start = evaluateStaggerReveal(0, 2);
  const mid = evaluateStaggerReveal(0.5, 2);
  const end = evaluateStaggerReveal(1.0, 2);
  assert.equal(start.alpha, 0);
  assert.ok(mid.alpha > 0 && mid.alpha < 1);
  assert.equal(end.alpha, 1);
  assert.equal(end.translateY, 0);
  assert.equal(end.scale, 1);
});

test('getSeedMotifIndex maps all 4 Nusantara seeds to distinct wallpaper motifs and cursor specular tracks cleanly', () => {
  assert.equal(getSeedMotifIndex('rimba'), 0);
  assert.equal(getSeedMotifIndex('batu'), 1);
  assert.equal(getSeedMotifIndex('senja'), 2);
  assert.equal(getSeedMotifIndex('sagara'), 3);

  const st = createParallaxState();
  st.targetPointerPxX = 640;
  st.targetPointerPxY = 320;
  st.targetPointerAlpha = 1;
  for (let i = 0; i < 45; i++) {
    stepParallaxState(st, 1 / 60, false);
  }
  assert.ok(Math.abs(st.pointerPxX - 640) < 1.5);
  assert.ok(Math.abs(st.pointerPxY - 320) < 1.5);
  assert.ok(st.pointerAlpha > 0.95);

  // Reduced motion zeroes specular pointer influence immediately
  stepParallaxState(st, 1 / 60, true);
  assert.equal(st.pointerAlpha, 0);
});

test('computeAdaptiveInkColor adapts dark/light glass ink dynamically for legibility over dark and bright scenes', () => {
  const darkTitle: [number, number, number, number] = [0.08, 0.1, 0.09, 1];
  const darkSub: [number, number, number, number] = [0.3, 0.34, 0.32, 1];
  const lightTitle: [number, number, number, number] = [0.95, 0.97, 0.96, 1];

  // Dark text over bright white backdrop stays dark
  const overWhite = computeAdaptiveInkColor(darkTitle, 0.95, 0.96, 0.14);
  assert.ok(overWhite[0] < 0.15);

  // Dark text over black media frame adapts to crisp bright white while keeping title brighter than subtitle
  const titleOverBlack = computeAdaptiveInkColor(darkTitle, 0.04, 0.96, 0.14);
  const subOverBlack = computeAdaptiveInkColor(darkSub, 0.04, 0.96, 0.14);
  assert.ok(titleOverBlack[0] > 0.94);
  assert.ok(subOverBlack[0] > 0.82 && subOverBlack[0] < titleOverBlack[0]);

  // Dark text over dark green foliage (~0.36 luma) also lifts to crisp readable white
  const titleOverFoliage = computeAdaptiveInkColor(darkTitle, 0.36, 0.96, 0.14);
  assert.ok(titleOverFoliage[0] > 0.88);

  // White dark-mode text over bright white backdrop adapts to crisp deep charcoal
  const lightOverWhite = computeAdaptiveInkColor(lightTitle, 0.98, 0.12, 0.18);
  assert.ok(lightOverWhite[0] < 0.2);
});

