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
    id: 'sagara',
    label: 'Sagara',
    hue: 204,
    chroma: 0.118,
    secondaryHueOffset: 16,
    tertiaryHueOffset: 62,
    swatch: oklchToRgba(0.62, 0.118, 204),
  },
  {
    id: 'rimba',
    label: 'Rimba',
    hue: 152,
    chroma: 0.110,
    secondaryHueOffset: -18,
    tertiaryHueOffset: 54,
    swatch: oklchToRgba(0.62, 0.110, 152),
  },
  {
    id: 'batu',
    label: 'Batu',
    hue: 36,
    chroma: 0.128,
    secondaryHueOffset: 22,
    tertiaryHueOffset: -52,
    swatch: oklchToRgba(0.61, 0.128, 36),
  },
  {
    id: 'senja',
    label: 'Senja',
    hue: 74,
    chroma: 0.130,
    secondaryHueOffset: -24,
    tertiaryHueOffset: 118,
    swatch: oklchToRgba(0.66, 0.130, 74),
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
      primary: oklchToRgba(0.80, s.chroma * 0.92, pH),
      onPrimary: oklchToRgba(0.21, s.chroma * 0.65, pH),
      primaryContainer: oklchToRgba(0.32, s.chroma * 0.85, pH),
      onPrimaryContainer: oklchToRgba(0.93, s.chroma * 0.35, pH),

      secondary: oklchToRgba(0.79, 0.042, sH),
      onSecondary: oklchToRgba(0.22, 0.036, sH),
      secondaryContainer: oklchToRgba(0.31, 0.038, sH),
      onSecondaryContainer: oklchToRgba(0.91, 0.028, sH),

      tertiary: oklchToRgba(0.81, 0.082, tH),
      onTertiary: oklchToRgba(0.22, 0.052, tH),
      tertiaryContainer: oklchToRgba(0.33, 0.068, tH),
      onTertiaryContainer: oklchToRgba(0.93, 0.038, tH),

      surface: oklchToRgba(0.160, 0.011, nH),
      surfaceDim: oklchToRgba(0.135, 0.010, nH),
      surfaceContainerLowest: oklchToRgba(0.125, 0.009, nH),
      surfaceContainerLow: oklchToRgba(0.190, 0.012, nH),
      surfaceContainer: oklchToRgba(0.214, 0.014, nH),
      surfaceContainerHigh: oklchToRgba(0.246, 0.016, nH),
      surfaceContainerHighest: oklchToRgba(0.284, 0.018, nH),

      onSurface: oklchToRgba(0.930, 0.008, nH),
      onSurfaceVariant: oklchToRgba(0.775, 0.014, nH),
      outline: oklchToRgba(0.580, 0.014, nH),
      outlineVariant: oklchToRgba(0.345, 0.015, nH),

      inverseSurface: oklchToRgba(0.920, 0.008, nH),
      inverseOnSurface: oklchToRgba(0.200, 0.012, nH),
      inversePrimary: oklchToRgba(0.450, s.chroma, pH),

      scrim: [0.02, 0.03, 0.04, 0.68],
      error: oklchToRgba(0.78, 0.13, 25),
      onError: oklchToRgba(0.20, 0.08, 25),
    };
  }

  return {
    seed: seedId,
    mode,
    primary: oklchToRgba(0.43, s.chroma * 1.02, pH),
    onPrimary: oklchToRgba(0.99, 0.006, pH),
    primaryContainer: oklchToRgba(0.90, s.chroma * 0.48, pH),
    onPrimaryContainer: oklchToRgba(0.20, s.chroma * 0.72, pH),

    secondary: oklchToRgba(0.44, 0.046, sH),
    onSecondary: oklchToRgba(0.99, 0.005, sH),
    secondaryContainer: oklchToRgba(0.90, 0.030, sH),
    onSecondaryContainer: oklchToRgba(0.21, 0.038, sH),

    tertiary: oklchToRgba(0.45, 0.082, tH),
    onTertiary: oklchToRgba(0.99, 0.005, tH),
    tertiaryContainer: oklchToRgba(0.90, 0.056, tH),
    onTertiaryContainer: oklchToRgba(0.21, 0.058, tH),

    surface: oklchToRgba(0.980, 0.006, nH),
    surfaceDim: oklchToRgba(0.910, 0.010, nH),
    surfaceContainerLowest: oklchToRgba(0.996, 0.003, nH),
    surfaceContainerLow: oklchToRgba(0.960, 0.008, nH),
    surfaceContainer: oklchToRgba(0.940, 0.010, nH),
    surfaceContainerHigh: oklchToRgba(0.916, 0.012, nH),
    surfaceContainerHighest: oklchToRgba(0.888, 0.014, nH),

    onSurface: oklchToRgba(0.185, 0.012, nH),
    onSurfaceVariant: oklchToRgba(0.405, 0.016, nH),
    outline: oklchToRgba(0.530, 0.015, nH),
    outlineVariant: oklchToRgba(0.815, 0.014, nH),

    inverseSurface: oklchToRgba(0.210, 0.012, nH),
    inverseOnSurface: oklchToRgba(0.950, 0.006, nH),
    inversePrimary: oklchToRgba(0.800, s.chroma * 0.9, pH),

    scrim: [0.04, 0.06, 0.08, 0.45],
    error: oklchToRgba(0.46, 0.16, 25),
    onError: oklchToRgba(0.99, 0.005, 25),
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
