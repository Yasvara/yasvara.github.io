import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ContrastLevel,
  contrastRatio,
  generateM3Palette,
  MonetStyle,
  oklchToRgba,
  ThemeMode,
  YASVARA_SEEDS,
} from './m3Color';

test('oklchToRgba clamps high chroma smoothly into valid sRGB [0,1]', () => {
  const col = oklchToRgba(0.7, 0.45, 195);
  for (const ch of col) {
    assert.ok(Number.isFinite(ch), 'channel must be finite');
    assert.ok(ch >= 0 && ch <= 1, `channel ${ch} out of [0,1]`);
  }
});

test('all 4 Nusantara seeds in Light & Dark modes meet WCAG AA text contrast', () => {
  const modes: ThemeMode[] = ['dark', 'light'];
  for (const seed of YASVARA_SEEDS) {
    for (const mode of modes) {
      const p = generateM3Palette(seed.id, mode);

      const bodyContrast = contrastRatio(p.onSurface, p.surface);
      const cardContrast = contrastRatio(p.onSurface, p.surfaceContainer);
      const variantContrast = contrastRatio(p.onSurfaceVariant, p.surfaceContainer);
      const primaryBtnContrast = contrastRatio(p.onPrimary, p.primary);
      const containerContrast = contrastRatio(p.onPrimaryContainer, p.primaryContainer);

      assert.ok(bodyContrast >= 10, `${seed.id}/${mode} body contrast too low: ${bodyContrast.toFixed(2)}`);
      assert.ok(cardContrast >= 8, `${seed.id}/${mode} card contrast too low: ${cardContrast.toFixed(2)}`);
      assert.ok(variantContrast >= 4.5, `${seed.id}/${mode} variant text contrast too low: ${variantContrast.toFixed(2)}`);
      assert.ok(primaryBtnContrast >= 4.5, `${seed.id}/${mode} primary CTA contrast too low: ${primaryBtnContrast.toFixed(2)}`);
      assert.ok(containerContrast >= 6.5, `${seed.id}/${mode} primaryContainer contrast too low: ${containerContrast.toFixed(2)}`);
    }
  }
});

test('Laras Monet styles, vividness, contrast levels, and pureBlack preserve WCAG AA contrast', () => {
  const styles: MonetStyle[] = ['expressive', 'tonal', 'vibrant', 'monochrome'];
  const contrasts: ContrastLevel[] = ['standard', 'medium', 'high'];

  for (const style of styles) {
    for (const contrast of contrasts) {
      for (const mode of ['light', 'dark'] as ThemeMode[]) {
        const p = generateM3Palette('sagara', mode, {
          style,
          vividness: 1.5,
          contrast,
          pureBlack: mode === 'dark',
        });
        assert.ok(contrastRatio(p.onSurface, p.surface) >= 10);
        assert.ok(contrastRatio(p.onPrimary, p.primary) >= 4.5);
        assert.ok(contrastRatio(p.onSurfaceVariant, p.surfaceContainer) >= 4.5);
        if (mode === 'dark') {
          assert.deepEqual(p.surface, [0, 0, 0, 1], 'pureBlack dark surface must be exact OLED black');
        }
      }
    }
  }
});
