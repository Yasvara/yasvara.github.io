import test from 'node:test';
import assert from 'node:assert/strict';
import { KacaArchetype } from './kacaEngine';
import {
  parsePersistedTheme,
  resolveLoaderCssThemeVars,
  serializePersistedTheme,
} from './themeStorage';

test('parsePersistedTheme and serializePersistedTheme round-trip valid seed, mode, and Kaca archetype', () => {
  const saved = serializePersistedTheme({
    seed: 'sagara',
    mode: 'dark',
    glass: KacaArchetype.PrismaticCrown,
  });
  const parsed = parsePersistedTheme(saved, false);
  assert.equal(parsed.seed, 'sagara');
  assert.equal(parsed.mode, 'dark');
  assert.equal(parsed.glass, KacaArchetype.PrismaticCrown);
});

test('parsePersistedTheme falls back safely on missing or corrupt storage values', () => {
  const darkDefault = parsePersistedTheme(null, true);
  assert.equal(darkDefault.seed, 'rimba');
  assert.equal(darkDefault.mode, 'dark');
  assert.equal(darkDefault.glass, KacaArchetype.LiquidRegular);

  const corrupt = parsePersistedTheme('{bad json', false);
  assert.equal(corrupt.seed, 'rimba');
  assert.equal(corrupt.mode, 'light');
  assert.equal(corrupt.glass, KacaArchetype.LiquidRegular);
});

test('resolveLoaderCssThemeVars adapts surface glass blur and palette to selected seed and Kaca Glass mode', () => {
  const liquidSagara = resolveLoaderCssThemeVars({
    seed: 'sagara',
    mode: 'dark',
    glass: KacaArchetype.LiquidRegular,
  });
  const matteBatu = resolveLoaderCssThemeVars({
    seed: 'batu',
    mode: 'light',
    glass: KacaArchetype.StockAosp,
  });
  const frostSenja = resolveLoaderCssThemeVars({
    seed: 'senja',
    mode: 'dark',
    glass: KacaArchetype.HyperFrost,
  });

  assert.equal(liquidSagara.glassMode, 'liquid');
  assert.ok(liquidSagara.glassBlurPx > 0);
  assert.equal(matteBatu.glassMode, 'matte');
  assert.equal(matteBatu.glassBlurPx, 0);
  assert.equal(frostSenja.glassMode, 'frost');
  assert.notEqual(liquidSagara.primary, matteBatu.primary);
  assert.notEqual(liquidSagara.bg, matteBatu.bg);
});
