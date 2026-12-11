import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeLayerParallaxPx,
  createParallaxState,
  evaluateStaggerReveal,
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
