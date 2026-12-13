import { VALID_PALETTE_IDS } from '../wallpaper/palettes';
import { getThemeSpec, getThemesForEngine, WALLPAPER_THEMES } from '../wallpaper/registry';
import { encodeSeedCode, ENGINE_ORDER, normalizeWallpaperSeed } from '../wallpaper/seedCodec';
import {
  WALLPAPER_LOOP_DURATIONS,
  WALLPAPER_MAX_DIM,
  WALLPAPER_MIN_DIM,
  WALLPAPER_SIZE_PRESETS,
  WallpaperConfig,
  WallpaperEngineId,
  WallpaperExportSpec,
  WallpaperLoopDuration,
  WallpaperMotionMode,
  WallpaperPaletteId,
  WallpaperSizePresetId,
  WallpaperThemeSpec,
  WallpaperToneMode,
} from '../wallpaper/types';

export * from '../wallpaper/types';
export * from '../wallpaper/palettes';
export * from '../wallpaper/seedCodec';
export * from '../wallpaper/uniformParams';
export * from '../wallpaper/genome';
export * from '../wallpaper/dna/types';
export * from '../wallpaper/dna/dnaCompiler';
export * from '../wallpaper/registry';
export * from '../wallpaper/dna/types';
export * from '../wallpaper/dna/dnaCompiler';
export * from '../wallpaper/dna/types';
export * from '../wallpaper/dna/dnaCompiler';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampNum(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createConfigForTheme(
  theme: WallpaperThemeSpec,
  keepPalette?: WallpaperPaletteId,
  motionMode: WallpaperMotionMode = 'static',
  loopDuration: WallpaperLoopDuration = 6,
  toneOverride: WallpaperToneMode = 'auto',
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
    motionMode,
    loopDuration,
    toneOverride,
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

export function serializeWallpaperConfig(config: WallpaperConfig): string {
  return JSON.stringify({
    v: 3,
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
    motionMode: config.motionMode === 'loop' ? 'loop' : 'static',
    loopDuration: WALLPAPER_LOOP_DURATIONS.includes(config.loopDuration ?? 6)
      ? (config.loopDuration ?? 6)
      : 6,
    toneOverride:
      config.toneOverride === 'dark' || config.toneOverride === 'light'
        ? config.toneOverride
        : 'auto',
  });
}

export function deserializeWallpaperConfig(raw: string | null | undefined): WallpaperConfig | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (!obj || typeof obj !== 'object') return null;
    const engine = obj.engine as WallpaperEngineId;
    if (!ENGINE_ORDER.includes(engine)) return null;
    const themes = getThemesForEngine(engine);
    const variantRaw =
      typeof obj.variant === 'number' && Number.isFinite(obj.variant) ? Math.floor(obj.variant) : 0;
    const variant = Math.max(0, Math.min(Math.max(0, themes.length - 1), variantRaw));
    const paletteRaw = obj.paletteId as WallpaperPaletteId;
    const paletteId: WallpaperPaletteId = VALID_PALETTE_IDS.includes(paletteRaw) ? paletteRaw : 'site';
    const seed = normalizeWallpaperSeed(typeof obj.seed === 'number' ? obj.seed : 0x2a8f54);
    const complexity =
      typeof obj.complexity === 'number' && Number.isFinite(obj.complexity)
        ? clamp01(obj.complexity)
        : 0.56;
    const refraction =
      typeof obj.refraction === 'number' && Number.isFinite(obj.refraction)
        ? clamp01(obj.refraction)
        : 0.62;
    const scale =
      typeof obj.scale === 'number' && Number.isFinite(obj.scale) ? clamp01(obj.scale) : 0.5;
    const colorShift =
      typeof obj.colorShift === 'number' && Number.isFinite(obj.colorShift)
        ? clampNum(obj.colorShift, -1, 1)
        : 0;
    const angle =
      typeof obj.angle === 'number' && Number.isFinite(obj.angle) ? clamp01(obj.angle) : 0.06;
    const grain =
      typeof obj.grain === 'number' && Number.isFinite(obj.grain) ? clamp01(obj.grain) : 0.16;
    const motionMode: WallpaperMotionMode = obj.motionMode === 'loop' ? 'loop' : 'static';
    const durRaw = obj.loopDuration as WallpaperLoopDuration;
    const loopDuration: WallpaperLoopDuration = WALLPAPER_LOOP_DURATIONS.includes(durRaw)
      ? durRaw
      : 6;
    const toneOverride: WallpaperToneMode =
      obj.toneOverride === 'dark' || obj.toneOverride === 'light' ? obj.toneOverride : 'auto';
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
      motionMode,
      loopDuration,
      toneOverride,
    };
  } catch {
    return null;
  }
}

export function buildWallpaperFilename(
  config: WallpaperConfig,
  width: number,
  height: number,
  ext: 'png' | 'webm' = 'png',
): string {
  const code = encodeSeedCode(config.engine, config.seed, config.variant).toLowerCase();
  const theme = getThemeSpec(config.engine, config.variant);
  if (ext === 'webm') {
    const dur = config.loopDuration ?? 6;
    return `yasvara-${theme.id}-${code}-loop-${dur}s-${width}x${height}.webm`;
  }
  return `yasvara-${theme.id}-${code}-${width}x${height}.png`;
}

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
    motionMode: 'static',
    loopDuration: activeConfig.loopDuration ?? 6,
    toneOverride: activeConfig.toneOverride ?? 'auto',
  };
}
