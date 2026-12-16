import { ARCHIPELAGO_FAMILY } from './styles/archipelago';
import { ARCHITECTURAL_FAMILY } from './styles/architectural';
import { ATELIER_FAMILY } from './styles/atelier';
import { BATIK_FAMILY } from './styles/batik';
import { CAUSTIC_FAMILY } from './styles/caustic';
import { CELESTIAL_FAMILY } from './styles/celestial';
import { EXPRESSIVE_FAMILY } from './styles/expressive';
import { GENESIS_FAMILY } from './styles/genesis';
import { GLASS_FAMILY } from './styles/glass';
import { KINETIC_FAMILY } from './styles/kinetic';
import { PAPER_FAMILY } from './styles/paper';
import { PUSAKA_FAMILY } from './styles/pusaka';
import { SCULPTURE_FAMILY } from './styles/sculpture';
import { SURREAL_FAMILY } from './styles/surreal';
import { WAYANG_FAMILY } from './styles/wayang';
import {
  WallpaperEngineId,
  WallpaperEngineSpec,
  WallpaperFamilyPack,
  WallpaperStyleModule,
  WallpaperThemeSpec,
} from './types';

export const WALLPAPER_FAMILY_PACKS: readonly WallpaperFamilyPack[] = [
  BATIK_FAMILY,
  ARCHIPELAGO_FAMILY,
  WAYANG_FAMILY,
  PUSAKA_FAMILY,
  GENESIS_FAMILY,
  ATELIER_FAMILY,
  SURREAL_FAMILY,
  EXPRESSIVE_FAMILY,
  PAPER_FAMILY,
  GLASS_FAMILY,
  CAUSTIC_FAMILY,
  ARCHITECTURAL_FAMILY,
  KINETIC_FAMILY,
  SCULPTURE_FAMILY,
  CELESTIAL_FAMILY,
] as const;

export const WALLPAPER_ENGINES: readonly WallpaperEngineSpec[] = WALLPAPER_FAMILY_PACKS.map(
  (pack) => pack.spec,
);

export const WALLPAPER_STYLE_MODULES: readonly WallpaperStyleModule[] =
  WALLPAPER_FAMILY_PACKS.flatMap((pack) => pack.styles);

export const WALLPAPER_THEMES: readonly WallpaperThemeSpec[] = WALLPAPER_STYLE_MODULES.map(
  (m) => m.spec,
);

const PACK_BY_ENGINE = new Map<WallpaperEngineId, WallpaperFamilyPack>(
  WALLPAPER_FAMILY_PACKS.map((pack) => [pack.spec.id, pack]),
);

const STYLE_BY_ID = new Map<string, WallpaperStyleModule>(
  WALLPAPER_STYLE_MODULES.map((m) => [m.spec.id, m]),
);

export function getWallpaperEngineSpec(engine: WallpaperEngineId): WallpaperEngineSpec {
  return PACK_BY_ENGINE.get(engine)?.spec ?? WALLPAPER_ENGINES[0];
}

export function getThemesForEngine(engine: WallpaperEngineId): readonly WallpaperThemeSpec[] {
  const pack = PACK_BY_ENGINE.get(engine);
  return pack ? pack.styles.map((s) => s.spec) : [];
}

export function getNusantaraThemes(): readonly WallpaperThemeSpec[] {
  return WALLPAPER_THEMES.filter((t) => t.isNusantara);
}

export function getThemeSpec(engine: WallpaperEngineId, variant: number): WallpaperThemeSpec {
  const list = getThemesForEngine(engine);
  const clampedIdx = Math.max(0, Math.min(list.length - 1, Math.floor(variant)));
  return list[clampedIdx] ?? WALLPAPER_THEMES[0];
}

export function getStyleModule(engine: WallpaperEngineId, variant: number): WallpaperStyleModule {
  const pack = PACK_BY_ENGINE.get(engine) ?? WALLPAPER_FAMILY_PACKS[0];
  const clampedIdx = Math.max(0, Math.min(pack.styles.length - 1, Math.floor(variant)));
  return pack.styles[clampedIdx] ?? WALLPAPER_STYLE_MODULES[0];
}

export function getStyleModuleById(id: string): WallpaperStyleModule | undefined {
  return STYLE_BY_ID.get(id);
}
