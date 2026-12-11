import {
  ARCH_CHAPTERS,
  BENTO_SUBSYSTEMS,
  LEPAS_SUPPORTED_GAMES,
  PRIVACY_CHAPTERS,
  SECURITY_ROWS,
} from './content';

export type FeatureCategory = 'framefx' | 'core' | 'subsystem' | 'security';
export type FeatureCategoryFilter = 'all' | FeatureCategory;

export interface FeatureFilterChip {
  readonly id: FeatureCategoryFilter;
  readonly label: string;
}

export const FEATURE_FILTER_CHIPS: readonly FeatureFilterChip[] = [
  { id: 'all', label: 'All' },
  { id: 'framefx', label: 'framefx' },
  { id: 'core', label: 'Rust Core' },
  { id: 'subsystem', label: 'Subsystems' },
  { id: 'security', label: 'Security' },
];

export interface SearchableFeature {
  readonly id: string;
  readonly category: FeatureCategory;
  readonly categoryLabel: string;
  readonly title: string;
  readonly summary: string;
  readonly spec: string;
  readonly targetKind: 'arch' | 'privacy' | 'bento' | 'security';
  readonly targetIndex: number;
  readonly searchBlob: string;
}

function buildCatalog(): readonly SearchableFeature[] {
  const items: SearchableFeature[] = [];
  const lepasGameKeywords = LEPAS_SUPPORTED_GAMES.map((g) => `${g.title} ${g.engine} ${g.fps}`).join(' ');

  ARCH_CHAPTERS.forEach((ch, idx) => {
    const tableText = ch.tableRows.map((r) => `${r.key} ${r.value}`).join(' ');
    const extra = ch.tab === 'Lepas' ? `120 fps unlocker games ${lepasGameKeywords}` : 'vulkan frame generation graphics';
    items.push({
      id: `framefx-${ch.tab.toLowerCase()}`,
      category: 'framefx',
      categoryLabel: 'framefx · Vulkan',
      title: `${ch.tab} — ${ch.title}`,
      summary: ch.summary,
      spec: ch.tableRows.map((r) => `${r.key}: ${r.value}`).slice(0, 2).join('  ·  '),
      targetKind: 'arch',
      targetIndex: idx,
      searchBlob: `${ch.tab} ${ch.title} ${ch.summary} ${ch.demoHint} ${tableText} framefx ${extra}`.toLowerCase(),
    });
  });

  PRIVACY_CHAPTERS.forEach((ch, idx) => {
    const tableText = ch.tableRows.map((r) => `${r.key} ${r.value}`).join(' ');
    items.push({
      id: `core-${ch.tab.toLowerCase()}`,
      category: 'core',
      categoryLabel: 'Rust Core & Privacy',
      title: `${ch.tab} — ${ch.title}`,
      summary: ch.summary,
      spec: ch.tableRows.map((r) => `${r.key}: ${r.value}`).slice(0, 2).join('  ·  '),
      targetKind: 'privacy',
      targetIndex: idx,
      searchBlob: `${ch.tab} ${ch.title} ${ch.summary} ${ch.demoHint} ${tableText} rust core privacy`.toLowerCase(),
    });
  });

  BENTO_SUBSYSTEMS.forEach((sub, idx) => {
    items.push({
      id: `bento-${sub.id}`,
      category: 'subsystem',
      categoryLabel: 'Subsystem',
      title: sub.title,
      summary: sub.detailSummary,
      spec: `${sub.service}  ·  ${sub.shortSpec}`,
      targetKind: 'bento',
      targetIndex: idx,
      searchBlob: `${sub.id} ${sub.title} ${sub.shortSpec} ${sub.detailSummary} ${sub.service} ${sub.permission} subsystem`.toLowerCase(),
    });
  });

  items.push({
    id: 'kaca-glass-engine',
    category: 'subsystem',
    categoryLabel: 'SystemUI · Kaca Engine',
    title: 'Kaca Glass Engine',
    summary:
      'Dual-Kawase R8 blur pyramid and refractive superellipse shaders powering Liquid Regular, Liquid Clear, Prismatic Crown, HyperOS Frost, Frosted Haze, and Fluent Acrylic.',
    spec: 'libyasvara_kaca_rs · RenderEngine · HyperOS 4 & ColorOS 16 skins',
    targetKind: 'bento',
    targetIndex: 0,
    searchBlob:
      'kaca glass glasses liquid regular clear prismatic crown hyperos frost frosted haze fluent acrylic blur dual kawase refraction dispersion shaders renderengine systemui'.toLowerCase(),
  });

  items.push({
    id: 'wallpaper-parallax',
    category: 'subsystem',
    categoryLabel: 'SystemUI · Motion',
    title: 'Wallpaper Parallax',
    summary:
      'Game-rotation-vector multi-layer depth parallax with slow high-pass recentering and automatic screen-off / AOD sensor gating.',
    spec: 'WallpaperParallax.kt · 4..40dp depth shift · 0 AOD drain',
    targetKind: 'bento',
    targetIndex: 0,
    searchBlob:
      'wallpaper parallax gyro tilt motion depth lockscreen homescreen sensor aod dynamic background'.toLowerCase(),
  });

  SECURITY_ROWS.forEach((row, idx) => {
    items.push({
      id: `security-${idx}`,
      category: 'security',
      categoryLabel: 'Rule 0 & Security',
      title: row.domain,
      summary: row.detail,
      spec: row.enforcement,
      targetKind: 'security',
      targetIndex: idx,
      searchBlob: `${row.domain} ${row.enforcement} ${row.detail} rule 0 security selinux rust`.toLowerCase(),
    });
  });

  return items;
}

export const FEATURE_CATALOG: readonly SearchableFeature[] = buildCatalog();

export function filterFeatures(
  query: string,
  category: FeatureCategoryFilter = 'all',
): readonly SearchableFeature[] {
  const normalized = query.trim().toLowerCase();
  const tokens = normalized.length > 0 ? normalized.split(/\s+/).filter(Boolean) : [];

  const scored: { item: SearchableFeature; score: number }[] = [];
  for (const item of FEATURE_CATALOG) {
    if (category !== 'all' && item.category !== category) continue;
    if (tokens.length === 0) {
      scored.push({ item, score: 0 });
      continue;
    }
    let matched = true;
    let score = 0;
    const titleLower = item.title.toLowerCase();
    for (const tok of tokens) {
      if (!item.searchBlob.includes(tok)) {
        matched = false;
        break;
      }
      if (titleLower.startsWith(tok)) score += 100;
      else if (titleLower.includes(tok)) score += 40;
      else score += 10;
    }
    if (matched) scored.push({ item, score });
  }
  if (tokens.length > 0) {
    scored.sort((a, b) => b.score - a.score);
  }
  return scored.map((s) => s.item);
}

export function isFeatureSearchActive(query: string, category: FeatureCategoryFilter): boolean {
  return query.trim().length > 0 || category !== 'all';
}
