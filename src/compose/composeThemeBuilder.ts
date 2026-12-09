/**
 * Material 3 Expressive Theme Builder (`composeThemeBuilder.ts`)
 * --------------------------------------------------------------
 * Derives live `MaterialTheme.colorScheme`, `MaterialTheme.typography`,
 * and `MaterialTheme.shapes` directly from the active dynamic `M3Palette`.
 */

import type { M3Palette, RGBA } from '../engine/m3Color';
import type { KColorVal, KShapeVal, KTextStyleVal } from './runtimeTypes';

export interface M3ThemeBundle {
  readonly colorScheme: Record<string, KColorVal>;
  readonly typography: Record<string, KTextStyleVal>;
  readonly m3Shapes: Record<string, KShapeVal>;
}

export function buildM3Theme(p: M3Palette): M3ThemeBundle {
  const sh = (r: number): KShapeVal => ({ __k: 'shape', radii: [r, r, r, r] });
  const m3Shapes: Record<string, KShapeVal> = {
    extraSmall: sh(4),
    small: sh(8),
    medium: sh(12),
    large: sh(16),
    largeIncreased: sh(20),
    extraLarge: sh(28),
    extraLargeIncreased: sh(32),
    extraExtraLarge: sh(48),
  };

  const dark = p.mode === 'dark';
  const bg: RGBA = dark ? [0, 0, 0, 1] : p.surface;
  const scLowest: RGBA = dark ? [0.05, 0.05, 0.055, 1] : p.surfaceContainerLowest;
  const scLow: RGBA = dark ? [0.085, 0.085, 0.095, 1] : p.surfaceContainerLow;
  const sc: RGBA = dark ? [0.11, 0.105, 0.115, 1] : p.surfaceContainer;
  const scHigh: RGBA = dark ? [0.155, 0.15, 0.165, 1] : p.surfaceContainerHigh;
  const scHighest: RGBA = dark ? [0.21, 0.20, 0.22, 1] : p.surfaceContainerHighest;

  const c = (rgba: RGBA): KColorVal => ({ __k: 'color', rgba });
  const colorScheme: Record<string, KColorVal> = {
    primary: c(p.primary),
    onPrimary: c(p.onPrimary),
    primaryContainer: c(p.primaryContainer),
    onPrimaryContainer: c(p.onPrimaryContainer),
    secondary: c(p.secondary),
    onSecondary: c(p.onSecondary),
    secondaryContainer: c(p.secondaryContainer),
    onSecondaryContainer: c(p.onSecondaryContainer),
    tertiary: c(p.tertiary),
    onTertiary: c(p.onTertiary),
    tertiaryContainer: c(p.tertiaryContainer),
    onTertiaryContainer: c(p.onTertiaryContainer),
    background: c(bg),
    onBackground: c(p.onSurface),
    surface: c(bg),
    onSurface: c(p.onSurface),
    surfaceVariant: c(scHigh),
    onSurfaceVariant: c(p.onSurfaceVariant),
    surfaceContainerLowest: c(scLowest),
    surfaceContainerLow: c(scLow),
    surfaceContainer: c(sc),
    surfaceContainerHigh: c(scHigh),
    surfaceContainerHighest: c(scHighest),
    outline: c(p.outline),
    outlineVariant: c(p.outlineVariant),
    error: c([0.92, 0.34, 0.34, 1]),
    onError: c([1, 1, 1, 1]),
    errorContainer: c([0.38, 0.1, 0.1, 1]),
    onErrorContainer: c([1, 0.85, 0.85, 1]),
    inverseSurface: c(dark ? [0.92, 0.92, 0.94, 1] : [0.14, 0.14, 0.16, 1]),
    inverseOnSurface: c(dark ? [0.08, 0.08, 0.1, 1] : [0.95, 0.95, 0.97, 1]),
    inversePrimary: c(p.primary),
  };

  const ts = (fontSize: number, fontWeight: number, lineHeight?: number): KTextStyleVal => ({
    __k: 'textStyle',
    fontSize,
    fontWeight,
    lineHeight: lineHeight ?? Math.round(fontSize * 1.32),
  });
  const typography: Record<string, KTextStyleVal> = {
    displayLarge: ts(44, 400),
    displayMedium: ts(36, 400),
    displaySmall: ts(32, 400),
    headlineLarge: ts(30, 500),
    headlineMedium: ts(26, 500),
    headlineSmall: ts(22, 600),
    titleLarge: ts(20, 600),
    titleMedium: ts(16, 600),
    titleSmall: ts(14, 600),
    bodyLarge: ts(15, 400),
    bodyMedium: ts(13.5, 400),
    bodySmall: ts(12, 400),
    labelLarge: ts(13.5, 600),
    labelMedium: ts(12, 600),
    labelSmall: ts(10.5, 600),
  };

  return { colorScheme, typography, m3Shapes };
}
