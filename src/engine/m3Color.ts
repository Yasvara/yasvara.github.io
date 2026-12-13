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

export type MonetStyle = 'expressive' | 'tonal' | 'vibrant' | 'monochrome';
export type ContrastLevel = 'standard' | 'medium' | 'high';

export interface PaletteOptions {
  readonly style?: MonetStyle;
  readonly vividness?: number; // 0.3 .. 1.8 (default 1.0)
  readonly contrast?: ContrastLevel;
  readonly pureBlack?: boolean;
}

export interface M3Palette {
  readonly seed: SeedId;
  readonly mode: ThemeMode;
  readonly style: MonetStyle;
  readonly vividness: number;
  readonly contrast: ContrastLevel;
  readonly pureBlack: boolean;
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

export function generateM3Palette(
  seedId: SeedId,
  mode: ThemeMode,
  opts?: PaletteOptions,
): M3Palette {
  const s = getSeedSpec(seedId);
  const style: MonetStyle = opts?.style ?? 'expressive';
  const vividness = Math.max(0.3, Math.min(1.8, opts?.vividness ?? 1.0));
  const contrast: ContrastLevel = opts?.contrast ?? 'standard';
  const pureBlack = Boolean(opts?.pureBlack);

  const isMono = style === 'monochrome';
  const styleChroma =
    style === 'monochrome'
      ? 0.04
      : style === 'vibrant'
        ? 1.28
        : style === 'tonal'
          ? 0.86
          : 1.0;

  const secOff =
    style === 'tonal'
      ? s.secondaryHueOffset * 0.5
      : style === 'vibrant'
        ? s.secondaryHueOffset + 14
        : s.secondaryHueOffset;
  const terOff =
    style === 'tonal'
      ? s.tertiaryHueOffset * 0.6
      : style === 'vibrant'
        ? s.tertiaryHueOffset + 32
        : s.tertiaryHueOffset;

  const pH = s.hue;
  const sH = (s.hue + secOff + 360) % 360;
  const tH = (s.hue + terOff + 360) % 360;
  const nH = s.hue;

  const cScale = vividness * styleChroma;
  const pC = isMono ? 0.005 : Math.min(0.24, s.chroma * cScale);
  const sC = isMono ? 0.004 : Math.min(0.14, 0.042 * cScale);
  const tC = isMono ? 0.004 : Math.min(0.18, 0.074 * cScale);
  const nC = isMono ? 0.002 : Math.min(0.022, 0.008 * Math.min(1.4, vividness));

  const cBoost = contrast === 'high' ? 0.08 : contrast === 'medium' ? 0.04 : 0;

  if (mode === 'dark') {
    const blackOff = pureBlack ? 0.165 : 0;
    const darkSurf = pureBlack ? ([0, 0, 0, 1] as RGBA) : oklchToRgba(0.165, nC * 0.75, nH);
    return {
      seed: seedId,
      mode,
      style,
      vividness,
      contrast,
      pureBlack,
      primary: oklchToRgba(Math.min(0.92, 0.81 + cBoost), pC * 0.86, pH),
      onPrimary: oklchToRgba(Math.max(0.12, 0.22 - cBoost * 0.7), pC * 0.62, pH),
      primaryContainer: oklchToRgba(0.32 - cBoost * 0.35, pC * 0.72, pH),
      onPrimaryContainer: oklchToRgba(Math.min(0.97, 0.93 + cBoost * 0.4), pC * 0.30, pH),

      secondary: oklchToRgba(Math.min(0.90, 0.80 + cBoost * 0.8), sC * 0.90, sH),
      onSecondary: oklchToRgba(Math.max(0.12, 0.22 - cBoost * 0.6), sC * 0.72, sH),
      secondaryContainer: oklchToRgba(0.31 - cBoost * 0.3, sC * 0.82, sH),
      onSecondaryContainer: oklchToRgba(Math.min(0.96, 0.92 + cBoost * 0.4), sC * 0.58, sH),

      tertiary: oklchToRgba(Math.min(0.91, 0.82 + cBoost * 0.8), tC * 0.92, tH),
      onTertiary: oklchToRgba(Math.max(0.12, 0.22 - cBoost * 0.6), tC * 0.62, tH),
      tertiaryContainer: oklchToRgba(0.33 - cBoost * 0.3, tC * 0.78, tH),
      onTertiaryContainer: oklchToRgba(Math.min(0.96, 0.93 + cBoost * 0.4), tC * 0.42, tH),

      surface: darkSurf,
      surfaceDim: pureBlack ? ([0, 0, 0, 1] as RGBA) : oklchToRgba(0.140, nC * 0.62, nH),
      surfaceContainerLowest: pureBlack ? ([0, 0, 0, 1] as RGBA) : oklchToRgba(0.130, nC * 0.62, nH),
      surfaceContainerLow: oklchToRgba(Math.max(0.095, 0.195 - blackOff * 0.52), nC * 0.85, nH),
      surfaceContainer: oklchToRgba(Math.max(0.135, 0.218 - blackOff * 0.44), nC, nH),
      surfaceContainerHigh: oklchToRgba(Math.max(0.180, 0.252 - blackOff * 0.38), nC * 1.12, nH),
      surfaceContainerHighest: oklchToRgba(Math.max(0.225, 0.290 - blackOff * 0.32), nC * 1.25, nH),

      onSurface: oklchToRgba(Math.min(0.985, 0.955 + cBoost * 0.4), nC * 0.55, nH),
      onSurfaceVariant: oklchToRgba(Math.min(0.92, 0.855 + cBoost * 0.85), nC * 0.95, nH),
      outline: oklchToRgba(Math.min(0.76, 0.630 + cBoost * 1.15), nC * 1.05, nH),
      outlineVariant: oklchToRgba(Math.min(0.54, 0.390 + cBoost * 1.1), nC * 1.2, nH),

      inverseSurface: oklchToRgba(0.925, nC * 0.62, nH),
      inverseOnSurface: oklchToRgba(0.200, nC, nH),
      inversePrimary: oklchToRgba(0.450, pC, pH),

      scrim: [0.03, 0.03, 0.03, 0.62],
      error: oklchToRgba(0.78, 0.12, 25),
      onError: oklchToRgba(0.20, 0.07, 25),
    };
  }

  return {
    seed: seedId,
    mode,
    style,
    vividness,
    contrast,
    pureBlack,
    primary: oklchToRgba(Math.max(0.28, 0.44 - cBoost * 1.1), pC * 1.05, pH),
    onPrimary: oklchToRgba(0.99, 0.004, pH),
    primaryContainer: oklchToRgba(Math.min(0.95, 0.90 + cBoost * 0.35), pC * 0.54, pH),
    onPrimaryContainer: oklchToRgba(Math.max(0.12, 0.21 - cBoost * 0.8), pC * 0.72, pH),

    secondary: oklchToRgba(Math.max(0.30, 0.45 - cBoost), sC, sH),
    onSecondary: oklchToRgba(0.99, 0.004, sH),
    secondaryContainer: oklchToRgba(Math.min(0.95, 0.90 + cBoost * 0.35), sC * 0.76, sH),
    onSecondaryContainer: oklchToRgba(Math.max(0.12, 0.22 - cBoost * 0.8), sC * 0.85, sH),

    tertiary: oklchToRgba(Math.max(0.30, 0.46 - cBoost), tC, tH),
    onTertiary: oklchToRgba(0.99, 0.004, tH),
    tertiaryContainer: oklchToRgba(Math.min(0.95, 0.90 + cBoost * 0.35), tC * 0.76, tH),
    onTertiaryContainer: oklchToRgba(Math.max(0.12, 0.22 - cBoost * 0.8), tC * 0.74, tH),

    surface: oklchToRgba(0.982, nC * 0.75, nH),
    surfaceDim: oklchToRgba(0.912, nC * 1.25, nH),
    surfaceContainerLowest: oklchToRgba(0.998, nC * 0.25, nH),
    surfaceContainerLow: oklchToRgba(0.956, nC * 1.12, nH),
    surfaceContainer: oklchToRgba(0.934, nC * 1.45, nH),
    surfaceContainerHigh: oklchToRgba(0.906, nC * 1.65, nH),
    surfaceContainerHighest: oklchToRgba(0.876, nC * 1.85, nH),

    onSurface: oklchToRgba(Math.max(0.10, 0.185 - cBoost * 0.8), nC * 1.25, nH),
    onSurfaceVariant: oklchToRgba(Math.max(0.24, 0.405 - cBoost * 1.3), nC * 1.65, nH),
    outline: oklchToRgba(Math.max(0.35, 0.525 - cBoost * 1.2), nC * 1.4, nH),
    outlineVariant: oklchToRgba(Math.max(0.66, 0.810 - cBoost * 1.1), nC * 1.65, nH),

    inverseSurface: oklchToRgba(0.210, nC * 1.25, nH),
    inverseOnSurface: oklchToRgba(0.955, nC * 0.62, nH),
    inversePrimary: oklchToRgba(0.805, pC * 0.85, pH),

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
