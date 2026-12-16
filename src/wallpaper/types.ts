export type WallpaperEngineId =
  | 'batik'
  | 'archipelago'
  | 'wayang'
  | 'pusaka'
  | 'atelier'
  | 'surreal'
  | 'expressive'
  | 'paper'
  | 'glass'
  | 'caustic'
  | 'architectural'
  | 'kinetic'
  | 'sculpture'
  | 'celestial'
  | 'genesis';

export type WallpaperCodeChar =
  | 'B'
  | 'A'
  | 'W'
  | 'U'
  | 'X'
  | 'M'
  | 'E'
  | 'P'
  | 'G'
  | 'C'
  | 'R'
  | 'K'
  | 'S'
  | 'L'
  | 'Z';

export type WallpaperPaletteId =
  | 'site'
  | 'sogan'
  | 'indigo'
  | 'songket'
  | 'banda'
  | 'merapi'
  | 'pandan'
  | 'mint'
  | 'cobalt'
  | 'plum'
  | 'terra'
  | 'mono';

export type WallpaperToneMode = 'auto' | 'dark' | 'light';

export type WallpaperMotionMode = 'static' | 'loop';

export type WallpaperLoopDuration = 4 | 6 | 8;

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

export type GlslChunkId = 'noise' | 'sdf2d' | 'sdf3d' | 'optics' | 'batik';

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
  readonly motionMode?: WallpaperMotionMode;
  readonly loopDuration?: WallpaperLoopDuration;
  readonly toneOverride?: WallpaperToneMode;
}

export interface WallpaperEngineSpec {
  readonly id: WallpaperEngineId;
  readonly codeChar: WallpaperCodeChar;
  readonly index: number;
  readonly label: string;
  readonly shortLabel: string;
  readonly mobileLabel: string;
  readonly detail: string;
  readonly isNusantara?: boolean;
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
  readonly isNusantara?: boolean;
}

export interface WallpaperStyleModule {
  readonly spec: WallpaperThemeSpec;
  readonly programKey?: string;
  readonly chunks: readonly GlslChunkId[];
  readonly glslBody: string;
}

export interface WallpaperFamilyPack {
  readonly spec: WallpaperEngineSpec;
  readonly styles: readonly WallpaperStyleModule[];
}

export interface WallpaperPaletteSpec {
  readonly id: WallpaperPaletteId;
  readonly label: string;
  readonly sourceHex: string | null;
  readonly swatchHex: string;
  readonly accentHex: string;
  readonly darkBgHex: string;
  readonly lightBgHex: string;
  readonly tertiaryHex?: string;
  readonly mono?: boolean;
  readonly isNusantara?: boolean;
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
  readonly genomeA: Float32Array;
  readonly genomeB: Float32Array;
  readonly controls: Float32Array;
  readonly extra: Float32Array;
}

export interface WallpaperInspectorTabSpec {
  readonly id: WallpaperInspectorTab;
  readonly label: string;
}

export interface WallpaperOverlayModeSpec {
  readonly id: WallpaperOverlayMode;
  readonly label: string;
  readonly shortLabel: string;
}

export interface WallpaperToneModeSpec {
  readonly id: WallpaperToneMode;
  readonly label: string;
}

export interface WallpaperMotionModeSpec {
  readonly id: WallpaperMotionMode;
  readonly label: string;
  readonly shortLabel: string;
}

export const WALLPAPER_MIN_DIM = 320;
export const WALLPAPER_MAX_DIM = 4096;
export const WALLPAPER_THEMES_PER_PAGE = 6;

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

export const WALLPAPER_TONE_MODES: readonly WallpaperToneModeSpec[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
] as const;

export const WALLPAPER_MOTION_MODES: readonly WallpaperMotionModeSpec[] = [
  { id: 'static', label: 'Static Still', shortLabel: 'Static' },
  { id: 'loop', label: 'Live Loop', shortLabel: 'Live' },
] as const;

export const WALLPAPER_LOOP_DURATIONS: readonly WallpaperLoopDuration[] = [4, 6, 8] as const;

export const WALLPAPER_SIZE_PRESETS: readonly WallpaperSizePresetSpec[] = [
  { id: 'poco-f7', label: 'POCO F7', shortLabel: 'Phone', width: 1280, height: 2772 },
  { id: 'phone-tall', label: 'Phone 9:20', shortLabel: '9:20', width: 1440, height: 3200 },
  { id: 'tablet', label: 'Tablet 16:10', shortLabel: 'Tablet', width: 2880, height: 1800 },
  { id: 'desktop-4k', label: 'Desktop 4K', shortLabel: '4K', width: 3840, height: 2160 },
  { id: 'ultrawide', label: 'Ultrawide', shortLabel: '21:9', width: 3440, height: 1440 },
  { id: 'square', label: 'Foldable', shortLabel: '1:1', width: 2208, height: 2208 },
] as const;

function clamp01Local(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampNumLocal(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export const WALLPAPER_SLIDERS: readonly WallpaperSliderSpec[] = [
  {
    id: 'complexity',
    label: 'Structure',
    min: 0,
    max: 1,
    format: (v) => `${Math.round(clamp01Local(v) * 100)}%`,
  },
  {
    id: 'refraction',
    label: 'Optical Depth',
    min: 0,
    max: 1,
    format: (v) => `${Math.round(clamp01Local(v) * 100)}%`,
  },
  {
    id: 'scale',
    label: 'Framing',
    min: 0,
    max: 1,
    format: (v) => `${(0.65 + clamp01Local(v) * 0.9).toFixed(2)}×`,
  },
  {
    id: 'colorShift',
    label: 'Color Shift',
    min: -1,
    max: 1,
    format: (v) => {
      const deg = Math.round(clampNumLocal(v, -1, 1) * 180);
      return deg > 0 ? `+${deg}°` : `${deg}°`;
    },
  },
  {
    id: 'angle',
    label: 'Flow Angle',
    min: 0,
    max: 1,
    format: (v) => `${Math.round(clamp01Local(v) * 360)}°`,
  },
  {
    id: 'grain',
    label: 'Film Grain',
    min: 0,
    max: 1,
    format: (v) => `${Math.round(clamp01Local(v) * 100)}%`,
  },
] as const;
