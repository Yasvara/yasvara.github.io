export type RGBA = readonly [number, number, number, number];

export type SeedId = 'sagara' | 'rimba' | 'batu' | 'senja';
export type ThemeMode = 'dark' | 'light';

export interface SeedSpec {
  readonly id: SeedId;
  readonly label: string;
  readonly hue: number;
  readonly chroma: number;
  readonly secondaryHueOffset: number;
  readonly tertiaryHueOffset: number;
  readonly swatch: RGBA;
}

export interface M3Palette {
  readonly seed: SeedId;
  readonly mode: ThemeMode;
  readonly primary: RGBA;
  readonly onPrimary: RGBA;
  readonly primaryContainer: RGBA;
  readonly onPrimaryContainer: RGBA;
  readonly secondary: RGBA;
  readonly onSecondary: RGBA;
  readonly secondaryContainer: RGBA;
  readonly onSecondaryContainer: RGBA;
  readonly tertiary: RGBA;
  readonly onTertiary: RGBA;
  readonly tertiaryContainer: RGBA;
  readonly onTertiaryContainer: RGBA;
  readonly surface: RGBA;
  readonly surfaceDim: RGBA;
  readonly surfaceContainerLowest: RGBA;
  readonly surfaceContainerLow: RGBA;
  readonly surfaceContainer: RGBA;
  readonly surfaceContainerHigh: RGBA;
  readonly surfaceContainerHighest: RGBA;
  readonly onSurface: RGBA;
  readonly onSurfaceVariant: RGBA;
  readonly outline: RGBA;
  readonly outlineVariant: RGBA;
  readonly inverseSurface: RGBA;
  readonly inverseOnSurface: RGBA;
  readonly inversePrimary: RGBA;
  readonly scrim: RGBA;
  readonly error: RGBA;
  readonly onError: RGBA;
}

function linearToSrgb(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function oklchToLinearRgb(L: number, C: number, hDeg: number): [number, number, number] {
  const hRad = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  return [r, g, bl];
}

function inGamut(rgb: [number, number, number]): boolean {
  const eps = 1e-4;
  return (
    rgb[0] >= -eps && rgb[0] <= 1 + eps &&
    rgb[1] >= -eps && rgb[1] <= 1 + eps &&
    rgb[2] >= -eps && rgb[2] <= 1 + eps
  );
}

/**
 * Converts Oklch (L in [0,1], C >= 0, hDeg in [0,360)) to gamut-mapped sRGB RGBA.
 * Uses binary search chroma reduction to preserve perceived lightness and hue.
 */
export function oklchToRgba(L: number, C: number, hDeg: number, alpha = 1): RGBA {
  const clampedL = Math.max(0, Math.min(1, L));
  const normH = ((hDeg % 360) + 360) % 360;
  let rgb = oklchToLinearRgb(clampedL, Math.max(0, C), normH);
  if (!inGamut(rgb)) {
    let lo = 0;
    let hi = Math.max(0, C);
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) * 0.5;
      const test = oklchToLinearRgb(clampedL, mid, normH);
      if (inGamut(test)) {
        lo = mid;
        rgb = test;
      } else {
        hi = mid;
      }
    }
    rgb = oklchToLinearRgb(clampedL, lo, normH);
  }
  return [
    linearToSrgb(rgb[0]),
    linearToSrgb(rgb[1]),
    linearToSrgb(rgb[2]),
    alpha,
  ];
}

export const YASVARA_SEEDS: readonly SeedSpec[] = [
  {
    id: 'rimba',
    label: 'Rimba',
    hue: 148,
    chroma: 0.095,
    secondaryHueOffset: -14,
    tertiaryHueOffset: 52,
    swatch: oklchToRgba(0.54, 0.095, 148),
  },
  {
    id: 'batu',
    label: 'Batu',
    hue: 34,
    chroma: 0.112,
    secondaryHueOffset: 18,
    tertiaryHueOffset: -46,
    swatch: oklchToRgba(0.56, 0.112, 34),
  },
  {
    id: 'senja',
    label: 'Senja',
    hue: 78,
    chroma: 0.105,
    secondaryHueOffset: -20,
    tertiaryHueOffset: 112,
    swatch: oklchToRgba(0.62, 0.105, 78),
  },
  {
    id: 'sagara',
    label: 'Sagara',
    hue: 236,
    chroma: 0.092,
    secondaryHueOffset: 18,
    tertiaryHueOffset: 68,
    swatch: oklchToRgba(0.54, 0.092, 236),
  },
] as const;

export function getSeedSpec(id: SeedId): SeedSpec {
  const found = YASVARA_SEEDS.find((s) => s.id === id);
  return found ?? YASVARA_SEEDS[0];
}

export function generateM3Palette(seedId: SeedId, mode: ThemeMode): M3Palette {
  const s = getSeedSpec(seedId);
  const pH = s.hue;
  const sH = (s.hue + s.secondaryHueOffset + 360) % 360;
  const tH = (s.hue + s.tertiaryHueOffset + 360) % 360;
  const nH = s.hue;

  if (mode === 'dark') {
    return {
      seed: seedId,
      mode,
      primary: oklchToRgba(0.81, s.chroma * 0.86, pH),
      onPrimary: oklchToRgba(0.22, s.chroma * 0.62, pH),
      primaryContainer: oklchToRgba(0.32, s.chroma * 0.72, pH),
      onPrimaryContainer: oklchToRgba(0.93, s.chroma * 0.30, pH),

      secondary: oklchToRgba(0.80, 0.038, sH),
      onSecondary: oklchToRgba(0.22, 0.032, sH),
      secondaryContainer: oklchToRgba(0.31, 0.034, sH),
      onSecondaryContainer: oklchToRgba(0.92, 0.024, sH),

      tertiary: oklchToRgba(0.82, 0.068, tH),
      onTertiary: oklchToRgba(0.22, 0.044, tH),
      tertiaryContainer: oklchToRgba(0.33, 0.056, tH),
      onTertiaryContainer: oklchToRgba(0.93, 0.030, tH),

      // Calm Google Material 3 matte charcoal surfaces (minimal tint, zero cyber blue)
      surface: oklchToRgba(0.165, 0.006, nH),
      surfaceDim: oklchToRgba(0.140, 0.005, nH),
      surfaceContainerLowest: oklchToRgba(0.130, 0.005, nH),
      surfaceContainerLow: oklchToRgba(0.195, 0.007, nH),
      surfaceContainer: oklchToRgba(0.218, 0.008, nH),
      surfaceContainerHigh: oklchToRgba(0.252, 0.009, nH),
      surfaceContainerHighest: oklchToRgba(0.290, 0.010, nH),

      onSurface: oklchToRgba(0.925, 0.005, nH),
      onSurfaceVariant: oklchToRgba(0.770, 0.009, nH),
      outline: oklchToRgba(0.570, 0.009, nH),
      outlineVariant: oklchToRgba(0.350, 0.010, nH),

      inverseSurface: oklchToRgba(0.925, 0.005, nH),
      inverseOnSurface: oklchToRgba(0.200, 0.008, nH),
      inversePrimary: oklchToRgba(0.450, s.chroma, pH),

      scrim: [0.04, 0.04, 0.04, 0.56],
      error: oklchToRgba(0.78, 0.12, 25),
      onError: oklchToRgba(0.20, 0.07, 25),
    };
  }

  return {
    seed: seedId,
    mode,
    primary: oklchToRgba(0.44, s.chroma * 1.05, pH),
    onPrimary: oklchToRgba(0.99, 0.004, pH),
    primaryContainer: oklchToRgba(0.90, s.chroma * 0.54, pH),
    onPrimaryContainer: oklchToRgba(0.21, s.chroma * 0.72, pH),

    secondary: oklchToRgba(0.45, 0.042, sH),
    onSecondary: oklchToRgba(0.99, 0.004, sH),
    secondaryContainer: oklchToRgba(0.90, 0.032, sH),
    onSecondaryContainer: oklchToRgba(0.22, 0.036, sH),

    tertiary: oklchToRgba(0.46, 0.076, tH),
    onTertiary: oklchToRgba(0.99, 0.004, tH),
    tertiaryContainer: oklchToRgba(0.90, 0.056, tH),
    onTertiaryContainer: oklchToRgba(0.22, 0.054, tH),

    // Crisp Google Material 3 Expressive tonal light surfaces (clear hierarchy without outlines)
    surface: oklchToRgba(0.982, 0.006, nH),
    surfaceDim: oklchToRgba(0.912, 0.010, nH),
    surfaceContainerLowest: oklchToRgba(0.998, 0.002, nH),
    surfaceContainerLow: oklchToRgba(0.956, 0.009, nH),
    surfaceContainer: oklchToRgba(0.934, 0.012, nH),
    surfaceContainerHigh: oklchToRgba(0.906, 0.014, nH),
    surfaceContainerHighest: oklchToRgba(0.876, 0.016, nH),

    onSurface: oklchToRgba(0.185, 0.010, nH),
    onSurfaceVariant: oklchToRgba(0.405, 0.014, nH),
    outline: oklchToRgba(0.525, 0.012, nH),
    outlineVariant: oklchToRgba(0.810, 0.014, nH),

    inverseSurface: oklchToRgba(0.210, 0.010, nH),
    inverseOnSurface: oklchToRgba(0.955, 0.005, nH),
    inversePrimary: oklchToRgba(0.805, s.chroma * 0.85, pH),

    scrim: [0.06, 0.07, 0.07, 0.38],
    error: oklchToRgba(0.46, 0.15, 25),
    onError: oklchToRgba(0.99, 0.004, 25),
  };
}

export function withAlpha(color: RGBA, alpha: number): RGBA {
  return [color[0], color[1], color[2], alpha];
}

export function relativeLuminance(c: RGBA): number {
  const r = srgbToLinear(c[0]);
  const g = srgbToLinear(c[1]);
  const b = srgbToLinear(c[2]);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(fg: RGBA, bg: RGBA): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function rgbaToHex(c: RGBA): string {
  const r = Math.round(Math.max(0, Math.min(1, c[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, c[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, c[2])) * 255);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
