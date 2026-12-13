import {
  encodeSeedCode,
  getNusantaraThemes,
  getThemesForEngine,
  getWallpaperEngineSpec,
  mulberry32,
  normalizeWallpaperSeed,
  WALLPAPER_ENGINES,
  WALLPAPER_PALETTES,
  WALLPAPER_THEMES,
  WallpaperConfig,
  WallpaperEngineId,
  WallpaperPaletteId,
  WallpaperThemeSpec,
  WallpaperToneMode,
} from './wallpaperEngine';

export type WallpaperViewMode = 'explore' | 'studio';

export type WallpaperFeedFilter = 'all' | 'nusantara' | WallpaperEngineId;

export type WallpaperExplorePaletteFilter = 'curated' | WallpaperPaletteId;

export interface WallpaperFeedFilterSpec {
  readonly id: WallpaperFeedFilter;
  readonly label: string;
  readonly mobileLabel: string;
}

export interface WallpaperViewModeSpec {
  readonly id: WallpaperViewMode;
  readonly label: string;
}

export interface WallpaperExplorePaletteSpec {
  readonly id: WallpaperExplorePaletteFilter;
  readonly label: string;
  readonly swatchHex: string | null;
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
  { id: 'all', label: 'All', mobileLabel: 'All' },
  { id: 'nusantara', label: 'Nusantara', mobileLabel: 'Nusantara' },
  ...WALLPAPER_ENGINES.map((e) => ({
    id: e.id as WallpaperFeedFilter,
    label: e.shortLabel,
    mobileLabel: e.mobileLabel,
  })),
] as const;

export const WALLPAPER_EXPLORE_PALETTES: readonly WallpaperExplorePaletteSpec[] = [
  { id: 'curated', label: 'Curated', swatchHex: null },
  ...WALLPAPER_PALETTES.map((p) => ({
    id: p.id as WallpaperExplorePaletteFilter,
    label: p.label,
    swatchHex: p.swatchHex,
  })),
] as const;

export const WALLPAPER_FEED_INITIAL_COUNT = 12;
export const WALLPAPER_FEED_BATCH_COUNT = 8;
export const WALLPAPER_FEED_AUTO_SCROLL_MAX = 400;

/**
 * Curated Nusantara-first showcase order for "All" filter so the opening viewport
 * immediately spotlights Indonesian heritage alongside diverse generative families.
 */
const SHOWCASE_ALL_ORDER: readonly string[] = [
  'gen-infinite-dna',
  'btk-parang-rusak',
  'gen-csg-sculpture',
  'atl-domain-alchemy',
  'gen-turing-coral',
  'sur-dream-portal',
  'arc-raja-ampat',
  'gen-fluid-vortex',
  'gen-nusantara-dna',
  'cel-solar-eclipse',
  'gen-volumetric-world',
  'atl-monolith-cinema',
  'btk-mega-mendung',
  'gen-wave-caustics',
  'sur-dune-mirage',
  'gen-fractal-manifold',
  'atl-chromatic-silk',
  'arc-bromo-caldera',
  'gen-cinema-monolith',
  'sur-coral-reef',
  'cel-planetary-rings',
  'gen-quantum-prism',
  'atl-fractal-cathedral',
  'sur-liquid-mercury',
  'btk-songket-palembang',
  'cel-black-hole',
  'atl-biomorphic-flora',
  'sur-porcelain-kintsugi',
  'gls-dichroic-lens',
  'scl-keris-pamor',
  'atl-kaleido-jewel',
  'sur-biolum-jelly',
  'arc-subak-terraces',
  'cau-silk-caustic',
  'arh-pendopo-timber',
  'kin-gamelan-resonance',
  'cel-senja-horizon',
  'atl-nebula-forge',
  'sur-volcanic-obsidian',
  'btk-kawung-royal',
  'arc-borobudur-stupa',
  'atl-cyber-topography',
  'sur-prism-stairway',
  'atl-crystalline-geode',
  'sur-solar-sail',
  'atl-ink-calligraphy',
  'sur-jade-terrace',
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
  if (filter === 'nusantara') {
    return getNusantaraThemes();
  }
  return getThemesForEngine(filter);
}

export function getStyleCountForFilter(filter: WallpaperFeedFilter): number {
  return getThemesForFilter(filter).length;
}

function buildFeedItem(
  theme: WallpaperThemeSpec,
  slotIndex: number,
  sessionSeed: number,
  isFirstPassCurated: boolean,
  paletteFilter: WallpaperExplorePaletteFilter,
  toneOverride: WallpaperToneMode,
): WallpaperFeedItem {
  const rng = mulberry32(
    normalizeWallpaperSeed(sessionSeed) ^
      Math.imul(slotIndex + 1, 0x9e3779b1) ^
      Math.imul(theme.variant + 11, 0x85ebca6b) ^
      (theme.defaultSeed & 0xffffff),
  );

  const useSignature = isFirstPassCurated && sessionSeed === 0;
  const seed = useSignature
    ? theme.defaultSeed
    : normalizeWallpaperSeed(Math.floor(rng() * 0x1000000));

  const paletteIds: readonly WallpaperPaletteId[] = WALLPAPER_PALETTES.map((p) => p.id);
  const paletteId: WallpaperPaletteId =
    paletteFilter !== 'curated'
      ? paletteFilter
      : useSignature
        ? theme.defaultPalette
        : rng() < 0.22
          ? theme.defaultPalette
          : (paletteIds[Math.floor(rng() * paletteIds.length)] ?? theme.defaultPalette);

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
    complexity: jitter(theme.defaultComplexity, 0.32, 0.18, 0.96),
    refraction: jitter(theme.defaultRefraction, 0.28, 0.22, 0.98),
    scale: jitter(theme.defaultScale, 0.28, 0.16, 0.88),
    colorShift: useSignature ? 0 : (rng() - 0.5) * 0.72,
    angle: useSignature ? theme.defaultAngle : rng(),
    grain: theme.defaultGrain,
    motionMode: 'static',
    loopDuration: 6,
    toneOverride,
  };

  const eng = getWallpaperEngineSpec(theme.engine);
  const seedCode = encodeSeedCode(config.engine, config.seed, config.variant);
  return {
    id: `feed-${sessionSeed.toString(16)}-${slotIndex}-${seedCode}-${paletteId}-${toneOverride}`,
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
  paletteFilter: WallpaperExplorePaletteFilter = 'curated',
  toneOverride: WallpaperToneMode = 'auto',
): WallpaperFeedItem[] {
  const pool = getThemesForFilter(filter);
  const safeCount = Math.max(1, Math.floor(count));
  const items: WallpaperFeedItem[] = [];
  const offset = sessionSeed === 0 ? 0 : Math.abs(sessionSeed) % pool.length;

  for (let i = 0; i < safeCount; i++) {
    const theme = pool[(i + offset) % pool.length];
    items.push(buildFeedItem(theme, i, sessionSeed, i < pool.length, paletteFilter, toneOverride));
  }
  return items;
}

export function appendWallpaperFeedBatch(
  existing: readonly WallpaperFeedItem[],
  filter: WallpaperFeedFilter,
  sessionSeed: number,
  batchSize = WALLPAPER_FEED_BATCH_COUNT,
  paletteFilter: WallpaperExplorePaletteFilter = 'curated',
  toneOverride: WallpaperToneMode = 'auto',
): WallpaperFeedItem[] {
  const pool = getThemesForFilter(filter);
  const startIdx = existing.length;
  const safeBatch = Math.max(1, Math.floor(batchSize));
  const next: WallpaperFeedItem[] = [...existing];
  const offset = sessionSeed === 0 ? 0 : Math.abs(sessionSeed) % pool.length;

  const dnaThemes = filter === 'all' ? getThemesForEngine('genesis').filter((t) => t.variant === 0 || t.variant === 3 || t.variant === 7) : [];

  for (let i = 0; i < safeBatch; i++) {
    const slotIndex = startIdx + i;
    const pass = Math.floor(slotIndex / pool.length);
    let theme = pool[(slotIndex + offset + pass * 3) % pool.length];
    // On deep endless scroll waves in All mode, continually inject fresh Runtime-Compiled DNA topologies
    if (filter === 'all' && pass >= 1 && dnaThemes.length > 0 && slotIndex % 4 === 0) {
      theme = dnaThemes[(slotIndex + pass) % dnaThemes.length];
    }
    const item = buildFeedItem(
      theme,
      slotIndex,
      sessionSeed + pass * 0x1357 + (filter === 'all' && pass >= 1 ? slotIndex * 0x9e3 : 0),
      pass === 0,
      paletteFilter,
      toneOverride,
    );
    next.push(item);
  }
  return next;
}
