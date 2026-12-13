import { generateM3Palette, M3Palette, RGBA, ThemeMode } from './m3Color';

export type WallpaperEngineId = 'expressive' | 'paper' | 'glass' | 'caustic';

export type WallpaperPaletteId = 'site' | 'mint' | 'cobalt' | 'plum' | 'terra' | 'mono';

export type WallpaperInspectorTab = 'themes' | 'tune' | 'export';

export type WallpaperOverlayMode = 'clean' | 'lockscreen' | 'homescreen';

export type WallpaperSizePresetId =
  | 'poco-f7'
  | 'phone-tall'
  | 'tablet'
  | 'desktop-4k'
  | 'ultrawide'
  | 'square'
  | 'custom';

export type WallpaperSliderId =
  | 'complexity'
  | 'refraction'
  | 'scale'
  | 'colorShift'
  | 'angle'
  | 'grain';

export interface WallpaperConfig {
  readonly engine: WallpaperEngineId;
  readonly variant: number;
  readonly seed: number;
  readonly paletteId: WallpaperPaletteId;
  readonly complexity: number;
  readonly refraction: number;
  readonly scale: number;
  readonly colorShift: number;
  readonly angle: number;
  readonly grain: number;
}

export interface WallpaperEngineSpec {
  readonly id: WallpaperEngineId;
  readonly codeChar: 'E' | 'P' | 'G' | 'C';
  readonly index: number;
  readonly label: string;
  readonly shortLabel: string;
  readonly detail: string;
}

export interface WallpaperThemeSpec {
  readonly id: string;
  readonly engine: WallpaperEngineId;
  readonly variant: number;
  readonly label: string;
  readonly subtitle: string;
  readonly defaultSeed: number;
  readonly defaultPalette: WallpaperPaletteId;
  readonly defaultComplexity: number;
  readonly defaultRefraction: number;
  readonly defaultScale: number;
  readonly defaultAngle: number;
  readonly defaultGrain: number;
  readonly swatches: readonly [string, string, string];
}

export interface WallpaperPaletteSpec {
  readonly id: WallpaperPaletteId;
  readonly label: string;
  readonly sourceHex: string | null;
  readonly swatchHex: string;
  readonly accentHex: string;
  readonly darkBgHex: string;
  readonly lightBgHex: string;
  readonly mono?: boolean;
}

export interface WallpaperSizePresetSpec {
  readonly id: Exclude<WallpaperSizePresetId, 'custom'>;
  readonly label: string;
  readonly shortLabel: string;
  readonly width: number;
  readonly height: number;
}

export interface WallpaperSliderSpec {
  readonly id: WallpaperSliderId;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly format: (value: number) => string;
}

export interface WallpaperExportSpec {
  readonly presetId: WallpaperSizePresetId;
  readonly width: number;
  readonly height: number;
  readonly overlayMode: WallpaperOverlayMode;
}

export interface WallpaperUniformVectors {
  readonly engineIndex: number;
  readonly variantIndex: number;
  readonly seedA: Float32Array;
  readonly seedB: Float32Array;
  readonly seedC: Float32Array;
  readonly controls: Float32Array;
  readonly extra: Float32Array;
}

export const WALLPAPER_MIN_DIM = 320;
export const WALLPAPER_MAX_DIM = 4096;

export interface WallpaperInspectorTabSpec {
  readonly id: WallpaperInspectorTab;
  readonly label: string;
}

export interface WallpaperOverlayModeSpec {
  readonly id: WallpaperOverlayMode;
  readonly label: string;
  readonly shortLabel: string;
}

export const WALLPAPER_INSPECTOR_TABS: readonly WallpaperInspectorTabSpec[] = [
  { id: 'themes', label: 'Themes' },
  { id: 'tune', label: 'Tune' },
  { id: 'export', label: 'Export' },
] as const;

export const WALLPAPER_OVERLAY_MODES: readonly WallpaperOverlayModeSpec[] = [
  { id: 'clean', label: 'Clean', shortLabel: 'Clean' },
  { id: 'lockscreen', label: 'Lock', shortLabel: 'Lock' },
  { id: 'homescreen', label: 'Home', shortLabel: 'Home' },
] as const;

export const WALLPAPER_ENGINES: readonly WallpaperEngineSpec[] = [
  {
    id: 'expressive',
    codeChar: 'E',
    index: 0,
    label: 'M3 Expressive',
    shortLabel: 'Expressive',
    detail: 'Android 17 capsules, Nusantara flora, shape tokens & ink metaballs',
  },
  {
    id: 'paper',
    codeChar: 'P',
    index: 1,
    label: 'Paper & Geo',
    shortLabel: 'Paper',
    detail: 'Cut-paper ridges, shadow ribbons, origami creases, arches & contour isolines',
  },
  {
    id: 'glass',
    codeChar: 'G',
    index: 2,
    label: 'Blown Glass',
    shortLabel: 'Glass',
    detail: 'Raymarched borosilicate folds, crystal prisms, dichroic lenses & dew spheres',
  },
  {
    id: 'caustic',
    codeChar: 'C',
    index: 3,
    label: 'Liquid Caustic',
    shortLabel: 'Caustic',
    detail: 'Iridescent silk, opal film, aurora, chrome, bio-reef caustics & solar corona',
  },
] as const;

export const WALLPAPER_THEMES: readonly WallpaperThemeSpec[] = [
  {
    id: 'exp-capsule-stack',
    engine: 'expressive',
    variant: 0,
    label: 'Capsule Stack',
    subtitle: 'Diagonal M3 pills & ribbons',
    defaultSeed: 0x2a8f54,
    defaultPalette: 'site',
    defaultComplexity: 0.56,
    defaultRefraction: 0.52,
    defaultScale: 0.50,
    defaultAngle: 0.08,
    defaultGrain: 0.16,
    swatches: ['#C8E6C9', '#2E7D32', '#1B5E20'],
  },
  {
    id: 'exp-nusantara-flora',
    engine: 'expressive',
    variant: 1,
    label: 'Nusantara Flora',
    subtitle: 'Botanical fronds & liquid blobs',
    defaultSeed: 0x1e64b8,
    defaultPalette: 'cobalt',
    defaultComplexity: 0.62,
    defaultRefraction: 0.48,
    defaultScale: 0.48,
    defaultAngle: 0.04,
    defaultGrain: 0.14,
    swatches: ['#90CAF9', '#1565C0', '#0D2A54'],
  },
  {
    id: 'exp-shape-tokens',
    engine: 'expressive',
    variant: 2,
    label: 'Shape Tokens',
    subtitle: 'Scallops, clovers & squircles',
    defaultSeed: 0x7a42d4,
    defaultPalette: 'plum',
    defaultComplexity: 0.58,
    defaultRefraction: 0.44,
    defaultScale: 0.52,
    defaultAngle: 0.06,
    defaultGrain: 0.18,
    swatches: ['#E1BEE7', '#7B1FA2', '#38006B'],
  },
  {
    id: 'exp-metaball-ink',
    engine: 'expressive',
    variant: 3,
    label: 'Metaball Ink',
    subtitle: 'Organic bridges & graphic rings',
    defaultSeed: 0x3b3b42,
    defaultPalette: 'mono',
    defaultComplexity: 0.64,
    defaultRefraction: 0.60,
    defaultScale: 0.50,
    defaultAngle: 0.02,
    defaultGrain: 0.22,
    swatches: ['#E4E6E8', '#52565E', '#181A1F'],
  },
  {
    id: 'exp-pixel-sweep',
    engine: 'expressive',
    variant: 4,
    label: 'Pixel Sweep',
    subtitle: 'Sweeping radial pastel fans',
    defaultSeed: 0x84c270,
    defaultPalette: 'mint',
    defaultComplexity: 0.50,
    defaultRefraction: 0.56,
    defaultScale: 0.50,
    defaultAngle: 0.12,
    defaultGrain: 0.12,
    swatches: ['#B9F6CA', '#00897B', '#004D40'],
  },
  {
    id: 'exp-monolith-slab',
    engine: 'expressive',
    variant: 5,
    label: 'Monolith Slab',
    subtitle: 'Cantilevered slabs & solar eclipse',
    defaultSeed: 0xd65e32,
    defaultPalette: 'terra',
    defaultComplexity: 0.54,
    defaultRefraction: 0.62,
    defaultScale: 0.52,
    defaultAngle: 0.05,
    defaultGrain: 0.18,
    swatches: ['#FFCCBC', '#D84315', '#4E1806'],
  },
  {
    id: 'pap-strata',
    engine: 'paper',
    variant: 0,
    label: 'Paper Strata',
    subtitle: '7-layer cut ridges & cast shadow',
    defaultSeed: 0x4db6ac,
    defaultPalette: 'mint',
    defaultComplexity: 0.54,
    defaultRefraction: 0.68,
    defaultScale: 0.50,
    defaultAngle: 0.0,
    defaultGrain: 0.24,
    swatches: ['#E0F2F1', '#26A69A', '#004D40'],
  },
  {
    id: 'pap-shadow-ribbons',
    engine: 'paper',
    variant: 1,
    label: 'Shadow Ribbons',
    subtitle: 'Translucent waves & obsidian spine',
    defaultSeed: 0x2654c8,
    defaultPalette: 'cobalt',
    defaultComplexity: 0.60,
    defaultRefraction: 0.72,
    defaultScale: 0.52,
    defaultAngle: 0.06,
    defaultGrain: 0.16,
    swatches: ['#BBDEFB', '#1E88E5', '#081736'],
  },
  {
    id: 'pap-material-planes',
    engine: 'paper',
    variant: 2,
    label: 'Material Planes',
    subtitle: 'Angled sheets, stripes & orb',
    defaultSeed: 0xc4582a,
    defaultPalette: 'terra',
    defaultComplexity: 0.56,
    defaultRefraction: 0.66,
    defaultScale: 0.50,
    defaultAngle: 0.03,
    defaultGrain: 0.20,
    swatches: ['#FFE0B2', '#E65100', '#3E1C0B'],
  },
  {
    id: 'pap-topo-contours',
    engine: 'paper',
    variant: 3,
    label: 'Topo Contours',
    subtitle: 'Elevation isolines & terraces',
    defaultSeed: 0x3f8f6b,
    defaultPalette: 'site',
    defaultComplexity: 0.62,
    defaultRefraction: 0.58,
    defaultScale: 0.50,
    defaultAngle: 0.08,
    defaultGrain: 0.20,
    swatches: ['#DCEDC8', '#388E3C', '#102A14'],
  },
  {
    id: 'pap-origami-fold',
    engine: 'paper',
    variant: 4,
    label: 'Origami Fold',
    subtitle: 'Faceted paper creases & crisp light',
    defaultSeed: 0x8b46cc,
    defaultPalette: 'plum',
    defaultComplexity: 0.58,
    defaultRefraction: 0.70,
    defaultScale: 0.50,
    defaultAngle: 0.04,
    defaultGrain: 0.22,
    swatches: ['#F3E5F5', '#8E24AA', '#311B92'],
  },
  {
    id: 'pap-arch-pavilion',
    engine: 'paper',
    variant: 5,
    label: 'Arch Pavilion',
    subtitle: 'Layered M3 arches & sunlit portals',
    defaultSeed: 0xd26a3b,
    defaultPalette: 'terra',
    defaultComplexity: 0.54,
    defaultRefraction: 0.66,
    defaultScale: 0.52,
    defaultAngle: 0.0,
    defaultGrain: 0.20,
    swatches: ['#FFCCBC', '#D84315', '#3E1C0B'],
  },
  {
    id: 'gls-borofloat-fold',
    engine: 'glass',
    variant: 0,
    label: 'Borofloat Fold',
    subtitle: '3D twisted borosilicate ribbons',
    defaultSeed: 0x9f4c2a,
    defaultPalette: 'site',
    defaultComplexity: 0.58,
    defaultRefraction: 0.78,
    defaultScale: 0.52,
    defaultAngle: 0.05,
    defaultGrain: 0.12,
    swatches: ['#D7EFE6', '#2E8B78', '#102C26'],
  },
  {
    id: 'gls-prism-crown',
    engine: 'glass',
    variant: 1,
    label: 'Prism Crown',
    subtitle: 'Faceted crystal & Cauchy spectrum',
    defaultSeed: 0x3b7fe8,
    defaultPalette: 'cobalt',
    defaultComplexity: 0.64,
    defaultRefraction: 0.86,
    defaultScale: 0.54,
    defaultAngle: 0.10,
    defaultGrain: 0.10,
    swatches: ['#B3E5FC', '#1976D2', '#0B1D42'],
  },
  {
    id: 'gls-optic-torus',
    engine: 'glass',
    variant: 2,
    label: 'Optic Torus',
    subtitle: 'Sculpted liquid lens & orb bridge',
    defaultSeed: 0x8c3dd6,
    defaultPalette: 'plum',
    defaultComplexity: 0.52,
    defaultRefraction: 0.82,
    defaultScale: 0.50,
    defaultAngle: 0.07,
    defaultGrain: 0.12,
    swatches: ['#F3E5F5', '#8E24AA', '#28093B'],
  },
  {
    id: 'gls-fluted-kaca',
    engine: 'glass',
    variant: 3,
    label: 'Fluted Kaca',
    subtitle: 'Architectural vertical reeded glass',
    defaultSeed: 0x52a898,
    defaultPalette: 'mint',
    defaultComplexity: 0.55,
    defaultRefraction: 0.74,
    defaultScale: 0.50,
    defaultAngle: 0.0,
    defaultGrain: 0.14,
    swatches: ['#B2DFDB', '#00897B', '#092B28'],
  },
  {
    id: 'gls-dichroic-lens',
    engine: 'glass',
    variant: 4,
    label: 'Dichroic Lens',
    subtitle: 'Concentric optic rings & dispersion',
    defaultSeed: 0x3e6ee8,
    defaultPalette: 'cobalt',
    defaultComplexity: 0.56,
    defaultRefraction: 0.84,
    defaultScale: 0.50,
    defaultAngle: 0.04,
    defaultGrain: 0.12,
    swatches: ['#BBDEFB', '#2563EB', '#0C1C45'],
  },
  {
    id: 'gls-dew-spheres',
    engine: 'glass',
    variant: 5,
    label: 'Dew Spheres',
    subtitle: 'Sculpted liquid glass orbs & glow',
    defaultSeed: 0x62b89a,
    defaultPalette: 'mint',
    defaultComplexity: 0.58,
    defaultRefraction: 0.80,
    defaultScale: 0.52,
    defaultAngle: 0.06,
    defaultGrain: 0.12,
    swatches: ['#B2DFDB', '#14B8A6', '#0A2C2A'],
  },
  {
    id: 'cau-silk-caustic',
    engine: 'caustic',
    variant: 0,
    label: 'Silk Caustic',
    subtitle: 'Domain-warped luminous filaments',
    defaultSeed: 0x71d8a4,
    defaultPalette: 'mint',
    defaultComplexity: 0.60,
    defaultRefraction: 0.74,
    defaultScale: 0.52,
    defaultAngle: 0.06,
    defaultGrain: 0.14,
    swatches: ['#A7FFEB', '#00BFA5', '#072E29'],
  },
  {
    id: 'cau-opal-film',
    engine: 'caustic',
    variant: 1,
    label: 'Opal Film',
    subtitle: 'Thin-film soap interference sheen',
    defaultSeed: 0xa64de0,
    defaultPalette: 'plum',
    defaultComplexity: 0.66,
    defaultRefraction: 0.84,
    defaultScale: 0.54,
    defaultAngle: 0.11,
    defaultGrain: 0.12,
    swatches: ['#F8BBD0', '#AB47BC', '#220B38'],
  },
  {
    id: 'cau-aurora-veil',
    engine: 'caustic',
    variant: 2,
    label: 'Aurora Veil',
    subtitle: 'Flowing vertical light curtains',
    defaultSeed: 0x26a6d8,
    defaultPalette: 'cobalt',
    defaultComplexity: 0.54,
    defaultRefraction: 0.76,
    defaultScale: 0.48,
    defaultAngle: 0.02,
    defaultGrain: 0.16,
    swatches: ['#80DEEA', '#0288D1', '#071B30'],
  },
  {
    id: 'cau-liquid-chrome',
    engine: 'caustic',
    variant: 3,
    label: 'Liquid Chrome',
    subtitle: 'Specular mercury folds & studio sheen',
    defaultSeed: 0x5c6472,
    defaultPalette: 'mono',
    defaultComplexity: 0.58,
    defaultRefraction: 0.82,
    defaultScale: 0.52,
    defaultAngle: 0.09,
    defaultGrain: 0.14,
    swatches: ['#ECEFF1', '#607D8B', '#14181F'],
  },
  {
    id: 'cau-bio-reef',
    engine: 'caustic',
    variant: 4,
    label: 'Bio Caustics',
    subtitle: 'Luminous Voronoi ocean light web',
    defaultSeed: 0x22c8a8,
    defaultPalette: 'site',
    defaultComplexity: 0.62,
    defaultRefraction: 0.78,
    defaultScale: 0.50,
    defaultAngle: 0.05,
    defaultGrain: 0.12,
    swatches: ['#A7FFEB', '#00897B', '#052924'],
  },
  {
    id: 'cau-solar-corona',
    engine: 'caustic',
    variant: 5,
    label: 'Solar Corona',
    subtitle: 'Sweeping magnetic light ribbons',
    defaultSeed: 0xe66834,
    defaultPalette: 'terra',
    defaultComplexity: 0.58,
    defaultRefraction: 0.80,
    defaultScale: 0.52,
    defaultAngle: 0.08,
    defaultGrain: 0.14,
    swatches: ['#FFE0B2', '#EA580C', '#3A1406'],
  },
] as const;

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
    id: 'mint',
    label: 'Mint',
    sourceHex: '#0D9488',
    swatchHex: '#14B8A6',
    accentHex: '#99F6E4',
    darkBgHex: '#091918',
    lightBgHex: '#F0FDFA',
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    sourceHex: '#2563EB',
    swatchHex: '#3B82F6',
    accentHex: '#93C5FD',
    darkBgHex: '#0A1328',
    lightBgHex: '#EFF6FF',
  },
  {
    id: 'plum',
    label: 'Plum',
    sourceHex: '#9333EA',
    swatchHex: '#A855F7',
    accentHex: '#E9D5FF',
    darkBgHex: '#170B24',
    lightBgHex: '#FAF5FF',
  },
  {
    id: 'terra',
    label: 'Terra',
    sourceHex: '#D9532F',
    swatchHex: '#EA580C',
    accentHex: '#FDBA74',
    darkBgHex: '#1E0F0A',
    lightBgHex: '#FFF7ED',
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

export const WALLPAPER_SIZE_PRESETS: readonly WallpaperSizePresetSpec[] = [
  { id: 'poco-f7', label: 'POCO F7', shortLabel: 'Phone', width: 1280, height: 2772 },
  { id: 'phone-tall', label: 'Phone 9:20', shortLabel: '9:20', width: 1440, height: 3200 },
  { id: 'tablet', label: 'Tablet 16:10', shortLabel: 'Tablet', width: 2880, height: 1800 },
  { id: 'desktop-4k', label: 'Desktop 4K', shortLabel: '4K', width: 3840, height: 2160 },
  { id: 'ultrawide', label: 'Ultrawide', shortLabel: '21:9', width: 3440, height: 1440 },
  { id: 'square', label: 'Foldable', shortLabel: '1:1', width: 2208, height: 2208 },
] as const;

export const WALLPAPER_SLIDERS: readonly WallpaperSliderSpec[] = [
  {
    id: 'complexity',
    label: 'Structure',
    min: 0,
    max: 1,
    format: (v) => `${Math.round(clamp01(v) * 100)}%`,
  },
  {
    id: 'refraction',
    label: 'Optical Depth',
    min: 0,
    max: 1,
    format: (v) => `${Math.round(clamp01(v) * 100)}%`,
  },
  {
    id: 'scale',
    label: 'Framing',
    min: 0,
    max: 1,
    format: (v) => `${(0.65 + clamp01(v) * 0.9).toFixed(2)}×`,
  },
  {
    id: 'colorShift',
    label: 'Color Shift',
    min: -1,
    max: 1,
    format: (v) => {
      const deg = Math.round(clampNum(v, -1, 1) * 180);
      return deg > 0 ? `+${deg}°` : `${deg}°`;
    },
  },
  {
    id: 'angle',
    label: 'Flow Angle',
    min: 0,
    max: 1,
    format: (v) => `${Math.round(clamp01(v) * 360)}°`,
  },
  {
    id: 'grain',
    label: 'Film Grain',
    min: 0,
    max: 1,
    format: (v) => `${Math.round(clamp01(v) * 100)}%`,
  },
] as const;

export function getWallpaperEngineSpec(engine: WallpaperEngineId): WallpaperEngineSpec {
  return WALLPAPER_ENGINES.find((e) => e.id === engine) ?? WALLPAPER_ENGINES[0];
}

export function getThemesForEngine(engine: WallpaperEngineId): readonly WallpaperThemeSpec[] {
  return WALLPAPER_THEMES.filter((t) => t.engine === engine);
}

export function getThemeSpec(engine: WallpaperEngineId, variant: number): WallpaperThemeSpec {
  const list = getThemesForEngine(engine);
  const clampedIdx = Math.max(0, Math.min(list.length - 1, Math.floor(variant)));
  return list[clampedIdx] ?? WALLPAPER_THEMES[0];
}

export function createConfigForTheme(
  theme: WallpaperThemeSpec,
  keepPalette?: WallpaperPaletteId,
): WallpaperConfig {
  return {
    engine: theme.engine,
    variant: theme.variant,
    seed: theme.defaultSeed,
    paletteId: keepPalette ?? theme.defaultPalette,
    complexity: theme.defaultComplexity,
    refraction: theme.defaultRefraction,
    scale: theme.defaultScale,
    colorShift: 0,
    angle: theme.defaultAngle,
    grain: theme.defaultGrain,
  };
}

export const createConfigFromTheme = createConfigForTheme;

export const DEFAULT_WALLPAPER_CONFIG: WallpaperConfig = createConfigForTheme(WALLPAPER_THEMES[0]);

export const DEFAULT_WALLPAPER_EXPORT: WallpaperExportSpec = {
  presetId: 'poco-f7',
  width: 1280,
  height: 2772,
  overlayMode: 'lockscreen',
};

export function createDefaultWallpaperConfig(): WallpaperConfig {
  return { ...DEFAULT_WALLPAPER_CONFIG };
}

export function createDefaultExportSpec(): WallpaperExportSpec {
  return { ...DEFAULT_WALLPAPER_EXPORT };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampNum(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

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

export function resolveWallpaperPalette(
  paletteId: WallpaperPaletteId,
  sitePalette: M3Palette,
): M3Palette {
  if (paletteId === 'site') return sitePalette;
  const spec = WALLPAPER_PALETTES.find((p) => p.id === paletteId);
  if (!spec || !spec.sourceHex) return sitePalette;

  const mode: ThemeMode = sitePalette.mode;
  const seedMap: Record<Exclude<WallpaperPaletteId, 'site'>, 'sagara' | 'rimba' | 'batu' | 'senja'> = {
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

  const mixRgba = (a: RGBA, b: RGBA, t: number): RGBA => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
    1,
  ];
  const white: RGBA = [0.99, 0.99, 0.995, 1];
  const deep: RGBA = darkBg;
  const terHue: RGBA =
    paletteId === 'mint'
      ? hexToRgba('#38BDF8', 1)
      : paletteId === 'cobalt'
        ? hexToRgba('#818CF8', 1)
        : paletteId === 'plum'
          ? hexToRgba('#F472B6', 1)
          : hexToRgba('#F59E0B', 1);

  return {
    ...base,
    surface: mode === 'dark' ? darkBg : lightBg,
    surfaceContainerLow: mode === 'dark' ? mixRgba(deep, pri, 0.14) : mixRgba(lightBg, acc, 0.22),
    surfaceContainer: mode === 'dark' ? mixRgba(deep, pri, 0.22) : mixRgba(lightBg, acc, 0.36),
    primary: mode === 'dark' ? mixRgba(pri, white, 0.36) : mixRgba(pri, deep, 0.14),
    primaryContainer: mode === 'dark' ? mixRgba(deep, pri, 0.42) : mixRgba(acc, white, 0.32),
    secondaryContainer: mode === 'dark' ? mixRgba(deep, terHue, 0.34) : mixRgba(terHue, white, 0.74),
    tertiary: mode === 'dark' ? mixRgba(terHue, white, 0.32) : mixRgba(terHue, deep, 0.18),
    tertiaryContainer: mode === 'dark' ? mixRgba(deep, terHue, 0.40) : mixRgba(terHue, white, 0.66),
    outlineVariant: mode === 'dark' ? mixRgba(deep, acc, 0.32) : mixRgba(lightBg, pri, 0.28),
  };
}

export function normalizeWallpaperSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 0x2a8f54;
  return (Math.floor(Math.abs(seed)) >>> 0) & 0xffffff;
}

export function mulberry32(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function engineToIndex(engine: WallpaperEngineId): number {
  switch (engine) {
    case 'expressive':
      return 0;
    case 'paper':
      return 1;
    case 'glass':
      return 2;
    case 'caustic':
      return 3;
  }
}

export function engineToCodeChar(engine: WallpaperEngineId): 'E' | 'P' | 'G' | 'C' {
  switch (engine) {
    case 'expressive':
      return 'E';
    case 'paper':
      return 'P';
    case 'glass':
      return 'G';
    case 'caustic':
      return 'C';
  }
}

export function codeCharToEngine(ch: string): WallpaperEngineId | null {
  switch (ch.toUpperCase()) {
    case 'E':
      return 'expressive';
    case 'P':
      return 'paper';
    case 'G':
      return 'glass';
    case 'C':
      return 'caustic';
    default:
      return null;
  }
}

export function encodeSeedCode(engine: WallpaperEngineId, seed: number, variant = 0): string {
  const norm = normalizeWallpaperSeed(seed);
  const themes = getThemesForEngine(engine);
  const v = Math.max(0, Math.min(themes.length - 1, Math.floor(variant)));
  const hex = norm.toString(16).toUpperCase().padStart(6, '0');
  return `YSV-${engineToCodeChar(engine)}${v}-${hex}`;
}

export function decodeSeedCode(
  input: string,
  fallbackEngine: WallpaperEngineId = 'expressive',
  fallbackVariant = 0,
): { engine: WallpaperEngineId; variant: number; seed: number } | null {
  const cleaned = input.trim().toUpperCase();
  if (!cleaned) return null;

  const v2 = /^(?:YSV-)?([EPGC])(\d)-([0-9A-F]{1,8})$/.exec(cleaned);
  if (v2) {
    const eng = codeCharToEngine(v2[1]);
    if (!eng) return null;
    const themes = getThemesForEngine(eng);
    const vRaw = parseInt(v2[2], 10);
    const variant = Math.max(0, Math.min(themes.length - 1, Number.isFinite(vRaw) ? vRaw : 0));
    const seed = parseInt(v2[3], 16) & 0xffffff;
    return { engine: eng, variant, seed };
  }

  const v1 = /^(?:YSV-)?([EPGC])-([0-9A-F]{1,8})$/.exec(cleaned);
  if (v1) {
    const eng = codeCharToEngine(v1[1]);
    if (!eng) return null;
    const seed = parseInt(v1[2], 16) & 0xffffff;
    return { engine: eng, variant: 0, seed };
  }

  const rawHex = /^(?:0X)?([0-9A-F]{4,8})$/.exec(cleaned);
  if (rawHex) {
    const seed = parseInt(rawHex[1], 16) & 0xffffff;
    return { engine: fallbackEngine, variant: fallbackVariant, seed };
  }

  return null;
}

export function deriveWallpaperShaderParams(config: WallpaperConfig): WallpaperUniformVectors {
  const normSeed = normalizeWallpaperSeed(config.seed);
  const engIdx = engineToIndex(config.engine);
  const themes = getThemesForEngine(config.engine);
  const varIdx = Math.max(0, Math.min(themes.length - 1, Math.floor(config.variant ?? 0)));
  const rand = mulberry32(normSeed ^ ((engIdx + 1) * 0x9e3779b1) ^ ((varIdx + 1) * 0x85ebca6b));

  const rotA = (rand() - 0.5) * Math.PI * 1.4;
  const rotB = (rand() - 0.5) * Math.PI * 1.4;
  const freqA = 1.6 + rand() * 2.4;
  const freqB = 1.4 + rand() * 2.6;

  const offsetX = (rand() - 0.5) * 0.55;
  const offsetY = (rand() - 0.5) * 0.55;
  const phaseA = rand() * Math.PI * 2;
  const phaseB = rand() * Math.PI * 2;

  const asymmetry = 0.25 + rand() * 0.75;
  const motifMix = rand();
  const twistBias = (rand() - 0.5) * 1.6;
  const ridgeSharpness = 0.35 + rand() * 0.65;

  const angleRad = clamp01(config.angle ?? 0) * Math.PI * 2;
  const grainAmount = clamp01(config.grain ?? 0.16);

  return {
    engineIndex: engIdx,
    variantIndex: varIdx,
    seedA: new Float32Array([rotA, rotB, freqA, freqB]),
    seedB: new Float32Array([offsetX, offsetY, phaseA, phaseB]),
    seedC: new Float32Array([asymmetry, motifMix, twistBias, ridgeSharpness]),
    controls: new Float32Array([
      clamp01(config.complexity),
      clamp01(config.refraction),
      clamp01(config.scale),
      clampNum(config.colorShift, -1, 1),
    ]),
    extra: new Float32Array([angleRad, grainAmount, varIdx, 0]),
  };
}

export function nextRandomWallpaperSeed(previousSeed: number, entropy = Math.random()): number {
  const prev = normalizeWallpaperSeed(previousSeed);
  const raw = Math.floor(clamp01(entropy) * 0x1000000) & 0xffffff;
  const mixed = ((raw ^ ((prev * 1664525 + 1013904223) >>> 8)) >>> 0) & 0xffffff;
  return mixed === prev ? (mixed + 0x13579b) & 0xffffff : mixed;
}

export function generateRandomSeed24(previousSeed: number): number {
  return nextRandomWallpaperSeed(previousSeed);
}

export function clampExportDimensions(width: number, height: number): { width: number; height: number } {
  const w = Number.isFinite(width) ? Math.round(width) : 1280;
  const h = Number.isFinite(height) ? Math.round(height) : 2772;
  return {
    width: Math.max(WALLPAPER_MIN_DIM, Math.min(WALLPAPER_MAX_DIM, w)),
    height: Math.max(WALLPAPER_MIN_DIM, Math.min(WALLPAPER_MAX_DIM, h)),
  };
}

export function matchSizePreset(width: number, height: number): WallpaperSizePresetId {
  for (const p of WALLPAPER_SIZE_PRESETS) {
    if (p.width === width && p.height === height) return p.id;
  }
  return 'custom';
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function formatAspectRatio(width: number, height: number): string {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const ratio = w / h;
  const known: readonly [number, string][] = [
    [1, '1:1'],
    [16 / 9, '16:9'],
    [9 / 16, '9:16'],
    [16 / 10, '16:10'],
    [10 / 16, '10:16'],
    [21 / 9, '21:9'],
    [9 / 21, '9:21'],
    [1280 / 2772, '9:19.5'],
    [2772 / 1280, '19.5:9'],
    [9 / 20, '9:20'],
    [20 / 9, '20:9'],
    [4 / 3, '4:3'],
    [3 / 4, '3:4'],
  ];
  for (const [target, label] of known) {
    if (Math.abs(ratio - target) < 0.008) return label;
  }
  const g = gcd(w, h);
  const rw = w / g;
  const rh = h / g;
  if (rw <= 32 && rh <= 32) return `${rw}:${rh}`;
  if (w >= h) return `${(w / h).toFixed(2)}:1`;
  return `1:${(h / w).toFixed(2)}`;
}

export function computePreviewFrameRect(
  stageRect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  targetWidth: number,
  targetHeight: number,
  padding = 24,
): { x: number; y: number; w: number; h: number } {
  const availW = Math.max(40, stageRect.w - padding * 2);
  const availH = Math.max(40, stageRect.h - padding * 2);
  const aspect = Math.max(0.2, Math.min(5.0, targetWidth / Math.max(1, targetHeight)));
  let w = availW;
  let h = w / aspect;
  if (h > availH) {
    h = availH;
    w = h * aspect;
  }
  w = Math.max(40, Math.round(w));
  h = Math.max(40, Math.round(h));
  return {
    x: Math.round(stageRect.x + (stageRect.w - w) * 0.5),
    y: Math.round(stageRect.y + (stageRect.h - h) * 0.5),
    w,
    h,
  };
}

const VALID_ENGINES: readonly WallpaperEngineId[] = ['expressive', 'paper', 'glass', 'caustic'];
const VALID_PALETTES: readonly WallpaperPaletteId[] = ['site', 'mint', 'cobalt', 'plum', 'terra', 'mono'];

export function serializeWallpaperConfig(config: WallpaperConfig): string {
  return JSON.stringify({
    v: 2,
    engine: config.engine,
    variant: Math.floor(config.variant ?? 0),
    seed: normalizeWallpaperSeed(config.seed),
    paletteId: config.paletteId ?? 'site',
    complexity: Number(clamp01(config.complexity).toFixed(4)),
    refraction: Number(clamp01(config.refraction).toFixed(4)),
    scale: Number(clamp01(config.scale).toFixed(4)),
    colorShift: Number(clampNum(config.colorShift, -1, 1).toFixed(4)),
    angle: Number(clamp01(config.angle ?? 0).toFixed(4)),
    grain: Number(clamp01(config.grain ?? 0.16).toFixed(4)),
  });
}

export function deserializeWallpaperConfig(raw: string | null | undefined): WallpaperConfig | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj !== 'object') return null;
    const engine = obj.engine as WallpaperEngineId;
    if (!VALID_ENGINES.includes(engine)) return null;
    const themes = getThemesForEngine(engine);
    const variantRaw = typeof obj.variant === 'number' && Number.isFinite(obj.variant) ? Math.floor(obj.variant) : 0;
    const variant = Math.max(0, Math.min(themes.length - 1, variantRaw));
    const paletteRaw = obj.paletteId as WallpaperPaletteId;
    const paletteId: WallpaperPaletteId = VALID_PALETTES.includes(paletteRaw) ? paletteRaw : 'site';
    const seed = normalizeWallpaperSeed(typeof obj.seed === 'number' ? obj.seed : 0x2a8f54);
    const complexity = typeof obj.complexity === 'number' && Number.isFinite(obj.complexity) ? clamp01(obj.complexity) : 0.56;
    const refraction = typeof obj.refraction === 'number' && Number.isFinite(obj.refraction) ? clamp01(obj.refraction) : 0.62;
    const scale = typeof obj.scale === 'number' && Number.isFinite(obj.scale) ? clamp01(obj.scale) : 0.50;
    const colorShift = typeof obj.colorShift === 'number' && Number.isFinite(obj.colorShift) ? clampNum(obj.colorShift, -1, 1) : 0;
    const angle = typeof obj.angle === 'number' && Number.isFinite(obj.angle) ? clamp01(obj.angle) : 0.06;
    const grain = typeof obj.grain === 'number' && Number.isFinite(obj.grain) ? clamp01(obj.grain) : 0.16;
    return {
      engine,
      variant,
      seed,
      paletteId,
      complexity,
      refraction,
      scale,
      colorShift,
      angle,
      grain,
    };
  } catch {
    return null;
  }
}

export function buildWallpaperFilename(config: WallpaperConfig, width: number, height: number): string {
  const code = encodeSeedCode(config.engine, config.seed, config.variant).toLowerCase();
  const theme = getThemeSpec(config.engine, config.variant);
  return `yasvara-${theme.id}-${code}-${width}x${height}.png`;
}

/**
 * Builds the procedural shader config for a miniature theme-card preview.
 * Mirrors the active live stage config for the currently selected theme while
 * showcasing each unselected theme's curated signature composition in the active colorway.
 */
export function buildThemePreviewConfig(
  theme: WallpaperThemeSpec,
  activeConfig: WallpaperConfig,
): WallpaperConfig {
  if (theme.engine === activeConfig.engine && theme.variant === activeConfig.variant) {
    return activeConfig;
  }
  return {
    engine: theme.engine,
    variant: theme.variant,
    seed: theme.defaultSeed,
    paletteId: activeConfig.paletteId,
    complexity: theme.defaultComplexity,
    refraction: theme.defaultRefraction,
    scale: theme.defaultScale,
    colorShift: 0,
    angle: theme.defaultAngle,
    grain: theme.defaultGrain * 0.5,
  };
}
