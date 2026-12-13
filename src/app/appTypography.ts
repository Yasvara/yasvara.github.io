import type { PageTab } from '../data/content';
import type { KacaArchetype } from '../engine/kacaEngine';
import type { M3Palette, RGBA, SeedId, ThemeMode } from '../engine/m3Color';
import type { TextStyle } from '../engine/textEngine';
import type { WallpaperConfig } from '../engine/wallpaperEngine';

export type YasvaraStartupStage = 'kernel' | 'webgl' | 'shaders' | 'fonts' | 'ready';

export interface YasvaraHost {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly viewportW: number;
  readonly viewportH: number;
  readonly dpr: number;
  readonly reducedMotion: boolean;
  readonly autostart: boolean;
  readonly baseUrl: string;
  readonly initialTab?: PageTab;
  readonly initialSeed?: SeedId;
  readonly initialMode?: ThemeMode;
  readonly initialGlass?: KacaArchetype;
  readonly initialWallpaper?: string;
  readonly thread: 'worker' | 'main';
  readonly onCursor: (cursor: string) => void;
  readonly onOpenUrl: (url: string) => void;
  readonly onCopyText: (text: string) => void;
  readonly onThemeColor: (rgb: string) => void;
  readonly onPersistTheme?: (seed: SeedId, mode: ThemeMode, glass: KacaArchetype) => void;
  readonly onRouteChange?: (tab: PageTab) => void;
  readonly onPersistWallpaper?: (serialized: string) => void;
  readonly onDownloadPng?: (filename: string, width: number, height: number, pixels: Uint8Array) => void;
  readonly onExportWallpaperLoop?: (
    filename: string,
    width: number,
    height: number,
    config: WallpaperConfig,
    sitePalette: M3Palette,
  ) => void;
  readonly onStartupStage?: (stage: YasvaraStartupStage) => void;
  readonly onStateSync: (dataset: Record<string, string>, state: Record<string, unknown>) => void;
}

export interface LiquidBarCapsuleOptions {
  readonly fill: RGBA;
  readonly stroke?: RGBA;
  readonly borderWidth?: number;
  readonly glass?: number;
  readonly thickGlass?: number;
  readonly maxStretchPx?: number;
  readonly radius?: number;
  readonly minWidth?: number;
  readonly interactiveId?: string;
}

export interface AnimatedIconOptions {
  readonly customParam?: number;
  readonly adaptive?: boolean;
  readonly extraHover?: number;
}

export const FONT_MONO_SM: TextStyle = { family: 'mono', weight: 400, size: 12 };
export const FONT_MONO_MD: TextStyle = { family: 'mono', weight: 600, size: 13 };
export const FONT_NAV: TextStyle = { family: 'sans', weight: 600, size: 13.5 };
export const FONT_BRAND: TextStyle = { family: 'sans', weight: 700, size: 18, letterSpacing: -0.4 };
export const FONT_BRAND_SM: TextStyle = { family: 'sans', weight: 700, size: 15.5, letterSpacing: -0.3 };
export const FONT_BTN: TextStyle = { family: 'sans', weight: 600, size: 14 };
export const FONT_BODY: TextStyle = { family: 'sans', weight: 400, size: 16 };
export const FONT_BODY_SM: TextStyle = { family: 'sans', weight: 400, size: 14 };
export const FONT_CARD_TITLE: TextStyle = { family: 'sans', weight: 700, size: 19 };
export const FONT_SECTION_TITLE: TextStyle = { family: 'sans', weight: 700, size: 32 };
export const FONT_SECTION_TITLE_SM: TextStyle = { family: 'sans', weight: 700, size: 25 };
