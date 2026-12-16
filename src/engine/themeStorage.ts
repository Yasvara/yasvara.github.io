import { KacaArchetype, parseKacaArchetype } from './kacaArchetypes';
import { generateM3Palette, RGBA, SeedId, ThemeMode } from './m3Color';

export const THEME_STORAGE_KEY = 'yasvara_theme_v1';

export interface PersistedThemePrefs {
  readonly seed: SeedId;
  readonly mode: ThemeMode;
  readonly glass: KacaArchetype;
}

export interface LoaderCssThemeVars {
  readonly bg: string;
  readonly surface: string;
  readonly surfaceSolid: string;
  readonly primary: string;
  readonly onPrimary: string;
  readonly primaryContainer: string;
  readonly onPrimaryContainer: string;
  readonly tertiary: string;
  readonly onSurface: string;
  readonly onSurfaceVariant: string;
  readonly outline: string;
  readonly glassMode: 'liquid' | 'frost' | 'matte';
  readonly glassBlurPx: number;
  readonly glassAlpha: number;
  readonly glassBorderAlpha: number;
}

const VALID_SEEDS = new Set<SeedId>(['rimba', 'batu', 'senja', 'sagara']);

function rgbaToCss(c: RGBA, alphaOverride?: number): string {
  const r = Math.round(c[0] * 255);
  const g = Math.round(c[1] * 255);
  const b = Math.round(c[2] * 255);
  const a = alphaOverride ?? c[3];
  if (a >= 0.999) return `rgb(${r}, ${g}, ${b})`;
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

export function parsePersistedTheme(
  raw: string | null | undefined,
  prefersDark: boolean,
): PersistedThemePrefs {
  const fallback: PersistedThemePrefs = {
    seed: 'rimba',
    mode: prefersDark ? 'dark' : 'light',
    glass: KacaArchetype.LiquidRegular,
  };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<string, unknown>>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const seed =
      typeof parsed.seed === 'string' && VALID_SEEDS.has(parsed.seed as SeedId)
        ? (parsed.seed as SeedId)
        : fallback.seed;
    const mode: ThemeMode =
      parsed.mode === 'dark' || parsed.mode === 'light' ? parsed.mode : fallback.mode;
    const glass =
      typeof parsed.glass === 'number' || typeof parsed.glass === 'string'
        ? parseKacaArchetype(parsed.glass, fallback.glass)
        : fallback.glass;
    return { seed, mode, glass };
  } catch {
    return fallback;
  }
}

export function serializePersistedTheme(prefs: PersistedThemePrefs): string {
  return JSON.stringify({
    seed: prefs.seed,
    mode: prefs.mode,
    glass: prefs.glass,
  });
}

export function resolveLoaderCssThemeVars(prefs: PersistedThemePrefs): LoaderCssThemeVars {
  const p = generateM3Palette(prefs.seed, prefs.mode);
  const isDark = prefs.mode === 'dark';
  let glassMode: 'liquid' | 'frost' | 'matte' = 'liquid';
  let glassBlurPx = 22;
  let glassAlpha = isDark ? 0.56 : 0.66;
  let glassBorderAlpha = isDark ? 0.24 : 0.42;

  if (prefs.glass === KacaArchetype.StockAosp) {
    glassMode = 'matte';
    glassBlurPx = 0;
    glassAlpha = 1;
    glassBorderAlpha = isDark ? 0.28 : 0.22;
  } else if (
    prefs.glass === KacaArchetype.FluentAcrylic ||
    prefs.glass === KacaArchetype.FrostedHaze ||
    prefs.glass === KacaArchetype.HyperFrost
  ) {
    glassMode = 'frost';
    glassBlurPx = prefs.glass === KacaArchetype.FluentAcrylic ? 28 : 20;
    glassAlpha = isDark ? 0.72 : 0.78;
    glassBorderAlpha = isDark ? 0.2 : 0.34;
  } else if (prefs.glass === KacaArchetype.LiquidClear) {
    glassMode = 'liquid';
    glassBlurPx = 14;
    glassAlpha = isDark ? 0.42 : 0.52;
    glassBorderAlpha = isDark ? 0.32 : 0.52;
  }

  const cardBase = isDark ? p.surfaceContainerHigh : p.surfaceContainerLowest;
  return {
    bg: rgbaToCss(p.surface),
    surface: rgbaToCss(cardBase, glassAlpha),
    surfaceSolid: rgbaToCss(cardBase, 1),
    primary: rgbaToCss(p.primary),
    onPrimary: rgbaToCss(p.onPrimary),
    primaryContainer: rgbaToCss(p.primaryContainer),
    onPrimaryContainer: rgbaToCss(p.onPrimaryContainer),
    tertiary: rgbaToCss(p.tertiary),
    onSurface: rgbaToCss(p.onSurface),
    onSurfaceVariant: rgbaToCss(p.onSurfaceVariant),
    outline: rgbaToCss(p.outlineVariant, glassBorderAlpha),
    glassMode,
    glassBlurPx,
    glassAlpha,
    glassBorderAlpha,
  };
}

const SEED_DISPLAY_NAMES: Record<SeedId, string> = {
  rimba: 'Rimba',
  batu: 'Batu',
  senja: 'Senja',
  sagara: 'Sagara',
};

const ARCHETYPE_LOADER_META: Record<KacaArchetype, { key: string; label: string }> = {
  [KacaArchetype.Off]: { key: 'stock', label: 'Stock AOSP' },
  [KacaArchetype.StockAosp]: { key: 'stock', label: 'Stock AOSP' },
  [KacaArchetype.FrostedHaze]: { key: 'frosted_haze', label: 'Frosted Haze' },
  [KacaArchetype.HyperFrost]: { key: 'hyper_frost', label: 'HyperOS Frost' },
  [KacaArchetype.LiquidRegular]: { key: 'liquid_regular', label: 'Liquid Glass' },
  [KacaArchetype.LiquidClear]: { key: 'liquid_clear', label: 'Liquid Clear' },
  [KacaArchetype.FluentAcrylic]: { key: 'fluent_acrylic', label: 'Fluent Acrylic' },
  [KacaArchetype.PrismaticCrown]: { key: 'prismatic_crown', label: 'Prismatic Crown' },
};

export function applyLoaderThemeVarsToDocument(doc: Document, prefs: PersistedThemePrefs): void {
  const vars = resolveLoaderCssThemeVars(prefs);
  const meta = ARCHETYPE_LOADER_META[prefs.glass] ?? ARCHETYPE_LOADER_META[KacaArchetype.LiquidRegular];
  const root = doc.documentElement;
  root.dataset.theme = prefs.mode;
  root.dataset.seed = prefs.seed;
  root.dataset.glassMode = vars.glassMode;
  root.dataset.glassArchetype = meta.key;
  root.style.setProperty('--yv-bg', vars.bg);
  root.style.setProperty('--yv-surface', vars.surface);
  root.style.setProperty('--yv-surface-solid', vars.surfaceSolid);
  root.style.setProperty('--yv-primary', vars.primary);
  root.style.setProperty('--yv-on-primary', vars.onPrimary);
  root.style.setProperty('--yv-primary-c', vars.primaryContainer);
  root.style.setProperty('--yv-on-primary-c', vars.onPrimaryContainer);
  root.style.setProperty('--yv-tertiary', vars.tertiary);
  root.style.setProperty('--yv-on-surface', vars.onSurface);
  root.style.setProperty('--yv-on-surface-variant', vars.onSurfaceVariant);
  root.style.setProperty('--yv-outline', vars.outline);
  root.style.setProperty('--yv-glass-blur', `${vars.glassBlurPx}px`);
  const themeEl = doc.getElementById('yasvara-loader-theme');
  if (themeEl) {
    themeEl.textContent = `${SEED_DISPLAY_NAMES[prefs.seed] ?? 'Rimba'} · ${meta.label}`;
  }
  const metaTheme = doc.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', vars.bg);
}
