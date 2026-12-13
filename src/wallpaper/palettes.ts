import { generateM3Palette, M3Palette, RGBA, ThemeMode } from '../engine/m3Color';
import { WallpaperPaletteId, WallpaperPaletteSpec, WallpaperToneMode } from './types';

export const WALLPAPER_PALETTES: readonly WallpaperPaletteSpec[] = [
  {
    id: 'site',
    label: 'Site',
    sourceHex: null,
    swatchHex: '#3A7D56',
    accentHex: '#7BC99A',
    darkBgHex: '#0F1511',
    lightBgHex: '#F4FBF5',
  },
  {
    id: 'sogan',
    label: 'Sogan',
    sourceHex: '#8B5A2B',
    swatchHex: '#A1622C',
    accentHex: '#E8C391',
    darkBgHex: '#18100A',
    lightBgHex: '#FBF5EC',
    tertiaryHex: '#D4A359',
    isNusantara: true,
  },
  {
    id: 'indigo',
    label: 'Indigo',
    sourceHex: '#1E3A8A',
    swatchHex: '#2B4EA2',
    accentHex: '#A5C4F3',
    darkBgHex: '#091021',
    lightBgHex: '#F0F5FC',
    tertiaryHex: '#D6B072',
    isNusantara: true,
  },
  {
    id: 'songket',
    label: 'Songket',
    sourceHex: '#9F1239',
    swatchHex: '#B91C47',
    accentHex: '#F6C96E',
    darkBgHex: '#1C0910',
    lightBgHex: '#FDF4F5',
    tertiaryHex: '#E5B24C',
    isNusantara: true,
  },
  {
    id: 'banda',
    label: 'Banda',
    sourceHex: '#0E7490',
    swatchHex: '#0891B2',
    accentHex: '#7CE8E2',
    darkBgHex: '#06191F',
    lightBgHex: '#EEFBFC',
    tertiaryHex: '#2DD4BF',
    isNusantara: true,
  },
  {
    id: 'merapi',
    label: 'Merapi',
    sourceHex: '#C2410C',
    swatchHex: '#DC4C19',
    accentHex: '#FDBA74',
    darkBgHex: '#190C08',
    lightBgHex: '#FDF5F0',
    tertiaryHex: '#F59E0B',
    isNusantara: true,
  },
  {
    id: 'pandan',
    label: 'Pandan',
    sourceHex: '#15803D',
    swatchHex: '#22964B',
    accentHex: '#A7F3B5',
    darkBgHex: '#0A1910',
    lightBgHex: '#F1FBF3',
    tertiaryHex: '#84CC16',
    isNusantara: true,
  },
  {
    id: 'mint',
    label: 'Mint',
    sourceHex: '#0D9488',
    swatchHex: '#14B8A6',
    accentHex: '#99F6E4',
    darkBgHex: '#091918',
    lightBgHex: '#F0FDFA',
    tertiaryHex: '#38BDF8',
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    sourceHex: '#2563EB',
    swatchHex: '#3B82F6',
    accentHex: '#93C5FD',
    darkBgHex: '#0A1328',
    lightBgHex: '#EFF6FF',
    tertiaryHex: '#818CF8',
  },
  {
    id: 'plum',
    label: 'Plum',
    sourceHex: '#9333EA',
    swatchHex: '#A855F7',
    accentHex: '#E9D5FF',
    darkBgHex: '#170B24',
    lightBgHex: '#FAF5FF',
    tertiaryHex: '#F472B6',
  },
  {
    id: 'terra',
    label: 'Terra',
    sourceHex: '#D9532F',
    swatchHex: '#EA580C',
    accentHex: '#FDBA74',
    darkBgHex: '#1E0F0A',
    lightBgHex: '#FFF7ED',
    tertiaryHex: '#F59E0B',
  },
  {
    id: 'mono',
    label: 'Mono',
    sourceHex: '#52525B',
    swatchHex: '#71717A',
    accentHex: '#D4D4D8',
    darkBgHex: '#111113',
    lightBgHex: '#F4F4F5',
    mono: true,
  },
] as const;

export const VALID_PALETTE_IDS: readonly WallpaperPaletteId[] = WALLPAPER_PALETTES.map((p) => p.id);

export function hexToRgba(hex: string, a = 1): RGBA {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
}

function desaturateRgba(c: RGBA, factor = 0.88): RGBA {
  const luma = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  return [
    c[0] + (luma - c[0]) * factor,
    c[1] + (luma - c[1]) * factor,
    c[2] + (luma - c[2]) * factor,
    c[3],
  ];
}

function mixRgba(a: RGBA, b: RGBA, t: number): RGBA {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
    1,
  ];
}

export function resolveEffectiveToneMode(
  sitePalette: M3Palette,
  toneOverride?: WallpaperToneMode,
): ThemeMode {
  if (toneOverride === 'dark' || toneOverride === 'light') {
    return toneOverride;
  }
  return sitePalette.mode;
}

export function resolveWallpaperPalette(
  paletteId: WallpaperPaletteId,
  sitePalette: M3Palette,
  toneOverride?: WallpaperToneMode,
): M3Palette {
  const mode: ThemeMode = resolveEffectiveToneMode(sitePalette, toneOverride);

  if (paletteId === 'site') {
    if (mode === sitePalette.mode) return sitePalette;
    return generateM3Palette(sitePalette.seed, mode);
  }

  const spec = WALLPAPER_PALETTES.find((p) => p.id === paletteId);
  if (!spec || !spec.sourceHex) {
    return mode === sitePalette.mode ? sitePalette : generateM3Palette(sitePalette.seed, mode);
  }

  const seedMap: Record<Exclude<WallpaperPaletteId, 'site'>, 'sagara' | 'rimba' | 'batu' | 'senja'> = {
    sogan: 'senja',
    indigo: 'sagara',
    songket: 'senja',
    banda: 'sagara',
    merapi: 'senja',
    pandan: 'rimba',
    mint: 'rimba',
    cobalt: 'sagara',
    plum: 'sagara',
    terra: 'senja',
    mono: 'batu',
  };

  const base = generateM3Palette(seedMap[paletteId], mode);
  const pri = hexToRgba(spec.swatchHex, 1);
  const acc = hexToRgba(spec.accentHex, 1);
  const darkBg = hexToRgba(spec.darkBgHex, 1);
  const lightBg = hexToRgba(spec.lightBgHex, 1);

  if (spec.mono) {
    return {
      ...base,
      mode,
      surface: mode === 'dark' ? darkBg : lightBg,
      surfaceContainerLow: mode === 'dark' ? [0.10, 0.105, 0.115, 1] : [0.92, 0.925, 0.935, 1],
      surfaceContainer: mode === 'dark' ? [0.15, 0.155, 0.168, 1] : [0.87, 0.875, 0.89, 1],
      primary: mode === 'dark' ? [0.82, 0.84, 0.88, 1] : [0.22, 0.24, 0.28, 1],
      primaryContainer: mode === 'dark' ? [0.26, 0.28, 0.32, 1] : [0.84, 0.85, 0.88, 1],
      secondaryContainer: mode === 'dark' ? [0.22, 0.23, 0.26, 1] : [0.88, 0.89, 0.91, 1],
      tertiary: mode === 'dark' ? [0.64, 0.66, 0.72, 1] : [0.38, 0.40, 0.46, 1],
      tertiaryContainer: mode === 'dark' ? [0.20, 0.21, 0.25, 1] : [0.80, 0.82, 0.86, 1],
      outlineVariant: desaturateRgba(base.outlineVariant, 0.95),
    };
  }

  const white: RGBA = [0.99, 0.99, 0.995, 1];
  const deep: RGBA = darkBg;
  const terHue: RGBA = hexToRgba(spec.tertiaryHex ?? spec.accentHex, 1);

  return {
    ...base,
    mode,
    surface: mode === 'dark' ? darkBg : lightBg,
    surfaceContainerLow: mode === 'dark' ? mixRgba(deep, pri, 0.14) : mixRgba(lightBg, acc, 0.22),
    surfaceContainer: mode === 'dark' ? mixRgba(deep, pri, 0.22) : mixRgba(lightBg, acc, 0.36),
    primary: mode === 'dark' ? mixRgba(pri, white, 0.34) : mixRgba(pri, deep, 0.14),
    primaryContainer: mode === 'dark' ? mixRgba(deep, pri, 0.44) : mixRgba(acc, white, 0.30),
    secondaryContainer: mode === 'dark' ? mixRgba(deep, terHue, 0.34) : mixRgba(terHue, white, 0.72),
    tertiary: mode === 'dark' ? mixRgba(terHue, white, 0.30) : mixRgba(terHue, deep, 0.18),
    tertiaryContainer: mode === 'dark' ? mixRgba(deep, terHue, 0.40) : mixRgba(terHue, white, 0.64),
    outlineVariant: mode === 'dark' ? mixRgba(deep, acc, 0.32) : mixRgba(lightBg, pri, 0.28),
  };
}
