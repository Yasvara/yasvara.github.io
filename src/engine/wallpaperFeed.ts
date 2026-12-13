import {
  encodeSeedCode,
  getThemesForEngine,
  getWallpaperEngineSpec,
  mulberry32,
  normalizeWallpaperSeed,
  WALLPAPER_PALETTES,
  WALLPAPER_THEMES,
  WallpaperConfig,
  WallpaperEngineId,
  WallpaperPaletteId,
  WallpaperThemeSpec,
} from './wallpaperEngine';

export type WallpaperViewMode = 'explore' | 'studio';

export type WallpaperFeedFilter = 'all' | WallpaperEngineId;

export interface WallpaperFeedFilterSpec {
  readonly id: WallpaperFeedFilter;
  readonly label: string;
}

export interface WallpaperViewModeSpec {
  readonly id: WallpaperViewMode;
  readonly label: string;
}

export interface WallpaperFeedItem {
  readonly id: string;
  readonly config: WallpaperConfig;
  readonly themeId: string;
  readonly themeLabel: string;
  readonly engineLabel: string;
  readonly seedCode: string;
}

export const WALLPAPER_VIEW_MODES: readonly WallpaperViewModeSpec[] = [
  { id: 'explore', label: 'Explore' },
  { id: 'studio', label: 'Studio' },
] as const;

export const WALLPAPER_FEED_FILTERS: readonly WallpaperFeedFilterSpec[] = [
  { id: 'all', label: 'All' },
  { id: 'expressive', label: 'Expressive' },
  { id: 'paper', label: 'Paper' },
  { id: 'glass', label: 'Glass' },
  { id: 'caustic', label: 'Caustic' },
] as const;

export const WALLPAPER_FEED_INITIAL_COUNT = 12;
export const WALLPAPER_FEED_BATCH_COUNT = 8;
export const WALLPAPER_FEED_AUTO_SCROLL_MAX = 96;

/**
 * Curated initial showcase order for "All" filter so the first 12 cards span all 4 engines,
 * include the newly expanded Paper/Glass/Caustic variants, and avoid adjacent repeats.
 */
const SHOWCASE_ALL_ORDER: readonly string[] = [
  'exp-capsule-stack',
  'gls-dichroic-lens',
  'pap-origami-fold',
  'cau-bio-reef',
  'exp-pixel-sweep',
  'pap-arch-pavilion',
  'gls-dew-spheres',
  'cau-solar-corona',
  'exp-nusantara-flora',
  'gls-prism-crown',
  'pap-strata',
  'cau-opal-film',
  'exp-monolith-slab',
  'gls-borofloat-fold',
  'pap-shadow-ribbons',
  'cau-aurora-veil',
  'exp-shape-tokens',
  'gls-fluted-kaca',
  'pap-topo-contours',
  'cau-silk-caustic',
  'exp-metaball-ink',
  'gls-optic-torus',
  'pap-material-planes',
  'cau-liquid-chrome',
];

function getThemesForFilter(filter: WallpaperFeedFilter): readonly WallpaperThemeSpec[] {
  if (filter === 'all') {
    const byId = new Map(WALLPAPER_THEMES.map((t) => [t.id, t]));
    const ordered: WallpaperThemeSpec[] = [];
    for (const id of SHOWCASE_ALL_ORDER) {
      const hit = byId.get(id);
      if (hit) ordered.push(hit);
    }
    for (const t of WALLPAPER_THEMES) {
      if (!ordered.some((o) => o.id === t.id)) ordered.push(t);
    }
    return ordered;
  }
  return getThemesForEngine(filter);
}

function buildFeedItem(
  theme: WallpaperThemeSpec,
  slotIndex: number,
  sessionSeed: number,
  isFirstPassCurated: boolean,
): WallpaperFeedItem {
  const rng = mulberry32(
    normalizeWallpaperSeed(sessionSeed) ^
      Math.imul(slotIndex + 1, 0x9e3779b1) ^
      Math.imul(theme.variant + 11, 0x85ebca6b) ^
      (theme.defaultSeed & 0xffffff),
  );

  // On the very first showcase pass (when sessionSeed === 0), preserve each theme's
  // signature default composition and colorway so first impression is gallery-curated.
  const useSignature = isFirstPassCurated && sessionSeed === 0;
  const seed = useSignature
    ? theme.defaultSeed
    : normalizeWallpaperSeed(Math.floor(rng() * 0x1000000));

  const paletteIds: readonly WallpaperPaletteId[] = WALLPAPER_PALETTES.map((p) => p.id);
  const paletteId: WallpaperPaletteId = useSignature
    ? theme.defaultPalette
    : rng() < 0.45
      ? theme.defaultPalette
      : paletteIds[Math.floor(rng() * paletteIds.length)] ?? theme.defaultPalette;

  const jitter = (base: number, span: number, lo: number, hi: number): number => {
    if (useSignature) return base;
    const v = base + (rng() - 0.5) * 2 * span;
    return v < lo ? lo : v > hi ? hi : v;
  };

  const config: WallpaperConfig = {
    engine: theme.engine,
    variant: theme.variant,
    seed,
    paletteId,
    complexity: jitter(theme.defaultComplexity, 0.22, 0.25, 0.90),
    refraction: jitter(theme.defaultRefraction, 0.20, 0.30, 0.95),
    scale: jitter(theme.defaultScale, 0.16, 0.28, 0.76),
    colorShift: useSignature ? 0 : (rng() - 0.5) * 0.42,
    angle: useSignature ? theme.defaultAngle : rng(),
    grain: theme.defaultGrain,
  };

  const eng = getWallpaperEngineSpec(theme.engine);
  const seedCode = encodeSeedCode(config.engine, config.seed, config.variant);
  return {
    id: `feed-${sessionSeed.toString(16)}-${slotIndex}-${seedCode}`,
    config,
    themeId: theme.id,
    themeLabel: theme.label,
    engineLabel: eng.shortLabel,
    seedCode,
  };
}

export function createInitialWallpaperFeed(
  filter: WallpaperFeedFilter = 'all',
  sessionSeed = 0,
  count = WALLPAPER_FEED_INITIAL_COUNT,
): WallpaperFeedItem[] {
  const pool = getThemesForFilter(filter);
  const safeCount = Math.max(1, Math.floor(count));
  const items: WallpaperFeedItem[] = [];
  const offset = sessionSeed === 0 ? 0 : Math.abs(sessionSeed) % pool.length;

  for (let i = 0; i < safeCount; i++) {
    const theme = pool[(i + offset) % pool.length];
    items.push(buildFeedItem(theme, i, sessionSeed, i < pool.length));
  }
  return items;
}

export function appendWallpaperFeedBatch(
  existing: readonly WallpaperFeedItem[],
  filter: WallpaperFeedFilter,
  sessionSeed: number,
  batchSize = WALLPAPER_FEED_BATCH_COUNT,
): WallpaperFeedItem[] {
  const pool = getThemesForFilter(filter);
  const startIdx = existing.length;
  const safeBatch = Math.max(1, Math.floor(batchSize));
  const next: WallpaperFeedItem[] = [...existing];
  const offset = sessionSeed === 0 ? 0 : Math.abs(sessionSeed) % pool.length;

  for (let i = 0; i < safeBatch; i++) {
    const slotIndex = startIdx + i;
    // Rotate stride slightly across passes so each batch reveals fresh combinations
    const pass = Math.floor(slotIndex / pool.length);
    const themeIdx = (slotIndex + offset + pass * 3) % pool.length;
    const theme = pool[themeIdx];
    const item = buildFeedItem(theme, slotIndex, sessionSeed + pass * 0x1357, pass === 0);
    next.push(item);
  }
  return next;
}
