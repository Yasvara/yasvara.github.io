import { ActBounds } from './scroll';
import {
  BENTO_SUBSYSTEMS,
  CreditGroupId,
  NAV_ITEMS,
  PageTab,
  SECURITY_ROWS,
  TEAM_CREDIT_GROUPS,
  TEAM_CREDITS,
  TEAM_DONATE_LINKS,
} from '../data/content';
import { FEATURE_FILTER_CHIPS, FeatureCategoryFilter } from '../data/featureSearch';
import { DeviceDownloadTab, IMAGE_PRESET_SPECS, ImagePresetId } from './deviceDownloads';
import { KACA_ARCHETYPE_SPECS, KacaArchetype } from './kacaEngine';
import { SeedId, YASVARA_SEEDS } from './m3Color';
import {
  getThemesForEngine,
  WALLPAPER_ENGINES,
  WALLPAPER_INSPECTOR_TABS,
  WALLPAPER_LOOP_DURATIONS,
  WALLPAPER_MOTION_MODES,
  WALLPAPER_OVERLAY_MODES,
  WALLPAPER_PALETTES,
  WALLPAPER_SIZE_PRESETS,
  WALLPAPER_SLIDERS,
  WALLPAPER_THEMES_PER_PAGE,
  WALLPAPER_TONE_MODES,
  WallpaperEngineId,
  WallpaperInspectorTab,
  WallpaperSliderId,
} from './wallpaperEngine';
import {
  WALLPAPER_EXPLORE_PALETTES,
  WALLPAPER_FEED_FILTERS,
  WALLPAPER_FEED_INITIAL_COUNT,
  WALLPAPER_VIEW_MODES,
  WallpaperViewMode,
} from './wallpaperFeed';
import { getYasvaraWasmKernel } from './wasmKernel';

export type Breakpoint = 'desktop' | 'tablet' | 'mobile';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export type HitTargetKind =
  | 'nav-brand'
  | 'nav-item'
  | 'seed-dot'
  | 'glass-toggle'
  | 'glass-option'
  | 'mode-toggle'
  | 'hero-title'
  | 'hero-download'
  | 'hero-github'
  | 'sandbox-launch'
  | 'sandbox-pentas'
  | 'aosp-widget-rust'
  | 'aosp-widget-framefx'
  | 'aosp-widget-qssi'
  | 'home-commit-row'
  | 'home-commits-all'
  | 'phone-drag'
  | 'arch-tab'
  | 'arch-stage'
  | 'privacy-tab'
  | 'privacy-stage'
  | 'feature-search'
  | 'feature-search-clear'
  | 'feature-chip'
  | 'feature-result'
  | 'feature-reset'
  | 'bento-card'
  | 'modal-backdrop'
  | 'modal-close'
  | 'modal-shader'
  | 'release-download'
  | 'release-copy-sha'
  | 'device-modal-open'
  | 'device-modal-backdrop'
  | 'device-modal-close'
  | 'device-modal-tab'
  | 'device-zip-download'
  | 'device-zip-copy-sha'
  | 'device-zip-copy-sideload'
  | 'device-img-preset'
  | 'device-img-toggle'
  | 'device-img-copy-cmd'
  | 'device-img-download'
  | 'device-tree'
  | 'device-submit'
  | 'devices-commit-row'
  | 'devices-commits-all'
  | 'repo-row'
  | 'team-github'
  | 'donate-card'
  | 'credit-row'
  | 'wp-view-mode'
  | 'wp-explore-tone'
  | 'wp-explore-palette'
  | 'wp-explore-sticky-toggle'
  | 'wp-explore-compact-tone'
  | 'wp-explore-sticky-backdrop'
  | 'wp-explore-search'
  | 'wp-explore-search-clear'
  | 'wp-explore-saved'
  | 'wp-feed-filter'
  | 'wp-feed-shuffle'
  | 'wp-feed-fav'
  | 'wp-feed-card'
  | 'wp-engine'
  | 'wp-inspector-tab'
  | 'wp-randomize'
  | 'wp-seed-copy'
  | 'wp-seed-input'
  | 'wp-history'
  | 'wp-theme-prev'
  | 'wp-theme-next'
  | 'wp-theme'
  | 'wp-studio-tone'
  | 'wp-palette'
  | 'wp-tune-reset'
  | 'wp-slider'
  | 'wp-motion-mode'
  | 'wp-loop-duration'
  | 'wp-size-preset'
  | 'wp-width-input'
  | 'wp-height-input'
  | 'wp-swap-orient'
  | 'wp-overlay-mode'
  | 'wp-export-loop'
  | 'wp-apply-site'
  | 'wp-reset-site'
  | 'wp-download-png'
  | 'footer-credits'
  | 'footer-github';

export interface HitTarget {
  readonly id: string;
  readonly kind: HitTargetKind;
  readonly rect: Rect;
  readonly fixed: boolean;
  readonly index?: number;
  readonly seedId?: SeedId;
  readonly glassArchetype?: KacaArchetype;
  readonly url?: string;
  readonly cursor: 'default' | 'pointer' | 'grab' | 'crosshair';
}

export interface GlassMenuOptionLayout {
  readonly archetype: KacaArchetype;
  readonly rect: Rect;
}

export interface NavLayout {
  readonly pill: Rect;
  readonly brand: Rect;
  readonly items: readonly Rect[];
  readonly seedDots: readonly { readonly id: SeedId; readonly rect: Rect }[];
  readonly glassToggle: Rect;
  readonly glassMenu: Rect;
  readonly glassOptions: readonly GlassMenuOptionLayout[];
  readonly modeToggle: Rect;
  readonly compact: boolean;
}

export interface MobileToolbarTab {
  readonly label: string;
  readonly navIndex: number;
  readonly rect: Rect;
}

export interface MobileToolbarLayout {
  readonly pill: Rect;
  readonly tabs: readonly MobileToolbarTab[];
  readonly fab: Rect | null;
}

export interface AospWidgetClusterLayout {
  readonly container: Rect;
  readonly rustTile: Rect;
  readonly framefxTile: Rect;
  readonly qssiWidget: Rect;
}

export interface HomeCommitsLayout {
  readonly container: Rect;
  readonly headerRect: Rect;
  readonly allBtn: Rect;
  readonly rows: readonly Rect[];
}

export interface HeroLayout {
  readonly leftCol: Rect;
  readonly phoneStage: Rect;
  readonly primaryCta: Rect;
  readonly secondaryCta: Rect;
  readonly sandboxBtn: Rect;
  readonly sandboxPentasBtn: Rect;
  readonly aospWidgets: AospWidgetClusterLayout | null;
  readonly recentCommits: HomeCommitsLayout | null;
}

export interface SplitStageLayout {
  readonly leftPanel: Rect;
  readonly rightSchematic: Rect;
  readonly chapterTabs: readonly Rect[];
}

export interface FeatureSearchChipLayout {
  readonly id: FeatureCategoryFilter;
  readonly label: string;
  readonly rect: Rect;
}

export interface FeatureSearchLayout {
  readonly searchBar: Rect;
  readonly clearBtn: Rect;
  readonly chips: readonly FeatureSearchChipLayout[];
  readonly endY: number;
  readonly filtering: boolean;
  readonly resultsHeaderY: number;
  readonly resultCards: readonly Rect[];
  readonly emptyCard: Rect;
  readonly resetBtn: Rect;
  readonly resultsEndY: number;
}

export interface BentoLayout {
  readonly headerY: number;
  readonly cards: readonly { readonly id: string; readonly rect: Rect; readonly shaderRect: Rect }[];
}

export interface LepasGamesLayout {
  readonly headerY: number;
  readonly endY: number;
  readonly tableRect: Rect;
  readonly headerRow: Rect;
  readonly rows: readonly Rect[];
}

export interface SecurityLayout {
  readonly headerY: number;
  readonly tableRect: Rect;
  readonly rows: readonly { readonly rect: Rect; readonly leftW: number }[];
}

export interface DevicesCommitsLayout {
  readonly headerY: number;
  readonly allBtn: Rect;
  readonly card: Rect;
  readonly tableHeader: Rect | null;
  readonly rows: readonly Rect[];
  readonly footerRow: Rect;
  readonly endY: number;
}

export interface ReleasesLayout {
  readonly headerY: number;
  readonly releaseCard: Rect;
  readonly downloadBtn: Rect;
  readonly copyShaBtn: Rect;
  readonly devicesHeaderY: number;
  readonly deviceCard: Rect;
  readonly deviceMockupRect: Rect;
  readonly deviceDownloadBtn: Rect;
  readonly deviceTreeBtn: Rect;
  readonly communityCard: Rect;
  readonly communityMockupRect: Rect;
  readonly communitySubmitBtn: Rect;
  readonly recentCommits: DevicesCommitsLayout;
  readonly reposHeaderY: number;
  readonly repoRows: readonly Rect[];
}

export interface CreditGroupLayout {
  readonly id: CreditGroupId;
  readonly title: string;
  readonly subtitle: string;
  readonly headerY: number;
  readonly startIndex: number;
  readonly count: number;
}

export interface TeamLayout {
  readonly headerY: number;
  readonly card: Rect;
  readonly avatarRect: Rect;
  readonly githubBtn: Rect;
  readonly endY: number;
  readonly donateHeaderY: number;
  readonly donateCards: readonly Rect[];
  readonly donateEndY: number;
  readonly creditsHeaderY: number;
  readonly creditGroups: readonly CreditGroupLayout[];
  readonly creditRows: readonly Rect[];
  readonly creditsEndY: number;
}

export interface WallpaperSliderLayout {
  readonly id: WallpaperSliderId;
  readonly labelY: number;
  readonly track: Rect;
  readonly hit: Rect;
}

export interface WallpaperExploreLayout {
  readonly sectionTop: number;
  readonly sectionEnd: number;
  readonly filtersOpen: boolean;
  readonly modeBar: Rect;
  readonly modeTabs: readonly Rect[];
  readonly searchBar: Rect | null;
  readonly searchClearBtn: Rect | null;
  readonly filterToggleBtn: Rect;
  readonly savedToggleBtn: Rect;
  readonly toneBar: Rect;
  readonly toneTabs: readonly Rect[];
  readonly shuffleBtn: Rect;
  readonly filterChips: readonly Rect[];
  readonly paletteBar: Rect;
  readonly paletteDots: readonly Rect[];
  readonly statusRowY: number;
  readonly columns: number;
  readonly cards: readonly Rect[];
  readonly cardFavBtns: readonly Rect[];
  readonly autoScrollHintY: number;
}

export interface WallpaperStudioLayout {
  readonly sectionTop: number;
  readonly sectionEnd: number;
  readonly previewStage: Rect;
  readonly metaRowY: number;
  readonly motionTabs: readonly Rect[];
  readonly overlayToggleTabs: readonly Rect[];
  readonly dock: Rect;
  readonly engineTabs: readonly Rect[];
  readonly seedHeaderY: number;
  readonly historyDots: readonly Rect[];
  readonly seedBox: Rect;
  readonly seedCopyBtn: Rect;
  readonly randomizeBtn: Rect;
  readonly inspectorTabBar: Rect;
  readonly inspectorTabs: readonly Rect[];
  readonly bodyTopY: number;
  readonly bodyHeight: number;
  // Themes inspector tab
  readonly themeHeaderY: number;
  readonly themePrevBtn: Rect;
  readonly themeNextBtn: Rect;
  readonly themePageCount: number;
  readonly themeCards: readonly Rect[];
  readonly paletteHeaderY: number;
  readonly studioToneTabs: readonly Rect[];
  readonly paletteChips: readonly Rect[];
  // Tune inspector tab
  readonly tuneHeaderY: number;
  readonly tuneResetBtn: Rect;
  readonly sliders: readonly WallpaperSliderLayout[];
  readonly motionHeaderY: number;
  readonly tuneMotionTabs: readonly Rect[];
  readonly loopDurationTabs: readonly Rect[];
  // Export inspector tab
  readonly sizeHeaderY: number;
  readonly sizePresets: readonly Rect[];
  readonly widthInput: Rect;
  readonly heightInput: Rect;
  readonly swapBtn: Rect;
  readonly exportOverlayHeaderY: number;
  readonly exportOverlayTabs: readonly Rect[];
  readonly exportLoopBtn: Rect;
  // Persistent bottom actions
  readonly downloadBtn: Rect;
  readonly applyBtn: Rect;
  readonly resetBtn: Rect;
}

export interface FooterLayout {
  readonly y: number;
  readonly dividerY: number;
  readonly creditsBtn: Rect;
  readonly githubBtn: Rect;
  readonly telemetryPill: Rect;
}

export interface ModalLayout {
  readonly sheet: Rect;
  readonly shaderRect: Rect;
  readonly closeBtn: Rect;
}

export interface DeviceDownloadPresetChipLayout {
  readonly id: ImagePresetId;
  readonly label: string;
  readonly rect: Rect;
}

export interface DeviceDownloadModalLayout {
  readonly sheet: Rect;
  readonly closeBtn: Rect;
  readonly zipTab: Rect;
  readonly imagesTab: Rect;
  readonly zipCard: Rect;
  readonly zipDownloadBtn: Rect;
  readonly zipCopyShaBtn: Rect;
  readonly sideloadCard: Rect;
  readonly zipCopySideloadBtn: Rect;
  readonly switchToImagesBtn: Rect;
  readonly presetChips: readonly DeviceDownloadPresetChipLayout[];
  readonly imageCards: readonly Rect[];
  readonly imagesDividerY: number;
  readonly imagesCopyCmdBtn: Rect;
  readonly imagesDownloadBtn: Rect;
}

export interface PageHeaderLayout {
  readonly titleY: number;
  readonly subtitleY: number;
  readonly endY: number;
}

export interface PageLayout {
  readonly activeTab: PageTab;
  readonly width: number;
  readonly height: number;
  readonly breakpoint: Breakpoint;
  readonly contentX: number;
  readonly contentW: number;
  readonly nav: NavLayout;
  readonly pageHeader: PageHeaderLayout;
  readonly bounds: ActBounds;
  readonly hero: HeroLayout;
  readonly featureSearch: FeatureSearchLayout;
  readonly archStage: SplitStageLayout;
  readonly privacyStage: SplitStageLayout;
  readonly bento: BentoLayout;
  readonly lepasGames: LepasGamesLayout;
  readonly security: SecurityLayout;
  readonly releases: ReleasesLayout;
  readonly wallpaperExplore: WallpaperExploreLayout;
  readonly wallpaperStudio: WallpaperStudioLayout;
  readonly team: TeamLayout;
  readonly footer: FooterLayout;
  readonly modal: ModalLayout;
  readonly deviceDownloadModal: DeviceDownloadModalLayout;
  readonly mobileToolbar: MobileToolbarLayout | null;
  readonly navScrollTargets: readonly number[];
}

export function pointInRect(px: number, py: number, r: Rect): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

export function getBreakpoint(width: number): Breakpoint {
  if (width >= 1024) return 'desktop';
  if (width >= 680) return 'tablet';
  return 'mobile';
}

export function computePageLayout(
  width: number,
  height: number,
  _repoCount: number,
  activeTab: PageTab = 'home',
  searchFiltering = false,
  searchResultCount = 0,
  wpEngine: WallpaperEngineId = 'batik',
  wpViewMode: WallpaperViewMode = 'explore',
  wpFeedCount = WALLPAPER_FEED_INITIAL_COUNT,
  wpThemePage = 0,
  wpExploreFiltersOpen = false,
): PageLayout {
  const w = Math.max(320, width);
  const h = Math.max(540, height);
  const bp = getBreakpoint(w);
  const padX = bp === 'desktop' ? 56 : bp === 'tablet' ? 32 : 18;
  const maxContentW = 1160;
  const contentW = Math.min(maxContentW, w - padX * 2);
  const contentX = Math.round((w - contentW) * 0.5);

  // Top Navigation: Clean spacious M3 Top App Bar on mobile (44px touch targets), floating pill on desktop/tablet
  const navH = bp === 'mobile' ? 52 : 56;
  const navTop = bp === 'mobile' ? 0 : 16;
  const navW = bp === 'desktop' ? Math.min(1140, w - 48) : bp === 'tablet' ? w - 36 : w;
  const navX = bp === 'mobile' ? 0 : Math.round((w - navW) * 0.5);
  const pill: Rect = { x: navX, y: navTop, w: navW, h: navH };

  const brand: Rect = {
    x: navX + (bp === 'mobile' ? padX : 16),
    y: navTop + 6,
    w: bp === 'mobile' ? 132 : 138,
    h: navH - 12,
  };

  const modeSize = bp === 'mobile' ? 44 : 36;
  const modeToggle: Rect = {
    x: navX + navW - modeSize - (bp === 'mobile' ? padX : 10),
    y: navTop + Math.round((navH - modeSize) * 0.5),
    w: modeSize,
    h: modeSize,
  };

  const glassW = bp === 'desktop' ? 108 : bp === 'tablet' ? 88 : 44;
  const glassH = bp === 'mobile' ? 44 : 34;
  const glassToggle: Rect = {
    x: modeToggle.x - glassW - (bp === 'mobile' ? 8 : 10),
    y: navTop + Math.round((navH - glassH) * 0.5),
    w: glassW,
    h: glassH,
  };

  const compact = bp === 'mobile';
  const menuW = Math.min(296, w - padX * 2);
  const optH = 45;
  const menuPad = 12;
  const menuHeaderH = 46;
  const mobileSeedBlockH = compact ? 76 : 0;
  const menuH = menuHeaderH + mobileSeedBlockH + KACA_ARCHETYPE_SPECS.length * optH + 10;
  const menuX = Math.max(padX, Math.min(w - menuW - padX, modeToggle.x + modeToggle.w - menuW));
  const menuY = navTop + navH + 8;
  const glassMenu: Rect = { x: menuX, y: menuY, w: menuW, h: menuH };
  const glassOptions: GlassMenuOptionLayout[] = KACA_ARCHETYPE_SPECS.map((spec, idx) => ({
    archetype: spec.id,
    rect: {
      x: menuX + menuPad,
      y: menuY + menuHeaderH + mobileSeedBlockH + idx * optH,
      w: menuW - menuPad * 2,
      h: optH - 4,
    },
  }));

  let seedDots: { readonly id: SeedId; readonly rect: Rect }[];
  let dotsStartX = glassToggle.x;
  if (compact) {
    // Spacious 40x40px M3 Expressive Seed Cookies inside the mobile Appearance popover
    const swatchSize = 38;
    const innerW = menuW - menuPad * 2;
    const slotW = Math.floor(innerW / YASVARA_SEEDS.length);
    const swatchY = menuY + menuHeaderH + 8;
    seedDots = YASVARA_SEEDS.map((s, i) => ({
      id: s.id,
      rect: {
        x: menuX + menuPad + i * slotW + Math.round((slotW - swatchSize) * 0.5),
        y: swatchY,
        w: swatchSize,
        h: swatchSize,
      },
    }));
  } else {
    const dotSize = 24;
    const dotGap = 8;
    const dotsTotalW = YASVARA_SEEDS.length * dotSize + (YASVARA_SEEDS.length - 1) * dotGap;
    dotsStartX = glassToggle.x - dotsTotalW - 14;
    seedDots = YASVARA_SEEDS.map((s, i) => ({
      id: s.id,
      rect: {
        x: dotsStartX + i * (dotSize + dotGap),
        y: navTop + Math.round((navH - dotSize) * 0.5),
        w: dotSize,
        h: dotSize,
      },
    }));
  }

  const navItems: Rect[] = [];
  if (!compact) {
    const availStart = brand.x + brand.w + 14;
    const availEnd = dotsStartX - 14;
    const availW = Math.max(240, availEnd - availStart);
    const itemCount = NAV_ITEMS.length;
    const itemW = Math.min(112, Math.floor(availW / itemCount));
    const totalItemsW = itemW * itemCount;
    const startX = availStart + Math.round((availW - totalItemsW) * 0.5);
    for (let i = 0; i < itemCount; i++) {
      navItems.push({
        x: startX + i * itemW,
        y: navTop + 9,
        w: itemW,
        h: navH - 18,
      });
    }
  }

  // Mobile M3 Expressive Floating Bottom Navigation Bar: full-width across ALL tabs so all 6 destinations
  // have generous >=54px touch targets with zero label truncation (combined sticky height 12.8% < 15%)
  let mobileToolbar: MobileToolbarLayout | null = null;
  const mobileBottomPad = bp === 'mobile' ? 86 : 0;
  if (bp === 'mobile') {
    const tbH = 56;
    const tbY = h - tbH - 12;
    const tbPillX = contentX;
    const tbPillW = contentW;
    const innerPad = 4;
    const tabW = Math.floor((tbPillW - innerPad * 2) / NAV_ITEMS.length);
    const tabs: MobileToolbarTab[] = NAV_ITEMS.map((spec, i) => ({
      label: spec.shortLabel,
      navIndex: i,
      rect: {
        x: tbPillX + innerPad + i * tabW,
        y: tbY + 4,
        w: i === NAV_ITEMS.length - 1 ? tbPillW - innerPad * 2 - tabW * (NAV_ITEMS.length - 1) : tabW,
        h: tbH - 8,
      },
    }));
    mobileToolbar = {
      pill: { x: tbPillX, y: tbY, w: tbPillW, h: tbH },
      tabs,
      fab: null,
    };
  }

  // ---- Home Tab: Exact Single-Viewport Full-Page Showcase (Zero Scroll) ----
  const heroStart = 0;
  const heroScrollSpan = h;
  const heroEnd = heroStart + heroScrollSpan;

  const homeInlineFooterH = bp === 'mobile' ? mobileBottomPad : 56;
  const topSafe = navTop + navH + (bp === 'mobile' ? 14 : 20);
  let heroLeft: Rect;
  let phoneStage: Rect;
  let primaryCta: Rect;
  let secondaryCta: Rect;
  let sandboxBtn: Rect;
  let sandboxPentasBtn: Rect;
  let aospWidgets: AospWidgetClusterLayout | null = null;
  let homeRecentCommits: HomeCommitsLayout | null = null;

  if (bp === 'desktop') {
    const leftW = Math.round(contentW * 0.47);
    const rightW = contentW - leftW - 36;
    const stageH = Math.max(460, h - topSafe - homeInlineFooterH - 12);
    const leftTopOffset = h >= 820 ? Math.round(stageH * 0.035) : Math.round(stageH * 0.06);
    heroLeft = { x: contentX, y: topSafe + leftTopOffset, w: leftW, h: 430 };
    phoneStage = { x: contentX + leftW + 36, y: topSafe, w: rightW, h: stageH };
    // M3 Expressive Connected Button Group (3px seam)
    primaryCta = { x: heroLeft.x, y: heroLeft.y + 212, w: 208, h: 50 };
    secondaryCta = { x: primaryCta.x + primaryCta.w + 3, y: heroLeft.y + 212, w: 136, h: 50 };
    // Authentic AOSP Android 17 Quick Settings + System Status Widget Cluster
    const widgetW = Math.min(468, leftW);
    const widgetY = primaryCta.y + primaryCta.h + 20;
    const widgetGap = 10;
    const tileH = 62;
    const tileW = Math.floor((widgetW - widgetGap) / 2);
    const qssiH = 64;
    aospWidgets = {
      container: { x: heroLeft.x, y: widgetY, w: widgetW, h: tileH + widgetGap + qssiH },
      rustTile: { x: heroLeft.x, y: widgetY, w: tileW, h: tileH },
      framefxTile: { x: heroLeft.x + tileW + widgetGap, y: widgetY, w: widgetW - tileW - widgetGap, h: tileH },
      qssiWidget: { x: heroLeft.x, y: widgetY + tileH + widgetGap, w: widgetW, h: qssiH },
    };
    // Compact editorial Recent Repository Commits ledger directly beneath AOSP widgets
    const commitsY = aospWidgets.container.y + aospWidgets.container.h + 16;
    const footerLimitY = h - homeInlineFooterH - 16;
    const availCommitsH = footerLimitY - commitsY;
    const hcHeaderH = 38;
    const hcRowH = 54;
    const hcPadBottom = 8;
    const maxFitRows = Math.floor((availCommitsH - hcHeaderH - hcPadBottom) / hcRowH);
    const rowCount = Math.min(3, Math.max(0, maxFitRows));
    if (rowCount >= 2) {
      const cardH = hcHeaderH + rowCount * hcRowH + hcPadBottom;
      const rows: Rect[] = [];
      for (let i = 0; i < rowCount; i++) {
        rows.push({
          x: heroLeft.x + 12,
          y: commitsY + hcHeaderH + i * hcRowH,
          w: widgetW - 24,
          h: hcRowH,
        });
      }
      homeRecentCommits = {
        container: { x: heroLeft.x, y: commitsY, w: widgetW, h: cardH },
        headerRect: { x: heroLeft.x, y: commitsY, w: widgetW, h: hcHeaderH },
        allBtn: { x: heroLeft.x + widgetW - 122, y: commitsY + 6, w: 110, h: 28 },
        rows,
      };
    }
    // Connected Dual-Demo Dock beneath floating 3D phone
    const dockX = phoneStage.x + 14;
    const dockW = phoneStage.w - 28;
    const dockY = phoneStage.y + phoneStage.h - 10 - 60;
    const halfW = Math.floor((dockW - 3) / 2);
    sandboxBtn = { x: dockX, y: dockY, w: halfW, h: 60 };
    sandboxPentasBtn = { x: dockX + halfW + 3, y: dockY, w: dockW - halfW - 3, h: 60 };
  } else if (bp === 'tablet') {
    const leftW = Math.round(contentW * 0.50);
    const rightW = contentW - leftW - 24;
    const stageH = Math.max(440, h - topSafe - homeInlineFooterH - 12);
    heroLeft = { x: contentX, y: topSafe + 28, w: leftW, h: 410 };
    phoneStage = { x: contentX + leftW + 24, y: topSafe, w: rightW, h: stageH };
    primaryCta = { x: heroLeft.x, y: heroLeft.y + 206, w: 194, h: 50 };
    secondaryCta = { x: primaryCta.x + primaryCta.w + 3, y: heroLeft.y + 206, w: 122, h: 50 };
    const widgetW = Math.min(420, leftW);
    const widgetY = primaryCta.y + primaryCta.h + 20;
    const widgetGap = 8;
    const tileH = 60;
    const tileW = Math.floor((widgetW - widgetGap) / 2);
    const qssiH = 62;
    aospWidgets = {
      container: { x: heroLeft.x, y: widgetY, w: widgetW, h: tileH + widgetGap + qssiH },
      rustTile: { x: heroLeft.x, y: widgetY, w: tileW, h: tileH },
      framefxTile: { x: heroLeft.x + tileW + widgetGap, y: widgetY, w: widgetW - tileW - widgetGap, h: tileH },
      qssiWidget: { x: heroLeft.x, y: widgetY + tileH + widgetGap, w: widgetW, h: qssiH },
    };
    const commitsY = aospWidgets.container.y + aospWidgets.container.h + 16;
    const footerLimitY = h - homeInlineFooterH - 16;
    const availCommitsH = footerLimitY - commitsY;
    const hcHeaderH = 38;
    const hcRowH = 54;
    const hcPadBottom = 8;
    const maxFitRows = Math.floor((availCommitsH - hcHeaderH - hcPadBottom) / hcRowH);
    const rowCount = Math.min(3, Math.max(0, maxFitRows));
    if (rowCount >= 2) {
      const cardH = hcHeaderH + rowCount * hcRowH + hcPadBottom;
      const rows: Rect[] = [];
      for (let i = 0; i < rowCount; i++) {
        rows.push({
          x: heroLeft.x + 12,
          y: commitsY + hcHeaderH + i * hcRowH,
          w: widgetW - 24,
          h: hcRowH,
        });
      }
      homeRecentCommits = {
        container: { x: heroLeft.x, y: commitsY, w: widgetW, h: cardH },
        headerRect: { x: heroLeft.x, y: commitsY, w: widgetW, h: hcHeaderH },
        allBtn: { x: heroLeft.x + widgetW - 118, y: commitsY + 6, w: 106, h: 28 },
        rows,
      };
    }
    const dockX = phoneStage.x + 12;
    const dockW = phoneStage.w - 24;
    const dockY = phoneStage.y + phoneStage.h - 10 - 56;
    const halfW = Math.floor((dockW - 3) / 2);
    sandboxBtn = { x: dockX, y: dockY, w: halfW, h: 56 };
    sandboxPentasBtn = { x: dockX + halfW + 3, y: dockY, w: dockW - halfW - 3, h: 56 };
  } else {
    heroLeft = { x: contentX, y: topSafe, w: contentW, h: 192 };
    const ctaGap = 10;
    const primaryW = Math.round((contentW - ctaGap) * 0.58);
    primaryCta = { x: heroLeft.x, y: heroLeft.y + 138, w: primaryW, h: 48 };
    secondaryCta = {
      x: primaryCta.x + primaryCta.w + ctaGap,
      y: heroLeft.y + 138,
      w: Math.max(104, contentW - primaryW - ctaGap),
      h: 48,
    };
    const phoneTop = primaryCta.y + primaryCta.h + 14;
    const availPhoneH = Math.max(280, h - phoneTop - mobileBottomPad - 12);
    phoneStage = {
      x: contentX,
      y: phoneTop,
      w: contentW,
      h: Math.min(480, availPhoneH),
    };
    const dockX = phoneStage.x;
    const dockW = phoneStage.w;
    const dockGap = 10;
    const dockY = phoneStage.y + phoneStage.h - 56;
    const halfW = Math.floor((dockW - dockGap) / 2);
    sandboxBtn = { x: dockX, y: dockY, w: halfW, h: 56 };
    sandboxPentasBtn = { x: dockX + halfW + dockGap, y: dockY, w: dockW - halfW - dockGap, h: 56 };
  }

  const makeSplitStage = (chapterCount: number): SplitStageLayout => {
    const stageTop = topSafe + (bp === 'mobile' ? 4 : 12);
    const availH = Math.max(420, h - stageTop - (bp === 'mobile' ? mobileBottomPad + 10 : 32));
    const segGap = 3; // M3 Expressive Connected Segmented Tabs seam
    if (bp === 'desktop' || bp === 'tablet') {
      const leftW = Math.round(contentW * (bp === 'desktop' ? 0.42 : 0.44));
      const gap = bp === 'desktop' ? 48 : 28;
      const rightW = contentW - leftW - gap;
      const panelH = Math.min(540, availH);
      const panelY = stageTop + Math.round((availH - panelH) * 0.5);
      const tabW = Math.min(108, Math.floor((leftW - (chapterCount - 1) * segGap) / chapterCount));
      const tabs: Rect[] = [];
      for (let i = 0; i < chapterCount; i++) {
        tabs.push({ x: contentX + i * (tabW + segGap), y: panelY + 28, w: tabW, h: 40 });
      }
      return {
        leftPanel: { x: contentX, y: panelY + 96, w: leftW, h: panelH - 96 },
        rightSchematic: { x: contentX + leftW + gap, y: panelY, w: rightW, h: panelH },
        chapterTabs: tabs,
      };
    } else {
      const tabW = Math.floor((contentW - (chapterCount - 1) * segGap) / chapterCount);
      const tabs: Rect[] = [];
      for (let i = 0; i < chapterCount; i++) {
        const wLast = contentW - (tabW + segGap) * (chapterCount - 1);
        tabs.push({
          x: contentX + i * (tabW + segGap),
          y: stageTop,
          w: i === chapterCount - 1 ? wLast : tabW,
          h: 38,
        });
      }
      const schematicH = Math.round(Math.min(188, Math.max(156, contentW * 0.52)));
      const schematicY = stageTop + 48;
      return {
        rightSchematic: { x: contentX, y: schematicY, w: contentW, h: schematicH },
        leftPanel: {
          x: contentX,
          y: schematicY + schematicH + 14,
          w: contentW,
          h: Math.max(180, availH - schematicH - 64),
        },
        chapterTabs: tabs,
      };
    }
  };

  const archStage = makeSplitStage(4);

  // Clean editorial page header for Features / Devices / Wallpapers / Team tabs
  const pageHeaderTitleY = topSafe + (bp === 'mobile' ? 8 : 28);
  const pageHeaderSubtitleY = pageHeaderTitleY + (bp === 'mobile' ? 34 : 46);
  const pageHeaderEndY = pageHeaderSubtitleY + (bp === 'mobile' ? 44 : 40);
  const pageHeader: PageHeaderLayout = {
    titleY: pageHeaderTitleY,
    subtitleY: pageHeaderSubtitleY,
    endY: pageHeaderEndY,
  };

  // ---- Features Tab: Material 3 Expressive Live Search Bar + Single-Row Category Filter Chips ----
  const searchBarY = pageHeaderEndY + (bp === 'mobile' ? 6 : 10);
  const searchBarH = bp === 'mobile' ? 44 : 54;
  const searchBarW = bp === 'desktop' ? Math.min(680, contentW) : contentW;
  const searchBar: Rect = { x: contentX, y: searchBarY, w: searchBarW, h: searchBarH };
  const clearBtnSize = 32;
  const clearBtn: Rect = {
    x: searchBar.x + searchBar.w - clearBtnSize - 10,
    y: searchBar.y + Math.round((searchBar.h - clearBtnSize) * 0.5),
    w: clearBtnSize,
    h: clearBtnSize,
  };

  const chipH = bp === 'mobile' ? 34 : 34;
  const chipGapX = bp === 'mobile' ? 5 : 8;
  const chipGapY = 8;
  const chips: FeatureSearchChipLayout[] = [];
  const chipRowY = searchBarY + searchBarH + 10;
  if (bp === 'mobile') {
    // Fit all 5 filter chips on ONE crisp single horizontal row on mobile (zero vertical bloat)
    const mobileLabels: Record<FeatureCategoryFilter, string> = {
      all: 'All',
      framefx: 'framefx',
      core: 'Rust',
      subsystem: 'Core',
      security: 'Security',
    };
    const weights = FEATURE_FILTER_CHIPS.map((c) => Math.max(3, mobileLabels[c.id].length + 2));
    const totalWeight = weights.reduce((acc, v) => acc + v, 0);
    const availW = contentW - chipGapX * (FEATURE_FILTER_CHIPS.length - 1);
    let mx = contentX;
    for (let i = 0; i < FEATURE_FILTER_CHIPS.length; i++) {
      const chip = FEATURE_FILTER_CHIPS[i];
      const cw =
        i === FEATURE_FILTER_CHIPS.length - 1
          ? contentX + contentW - mx
          : Math.round((availW * weights[i]) / totalWeight);
      chips.push({
        id: chip.id,
        label: mobileLabels[chip.id],
        rect: { x: mx, y: chipRowY, w: cw, h: chipH },
      });
      mx += cw + chipGapX;
    }
  } else {
    let cx = contentX;
    let cy = chipRowY;
    for (const chip of FEATURE_FILTER_CHIPS) {
      const chipW = Math.max(66, chip.label.length * 8 + 30);
      if (cx > contentX && cx + chipW > contentX + contentW) {
        cx = contentX;
        cy += chipH + chipGapY;
      }
      chips.push({ id: chip.id, label: chip.label, rect: { x: cx, y: cy, w: chipW, h: chipH } });
      cx += chipW + chipGapX;
    }
  }
  const lastChipY = chips[chips.length - 1]?.rect.y ?? chipRowY;
  const featureSearchEndY = lastChipY + chipH + (bp === 'mobile' ? 6 : 8);

  // Search results grid (active when query or category chip is filtering)
  const resultsHeaderY = featureSearchEndY + 20;
  const resultsTop = resultsHeaderY + 34;
  const resGap = bp === 'mobile' ? 12 : 16;
  const resCols = bp === 'mobile' ? 1 : 2;
  const resCardW = Math.floor((contentW - resGap * (resCols - 1)) / resCols);
  const resCardH = bp === 'mobile' ? 156 : 152;
  const resultCards: Rect[] = [];
  for (let i = 0; i < searchResultCount; i++) {
    const col = i % resCols;
    const row = Math.floor(i / resCols);
    resultCards.push({
      x: contentX + col * (resCardW + resGap),
      y: resultsTop + row * (resCardH + resGap),
      w: resCardW,
      h: resCardH,
    });
  }
  const emptyCard: Rect = { x: contentX, y: resultsTop, w: contentW, h: 152 };
  const resetBtn: Rect = { x: contentX + 24, y: resultsTop + 92, w: 152, h: 40 };
  const resultsRows = Math.max(1, Math.ceil(searchResultCount / resCols));
  const resultsEndY =
    searchResultCount > 0 ? resultsTop + resultsRows * (resCardH + resGap) - resGap + 24 : emptyCard.y + emptyCard.h + 24;

  const featureSearch: FeatureSearchLayout = {
    searchBar,
    clearBtn,
    chips,
    endY: featureSearchEndY,
    filtering: searchFiltering,
    resultsHeaderY,
    resultCards,
    emptyCard,
    resetBtn,
    resultsEndY,
  };

  // ---- Features Tab: framefx Pipeline (Lapis, Luwes, Kelir, Lepas) + Core Rust & Privacy + Bento + Rule 0 ----
  const archTopLocal = Math.min(archStage.rightSchematic.y, archStage.chapterTabs[0]?.y ?? archStage.rightSchematic.y);
  const archStart = activeTab === 'features' ? Math.max(0, featureSearchEndY + (bp === 'mobile' ? 12 : 24) - archTopLocal) : heroEnd + (bp === 'mobile' ? 32 : 48);
  const archSpan = bp === 'mobile' ? Math.round(h * 1.8) : Math.round(h * 2.7);
  const archEnd = archStart + archSpan;

  const privacyStart = archEnd + (bp === 'mobile' ? 40 : 64);
  const privacySpan = bp === 'mobile' ? Math.round(h * 1.5) : Math.round(h * 2.2);
  const privacyEnd = privacyStart + privacySpan;
  const privacyStage = makeSplitStage(3);

  const bentoStart = privacyEnd + 64;
  const bentoHeaderY = bentoStart;
  const gridTop = bentoStart + 64;
  const gap = bp === 'mobile' ? 14 : 18;
  const bentoCards: { id: string; rect: Rect; shaderRect: Rect }[] = [];

  if (bp === 'desktop') {
    const row1H = 248;
    const row2H = 244;
    const w7 = Math.round((contentW - gap) * 0.56);
    const w5 = contentW - gap - w7;
    const w3 = Math.floor((contentW - gap * 2) / 3);

    const rects: Rect[] = [
      { x: contentX, y: gridTop, w: w7, h: row1H },
      { x: contentX + w7 + gap, y: gridTop, w: w5, h: row1H },
      { x: contentX, y: gridTop + row1H + gap, w: w3, h: row2H },
      { x: contentX + w3 + gap, y: gridTop + row1H + gap, w: w3, h: row2H },
      { x: contentX + (w3 + gap) * 2, y: gridTop + row1H + gap, w: contentW - (w3 + gap) * 2, h: row2H },
    ];
    for (let i = 0; i < BENTO_SUBSYSTEMS.length; i++) {
      const r = rects[i];
      bentoCards.push({
        id: BENTO_SUBSYSTEMS[i].id,
        rect: r,
        shaderRect: { x: r.x + 16, y: r.y + 16, w: r.w - 32, h: 120 },
      });
    }
  } else if (bp === 'tablet') {
    const colW = Math.floor((contentW - gap) / 2);
    const cardH = 238;
    for (let i = 0; i < BENTO_SUBSYSTEMS.length; i++) {
      const isLastFull = i === 4;
      const col = i % 2;
      const row = Math.floor(i / 2);
      const r: Rect = isLastFull
        ? { x: contentX, y: gridTop + row * (cardH + gap), w: contentW, h: 228 }
        : { x: contentX + col * (colW + gap), y: gridTop + row * (cardH + gap), w: colW, h: cardH };
      bentoCards.push({
        id: BENTO_SUBSYSTEMS[i].id,
        rect: r,
        shaderRect: { x: r.x + 14, y: r.y + 14, w: r.w - 28, h: 112 },
      });
    }
  } else {
    const cardH = 220;
    for (let i = 0; i < BENTO_SUBSYSTEMS.length; i++) {
      const r: Rect = { x: contentX, y: gridTop + i * (cardH + gap), w: contentW, h: cardH };
      bentoCards.push({
        id: BENTO_SUBSYSTEMS[i].id,
        rect: r,
        shaderRect: { x: r.x + 14, y: r.y + 14, w: r.w - 28, h: 100 },
      });
    }
  }
  const lastBento = bentoCards[bentoCards.length - 1];
  const bentoEnd = lastBento.rect.y + lastBento.rect.h + 40;

  const securityStart = bentoEnd + 56;
  const securityHeaderY = securityStart;
  const tableTop = securityStart + 58;
  const secRows: { rect: Rect; leftW: number }[] = [];
  let curY = tableTop;
  const leftColW = bp === 'desktop' ? Math.round(contentW * 0.34) : bp === 'tablet' ? Math.round(contentW * 0.38) : contentW;
  const rowH = bp === 'mobile' ? 128 : 88;
  const secGap = 3;

  for (let i = 0; i < SECURITY_ROWS.length; i++) {
    secRows.push({
      rect: { x: contentX, y: curY, w: contentW, h: rowH },
      leftW: leftColW,
    });
    curY += rowH + (i < SECURITY_ROWS.length - 1 ? secGap : 0);
  }
  const tableRect: Rect = { x: contentX, y: tableTop, w: contentW, h: curY - tableTop };
  const securityEnd = curY + 36;

  // ---- Devices Tab: Top Source Manifest + Supported Devices Roster (with Hardware Mockups) + Lepas Table ----
  const releasesStart = activeTab === 'devices' ? pageHeaderEndY + (bp === 'desktop' ? 6 : 14) : securityEnd + 72;
  const releasesHeaderY = releasesStart;
  const releaseCardY = releasesStart + (bp === 'desktop' ? 30 : 36);
  const releaseCardH = bp === 'mobile' ? 236 : bp === 'desktop' ? 144 : 154;
  const releaseCard: Rect = { x: contentX, y: releaseCardY, w: contentW, h: releaseCardH };

  const btnY = bp === 'mobile' ? releaseCardY + 122 : bp === 'desktop' ? releaseCardY + 80 : releaseCardY + 88;
  const downloadBtn: Rect = {
    x: contentX + (bp === 'mobile' ? 18 : 26),
    y: btnY,
    w: bp === 'mobile' ? contentW - 36 : 194,
    h: 44,
  };
  const copyShaBtn: Rect =
    bp === 'mobile'
      ? { x: contentX + 18, y: btnY + 44 + 3, w: contentW - 36, h: 44 }
      : { x: downloadBtn.x + downloadBtn.w + 3, y: btnY, w: 176, h: 44 };

  const devicesHeaderY = releaseCardY + releaseCardH + (bp === 'desktop' ? 26 : 40);
  const devicesGridY = devicesHeaderY + (bp === 'desktop' ? 32 : 38);
  let deviceCard: Rect;
  let deviceMockupRect: Rect;
  let deviceDownloadBtn: Rect;
  let deviceTreeBtn: Rect;
  let communityCard: Rect;
  let communityMockupRect: Rect;
  let communitySubmitBtn: Rect;

  if (bp === 'desktop') {
    const gap = 18;
    const primaryW = Math.round((contentW - gap) * 0.58);
    const secondaryW = contentW - gap - primaryW;
    const cardH = 294;
    deviceCard = { x: contentX, y: devicesGridY, w: primaryW, h: cardH };
    deviceMockupRect = { x: deviceCard.x + 18, y: deviceCard.y + 18, w: 164, h: cardH - 36 };
    const infoX = deviceMockupRect.x + deviceMockupRect.w + 22;
    const infoW = deviceCard.x + deviceCard.w - infoX - 22;
    const halfBtn = Math.floor((infoW - 3) / 2);
    deviceDownloadBtn = { x: infoX, y: deviceCard.y + cardH - 20 - 44, w: halfBtn, h: 44 };
    deviceTreeBtn = { x: infoX + halfBtn + 3, y: deviceCard.y + cardH - 20 - 44, w: infoW - halfBtn - 3, h: 44 };

    communityCard = { x: contentX + primaryW + gap, y: devicesGridY, w: secondaryW, h: cardH };
    communityMockupRect = { x: communityCard.x + 18, y: communityCard.y + 18, w: 112, h: cardH - 36 };
    const cInfoX = communityMockupRect.x + communityMockupRect.w + 18;
    const cInfoW = communityCard.x + communityCard.w - cInfoX - 20;
    communitySubmitBtn = { x: cInfoX, y: communityCard.y + cardH - 20 - 44, w: cInfoW, h: 44 };
  } else if (bp === 'tablet') {
    const cardH = 296;
    deviceCard = { x: contentX, y: devicesGridY, w: contentW, h: cardH };
    deviceMockupRect = { x: deviceCard.x + 18, y: deviceCard.y + 18, w: 164, h: cardH - 36 };
    const infoX = deviceMockupRect.x + deviceMockupRect.w + 22;
    const infoW = deviceCard.x + deviceCard.w - infoX - 22;
    const halfBtn = Math.floor((infoW - 3) / 2);
    deviceDownloadBtn = { x: infoX, y: deviceCard.y + cardH - 20 - 44, w: halfBtn, h: 44 };
    deviceTreeBtn = { x: infoX + halfBtn + 3, y: deviceCard.y + cardH - 20 - 44, w: infoW - halfBtn - 3, h: 44 };

    communityCard = { x: contentX, y: devicesGridY + cardH + 16, w: contentW, h: 212 };
    communityMockupRect = { x: communityCard.x + 18, y: communityCard.y + 18, w: 120, h: 212 - 36 };
    const cInfoX = communityMockupRect.x + communityMockupRect.w + 20;
    const cInfoW = communityCard.x + communityCard.w - cInfoX - 22;
    communitySubmitBtn = { x: cInfoX, y: communityCard.y + 212 - 20 - 44, w: Math.min(240, cInfoW), h: 44 };
  } else {
    const dCardH = 446;
    deviceCard = { x: contentX, y: devicesGridY, w: contentW, h: dCardH };
    deviceMockupRect = { x: deviceCard.x + 16, y: deviceCard.y + 16, w: contentW - 32, h: 174 };
    const halfBtn = Math.floor((contentW - 36 - 3) / 2);
    deviceDownloadBtn = { x: deviceCard.x + 18, y: deviceCard.y + dCardH - 18 - 44, w: halfBtn, h: 44 };
    deviceTreeBtn = { x: deviceDownloadBtn.x + halfBtn + 3, y: deviceCard.y + dCardH - 18 - 44, w: contentW - 36 - halfBtn - 3, h: 44 };

    const cCardH = 264;
    communityCard = { x: contentX, y: devicesGridY + dCardH + 14, w: contentW, h: cCardH };
    communityMockupRect = { x: communityCard.x + 16, y: communityCard.y + 16, w: 68, h: 68 };
    communitySubmitBtn = { x: communityCard.x + 18, y: communityCard.y + cCardH - 18 - 44, w: contentW - 36, h: 44 };
  }

  const devicesGridEndY = Math.max(deviceCard.y + deviceCard.h, communityCard.y + communityCard.h);

  // ---- Devices Tab: Live Recent Commits Engineering Ledger (Yasvara + Yasvara-Devices) ----
  const devCommitsHeaderY = devicesGridEndY + (bp === 'desktop' ? 38 : 42);
  const devCommitsCardY = devCommitsHeaderY + 36;
  const devCommitCount = 5;
  const devCommitTableHeaderH = bp === 'mobile' ? 0 : 40;
  const devCommitRowH = bp === 'mobile' ? 76 : 58;
  const devCommitFooterH = bp === 'mobile' ? 48 : 44;
  const devCommitsCardPadTop = bp === 'mobile' ? 8 : 0;
  const devCommitsCardH =
    devCommitsCardPadTop + devCommitTableHeaderH + devCommitCount * devCommitRowH + devCommitFooterH;
  const devCommitRows: Rect[] = [];
  for (let i = 0; i < devCommitCount; i++) {
    devCommitRows.push({
      x: contentX + (bp === 'mobile' ? 10 : 14),
      y: devCommitsCardY + devCommitsCardPadTop + devCommitTableHeaderH + i * devCommitRowH,
      w: contentW - (bp === 'mobile' ? 20 : 28),
      h: devCommitRowH,
    });
  }
  const devCommitFooterRow: Rect = {
    x: contentX,
    y: devCommitsCardY + devCommitsCardH - devCommitFooterH,
    w: contentW,
    h: devCommitFooterH,
  };
  const devCommitsAllBtn: Rect =
    bp === 'mobile'
      ? { x: contentX + 12, y: devCommitFooterRow.y + 4, w: contentW - 24, h: 40 }
      : { x: contentX + contentW - 186, y: devCommitsHeaderY - 4, w: 186, h: 32 };
  const devicesRecentCommits: DevicesCommitsLayout = {
    headerY: devCommitsHeaderY,
    allBtn: devCommitsAllBtn,
    card: { x: contentX, y: devCommitsCardY, w: contentW, h: devCommitsCardH },
    tableHeader:
      bp === 'mobile'
        ? null
        : { x: contentX, y: devCommitsCardY, w: contentW, h: devCommitTableHeaderH },
    rows: devCommitRows,
    footerRow: devCommitFooterRow,
    endY: devCommitsCardY + devCommitsCardH,
  };

  // Lepas 120 FPS compatibility matrix now lives exclusively in Docs (/docs/lepas-120fps/)
  const lepasHeaderY = devicesRecentCommits.endY;
  const lepasHeaderRow: Rect = { x: contentX, y: devicesRecentCommits.endY, w: contentW, h: 0 };
  const lepasRows: Rect[] = [];
  const lepasTableRect: Rect = { x: contentX, y: devicesRecentCommits.endY, w: contentW, h: 0 };
  const lepasEndY = devicesRecentCommits.endY;

  // ---- Team Tab: Solo Maintainer Dynamic GitHub Card ----
  const teamHeaderY = activeTab === 'team' ? pageHeaderEndY + 14 : lepasEndY + 44;
  const teamCardY = teamHeaderY + 42;
  const teamCardH = bp === 'mobile' ? 228 : 120;
  const teamCard: Rect = { x: contentX, y: teamCardY, w: contentW, h: teamCardH };
  const avatarSize = bp === 'mobile' ? 66 : 74;
  const avatarRect: Rect =
    bp === 'mobile'
      ? { x: contentX + 20, y: teamCardY + 20, w: avatarSize, h: avatarSize }
      : { x: contentX + 24, y: teamCardY + Math.round((teamCardH - avatarSize) * 0.5), w: avatarSize, h: avatarSize };
  const teamGithubBtn: Rect =
    bp === 'mobile'
      ? { x: contentX + 20, y: teamCardY + teamCardH - 56, w: contentW - 40, h: 42 }
      : { x: contentX + contentW - 24 - 142, y: teamCardY + Math.round((teamCardH - 42) * 0.5), w: 142, h: 42 };
  const teamEndY = teamCardY + teamCardH + 26;

  // ---- Team Tab: Support Development (4-Col Desktop / 2x2 Tablet & Mobile Luxury Emblem Grid) ----
  const donateHeaderY = teamEndY + 24;
  const donateGridY = donateHeaderY + 42;
  const donateCards: Rect[] = [];
  let donateBottomY = donateGridY;
  const donateCols = bp === 'desktop' ? 4 : 2;
  const donateGap = bp === 'mobile' ? 10 : 14;
  const donateCardH = bp === 'desktop' ? 122 : 114;
  const donateCardW = Math.floor((contentW - donateGap * (donateCols - 1)) / donateCols);
  for (let i = 0; i < TEAM_DONATE_LINKS.length; i++) {
    const col = i % donateCols;
    const row = Math.floor(i / donateCols);
    const x = contentX + col * (donateCardW + donateGap);
    const y = donateGridY + row * (donateCardH + donateGap);
    const wCard = col === donateCols - 1 ? contentW - (donateCardW + donateGap) * col : donateCardW;
    donateCards.push({ x, y, w: wCard, h: donateCardH });
    donateBottomY = Math.max(donateBottomY, y + donateCardH);
  }
  const donateEndY = donateBottomY + 26;

  // ---- Team Tab: Credits & Acknowledgments (Multi-Column Luxury Animated Emblem Grids) ----
  const creditsHeaderY = donateEndY + 28;
  const creditGroups: CreditGroupLayout[] = [];
  const creditRows: Rect[] = [];
  let creditCurY = creditsHeaderY + 42;
  const creditGroupHeaderH = 30;
  const creditCardH = bp === 'mobile' ? 92 : 78;
  const creditGap = bp === 'mobile' ? 10 : 12;
  const creditGroupGap = 28;
  for (let gIdx = 0; gIdx < TEAM_CREDIT_GROUPS.length; gIdx++) {
    const group = TEAM_CREDIT_GROUPS[gIdx];
    const startIndex = creditRows.length;
    const headerY = creditCurY;
    creditCurY += creditGroupHeaderH;
    const cols = bp === 'desktop' ? Math.min(4, Math.max(2, group.items.length)) : 2;
    const cardW = Math.floor((contentW - creditGap * (cols - 1)) / cols);
    let grpBottomY = creditCurY;
    for (let i = 0; i < group.items.length; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = contentX + col * (cardW + creditGap);
      const y = creditCurY + row * (creditCardH + creditGap);
      const wCard = col === cols - 1 ? contentW - (cardW + creditGap) * col : cardW;
      creditRows.push({ x, y, w: wCard, h: creditCardH });
      grpBottomY = Math.max(grpBottomY, y + creditCardH);
    }
    creditCurY = grpBottomY;
    creditGroups.push({
      id: group.id,
      title: group.title,
      subtitle: group.subtitle,
      headerY,
      startIndex,
      count: group.items.length,
    });
    if (gIdx < TEAM_CREDIT_GROUPS.length - 1) {
      creditCurY += creditGroupGap;
    }
  }
  const creditsEndY = creditCurY + 24;

  // Repositories list intentionally excluded from Team so the page stays focused on Maintainer, Support, and Credits.
  const reposHeaderY = creditsEndY;
  const repoRows: Rect[] = [];
  const releasesEnd = creditsEndY;

  // ---- Wallpapers Tab: Unified Explore Endless Grid + Studio Editor Mode Switcher ----
  const wpSectionTop = pageHeaderEndY + (bp === 'mobile' ? 10 : 6);
  const wpModeBarH = bp === 'mobile' ? 38 : 40;
  const wpModeBarW = bp === 'mobile' ? contentW : bp === 'desktop' ? 204 : 176;
  const wpModeBar: Rect = { x: contentX, y: wpSectionTop, w: wpModeBarW, h: wpModeBarH };
  const wpModePad = 4;
  const wpModeInnerW = wpModeBarW - wpModePad * 2;
  const wpModeCount = WALLPAPER_VIEW_MODES.length;
  const wpModeTabW = Math.floor(wpModeInnerW / wpModeCount);
  const wpModeTabs: Rect[] = WALLPAPER_VIEW_MODES.map((_, idx) => ({
    x: wpModeBar.x + wpModePad + idx * wpModeTabW,
    y: wpModeBar.y + wpModePad,
    w: idx === wpModeCount - 1 ? wpModeInnerW - wpModeTabW * idx : wpModeTabW,
    h: wpModeBarH - wpModePad * 2,
  }));

  // Explore Toolbar: Compact Single/Dual Row by Default + Expandable 17-Family & Colorway Drawer
  const buildSegmentedInBar = (bar: Rect, count: number, pad = 3): Rect[] => {
    const innerW = bar.w - pad * 2;
    const tabW = Math.floor(innerW / count);
    return Array.from({ length: count }, (_, idx) => ({
      x: bar.x + pad + idx * tabW,
      y: bar.y + pad,
      w: idx === count - 1 ? innerW - tabW * idx : tabW,
      h: bar.h - pad * 2,
    }));
  };

  const filterCount = WALLPAPER_FEED_FILTERS.length;
  const explorePalCount = WALLPAPER_EXPLORE_PALETTES.length;
  let wpExploreSearchBar: Rect | null = null;
  let wpExploreSearchClear: Rect | null = null;
  let wpFilterToggleBtn: Rect;
  let wpExploreSavedBtn: Rect;
  let wpToneBar: Rect;
  let wpToneTabs: Rect[];
  let wpShuffleBtn: Rect;
  let wpFilterChips: Rect[];
  let wpPaletteBar: Rect;
  let wpPaletteDots: Rect[];
  let wpExploreStatusY: number;
  let wpGridStartY: number;

  if (bp === 'mobile') {
    const actionY = wpSectionTop + wpModeBarH + 8;
    const actionH = 38;
    const gap = 6;
    const shuffleW = 82;
    const savedW = 74;
    const toggleW = Math.max(120, contentW - shuffleW - savedW - gap * 2);
    wpFilterToggleBtn = { x: contentX, y: actionY, w: toggleW, h: actionH };
    wpExploreSavedBtn = { x: wpFilterToggleBtn.x + wpFilterToggleBtn.w + gap, y: actionY, w: savedW, h: actionH };
    wpShuffleBtn = { x: contentX + contentW - shuffleW, y: actionY, w: shuffleW, h: actionH };

    const toneY = actionY + actionH + 8;
    wpToneBar = { x: contentX, y: toneY, w: contentW, h: 36 };
    wpToneTabs = buildSegmentedInBar(wpToneBar, WALLPAPER_TONE_MODES.length, 3);

    const filterCols = 4;
    const filterGap = 6;
    const filterH = 34;
    const filterStartY = toneY + 36 + 8;
    const filterW = Math.floor((contentW - filterGap * (filterCols - 1)) / filterCols);
    wpFilterChips = WALLPAPER_FEED_FILTERS.map((_, idx) => {
      const col = idx % filterCols;
      const row = Math.floor(idx / filterCols);
      return {
        x: contentX + col * (filterW + filterGap),
        y: filterStartY + row * (filterH + filterGap),
        w: col === filterCols - 1 ? contentW - (filterW + filterGap) * col : filterW,
        h: filterH,
      };
    });
    const filterRows = Math.ceil(filterCount / filterCols);
    const filterBottom = filterStartY + filterRows * filterH + (filterRows - 1) * filterGap;

    wpPaletteBar = { x: contentX, y: filterBottom + 8, w: contentW, h: 44 };
    const dotSize = 24;
    const dotPadX = 10;
    const availDotW = wpPaletteBar.w - dotPadX * 2;
    const dotStep = explorePalCount > 1 ? (availDotW - dotSize) / (explorePalCount - 1) : 0;
    wpPaletteDots = WALLPAPER_EXPLORE_PALETTES.map((_, idx) => ({
      x: wpPaletteBar.x + dotPadX + Math.round(idx * dotStep),
      y: wpPaletteBar.y + Math.round((wpPaletteBar.h - dotSize) * 0.5),
      w: dotSize,
      h: dotSize,
    }));

    const toolbarBottomY = wpExploreFiltersOpen ? wpPaletteBar.y + wpPaletteBar.h : actionY + actionH;
    wpExploreStatusY = toolbarBottomY + 12;
    wpGridStartY = wpExploreStatusY + 22;
  } else {
    const gap = 8;
    const shuffleW = bp === 'desktop' ? 104 : 88;
    const toneW = bp === 'desktop' ? 176 : 148;
    const savedW = bp === 'desktop' ? 94 : 78;
    const toggleW = bp === 'desktop' ? 112 : 96;

    wpShuffleBtn = { x: contentX + contentW - shuffleW, y: wpSectionTop, w: shuffleW, h: wpModeBarH };
    wpToneBar = { x: wpShuffleBtn.x - gap - toneW, y: wpSectionTop, w: toneW, h: wpModeBarH };
    wpToneTabs = buildSegmentedInBar(wpToneBar, WALLPAPER_TONE_MODES.length, 3);
    wpExploreSavedBtn = { x: wpToneBar.x - gap - savedW, y: wpSectionTop, w: savedW, h: wpModeBarH };
    wpFilterToggleBtn = { x: wpExploreSavedBtn.x - gap - toggleW, y: wpSectionTop, w: toggleW, h: wpModeBarH };

    const midLeft = wpModeBar.x + wpModeBar.w + 10;
    const midRight = wpFilterToggleBtn.x - gap;
    const midSpan = Math.max(0, midRight - midLeft);
    const searchW = Math.min(bp === 'desktop' ? 280 : 210, midSpan);
    if (searchW >= 120) {
      wpExploreSearchBar = {
        x: midRight - searchW,
        y: wpSectionTop,
        w: searchW,
        h: wpModeBarH,
      };
      wpExploreSearchClear = {
        x: wpExploreSearchBar.x + wpExploreSearchBar.w - 30,
        y: wpExploreSearchBar.y + Math.round((wpModeBarH - 24) * 0.5),
        w: 24,
        h: 24,
      };
    }

    const filterCols = bp === 'desktop' ? 9 : 6;
    const filterGap = bp === 'desktop' ? 6 : 5;
    const filterRowGap = bp === 'desktop' ? 7 : 5;
    const filterH = bp === 'desktop' ? 34 : 31;
    const filterStartY = wpSectionTop + wpModeBarH + 12;
    const filterW = Math.floor((contentW - filterGap * (filterCols - 1)) / filterCols);
    wpFilterChips = WALLPAPER_FEED_FILTERS.map((_, idx) => {
      const col = idx % filterCols;
      const row = Math.floor(idx / filterCols);
      return {
        x: contentX + col * (filterW + filterGap),
        y: filterStartY + row * (filterH + filterRowGap),
        w: col === filterCols - 1 ? contentW - (filterW + filterGap) * col : filterW,
        h: filterH,
      };
    });
    const filterRows = Math.ceil(filterCount / filterCols);
    const filterBottom = filterStartY + filterRows * filterH + (filterRows - 1) * filterRowGap;

    wpPaletteBar = { x: contentX, y: filterBottom + 10, w: contentW, h: 44 };
    const dotSize = 28;
    const dotGap = bp === 'desktop' ? 8 : 4;
    const dotStartX = wpPaletteBar.x + (bp === 'desktop' ? 98 : 88);
    wpPaletteDots = WALLPAPER_EXPLORE_PALETTES.map((_, idx) => ({
      x: dotStartX + idx * (dotSize + dotGap),
      y: wpPaletteBar.y + Math.round((wpPaletteBar.h - dotSize) * 0.5),
      w: dotSize,
      h: dotSize,
    }));

    const toolbarBottomY = wpExploreFiltersOpen ? wpPaletteBar.y + wpPaletteBar.h : wpSectionTop + wpModeBarH;
    wpExploreStatusY = toolbarBottomY + 14;
    wpGridStartY = wpExploreStatusY + 24;
  }

  const wpExploreCols = bp === 'desktop' ? 4 : bp === 'tablet' ? 3 : 2;
  const wpExploreGap = bp === 'mobile' ? 12 : 18;
  const wpExploreCardW = Math.floor((contentW - wpExploreGap * (wpExploreCols - 1)) / wpExploreCols);
  const wpExploreCardH = Math.round(wpExploreCardW * (bp === 'mobile' ? 1.56 : 1.5));
  const safeFeedCount = Math.max(0, wpFeedCount);
  const wpExploreCards: Rect[] = [];
  const wpCardFavBtns: Rect[] = [];
  const favSize = bp === 'mobile' ? 28 : 30;
  const favInset = bp === 'mobile' ? 8 : 10;
  let wpExploreGridBottom = wpGridStartY + (safeFeedCount === 0 ? 180 : 0);
  for (let i = 0; i < safeFeedCount; i++) {
    const col = i % wpExploreCols;
    const row = Math.floor(i / wpExploreCols);
    const x = contentX + col * (wpExploreCardW + wpExploreGap);
    const y = wpGridStartY + row * (wpExploreCardH + wpExploreGap);
    const wCard =
      col === wpExploreCols - 1 ? contentW - (wpExploreCardW + wpExploreGap) * col : wpExploreCardW;
    wpExploreCards.push({ x, y, w: wCard, h: wpExploreCardH });
    wpCardFavBtns.push({
      x: x + wCard - favInset - favSize,
      y: y + favInset,
      w: favSize,
      h: favSize,
    });
    wpExploreGridBottom = Math.max(wpExploreGridBottom, y + wpExploreCardH);
  }
  const wpAutoScrollHintY = wpExploreGridBottom + 24;
  const wpExploreSectionEnd = wpAutoScrollHintY + 34;
  const wallpaperExplore: WallpaperExploreLayout = {
    sectionTop: wpSectionTop,
    sectionEnd: wpExploreSectionEnd,
    filtersOpen: wpExploreFiltersOpen,
    modeBar: wpModeBar,
    modeTabs: wpModeTabs,
    searchBar: wpExploreSearchBar,
    searchClearBtn: wpExploreSearchClear,
    filterToggleBtn: wpFilterToggleBtn,
    savedToggleBtn: wpExploreSavedBtn,
    toneBar: wpToneBar,
    toneTabs: wpToneTabs,
    shuffleBtn: wpShuffleBtn,
    filterChips: wpFilterChips,
    paletteBar: wpPaletteBar,
    paletteDots: wpPaletteDots,
    statusRowY: wpExploreStatusY,
    columns: wpExploreCols,
    cards: wpExploreCards,
    cardFavBtns: wpCardFavBtns,
    autoScrollHintY: wpAutoScrollHintY,
  };

  // ---- Wallpapers Studio Editor (Sits cleanly below the unified Mode Switcher) ----
  const wpTop = wpSectionTop + wpModeBarH + (bp === 'mobile' ? 14 : 12);
  const wpDockPad = bp === 'mobile' ? 14 : 15;
  let wpPreviewStage: Rect;
  let wpMetaRowY: number;
  let wpMotionTabs: Rect[];
  let wpOverlayToggleTabs: Rect[];
  let wpDockX: number;
  let wpDockY: number;
  let wpDockW: number;

  const buildHorizontalGroup = (startX: number, y: number, totalW: number, hBtn: number, count: number, seam = 2): Rect[] => {
    const itemW = Math.floor((totalW - seam * (count - 1)) / count);
    return Array.from({ length: count }, (_, idx) => ({
      x: startX + idx * (itemW + seam),
      y,
      w: idx === count - 1 ? totalW - (itemW + seam) * idx : itemW,
      h: hBtn,
    }));
  };

  if (bp === 'desktop') {
    const colGap = 24;
    const leftW = Math.round((contentW - colGap) * 0.525);
    wpDockW = contentW - colGap - leftW;
    wpDockX = contentX + leftW + colGap;
    wpDockY = wpTop;
    wpPreviewStage = { x: contentX, y: wpTop, w: leftW, h: 542 };
    wpMetaRowY = wpPreviewStage.y + wpPreviewStage.h + 10;
    const ovTotalW = 164;
    const motTotalW = 114;
    wpOverlayToggleTabs = buildHorizontalGroup(wpPreviewStage.x + wpPreviewStage.w - ovTotalW, wpMetaRowY, ovTotalW, 34, WALLPAPER_OVERLAY_MODES.length);
    wpMotionTabs = buildHorizontalGroup(wpOverlayToggleTabs[0].x - 10 - motTotalW, wpMetaRowY, motTotalW, 34, WALLPAPER_MOTION_MODES.length);
  } else if (bp === 'tablet') {
    wpPreviewStage = { x: contentX, y: wpTop, w: contentW, h: 436 };
    wpMetaRowY = wpPreviewStage.y + wpPreviewStage.h + 10;
    const ovTotalW = 170;
    const motTotalW = 118;
    wpOverlayToggleTabs = buildHorizontalGroup(contentX + contentW - ovTotalW, wpMetaRowY, ovTotalW, 34, WALLPAPER_OVERLAY_MODES.length);
    wpMotionTabs = buildHorizontalGroup(wpOverlayToggleTabs[0].x - 10 - motTotalW, wpMetaRowY, motTotalW, 34, WALLPAPER_MOTION_MODES.length);
    wpDockX = contentX;
    wpDockY = wpMetaRowY + 46;
    wpDockW = contentW;
  } else {
    wpPreviewStage = { x: contentX, y: wpTop, w: contentW, h: 356 };
    wpMetaRowY = wpPreviewStage.y + wpPreviewStage.h + 10;
    const controlsY = wpMetaRowY + 22;
    const motTotalW = Math.min(134, Math.floor((contentW - 10) * 0.44));
    const ovTotalW = contentW - motTotalW - 10;
    wpMotionTabs = buildHorizontalGroup(contentX, controlsY, motTotalW, 34, WALLPAPER_MOTION_MODES.length);
    wpOverlayToggleTabs = buildHorizontalGroup(contentX + contentW - ovTotalW, controlsY, ovTotalW, 34, WALLPAPER_OVERLAY_MODES.length);
    wpDockX = contentX;
    wpDockY = controlsY + 46;
    wpDockW = contentW;
  }

  const wpInnerX = wpDockX + wpDockPad;
  const wpInnerW = wpDockW - wpDockPad * 2;
  let wpCy = wpDockY + wpDockPad;

  // 1. 15-Family Engine Selector Grid (3 exact rows × 5 cols desktop/tablet, 4 cols mobile)
  const wpEngCols = bp === 'mobile' ? 4 : 5;
  const wpEngRows = Math.ceil(WALLPAPER_ENGINES.length / wpEngCols);
  const wpEngH = bp === 'mobile' ? 32 : 25;
  const wpEngGapX = 4;
  const wpEngGapY = 3;
  const wpEngW = Math.floor((wpInnerW - wpEngGapX * (wpEngCols - 1)) / wpEngCols);
  const wpEngineTabs: Rect[] = WALLPAPER_ENGINES.map((_, idx) => {
    const col = idx % wpEngCols;
    const row = Math.floor(idx / wpEngCols);
    return {
      x: wpInnerX + col * (wpEngW + wpEngGapX),
      y: wpCy + row * (wpEngH + wpEngGapY),
      w: col === wpEngCols - 1 ? wpInnerW - (wpEngW + wpEngGapX) * col : wpEngW,
      h: wpEngH,
    };
  });
  wpCy += wpEngRows * wpEngH + (wpEngRows - 1) * wpEngGapY + 10;

  // 2. Seed Header + Recent Roll History Dots (6 slots)
  const wpSeedHeaderY = wpCy;
  const histDotSize = 18;
  const histGap = 6;
  const histCount = 6;
  const histTotalW = histCount * histDotSize + (histCount - 1) * histGap;
  const histStartX = wpInnerX + wpInnerW - histTotalW;
  const wpHistoryDots: Rect[] = [];
  for (let i = 0; i < histCount; i++) {
    wpHistoryDots.push({
      x: histStartX + i * (histDotSize + histGap),
      y: wpSeedHeaderY,
      w: histDotSize,
      h: histDotSize,
    });
  }
  wpCy += 18;

  // Seed Input + Copy + Randomize Row
  const wpSeedH = bp === 'mobile' ? 40 : 36;
  const wpCopyW = wpSeedH;
  const wpRandW = bp === 'mobile' ? 94 : 112;
  const wpSeedGap = 6;
  const wpSeedBoxW = Math.max(116, wpInnerW - wpCopyW - wpRandW - wpSeedGap * 2);
  const wpSeedBox: Rect = { x: wpInnerX, y: wpCy, w: wpSeedBoxW, h: wpSeedH };
  const wpSeedCopyBtn: Rect = { x: wpSeedBox.x + wpSeedBox.w + wpSeedGap, y: wpCy, w: wpCopyW, h: wpSeedH };
  const wpRandomizeBtn: Rect = {
    x: wpSeedCopyBtn.x + wpSeedCopyBtn.w + wpSeedGap,
    y: wpCy,
    w: wpInnerW - wpSeedBoxW - wpCopyW - wpSeedGap * 2,
    h: wpSeedH,
  };
  wpCy += wpSeedH + 10;

  // 3. 3-Way Inspector Sub-Tab Bar (Themes | Tune | Export)
  const wpInspBarH = 36;
  const wpInspectorTabBar: Rect = { x: wpInnerX, y: wpCy, w: wpInnerW, h: wpInspBarH };
  const wpInspectorTabs = buildSegmentedInBar(wpInspectorTabBar, WALLPAPER_INSPECTOR_TABS.length, 4);
  wpCy += wpInspBarH + 10;

  // 4. Fixed-Height Inspector Body Region (prevents dock jump when switching tabs!)
  const wpBodyTopY = wpCy;
  const wpBodyHeight = bp === 'mobile' ? 416 : 352;

  // --- TAB A: THEMES (Paginated 10-Style Grid + Tone Override + 12 Colorways) ---
  const wpThemeHeaderY = wpBodyTopY;
  const activeEngineThemes = getThemesForEngine(wpEngine);
  const wpThemePageCount = Math.max(1, Math.ceil(activeEngineThemes.length / WALLPAPER_THEMES_PER_PAGE));
  const clampedThemePage = Math.max(0, Math.min(wpThemePageCount - 1, wpThemePage));
  const pageStartIdx = clampedThemePage * WALLPAPER_THEMES_PER_PAGE;
  const visibleThemeCount = Math.max(
    1,
    Math.min(WALLPAPER_THEMES_PER_PAGE, activeEngineThemes.length - pageStartIdx),
  );
  const pageBtnSize = 24;
  const wpThemeNextBtn: Rect = {
    x: wpInnerX + wpInnerW - pageBtnSize,
    y: wpThemeHeaderY - 3,
    w: pageBtnSize,
    h: pageBtnSize,
  };
  const wpThemePrevBtn: Rect = {
    x: wpThemeNextBtn.x - 36 - pageBtnSize,
    y: wpThemeHeaderY - 3,
    w: pageBtnSize,
    h: pageBtnSize,
  };

  const wpThemeGridY = wpBodyTopY + 24;
  const wpThemeCols = 2;
  const wpThemeGap = 7;
  const wpThemeCardH = bp === 'mobile' ? 58 : 55;
  const wpThemeCardW = Math.floor((wpInnerW - wpThemeGap) / wpThemeCols);
  const wpThemeCards: Rect[] = Array.from({ length: visibleThemeCount }, (_, idx) => {
    const col = idx % wpThemeCols;
    const row = Math.floor(idx / wpThemeCols);
    return {
      x: wpInnerX + col * (wpThemeCardW + wpThemeGap),
      y: wpThemeGridY + row * (wpThemeCardH + wpThemeGap),
      w: col === wpThemeCols - 1 ? wpInnerW - (wpThemeCardW + wpThemeGap) * col : wpThemeCardW,
      h: wpThemeCardH,
    };
  });

  // Colorway Swatches + Tone Switcher pinned neatly to lower portion of Themes tab
  const wpPalCols = bp === 'mobile' ? 4 : 6;
  const wpPalRows = Math.ceil(WALLPAPER_PALETTES.length / wpPalCols);
  const wpPalChipH = 31;
  const wpPalGap = 5;
  const wpPalHeaderH = 28;
  const wpPalBlockH = wpPalHeaderH + wpPalRows * wpPalChipH + (wpPalRows - 1) * wpPalGap;
  const wpPaletteHeaderY = wpBodyTopY + wpBodyHeight - wpPalBlockH;
  const studioToneW = bp === 'mobile' ? 148 : 162;
  const wpStudioToneTabs = buildHorizontalGroup(
    wpInnerX + wpInnerW - studioToneW,
    wpPaletteHeaderY - 2,
    studioToneW,
    24,
    WALLPAPER_TONE_MODES.length,
    2,
  );
  const wpPalGridY = wpPaletteHeaderY + wpPalHeaderH;
  const wpPalChipW = Math.floor((wpInnerW - wpPalGap * (wpPalCols - 1)) / wpPalCols);
  const wpPaletteChips: Rect[] = WALLPAPER_PALETTES.map((_, idx) => {
    const col = idx % wpPalCols;
    const row = Math.floor(idx / wpPalCols);
    return {
      x: wpInnerX + col * (wpPalChipW + wpPalGap),
      y: wpPalGridY + row * (wpPalChipH + wpPalGap),
      w: col === wpPalCols - 1 ? wpInnerW - (wpPalChipW + wpPalGap) * col : wpPalChipW,
      h: wpPalChipH,
    };
  });

  // --- TAB B: TUNE (6 Precision Sliders + Seamless Live Loop Controls) ---
  const wpTuneHeaderY = wpBodyTopY;
  const wpTuneResetBtn: Rect = {
    x: wpInnerX + wpInnerW - 88,
    y: wpBodyTopY - 3,
    w: 88,
    h: 24,
  };
  const wpSliders: WallpaperSliderLayout[] = [];
  let wpSliderCy = wpBodyTopY + 24;
  const wpSliderBlockH = bp === 'mobile' ? 44 : 38;
  const wpSliderGap = bp === 'mobile' ? 6 : 4;
  for (let i = 0; i < WALLPAPER_SLIDERS.length; i++) {
    const spec = WALLPAPER_SLIDERS[i];
    const labelY = wpSliderCy;
    const trackY = wpSliderCy + 22;
    wpSliders.push({
      id: spec.id,
      labelY,
      track: { x: wpInnerX, y: trackY, w: wpInnerW, h: 6 },
      hit: { x: wpInnerX, y: trackY - 12, w: wpInnerW, h: 28 },
    });
    wpSliderCy += wpSliderBlockH + (i < WALLPAPER_SLIDERS.length - 1 ? wpSliderGap : 0);
  }
  const wpMotionHeaderY = wpBodyTopY + wpBodyHeight - 56;
  const wpLoopRowY = wpMotionHeaderY + 20;
  const wpLoopSplitGap = 10;
  const wpTuneMotW = Math.floor((wpInnerW - wpLoopSplitGap) * 0.46);
  const wpLoopDurW = wpInnerW - wpTuneMotW - wpLoopSplitGap;
  const wpTuneMotionTabs = buildHorizontalGroup(wpInnerX, wpLoopRowY, wpTuneMotW, 34, WALLPAPER_MOTION_MODES.length);
  const wpLoopDurationTabs = buildHorizontalGroup(
    wpInnerX + wpTuneMotW + wpLoopSplitGap,
    wpLoopRowY,
    wpLoopDurW,
    34,
    WALLPAPER_LOOP_DURATIONS.length,
  );

  // --- TAB C: EXPORT (6 Device Size Cards + Custom W×H + Swap + Overlay + Live Loop Video Export) ---
  const wpSizeHeaderY = wpBodyTopY;
  let wpExpCy = wpBodyTopY + 22;
  const wpSizeCols = 2;
  const wpSizeRows = Math.ceil(WALLPAPER_SIZE_PRESETS.length / wpSizeCols);
  const wpSizeGap = 7;
  const wpSizeCardH = bp === 'mobile' ? 52 : 47;
  const wpSizeCardW = Math.floor((wpInnerW - wpSizeGap) / wpSizeCols);
  const wpSizePresets: Rect[] = WALLPAPER_SIZE_PRESETS.map((_, idx) => {
    const col = idx % wpSizeCols;
    const row = Math.floor(idx / wpSizeCols);
    return {
      x: wpInnerX + col * (wpSizeCardW + wpSizeGap),
      y: wpExpCy + row * (wpSizeCardH + wpSizeGap),
      w: col === wpSizeCols - 1 ? wpInnerW - (wpSizeCardW + wpSizeGap) * col : wpSizeCardW,
      h: wpSizeCardH,
    };
  });
  wpExpCy += wpSizeRows * wpSizeCardH + (wpSizeRows - 1) * wpSizeGap + 12;

  const wpDimH = 38;
  const wpSwapW = 44;
  const wpSepW = 20;
  const wpDimGap = 6;
  const wpDimInputW = Math.floor((wpInnerW - wpSwapW - wpSepW - wpDimGap * 2) / 2);
  const wpWidthInput: Rect = { x: wpInnerX, y: wpExpCy, w: wpDimInputW, h: wpDimH };
  const wpHeightInput: Rect = { x: wpInnerX + wpDimInputW + wpSepW, y: wpExpCy, w: wpDimInputW, h: wpDimH };
  const wpSwapBtn: Rect = {
    x: wpInnerX + wpInnerW - wpSwapW,
    y: wpExpCy,
    w: wpSwapW,
    h: wpDimH,
  };
  wpExpCy += wpDimH + 14;

  const wpExportOverlayHeaderY = wpExpCy;
  const wpExportOverlayTabs = buildHorizontalGroup(wpInnerX, wpExpCy + 20, wpInnerW, 34, WALLPAPER_OVERLAY_MODES.length);
  const wpExportLoopBtn: Rect = {
    x: wpInnerX,
    y: wpBodyTopY + wpBodyHeight - 44,
    w: wpInnerW,
    h: 44,
  };

  // 5. Persistent Bottom Action Row: Download PNG/Loop (Primary) + Apply to Site + Reset
  wpCy = wpBodyTopY + wpBodyHeight + 12;
  let wpDownloadBtn: Rect;
  let wpApplyBtn: Rect;
  let wpResetBtn: Rect;
  if (bp === 'mobile') {
    const dlBtnH = 46;
    wpDownloadBtn = { x: wpInnerX, y: wpCy, w: wpInnerW, h: dlBtnH };
    wpCy += dlBtnH + 8;
    const secH = 44;
    const resetW = 84;
    wpApplyBtn = { x: wpInnerX, y: wpCy, w: wpInnerW - resetW - 3, h: secH };
    wpResetBtn = { x: wpApplyBtn.x + wpApplyBtn.w + 3, y: wpCy, w: resetW, h: secH };
    wpCy += secH;
  } else {
    const actH = 44;
    const actSeam = 3;
    const resetW = 74;
    const applyW = 142;
    const dlW = wpInnerW - applyW - resetW - actSeam * 2;
    wpDownloadBtn = { x: wpInnerX, y: wpCy, w: dlW, h: actH };
    wpApplyBtn = { x: wpDownloadBtn.x + dlW + actSeam, y: wpCy, w: applyW, h: actH };
    wpResetBtn = { x: wpApplyBtn.x + applyW + actSeam, y: wpCy, w: resetW, h: actH };
    wpCy += actH;
  }

  const wpDockH = wpCy - wpDockY + wpDockPad;
  const wpDock: Rect = { x: wpDockX, y: wpDockY, w: wpDockW, h: wpDockH };

  // Align desktop preview stage bottom cleanly with dock bottom
  if (bp === 'desktop') {
    const targetStageH = Math.max(524, wpDockH - 46);
    wpPreviewStage = { x: wpPreviewStage.x, y: wpPreviewStage.y, w: wpPreviewStage.w, h: targetStageH };
    wpMetaRowY = wpPreviewStage.y + wpPreviewStage.h + 10;
    const ovTotalW = 164;
    const motTotalW = 114;
    wpOverlayToggleTabs = buildHorizontalGroup(wpPreviewStage.x + wpPreviewStage.w - ovTotalW, wpMetaRowY, ovTotalW, 34, WALLPAPER_OVERLAY_MODES.length);
    wpMotionTabs = buildHorizontalGroup(wpOverlayToggleTabs[0].x - 10 - motTotalW, wpMetaRowY, motTotalW, 34, WALLPAPER_MOTION_MODES.length);
  }

  const wpSectionEnd = Math.max(wpDock.y + wpDock.h, wpMetaRowY + 40) + 24;
  const wallpaperStudio: WallpaperStudioLayout = {
    sectionTop: wpTop,
    sectionEnd: wpSectionEnd,
    previewStage: wpPreviewStage,
    metaRowY: wpMetaRowY,
    motionTabs: wpMotionTabs,
    overlayToggleTabs: wpOverlayToggleTabs,
    dock: wpDock,
    engineTabs: wpEngineTabs,
    seedHeaderY: wpSeedHeaderY,
    historyDots: wpHistoryDots,
    seedBox: wpSeedBox,
    seedCopyBtn: wpSeedCopyBtn,
    randomizeBtn: wpRandomizeBtn,
    inspectorTabBar: wpInspectorTabBar,
    inspectorTabs: wpInspectorTabs,
    bodyTopY: wpBodyTopY,
    bodyHeight: wpBodyHeight,
    themeHeaderY: wpThemeHeaderY,
    themePrevBtn: wpThemePrevBtn,
    themeNextBtn: wpThemeNextBtn,
    themePageCount: wpThemePageCount,
    themeCards: wpThemeCards,
    paletteHeaderY: wpPaletteHeaderY,
    studioToneTabs: wpStudioToneTabs,
    paletteChips: wpPaletteChips,
    tuneHeaderY: wpTuneHeaderY,
    tuneResetBtn: wpTuneResetBtn,
    sliders: wpSliders,
    motionHeaderY: wpMotionHeaderY,
    tuneMotionTabs: wpTuneMotionTabs,
    loopDurationTabs: wpLoopDurationTabs,
    sizeHeaderY: wpSizeHeaderY,
    sizePresets: wpSizePresets,
    widthInput: wpWidthInput,
    heightInput: wpHeightInput,
    swapBtn: wpSwapBtn,
    exportOverlayHeaderY: wpExportOverlayHeaderY,
    exportOverlayTabs: wpExportOverlayTabs,
    exportLoopBtn: wpExportLoopBtn,
    downloadBtn: wpDownloadBtn,
    applyBtn: wpApplyBtn,
    resetBtn: wpResetBtn,
  };

  // ---- Active-Tab Footer Anchor (Home & Docs = Single Viewport Canvas; Other Tabs = Below-Content Footer) ----
  const isHomeFullPage = activeTab === 'home' || activeTab === 'docs';
  const footerH = isHomeFullPage ? (bp === 'mobile' ? 0 : 54) : bp === 'mobile' ? 148 + mobileBottomPad : 96;
  let contentBottomY: number;
  switch (activeTab) {
    case 'home':
    case 'docs':
      contentBottomY = h - footerH;
      break;
    case 'features':
      contentBottomY = searchFiltering ? resultsEndY + 40 : securityEnd + 36;
      break;
    case 'devices':
      contentBottomY = lepasEndY + 40;
      break;
    case 'wallpapers':
      contentBottomY = (wpViewMode === 'explore' ? wpExploreSectionEnd : wpSectionEnd) + 16;
      break;
    case 'team':
      contentBottomY = creditsEndY + 32;
      break;
  }
  const footerStart = isHomeFullPage ? h - footerH : Math.max(h - footerH - 24, contentBottomY);
  const footerDividerY = footerStart;
  const footerContentY = isHomeFullPage ? footerStart + 18 : footerStart + 26;

  const telemetryW = bp === 'mobile' ? contentW : 260;
  const telemetryPill: Rect = isHomeFullPage
    ? { x: contentX + contentW - telemetryW, y: footerStart + 12, w: telemetryW, h: 30 }
    : bp === 'mobile'
      ? { x: contentX, y: footerContentY + 80, w: telemetryW, h: 30 }
      : { x: contentX + contentW - telemetryW, y: footerContentY + 2, w: telemetryW, h: 30 };

  const githubBtn: Rect = isHomeFullPage
    ? { x: contentX + contentW - 188, y: footerStart + 12, w: 188, h: 30 }
    : bp === 'mobile'
      ? { x: contentX, y: footerContentY + 40, w: 186, h: 32 }
      : { x: contentX, y: footerContentY + 28, w: 186, h: 28 };

  const creditsBtn: Rect = isHomeFullPage
    ? { x: githubBtn.x - 84, y: footerStart + 12, w: 68, h: 30 }
    : bp === 'mobile'
      ? { x: githubBtn.x + githubBtn.w + 16, y: footerContentY + 40, w: 80, h: 32 }
      : { x: githubBtn.x + githubBtn.w + 16, y: footerContentY + 28, w: 80, h: 28 };

  const totalHeight = isHomeFullPage ? h : Math.max(h, footerStart + footerH + 24);

  // ---- Expanded Bento Shared-Element Sheet ----
  const modalW = Math.min(680, w - (bp === 'mobile' ? 24 : 64));
  const modalH = Math.min(460, h - (bp === 'mobile' ? 64 : 96));
  const modalX = Math.round((w - modalW) * 0.5);
  const modalY = Math.round((h - modalH) * 0.5);
  const modal: ModalLayout = {
    sheet: { x: modalX, y: modalY, w: modalW, h: modalH },
    shaderRect: {
      x: modalX + 24,
      y: modalY + 72,
      w: modalW - 48,
      h: bp === 'mobile' ? 156 : 196,
    },
    closeBtn: { x: modalX + modalW - 54, y: modalY + 18, w: 36, h: 36 },
  };

  // ---- Device Build Download Modal (Flashable ZIP + Partition Images Picker) ----
  const dlPad = bp === 'mobile' ? 16 : 24;
  const dlW = bp === 'mobile' ? w - 24 : Math.min(720, w - 56);
  const dlH = bp === 'mobile' ? Math.min(620, h - 44) : Math.min(552, h - 56);
  const dlX = Math.round((w - dlW) * 0.5);
  const dlY = Math.round((h - dlH) * 0.5);
  const dlInnerW = dlW - dlPad * 2;
  const dlTabY = dlY + (bp === 'mobile' ? 72 : 76);
  const dlTabH = bp === 'mobile' ? 40 : 42;
  const dlTabSeam = 3;
  const dlTabHalfW = Math.floor((dlInnerW - dlTabSeam) / 2);

  const zipCardY = dlTabY + dlTabH + 16;
  const zipCardH = bp === 'mobile' ? 216 : 192;
  const zipBtnY = zipCardY + zipCardH - 18 - 44;
  const zipBtnGap = 3;
  const zipPrimaryW = bp === 'mobile' ? Math.round((dlInnerW - 32 - zipBtnGap) * 0.58) : Math.round((dlInnerW - 40 - zipBtnGap) * 0.60);
  const zipDownloadBtn: Rect = {
    x: dlX + dlPad + (bp === 'mobile' ? 16 : 20),
    y: zipBtnY,
    w: zipPrimaryW,
    h: 44,
  };
  const zipCopyShaBtn: Rect = {
    x: zipDownloadBtn.x + zipDownloadBtn.w + zipBtnGap,
    y: zipBtnY,
    w: dlInnerW - (bp === 'mobile' ? 32 : 40) - zipPrimaryW - zipBtnGap,
    h: 44,
  };

  const sideloadCard: Rect = {
    x: dlX + dlPad,
    y: zipCardY + zipCardH + 14,
    w: dlInnerW,
    h: 68,
  };
  const zipCopySideloadBtn: Rect = {
    x: sideloadCard.x + sideloadCard.w - (bp === 'mobile' ? 78 : 90) - 14,
    y: sideloadCard.y + Math.round((sideloadCard.h - 34) * 0.5),
    w: bp === 'mobile' ? 78 : 90,
    h: 34,
  };
  const switchToImagesBtn: Rect = {
    x: dlX + dlPad,
    y: dlY + dlH - (bp === 'mobile' ? 18 : 22) - 44,
    w: dlInnerW,
    h: 44,
  };

  // Partition Images tab layout: 4 preset chips + 2x4 grid of 8 partition images + bottom action dock
  const presetY = dlTabY + dlTabH + 14;
  const presetH = bp === 'mobile' ? 30 : 32;
  const presetGap = 8;
  const presetW = Math.floor((dlInnerW - presetGap * (IMAGE_PRESET_SPECS.length - 1)) / IMAGE_PRESET_SPECS.length);
  const presetChips: DeviceDownloadPresetChipLayout[] = IMAGE_PRESET_SPECS.map((spec, idx) => ({
    id: spec.id,
    label: spec.label,
    rect: {
      x: dlX + dlPad + idx * (presetW + presetGap),
      y: presetY,
      w: idx === IMAGE_PRESET_SPECS.length - 1 ? dlInnerW - (presetW + presetGap) * idx : presetW,
      h: presetH,
    },
  }));

  const gridY = presetY + presetH + 12;
  const gridColGap = bp === 'mobile' ? 8 : 10;
  const gridRowGap = bp === 'mobile' ? 8 : 10;
  const gridCellW = Math.floor((dlInnerW - gridColGap) / 2);
  const gridCellH = bp === 'mobile' ? 66 : 62;
  const imageCards: Rect[] = [];
  for (let i = 0; i < 8; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    imageCards.push({
      x: dlX + dlPad + col * (gridCellW + gridColGap),
      y: gridY + row * (gridCellH + gridRowGap),
      w: col === 1 ? dlInnerW - gridCellW - gridColGap : gridCellW,
      h: gridCellH,
    });
  }

  const imagesDividerY = gridY + 4 * gridCellH + 3 * gridRowGap + (bp === 'mobile' ? 12 : 14);
  const imagesBtnH = 44;
  const imagesBtnY = dlY + dlH - (bp === 'mobile' ? 18 : 20) - imagesBtnH;
  const imagesCopyCmdBtn: Rect = bp === 'mobile'
    ? { x: dlX + dlPad, y: imagesBtnY, w: Math.floor((dlInnerW - 3) * 0.44), h: imagesBtnH }
    : { x: dlX + dlPad + dlInnerW - 150 - 188 - 3, y: imagesBtnY, w: 150, h: imagesBtnH };
  const imagesDownloadBtn: Rect = bp === 'mobile'
    ? {
        x: imagesCopyCmdBtn.x + imagesCopyCmdBtn.w + 3,
        y: imagesBtnY,
        w: dlInnerW - imagesCopyCmdBtn.w - 3,
        h: imagesBtnH,
      }
    : { x: dlX + dlPad + dlInnerW - 188, y: imagesBtnY, w: 188, h: imagesBtnH };

  const deviceDownloadModal: DeviceDownloadModalLayout = {
    sheet: { x: dlX, y: dlY, w: dlW, h: dlH },
    closeBtn: { x: dlX + dlW - 52, y: dlY + 18, w: 36, h: 36 },
    zipTab: { x: dlX + dlPad, y: dlTabY, w: dlTabHalfW, h: dlTabH },
    imagesTab: { x: dlX + dlPad + dlTabHalfW + dlTabSeam, y: dlTabY, w: dlInnerW - dlTabHalfW - dlTabSeam, h: dlTabH },
    zipCard: { x: dlX + dlPad, y: zipCardY, w: dlInnerW, h: zipCardH },
    zipDownloadBtn,
    zipCopyShaBtn,
    sideloadCard,
    zipCopySideloadBtn,
    switchToImagesBtn,
    presetChips,
    imageCards,
    imagesDividerY,
    imagesCopyCmdBtn,
    imagesDownloadBtn,
  };

  const navScrollTargets = NAV_ITEMS.map(() => 0);

  return {
    activeTab,
    width: w,
    height: h,
    breakpoint: bp,
    contentX,
    contentW,
    nav: {
      pill,
      brand,
      items: navItems,
      seedDots,
      glassToggle,
      glassMenu,
      glassOptions,
      modeToggle,
      compact,
    },
    pageHeader,
    bounds: {
      heroStart,
      heroEnd,
      archStart,
      archEnd,
      privacyStart,
      privacyEnd,
      bentoStart,
      bentoEnd,
      securityStart,
      securityEnd,
      releasesStart,
      releasesEnd,
      footerStart,
      totalHeight,
    },
    hero: {
      leftCol: heroLeft,
      phoneStage,
      primaryCta,
      secondaryCta,
      sandboxBtn,
      sandboxPentasBtn,
      aospWidgets,
      recentCommits: homeRecentCommits,
    },
    featureSearch,
    archStage,
    privacyStage,
    bento: {
      headerY: bentoHeaderY,
      cards: bentoCards,
    },
    lepasGames: {
      headerY: lepasHeaderY,
      endY: lepasEndY,
      tableRect: lepasTableRect,
      headerRow: lepasHeaderRow,
      rows: lepasRows,
    },
    security: {
      headerY: securityHeaderY,
      tableRect,
      rows: secRows,
    },
    releases: {
      headerY: releasesHeaderY,
      releaseCard,
      downloadBtn,
      copyShaBtn,
      devicesHeaderY,
      deviceCard,
      deviceMockupRect,
      deviceDownloadBtn,
      deviceTreeBtn,
      communityCard,
      communityMockupRect,
      communitySubmitBtn,
      recentCommits: devicesRecentCommits,
      reposHeaderY,
      repoRows,
    },
    wallpaperExplore,
    wallpaperStudio,
    team: {
      headerY: teamHeaderY,
      card: teamCard,
      avatarRect,
      githubBtn: teamGithubBtn,
      endY: teamEndY,
      donateHeaderY,
      donateCards,
      donateEndY,
      creditsHeaderY,
      creditGroups,
      creditRows,
      creditsEndY,
    },
    footer: {
      y: footerContentY,
      dividerY: footerDividerY,
      creditsBtn,
      githubBtn,
      telemetryPill,
    },
    modal,
    deviceDownloadModal,
    mobileToolbar,
    navScrollTargets,
  };
}

export function buildHitTargets(
  layout: PageLayout,
  _repos: readonly { readonly url: string }[],
  modalOpen: boolean,
  glassMenuOpen = false,
  deviceDownloadOpen = false,
  deviceDownloadTab: DeviceDownloadTab = 'zip',
  wpInspectorTab: WallpaperInspectorTab = 'themes',
  wpViewMode: WallpaperViewMode = 'explore',
): HitTarget[] {
  const targets: HitTarget[] = [];

  if (deviceDownloadOpen) {
    const dm = layout.deviceDownloadModal;
    targets.push({
      id: 'device-modal-close',
      kind: 'device-modal-close',
      rect: dm.closeBtn,
      fixed: true,
      cursor: 'pointer',
    });
    targets.push({
      id: 'device-modal-tab-zip',
      kind: 'device-modal-tab',
      rect: dm.zipTab,
      fixed: true,
      index: 0,
      cursor: 'pointer',
    });
    targets.push({
      id: 'device-modal-tab-images',
      kind: 'device-modal-tab',
      rect: dm.imagesTab,
      fixed: true,
      index: 1,
      cursor: 'pointer',
    });
    if (deviceDownloadTab === 'zip') {
      targets.push({
        id: 'device-zip-download',
        kind: 'device-zip-download',
        rect: dm.zipDownloadBtn,
        fixed: true,
        cursor: 'pointer',
      });
      targets.push({
        id: 'device-zip-copy-sha',
        kind: 'device-zip-copy-sha',
        rect: dm.zipCopyShaBtn,
        fixed: true,
        cursor: 'pointer',
      });
      targets.push({
        id: 'device-zip-copy-sideload',
        kind: 'device-zip-copy-sideload',
        rect: dm.zipCopySideloadBtn,
        fixed: true,
        cursor: 'pointer',
      });
      targets.push({
        id: 'device-switch-images',
        kind: 'device-modal-tab',
        rect: dm.switchToImagesBtn,
        fixed: true,
        index: 1,
        cursor: 'pointer',
      });
    } else {
      for (let i = 0; i < dm.presetChips.length; i++) {
        targets.push({
          id: `device-img-preset-${dm.presetChips[i].id}`,
          kind: 'device-img-preset',
          rect: dm.presetChips[i].rect,
          fixed: true,
          index: i,
          cursor: 'pointer',
        });
      }
      for (let i = 0; i < dm.imageCards.length; i++) {
        targets.push({
          id: `device-img-card-${i}`,
          kind: 'device-img-toggle',
          rect: dm.imageCards[i],
          fixed: true,
          index: i,
          cursor: 'pointer',
        });
      }
      targets.push({
        id: 'device-img-copy-cmd',
        kind: 'device-img-copy-cmd',
        rect: dm.imagesCopyCmdBtn,
        fixed: true,
        cursor: 'pointer',
      });
      targets.push({
        id: 'device-img-download',
        kind: 'device-img-download',
        rect: dm.imagesDownloadBtn,
        fixed: true,
        cursor: 'pointer',
      });
    }
    targets.push({
      id: 'device-modal-backdrop',
      kind: 'device-modal-backdrop',
      rect: { x: 0, y: 0, w: layout.width, h: layout.height },
      fixed: true,
      cursor: 'pointer',
    });
    return targets;
  }

  if (modalOpen) {
    targets.push({
      id: 'modal-close',
      kind: 'modal-close',
      rect: layout.modal.closeBtn,
      fixed: true,
      cursor: 'pointer',
    });
    targets.push({
      id: 'modal-shader',
      kind: 'modal-shader',
      rect: layout.modal.shaderRect,
      fixed: true,
      cursor: 'crosshair',
    });
    targets.push({
      id: 'modal-backdrop',
      kind: 'modal-backdrop',
      rect: { x: 0, y: 0, w: layout.width, h: layout.height },
      fixed: true,
      cursor: 'pointer',
    });
    return targets;
  }

  if (glassMenuOpen) {
    if (layout.nav.compact) {
      for (let i = 0; i < layout.nav.seedDots.length; i++) {
        const dot = layout.nav.seedDots[i];
        targets.push({
          id: `seed-${dot.id}`,
          kind: 'seed-dot',
          rect: dot.rect,
          fixed: true,
          index: i,
          seedId: dot.id,
          cursor: 'pointer',
        });
      }
    }
    for (let i = 0; i < layout.nav.glassOptions.length; i++) {
      const opt = layout.nav.glassOptions[i];
      targets.push({
        id: `glass-opt-${opt.archetype}`,
        kind: 'glass-option',
        rect: opt.rect,
        fixed: true,
        index: i,
        glassArchetype: opt.archetype,
        cursor: 'pointer',
      });
    }
  }

  targets.push({
    id: 'nav-brand',
    kind: 'nav-brand',
    rect: layout.nav.brand,
    fixed: true,
    cursor: 'pointer',
  });
  for (let i = 0; i < layout.nav.items.length; i++) {
    targets.push({
      id: `nav-item-${i}`,
      kind: 'nav-item',
      rect: layout.nav.items[i],
      fixed: true,
      index: i,
      cursor: 'pointer',
    });
  }
  if (!layout.nav.compact) {
    for (let i = 0; i < layout.nav.seedDots.length; i++) {
      const dot = layout.nav.seedDots[i];
      targets.push({
        id: `seed-${dot.id}`,
        kind: 'seed-dot',
        rect: dot.rect,
        fixed: true,
        index: i,
        seedId: dot.id,
        cursor: 'pointer',
      });
    }
  }
  targets.push({
    id: 'glass-toggle',
    kind: 'glass-toggle',
    rect: layout.nav.glassToggle,
    fixed: true,
    cursor: 'pointer',
  });
  targets.push({
    id: 'mode-toggle',
    kind: 'mode-toggle',
    rect: layout.nav.modeToggle,
    fixed: true,
    cursor: 'pointer',
  });

  if (layout.mobileToolbar) {
    for (let i = 0; i < layout.mobileToolbar.tabs.length; i++) {
      const tab = layout.mobileToolbar.tabs[i];
      targets.push({
        id: `mobile-tb-${i}`,
        kind: 'nav-item',
        rect: tab.rect,
        fixed: true,
        index: tab.navIndex,
        cursor: 'pointer',
      });
    }
    if (layout.mobileToolbar.fab) {
      targets.push({
        id: 'mobile-fab',
        kind: 'sandbox-launch',
        rect: layout.mobileToolbar.fab,
        fixed: true,
        cursor: 'pointer',
      });
    }
  }

  if (layout.activeTab === 'devices') {
    targets.push({
      id: 'release-download',
      kind: 'release-download',
      rect: layout.releases.downloadBtn,
      fixed: false,
      cursor: 'pointer',
    });
    targets.push({
      id: 'release-copy-sha',
      kind: 'release-copy-sha',
      rect: layout.releases.copyShaBtn,
      fixed: false,
      cursor: 'pointer',
    });
    targets.push({
      id: 'device-download',
      kind: 'device-modal-open',
      rect: layout.releases.deviceDownloadBtn,
      fixed: false,
      index: 0,
      cursor: 'pointer',
    });
    targets.push({
      id: 'device-tree',
      kind: 'device-tree',
      rect: layout.releases.deviceTreeBtn,
      fixed: false,
      url: 'https://github.com/Yasvara',
      cursor: 'pointer',
    });
    targets.push({
      id: 'device-card-open',
      kind: 'device-modal-open',
      rect: layout.releases.deviceCard,
      fixed: false,
      index: 0,
      cursor: 'pointer',
    });
    targets.push({
      id: 'device-submit',
      kind: 'device-submit',
      rect: layout.releases.communitySubmitBtn,
      fixed: false,
      url: 'https://github.com/Yasvara',
      cursor: 'pointer',
    });
    const dc = layout.releases.recentCommits;
    targets.push({
      id: 'devices-commits-all',
      kind: 'devices-commits-all',
      rect: dc.allBtn,
      fixed: false,
      cursor: 'pointer',
    });
    targets.push({
      id: 'devices-commits-footer-all',
      kind: 'devices-commits-all',
      rect: dc.footerRow,
      fixed: false,
      cursor: 'pointer',
    });
    for (let i = 0; i < dc.rows.length; i++) {
      targets.push({
        id: `devices-commit-row-${i}`,
        kind: 'devices-commit-row',
        rect: dc.rows[i],
        fixed: false,
        index: i,
        cursor: 'pointer',
      });
    }
  }
  if (layout.activeTab === 'wallpapers') {
    const we = layout.wallpaperExplore;
    for (let i = 0; i < we.modeTabs.length; i++) {
      targets.push({
        id: `wp-view-mode-${i}`,
        kind: 'wp-view-mode',
        rect: we.modeTabs[i],
        fixed: false,
        index: i,
        cursor: 'pointer',
      });
    }

    if (wpViewMode === 'explore') {
      if (we.searchBar) {
        targets.push({
          id: 'wp-explore-search',
          kind: 'wp-explore-search',
          rect: we.searchBar,
          fixed: false,
          cursor: 'pointer',
        });
      }
      if (we.searchClearBtn) {
        targets.push({
          id: 'wp-explore-search-clear',
          kind: 'wp-explore-search-clear',
          rect: we.searchClearBtn,
          fixed: false,
          cursor: 'pointer',
        });
      }
      targets.push({
        id: 'wp-explore-sticky-toggle',
        kind: 'wp-explore-sticky-toggle',
        rect: we.filterToggleBtn,
        fixed: false,
        cursor: 'pointer',
      });
      targets.push({
        id: 'wp-explore-saved',
        kind: 'wp-explore-saved',
        rect: we.savedToggleBtn,
        fixed: false,
        cursor: 'pointer',
      });
      if (layout.breakpoint !== 'mobile' || we.filtersOpen) {
        for (let i = 0; i < we.toneTabs.length; i++) {
          targets.push({
            id: `wp-explore-tone-${i}`,
            kind: 'wp-explore-tone',
            rect: we.toneTabs[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
      }
      targets.push({
        id: 'wp-feed-shuffle',
        kind: 'wp-feed-shuffle',
        rect: we.shuffleBtn,
        fixed: false,
        cursor: 'pointer',
      });
      if (we.filtersOpen) {
        for (let i = 0; i < we.filterChips.length; i++) {
          targets.push({
            id: `wp-feed-filter-${i}`,
            kind: 'wp-feed-filter',
            rect: we.filterChips[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
        for (let i = 0; i < we.paletteDots.length; i++) {
          targets.push({
            id: `wp-explore-palette-${i}`,
            kind: 'wp-explore-palette',
            rect: we.paletteDots[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
      }
      for (let i = 0; i < we.cards.length; i++) {
        targets.push({
          id: `wp-feed-card-${i}`,
          kind: 'wp-feed-card',
          rect: we.cards[i],
          fixed: false,
          index: i,
          cursor: 'pointer',
        });
      }
      // Favorite buttons sit ON TOP of cards' top-right corners; register AFTER cards so reverse-order WASM SIMD hit test wins
      for (let i = 0; i < we.cardFavBtns.length; i++) {
        targets.push({
          id: `wp-feed-fav-${i}`,
          kind: 'wp-feed-fav',
          rect: we.cardFavBtns[i],
          fixed: false,
          index: i,
          cursor: 'pointer',
        });
      }
    } else {
      const wp = layout.wallpaperStudio;
      for (let i = 0; i < wp.engineTabs.length; i++) {
        targets.push({
          id: `wp-engine-${i}`,
          kind: 'wp-engine',
          rect: wp.engineTabs[i],
          fixed: false,
          index: i,
          cursor: 'pointer',
        });
      }
      targets.push({
        id: 'wp-seed-input',
        kind: 'wp-seed-input',
        rect: wp.seedBox,
        fixed: false,
        cursor: 'pointer',
      });
      targets.push({
        id: 'wp-seed-copy',
        kind: 'wp-seed-copy',
        rect: wp.seedCopyBtn,
        fixed: false,
        cursor: 'pointer',
      });
      targets.push({
        id: 'wp-randomize',
        kind: 'wp-randomize',
        rect: wp.randomizeBtn,
        fixed: false,
        cursor: 'pointer',
      });
      for (let i = 0; i < wp.historyDots.length; i++) {
        targets.push({
          id: `wp-history-${i}`,
          kind: 'wp-history',
          rect: wp.historyDots[i],
          fixed: false,
          index: i,
          cursor: 'pointer',
        });
      }
      for (let i = 0; i < wp.inspectorTabs.length; i++) {
        targets.push({
          id: `wp-inspector-tab-${i}`,
          kind: 'wp-inspector-tab',
          rect: wp.inspectorTabs[i],
          fixed: false,
          index: i,
          cursor: 'pointer',
        });
      }
      for (let i = 0; i < wp.motionTabs.length; i++) {
        targets.push({
          id: `wp-motion-${i}`,
          kind: 'wp-motion-mode',
          rect: wp.motionTabs[i],
          fixed: false,
          index: i,
          cursor: 'pointer',
        });
      }
      for (let i = 0; i < wp.overlayToggleTabs.length; i++) {
        targets.push({
          id: `wp-overlay-${i}`,
          kind: 'wp-overlay-mode',
          rect: wp.overlayToggleTabs[i],
          fixed: false,
          index: i,
          cursor: 'pointer',
        });
      }

      if (wpInspectorTab === 'themes') {
        targets.push({
          id: 'wp-theme-prev',
          kind: 'wp-theme-prev',
          rect: wp.themePrevBtn,
          fixed: false,
          cursor: 'pointer',
        });
        targets.push({
          id: 'wp-theme-next',
          kind: 'wp-theme-next',
          rect: wp.themeNextBtn,
          fixed: false,
          cursor: 'pointer',
        });
        for (let i = 0; i < wp.themeCards.length; i++) {
          targets.push({
            id: `wp-theme-${i}`,
            kind: 'wp-theme',
            rect: wp.themeCards[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
        for (let i = 0; i < wp.studioToneTabs.length; i++) {
          targets.push({
            id: `wp-studio-tone-${i}`,
            kind: 'wp-studio-tone',
            rect: wp.studioToneTabs[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
        for (let i = 0; i < wp.paletteChips.length; i++) {
          targets.push({
            id: `wp-palette-${i}`,
            kind: 'wp-palette',
            rect: wp.paletteChips[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
      } else if (wpInspectorTab === 'tune') {
        targets.push({
          id: 'wp-tune-reset',
          kind: 'wp-tune-reset',
          rect: wp.tuneResetBtn,
          fixed: false,
          cursor: 'pointer',
        });
        for (let i = 0; i < wp.sliders.length; i++) {
          targets.push({
            id: `wp-slider-${wp.sliders[i].id}`,
            kind: 'wp-slider',
            rect: wp.sliders[i].hit,
            fixed: false,
            index: i,
            cursor: 'grab',
          });
        }
        for (let i = 0; i < wp.tuneMotionTabs.length; i++) {
          targets.push({
            id: `wp-tune-motion-${i}`,
            kind: 'wp-motion-mode',
            rect: wp.tuneMotionTabs[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
        for (let i = 0; i < wp.loopDurationTabs.length; i++) {
          targets.push({
            id: `wp-loop-dur-${i}`,
            kind: 'wp-loop-duration',
            rect: wp.loopDurationTabs[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
      } else {
        for (let i = 0; i < wp.sizePresets.length; i++) {
          targets.push({
            id: `wp-size-${i}`,
            kind: 'wp-size-preset',
            rect: wp.sizePresets[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
        targets.push({
          id: 'wp-width-input',
          kind: 'wp-width-input',
          rect: wp.widthInput,
          fixed: false,
          cursor: 'pointer',
        });
        targets.push({
          id: 'wp-height-input',
          kind: 'wp-height-input',
          rect: wp.heightInput,
          fixed: false,
          cursor: 'pointer',
        });
        targets.push({
          id: 'wp-swap-orient',
          kind: 'wp-swap-orient',
          rect: wp.swapBtn,
          fixed: false,
          cursor: 'pointer',
        });
        for (let i = 0; i < wp.exportOverlayTabs.length; i++) {
          targets.push({
            id: `wp-export-overlay-${i}`,
            kind: 'wp-overlay-mode',
            rect: wp.exportOverlayTabs[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
        targets.push({
          id: 'wp-export-loop',
          kind: 'wp-export-loop',
          rect: wp.exportLoopBtn,
          fixed: false,
          cursor: 'pointer',
        });
      }

      targets.push({
        id: 'wp-download-png',
        kind: 'wp-download-png',
        rect: wp.downloadBtn,
        fixed: false,
        cursor: 'pointer',
      });
      targets.push({
        id: 'wp-apply-site',
        kind: 'wp-apply-site',
        rect: wp.applyBtn,
        fixed: false,
        cursor: 'pointer',
      });
      targets.push({
        id: 'wp-reset-site',
        kind: 'wp-reset-site',
        rect: wp.resetBtn,
        fixed: false,
        cursor: 'pointer',
      });
    }
  }
  if (layout.activeTab === 'team') {
    targets.push({
      id: 'team-github',
      kind: 'team-github',
      rect: layout.team.card,
      fixed: false,
      url: 'https://github.com/IRedDragonICY',
      cursor: 'pointer',
    });
    for (let i = 0; i < layout.team.donateCards.length; i++) {
      const donate = TEAM_DONATE_LINKS[i];
      targets.push({
        id: `donate-${donate?.id ?? i}`,
        kind: 'donate-card',
        rect: layout.team.donateCards[i],
        fixed: false,
        index: i,
        url: donate?.url ?? 'https://github.com/sponsors/IRedDragonICY',
        cursor: 'pointer',
      });
    }
    for (let i = 0; i < layout.team.creditRows.length; i++) {
      const credit = TEAM_CREDITS[i];
      targets.push({
        id: `credit-${credit?.id ?? i}`,
        kind: 'credit-row',
        rect: layout.team.creditRows[i],
        fixed: false,
        index: i,
        url: credit?.url ?? 'https://github.com/Yasvara',
        cursor: 'pointer',
      });
    }
  }
  if (layout.activeTab === 'features') {
    targets.push({
      id: 'feature-search-clear',
      kind: 'feature-search-clear',
      rect: layout.featureSearch.clearBtn,
      fixed: false,
      cursor: 'pointer',
    });
    targets.push({
      id: 'feature-search',
      kind: 'feature-search',
      rect: layout.featureSearch.searchBar,
      fixed: false,
      cursor: 'pointer',
    });
    for (let i = 0; i < layout.featureSearch.chips.length; i++) {
      const chip = layout.featureSearch.chips[i];
      targets.push({
        id: `feature-chip-${chip.id}`,
        kind: 'feature-chip',
        rect: chip.rect,
        fixed: false,
        index: i,
        cursor: 'pointer',
      });
    }
    if (layout.featureSearch.filtering) {
      if (layout.featureSearch.resultCards.length > 0) {
        for (let i = 0; i < layout.featureSearch.resultCards.length; i++) {
          targets.push({
            id: `feature-result-${i}`,
            kind: 'feature-result',
            rect: layout.featureSearch.resultCards[i],
            fixed: false,
            index: i,
            cursor: 'pointer',
          });
        }
      } else {
        targets.push({
          id: 'feature-reset',
          kind: 'feature-reset',
          rect: layout.featureSearch.resetBtn,
          fixed: false,
          cursor: 'pointer',
        });
      }
    } else {
      for (let i = 0; i < layout.bento.cards.length; i++) {
        targets.push({
          id: `bento-${layout.bento.cards[i].id}`,
          kind: 'bento-card',
          rect: layout.bento.cards[i].rect,
          fixed: false,
          index: i,
          cursor: 'pointer',
        });
      }
    }
  }
  targets.push({
    id: 'footer-credits',
    kind: 'footer-credits',
    rect: layout.footer.creditsBtn,
    fixed: false,
    cursor: 'pointer',
  });
  targets.push({
    id: 'footer-github',
    kind: 'footer-github',
    rect: layout.footer.githubBtn,
    fixed: false,
    url: 'https://github.com/Yasvara',
    cursor: 'pointer',
  });

  return targets;
}

export interface WallpaperExploreStickyState {
  readonly pinned: boolean;
  readonly collapsed: boolean;
  readonly dockProgress: number;
  readonly offsetY: number;
  readonly stickyTopY: number;
  readonly dockRect: Rect;
  readonly toggleBtn: Rect;
  readonly compactToneBtn: Rect | null;
  readonly compactShuffleBtn: Rect | null;
}

/**
 * Pure geometry solver for the floating Kaca Sticky Explore Controls dock.
 * Shared identically by the WebGL renderer, hit-tester, and unit tests so
 * visual bounds and pointer targets never diverge at any scroll offset.
 */
export function computeWallpaperExploreStickyState(
  layout: PageLayout,
  scrollY: number,
  collapsed: boolean,
): WallpaperExploreStickyState {
  const we = layout.wallpaperExplore;
  const bp = layout.breakpoint;
  const stickyTopY = layout.nav.pill.y + layout.nav.pill.h + (bp === 'mobile' ? 8 : 10);
  const pinScrollY = Math.max(0, we.sectionTop - stickyTopY);
  const pinned = scrollY > pinScrollY + 0.5;
  const dockProgress = Math.max(0, Math.min(1, (scrollY - (pinScrollY - 24)) / 36));
  const offsetY = Math.max(-scrollY, stickyTopY - we.sectionTop);
  const filtersVisible = we.filtersOpen && !collapsed;

  if (bp === 'mobile') {
    if (pinned && !filtersVisible) {
      const dockH = 48;
      const dockRect: Rect = { x: layout.contentX, y: stickyTopY, w: layout.contentW, h: dockH };
      const pad = 5;
      const btnH = dockH - pad * 2;
      const gap = 6;
      const shW = 78;
      const toneW = 66;
      const toggleW = Math.max(110, dockRect.w - pad * 2 - shW - toneW - gap * 2);
      const btnY = dockRect.y + pad;
      const toggleBtn: Rect = { x: dockRect.x + pad, y: btnY, w: toggleW, h: btnH };
      const compactToneBtn: Rect = { x: toggleBtn.x + toggleBtn.w + gap, y: btnY, w: toneW, h: btnH };
      const compactShuffleBtn: Rect = { x: compactToneBtn.x + compactToneBtn.w + gap, y: btnY, w: shW, h: btnH };
      return {
        pinned,
        collapsed: true,
        dockProgress,
        offsetY,
        stickyTopY,
        dockRect,
        toggleBtn,
        compactToneBtn,
        compactShuffleBtn,
      };
    }

    const padX = 8;
    const padY = 10;
    const doneBtnH = 34;
    const doneBtnGap = 10;
    const toolbarBottom = filtersVisible
      ? we.paletteBar.y + we.paletteBar.h
      : we.filterToggleBtn.y + we.filterToggleBtn.h;
    const toolbarH = toolbarBottom - we.sectionTop + (pinned && filtersVisible ? doneBtnGap + doneBtnH : 0);
    const dockRect: Rect = {
      x: Math.max(8, layout.contentX - padX),
      y: we.sectionTop + offsetY - padY,
      w: Math.min(layout.width - 16, layout.contentW + padX * 2),
      h: toolbarH + padY * 2,
    };
    const toggleBtn: Rect =
      pinned && filtersVisible
        ? {
            x: layout.contentX,
            y: toolbarBottom + offsetY + doneBtnGap,
            w: layout.contentW,
            h: doneBtnH,
          }
        : {
            x: we.filterToggleBtn.x,
            y: we.filterToggleBtn.y + offsetY,
            w: we.filterToggleBtn.w,
            h: we.filterToggleBtn.h,
          };
    return {
      pinned,
      collapsed: !filtersVisible,
      dockProgress,
      offsetY,
      stickyTopY,
      dockRect,
      toggleBtn,
      compactToneBtn: null,
      compactShuffleBtn: null,
    };
  }

  // Desktop & Tablet: filterToggleBtn occupies its own dedicated non-overlapping Row 1 slot
  const padX = 14;
  const padY = 10;
  const toggleBtn: Rect = {
    x: we.filterToggleBtn.x,
    y: we.filterToggleBtn.y + offsetY,
    w: we.filterToggleBtn.w,
    h: we.filterToggleBtn.h,
  };
  const toolbarBottom = filtersVisible ? we.paletteBar.y + we.paletteBar.h : we.modeBar.y + we.modeBar.h;
  const toolbarH = toolbarBottom - we.sectionTop;
  const dockRect: Rect = {
    x: Math.max(12, layout.contentX - padX),
    y: we.sectionTop + offsetY - padY,
    w: Math.min(layout.width - 24, layout.contentW + padX * 2),
    h: toolbarH + padY * 2,
  };
  return {
    pinned,
    collapsed: !filtersVisible,
    dockProgress,
    offsetY,
    stickyTopY,
    dockRect,
    toggleBtn,
    compactToneBtn: null,
    compactShuffleBtn: null,
  };
}

export function hitTestLayout(
  clientX: number,
  clientY: number,
  scrollY: number,
  layout: PageLayout,
  targets: readonly HitTarget[],
  modalOpen: boolean,
  pinnedHeroOffsetY: number,
  archVisible: boolean,
  archPinOffsetY: number,
  privacyVisible: boolean,
  privacyPinOffsetY: number,
  wpExploreStickyCollapsed = false,
): HitTarget | null {
  if (modalOpen) {
    const isDeviceModal = targets.some((t) => t.id === 'device-modal-backdrop');
    const backdropId = isDeviceModal ? 'device-modal-backdrop' : 'modal-backdrop';
    const sheetRect = isDeviceModal ? layout.deviceDownloadModal.sheet : layout.modal.sheet;
    for (const t of targets) {
      if (t.id === backdropId) continue;
      if (pointInRect(clientX, clientY, t.rect)) return t;
    }
    if (!pointInRect(clientX, clientY, sheetRect)) {
      return targets.find((t) => t.id === backdropId) ?? null;
    }
    return null;
  }

  for (const t of targets) {
    if (t.fixed && pointInRect(clientX, clientY, t.rect)) {
      return t;
    }
  }

  // Pinned Explore Settings Dock (screen-space priority ahead of scrolling wallpaper cards)
  if (layout.activeTab === 'wallpapers' && targets.some((t) => t.kind === 'wp-feed-card')) {
    const we = layout.wallpaperExplore;
    const sticky = computeWallpaperExploreStickyState(layout, scrollY, wpExploreStickyCollapsed);
    if (sticky.pinned) {
      if (layout.breakpoint === 'mobile' && sticky.collapsed) {
        if (pointInRect(clientX, clientY, sticky.toggleBtn)) {
          return {
            id: 'wp-explore-sticky-toggle',
            kind: 'wp-explore-sticky-toggle',
            rect: sticky.toggleBtn,
            fixed: true,
            cursor: 'pointer',
          };
        }
        if (sticky.compactToneBtn && pointInRect(clientX, clientY, sticky.compactToneBtn)) {
          return {
            id: 'wp-explore-compact-tone',
            kind: 'wp-explore-compact-tone',
            rect: sticky.compactToneBtn,
            fixed: true,
            cursor: 'pointer',
          };
        }
        if (sticky.compactShuffleBtn && pointInRect(clientX, clientY, sticky.compactShuffleBtn)) {
          return {
            id: 'wp-feed-shuffle',
            kind: 'wp-feed-shuffle',
            rect: sticky.compactShuffleBtn,
            fixed: true,
            cursor: 'pointer',
          };
        }
        if (pointInRect(clientX, clientY, sticky.dockRect)) {
          return {
            id: 'wp-explore-sticky-backdrop',
            kind: 'wp-explore-sticky-backdrop',
            rect: sticky.dockRect,
            fixed: true,
            cursor: 'default',
          };
        }
      } else {
        const shiftY = (r: Rect): Rect => ({ x: r.x, y: r.y + sticky.offsetY, w: r.w, h: r.h });
        if (pointInRect(clientX, clientY, sticky.toggleBtn)) {
          return {
            id: 'wp-explore-sticky-toggle',
            kind: 'wp-explore-sticky-toggle',
            rect: sticky.toggleBtn,
            fixed: true,
            cursor: 'pointer',
          };
        }
        const rowToggleR = shiftY(we.filterToggleBtn);
        if (pointInRect(clientX, clientY, rowToggleR)) {
          return {
            id: 'wp-explore-sticky-toggle',
            kind: 'wp-explore-sticky-toggle',
            rect: rowToggleR,
            fixed: true,
            cursor: 'pointer',
          };
        }
        for (let i = 0; i < we.modeTabs.length; i++) {
          const r = shiftY(we.modeTabs[i]);
          if (pointInRect(clientX, clientY, r)) {
            return { id: `wp-view-mode-${i}`, kind: 'wp-view-mode', rect: r, fixed: true, index: i, cursor: 'pointer' };
          }
        }
        if (layout.breakpoint !== 'mobile' || !sticky.collapsed) {
          for (let i = 0; i < we.toneTabs.length; i++) {
            const r = shiftY(we.toneTabs[i]);
            if (pointInRect(clientX, clientY, r)) {
              return {
                id: `wp-explore-tone-${i}`,
                kind: 'wp-explore-tone',
                rect: r,
                fixed: true,
                index: i,
                cursor: 'pointer',
              };
            }
          }
        }
        const shR = shiftY(we.shuffleBtn);
        if (pointInRect(clientX, clientY, shR)) {
          return { id: 'wp-feed-shuffle', kind: 'wp-feed-shuffle', rect: shR, fixed: true, cursor: 'pointer' };
        }
        const savR = shiftY(we.savedToggleBtn);
        if (pointInRect(clientX, clientY, savR)) {
          return { id: 'wp-explore-saved', kind: 'wp-explore-saved', rect: savR, fixed: true, cursor: 'pointer' };
        }
        if (we.searchClearBtn) {
          const cr = shiftY(we.searchClearBtn);
          if (pointInRect(clientX, clientY, cr)) {
            return { id: 'wp-explore-search-clear', kind: 'wp-explore-search-clear', rect: cr, fixed: true, cursor: 'pointer' };
          }
        }
        if (we.searchBar) {
          const sr = shiftY(we.searchBar);
          if (pointInRect(clientX, clientY, sr)) {
            return { id: 'wp-explore-search', kind: 'wp-explore-search', rect: sr, fixed: true, cursor: 'pointer' };
          }
        }
        if (!sticky.collapsed) {
          for (let i = 0; i < we.filterChips.length; i++) {
            const r = shiftY(we.filterChips[i]);
            if (pointInRect(clientX, clientY, r)) {
              return {
                id: `wp-feed-filter-${i}`,
                kind: 'wp-feed-filter',
                rect: r,
                fixed: true,
                index: i,
                cursor: 'pointer',
              };
            }
          }
          for (let i = 0; i < we.paletteDots.length; i++) {
            const r = shiftY(we.paletteDots[i]);
            if (pointInRect(clientX, clientY, r)) {
              return {
                id: `wp-explore-palette-${i}`,
                kind: 'wp-explore-palette',
                rect: r,
                fixed: true,
                index: i,
                cursor: 'pointer',
              };
            }
          }
        }
        if (pointInRect(clientX, clientY, sticky.dockRect)) {
          return {
            id: 'wp-explore-sticky-backdrop',
            kind: 'wp-explore-sticky-backdrop',
            rect: sticky.dockRect,
            fixed: true,
            cursor: 'default',
          };
        }
      }
    }
  }

  if (layout.activeTab === 'home') {
    const heroTitle: Rect = {
      x: layout.hero.leftCol.x - 24,
      y: layout.hero.leftCol.y + pinnedHeroOffsetY - 12,
      w: Math.min(
        layout.hero.leftCol.w + 48,
        layout.breakpoint === 'desktop' ? 520 : layout.breakpoint === 'tablet' ? 400 : 320,
      ),
      h: layout.breakpoint === 'desktop' ? 112 : layout.breakpoint === 'tablet' ? 92 : 64,
    };
    if (pointInRect(clientX, clientY, heroTitle)) {
      return { id: 'hero-title', kind: 'hero-title', rect: heroTitle, fixed: true, cursor: 'pointer' };
    }
    const heroPrimary: Rect = {
      x: layout.hero.primaryCta.x,
      y: layout.hero.primaryCta.y + pinnedHeroOffsetY,
      w: layout.hero.primaryCta.w,
      h: layout.hero.primaryCta.h,
    };
    if (pointInRect(clientX, clientY, heroPrimary)) {
      return { id: 'hero-download', kind: 'hero-download', rect: heroPrimary, fixed: true, cursor: 'pointer' };
    }
    const heroSecondary: Rect = {
      x: layout.hero.secondaryCta.x,
      y: layout.hero.secondaryCta.y + pinnedHeroOffsetY,
      w: layout.hero.secondaryCta.w,
      h: layout.hero.secondaryCta.h,
    };
    if (pointInRect(clientX, clientY, heroSecondary)) {
      return {
        id: 'hero-github',
        kind: 'hero-github',
        rect: heroSecondary,
        fixed: true,
        url: 'https://github.com/Yasvara',
        cursor: 'pointer',
      };
    }
    const heroSandbox: Rect = {
      x: layout.hero.sandboxBtn.x,
      y: layout.hero.sandboxBtn.y + pinnedHeroOffsetY,
      w: layout.hero.sandboxBtn.w,
      h: layout.hero.sandboxBtn.h,
    };
    if (pointInRect(clientX, clientY, heroSandbox)) {
      return { id: 'sandbox-launch', kind: 'sandbox-launch', rect: heroSandbox, fixed: true, cursor: 'pointer' };
    }
    const heroPentas: Rect = {
      x: layout.hero.sandboxPentasBtn.x,
      y: layout.hero.sandboxPentasBtn.y + pinnedHeroOffsetY,
      w: layout.hero.sandboxPentasBtn.w,
      h: layout.hero.sandboxPentasBtn.h,
    };
    if (pointInRect(clientX, clientY, heroPentas)) {
      return { id: 'sandbox-pentas', kind: 'sandbox-pentas', rect: heroPentas, fixed: true, cursor: 'pointer' };
    }
    const aw = layout.hero.aospWidgets;
    if (aw) {
      const rustRect: Rect = {
        x: aw.rustTile.x,
        y: aw.rustTile.y + pinnedHeroOffsetY,
        w: aw.rustTile.w,
        h: aw.rustTile.h,
      };
      if (pointInRect(clientX, clientY, rustRect)) {
        return { id: 'aosp-widget-rust', kind: 'aosp-widget-rust', rect: rustRect, fixed: true, cursor: 'pointer' };
      }
      const framefxRect: Rect = {
        x: aw.framefxTile.x,
        y: aw.framefxTile.y + pinnedHeroOffsetY,
        w: aw.framefxTile.w,
        h: aw.framefxTile.h,
      };
      if (pointInRect(clientX, clientY, framefxRect)) {
        return {
          id: 'aosp-widget-framefx',
          kind: 'aosp-widget-framefx',
          rect: framefxRect,
          fixed: true,
          cursor: 'pointer',
        };
      }
      const qssiRect: Rect = {
        x: aw.qssiWidget.x,
        y: aw.qssiWidget.y + pinnedHeroOffsetY,
        w: aw.qssiWidget.w,
        h: aw.qssiWidget.h,
      };
      if (pointInRect(clientX, clientY, qssiRect)) {
        return { id: 'aosp-widget-qssi', kind: 'aosp-widget-qssi', rect: qssiRect, fixed: true, cursor: 'pointer' };
      }
    }
    const hc = layout.hero.recentCommits;
    if (hc) {
      const allRect: Rect = {
        x: hc.allBtn.x,
        y: hc.allBtn.y + pinnedHeroOffsetY,
        w: hc.allBtn.w,
        h: hc.allBtn.h,
      };
      if (pointInRect(clientX, clientY, allRect)) {
        return { id: 'home-commits-all', kind: 'home-commits-all', rect: allRect, fixed: true, cursor: 'pointer' };
      }
      for (let i = 0; i < hc.rows.length; i++) {
        const r = hc.rows[i];
        const rowRect: Rect = { x: r.x, y: r.y + pinnedHeroOffsetY, w: r.w, h: r.h };
        if (pointInRect(clientX, clientY, rowRect)) {
          return {
            id: `home-commit-row-${i}`,
            kind: 'home-commit-row',
            rect: rowRect,
            fixed: true,
            index: i,
            cursor: 'pointer',
          };
        }
      }
    }
    const heroPhone: Rect = {
      x: layout.hero.phoneStage.x,
      y: layout.hero.phoneStage.y + pinnedHeroOffsetY,
      w: layout.hero.phoneStage.w,
      h: layout.hero.phoneStage.h,
    };
    if (pointInRect(clientX, clientY, heroPhone)) {
      return { id: 'phone-drag', kind: 'phone-drag', rect: heroPhone, fixed: true, cursor: 'grab' };
    }
  }

  if (layout.activeTab === 'features' && !layout.featureSearch.filtering && archVisible) {
    for (let i = 0; i < layout.archStage.chapterTabs.length; i++) {
      const r = layout.archStage.chapterTabs[i];
      const shifted: Rect = { x: r.x, y: r.y + archPinOffsetY, w: r.w, h: r.h };
      if (pointInRect(clientX, clientY, shifted)) {
        return { id: `arch-tab-${i}`, kind: 'arch-tab', rect: shifted, fixed: true, index: i, cursor: 'pointer' };
      }
    }
    const ar = layout.archStage.rightSchematic;
    const arShifted: Rect = { x: ar.x, y: ar.y + archPinOffsetY, w: ar.w, h: ar.h };
    if (pointInRect(clientX, clientY, arShifted)) {
      return { id: 'arch-stage', kind: 'arch-stage', rect: arShifted, fixed: true, cursor: 'crosshair' };
    }
  }

  if (layout.activeTab === 'features' && !layout.featureSearch.filtering && privacyVisible) {
    for (let i = 0; i < layout.privacyStage.chapterTabs.length; i++) {
      const r = layout.privacyStage.chapterTabs[i];
      const shifted: Rect = { x: r.x, y: r.y + privacyPinOffsetY, w: r.w, h: r.h };
      if (pointInRect(clientX, clientY, shifted)) {
        return { id: `privacy-tab-${i}`, kind: 'privacy-tab', rect: shifted, fixed: true, index: i, cursor: 'pointer' };
      }
    }
    const pr = layout.privacyStage.rightSchematic;
    const prShifted: Rect = { x: pr.x, y: pr.y + privacyPinOffsetY, w: pr.w, h: pr.h };
    if (pointInRect(clientX, clientY, prShifted)) {
      return { id: 'privacy-stage', kind: 'privacy-stage', rect: prShifted, fixed: true, cursor: 'crosshair' };
    }
  }

  const docY = clientY + scrollY;
  const kernel = getYasvaraWasmKernel();
  const docTargets: HitTarget[] = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!t.fixed) docTargets.push(t);
  }
  const count = docTargets.length;
  if (count === 0) return null;

  if (kernel.simdEnabled) {
    const sm = kernel.simdHitMem;
    const groups = Math.ceil(count / 4);
    for (let g = 0; g < groups; g++) {
      const base = g * 16;
      for (let lane = 0; lane < 4; lane++) {
        const idx = g * 4 + lane;
        if (idx < count) {
          const r = docTargets[idx].rect;
          sm[base + 0 + lane] = r.x;
          sm[base + 4 + lane] = r.y;
          sm[base + 8 + lane] = r.x + r.w;
          sm[base + 12 + lane] = r.y + r.h;
        } else {
          // Sentinel inverted bounds so unused SIMD tail lanes never match
          sm[base + 0 + lane] = 1e9;
          sm[base + 4 + lane] = 1e9;
          sm[base + 8 + lane] = -1e9;
          sm[base + 12 + lane] = -1e9;
        }
      }
    }
    const hitIdx = kernel.hitTestSimd4(clientX, docY, count);
    return hitIdx >= 0 && hitIdx < count ? docTargets[hitIdx] : null;
  }

  const hm = kernel.hitMem;
  for (let i = 0; i < count; i++) {
    const r = docTargets[i].rect;
    const o = i * 4;
    hm[o + 0] = r.x;
    hm[o + 1] = r.y;
    hm[o + 2] = r.w;
    hm[o + 3] = r.h;
  }
  const hitIdx = kernel.hitTest(clientX, docY, count);
  return hitIdx >= 0 ? docTargets[hitIdx] : null;
}
