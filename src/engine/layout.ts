import { ActBounds } from './scroll';
import { BENTO_SUBSYSTEMS, LEPAS_SUPPORTED_GAMES, NAV_ITEMS, SECURITY_ROWS } from '../data/content';
import { SeedId, YASVARA_SEEDS } from './m3Color';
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
  | 'mode-toggle'
  | 'hero-download'
  | 'hero-github'
  | 'sandbox-launch'
  | 'sandbox-pentas'
  | 'phone-drag'
  | 'arch-tab'
  | 'arch-stage'
  | 'privacy-tab'
  | 'privacy-stage'
  | 'bento-card'
  | 'modal-backdrop'
  | 'modal-close'
  | 'modal-shader'
  | 'release-download'
  | 'release-copy-sha'
  | 'repo-row'
  | 'footer-github';

export interface HitTarget {
  readonly id: string;
  readonly kind: HitTargetKind;
  readonly rect: Rect;
  readonly fixed: boolean;
  readonly index?: number;
  readonly seedId?: SeedId;
  readonly url?: string;
  readonly cursor: 'pointer' | 'grab' | 'crosshair';
}

export interface NavLayout {
  readonly pill: Rect;
  readonly brand: Rect;
  readonly items: readonly Rect[];
  readonly seedDots: readonly { readonly id: SeedId; readonly rect: Rect }[];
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
  readonly fab: Rect;
}

export interface HeroLayout {
  readonly leftCol: Rect;
  readonly phoneStage: Rect;
  readonly primaryCta: Rect;
  readonly secondaryCta: Rect;
  readonly sandboxBtn: Rect;
  readonly sandboxPentasBtn: Rect;
  readonly proofStrip: Rect | null;
}

export interface SplitStageLayout {
  readonly leftPanel: Rect;
  readonly rightSchematic: Rect;
  readonly chapterTabs: readonly Rect[];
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

export interface ReleasesLayout {
  readonly headerY: number;
  readonly releaseCard: Rect;
  readonly downloadBtn: Rect;
  readonly copyShaBtn: Rect;
  readonly reposHeaderY: number;
  readonly repoRows: readonly Rect[];
}

export interface FooterLayout {
  readonly y: number;
  readonly dividerY: number;
  readonly githubBtn: Rect;
  readonly telemetryPill: Rect;
}

export interface ModalLayout {
  readonly sheet: Rect;
  readonly shaderRect: Rect;
  readonly closeBtn: Rect;
}

export interface PageLayout {
  readonly width: number;
  readonly height: number;
  readonly breakpoint: Breakpoint;
  readonly contentX: number;
  readonly contentW: number;
  readonly nav: NavLayout;
  readonly bounds: ActBounds;
  readonly hero: HeroLayout;
  readonly archStage: SplitStageLayout;
  readonly privacyStage: SplitStageLayout;
  readonly bento: BentoLayout;
  readonly lepasGames: LepasGamesLayout;
  readonly security: SecurityLayout;
  readonly releases: ReleasesLayout;
  readonly footer: FooterLayout;
  readonly modal: ModalLayout;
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
  repoCount: number,
): PageLayout {
  const w = Math.max(320, width);
  const h = Math.max(540, height);
  const bp = getBreakpoint(w);
  const padX = bp === 'desktop' ? 56 : bp === 'tablet' ? 32 : 20;
  const maxContentW = 1160;
  const contentW = Math.min(maxContentW, w - padX * 2);
  const contentX = Math.round((w - contentW) * 0.5);

  // Top Navigation: Clean integrated M3 Top App Bar on mobile, floating pill on desktop/tablet
  const navH = bp === 'mobile' ? 52 : 56;
  const navTop = bp === 'mobile' ? 0 : 16;
  const navW = bp === 'desktop' ? Math.min(1100, w - 56) : bp === 'tablet' ? w - 40 : w;
  const navX = bp === 'mobile' ? 0 : Math.round((w - navW) * 0.5);
  const pill: Rect = { x: navX, y: navTop, w: navW, h: navH };

  const brand: Rect = {
    x: navX + (bp === 'mobile' ? 16 : 16),
    y: navTop + 8,
    w: bp === 'mobile' ? 112 : 128,
    h: navH - 16,
  };

  const modeSize = bp === 'mobile' ? 38 : 36;
  const modeToggle: Rect = {
    x: navX + navW - modeSize - (bp === 'mobile' ? 14 : 10),
    y: navTop + Math.round((navH - modeSize) * 0.5),
    w: modeSize,
    h: modeSize,
  };

  const dotSize = bp === 'mobile' ? 26 : 24;
  const dotGap = bp === 'mobile' ? 6 : 8;
  const dotsTotalW = YASVARA_SEEDS.length * dotSize + (YASVARA_SEEDS.length - 1) * dotGap;
  const dotsStartX = modeToggle.x - dotsTotalW - (bp === 'mobile' ? 10 : 16);
  const seedDots = YASVARA_SEEDS.map((s, i) => ({
    id: s.id,
    rect: {
      x: dotsStartX + i * (dotSize + dotGap),
      y: navTop + Math.round((navH - dotSize) * 0.5),
      w: dotSize,
      h: dotSize,
    },
  }));

  const navItems: Rect[] = [];
  const compact = bp === 'mobile';
  if (!compact) {
    const availStart = brand.x + brand.w + 18;
    const availEnd = dotsStartX - 18;
    const availW = Math.max(240, availEnd - availStart);
    const itemCount = NAV_ITEMS.length;
    const itemW = Math.min(108, Math.floor(availW / itemCount));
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

  // Mobile M3 Expressive Floating Bottom Toolbar + Squircle FAB (combined sticky height <= 12.6% < 15%)
  let mobileToolbar: MobileToolbarLayout | null = null;
  const mobileBottomPad = bp === 'mobile' ? 78 : 0;
  if (bp === 'mobile') {
    const tbH = 54;
    const tbY = h - tbH - 12;
    const fabSize = 54;
    const fabX = w - 16 - fabSize;
    const tbPillX = 16;
    const tbPillW = Math.max(200, fabX - tbPillX - 10);
    const tbSpecs: readonly { label: string; navIndex: number }[] = [
      { label: 'Home', navIndex: 0 },
      { label: 'framefx', navIndex: 1 },
      { label: 'Core', navIndex: 2 },
      { label: 'F7', navIndex: 4 },
    ];
    const innerPad = 5;
    const tabW = Math.floor((tbPillW - innerPad * 2) / tbSpecs.length);
    const tabs: MobileToolbarTab[] = tbSpecs.map((spec, i) => ({
      label: spec.label,
      navIndex: spec.navIndex,
      rect: {
        x: tbPillX + innerPad + i * tabW,
        y: tbY + 5,
        w: i === tbSpecs.length - 1 ? tbPillW - innerPad * 2 - tabW * (tbSpecs.length - 1) : tabW,
        h: tbH - 10,
      },
    }));
    mobileToolbar = {
      pill: { x: tbPillX, y: tbY, w: tbPillW, h: tbH },
      tabs,
      fab: { x: fabX, y: tbY, w: fabSize, h: fabSize },
    };
  }

  // ---- Act 1: Hero & POCO F7 (~180vh desktop, snappy ~110vh mobile) ----
  const heroStart = 0;
  const heroScrollSpan = bp === 'mobile' ? Math.round(h * 1.1) : Math.round(h * 1.8);
  const heroEnd = heroStart + heroScrollSpan;

  const topSafe = navTop + navH + (bp === 'mobile' ? 14 : 28);
  let heroLeft: Rect;
  let phoneStage: Rect;
  let primaryCta: Rect;
  let secondaryCta: Rect;
  let sandboxBtn: Rect;
  let sandboxPentasBtn: Rect;
  let proofStrip: Rect | null = null;

  if (bp === 'desktop') {
    const leftW = Math.round(contentW * 0.47);
    const rightW = contentW - leftW - 36;
    const stageH = Math.max(500, h - topSafe - 32);
    heroLeft = { x: contentX, y: topSafe + Math.round(stageH * 0.14), w: leftW, h: 376 };
    phoneStage = { x: contentX + leftW + 36, y: topSafe, w: rightW, h: stageH };
    // M3 Expressive Connected Button Group (3px seam)
    primaryCta = { x: heroLeft.x, y: heroLeft.y + 220, w: 208, h: 54 };
    secondaryCta = { x: primaryCta.x + primaryCta.w + 3, y: heroLeft.y + 220, w: 132, h: 54 };
    proofStrip = { x: heroLeft.x, y: primaryCta.y + primaryCta.h + 34, w: Math.min(480, leftW), h: 58 };
    // Connected Dual-Demo Dock inside Hardware Showcase Card (Laras Studio + Pentas HUD, 3px seam)
    const dockX = phoneStage.x + 14;
    const dockW = phoneStage.w - 28;
    const dockY = phoneStage.y + phoneStage.h - 14 - 62;
    const halfW = Math.floor((dockW - 3) / 2);
    sandboxBtn = { x: dockX, y: dockY, w: halfW, h: 62 };
    sandboxPentasBtn = { x: dockX + halfW + 3, y: dockY, w: dockW - halfW - 3, h: 62 };
  } else if (bp === 'tablet') {
    const leftW = Math.round(contentW * 0.50);
    const rightW = contentW - leftW - 24;
    const stageH = Math.max(460, h - topSafe - 32);
    heroLeft = { x: contentX, y: topSafe + 56, w: leftW, h: 340 };
    phoneStage = { x: contentX + leftW + 24, y: topSafe, w: rightW, h: stageH };
    primaryCta = { x: heroLeft.x, y: heroLeft.y + 214, w: 194, h: 50 };
    secondaryCta = { x: primaryCta.x + primaryCta.w + 3, y: heroLeft.y + 214, w: 118, h: 50 };
    proofStrip = { x: heroLeft.x, y: primaryCta.y + primaryCta.h + 26, w: leftW, h: 56 };
    const dockX = phoneStage.x + 12;
    const dockW = phoneStage.w - 24;
    const dockY = phoneStage.y + phoneStage.h - 12 - 58;
    const halfW = Math.floor((dockW - 3) / 2);
    sandboxBtn = { x: dockX, y: dockY, w: halfW, h: 58 };
    sandboxPentasBtn = { x: dockX + halfW + 3, y: dockY, w: dockW - halfW - 3, h: 58 };
  } else {
    heroLeft = { x: contentX, y: topSafe, w: contentW, h: 198 };
    const ctaGap = 3; // M3 Expressive Connected Button Group seam
    const primaryW = Math.round((contentW - ctaGap) * 0.59);
    primaryCta = { x: heroLeft.x, y: heroLeft.y + 146, w: primaryW, h: 48 };
    secondaryCta = {
      x: primaryCta.x + primaryCta.w + ctaGap,
      y: heroLeft.y + 146,
      w: Math.max(100, contentW - primaryW - ctaGap),
      h: 48,
    };
    const phoneTop = primaryCta.y + primaryCta.h + 14;
    const availPhoneH = Math.max(300, h - phoneTop - mobileBottomPad - 8);
    phoneStage = {
      x: contentX,
      y: phoneTop,
      w: contentW,
      h: Math.min(486, availPhoneH),
    };
    const dockX = phoneStage.x + 12;
    const dockW = phoneStage.w - 24;
    const dockY = phoneStage.y + phoneStage.h - 12 - 54;
    const halfW = Math.floor((dockW - 3) / 2);
    sandboxBtn = { x: dockX, y: dockY, w: halfW, h: 54 };
    sandboxPentasBtn = { x: dockX + halfW + 3, y: dockY, w: dockW - halfW - 3, h: 54 };
  }

  // ---- Act 2: System Architecture (Brisk ~290vh desktop, ~180vh mobile) ----
  const archStart = heroEnd + (bp === 'mobile' ? 32 : 48);
  const archSpan = bp === 'mobile' ? Math.round(h * 1.8) : Math.round(h * 2.9);
  const archEnd = archStart + archSpan;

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
          h: 42,
        });
      }
      const schematicH = Math.round(Math.min(252, availH * 0.42));
      const schematicY = stageTop + 54;
      return {
        rightSchematic: { x: contentX, y: schematicY, w: contentW, h: schematicH },
        leftPanel: {
          x: contentX,
          y: schematicY + schematicH + 20,
          w: contentW,
          h: Math.max(170, availH - schematicH - 74),
        },
        chapterTabs: tabs,
      };
    }
  };

  const archStage = makeSplitStage(4);

  // ---- Act 3: Privacy & Attestation (~235vh desktop, ~150vh mobile) ----
  const privacyStart = archEnd + (bp === 'mobile' ? 36 : 56);
  const privacySpan = bp === 'mobile' ? Math.round(h * 1.5) : Math.round(h * 2.35);
  const privacyEnd = privacyStart + privacySpan;
  const privacyStage = makeSplitStage(3);

  // ---- Act 4: Subsystems Bento Grid (Calm, Tight Cards) ----
  const bentoStart = privacyEnd + 76;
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

  // ---- Lepas 120 FPS Compatibility Table (Clean Material 3 Data Table) ----
  const lepasHeaderY = bentoEnd + 68;
  const lepasTableTop = lepasHeaderY + (bp === 'mobile' ? 56 : 52);
  const lepasHeaderRowH = bp === 'mobile' ? 40 : 44;
  const lepasRowH = bp === 'mobile' ? 54 : 50;
  const lepasHeaderRow: Rect = {
    x: contentX,
    y: lepasTableTop,
    w: contentW,
    h: lepasHeaderRowH,
  };
  const lepasRows: Rect[] = [];
  let lepasCurY = lepasTableTop + lepasHeaderRowH;
  for (let i = 0; i < LEPAS_SUPPORTED_GAMES.length; i++) {
    lepasRows.push({ x: contentX, y: lepasCurY, w: contentW, h: lepasRowH });
    lepasCurY += lepasRowH;
  }
  const lepasTableRect: Rect = {
    x: contentX,
    y: lepasTableTop,
    w: contentW,
    h: lepasCurY - lepasTableTop,
  };
  const lepasEndY = lepasCurY + 28;

  // ---- Act 5: Security Model (Android 17 M3 Expressive Grouped Cards, 3px gap) ----
  const securityStart = lepasEndY + 56;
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

  // ---- Act 6: POCO F7 Release & Source (M3 Expressive Connected Actions + Grouped Repo List) ----
  const releasesStart = securityEnd + 72;
  const releasesHeaderY = releasesStart;
  const releaseCardY = releasesStart + 58;
  const releaseCardH = bp === 'mobile' ? 264 : 204;
  const releaseCard: Rect = { x: contentX, y: releaseCardY, w: contentW, h: releaseCardH };

  const btnY = bp === 'mobile' ? releaseCardY + 148 : releaseCardY + 130;
  const downloadBtn: Rect = {
    x: contentX + (bp === 'mobile' ? 20 : 32),
    y: btnY,
    w: bp === 'mobile' ? contentW - 40 : 208,
    h: 46,
  };
  const copyShaBtn: Rect =
    bp === 'mobile'
      ? { x: contentX + 20, y: btnY + 46 + 3, w: contentW - 40, h: 46 }
      : { x: downloadBtn.x + downloadBtn.w + 3, y: btnY, w: 180, h: 46 };

  const reposHeaderY = releaseCardY + releaseCardH + 48;
  const repoRows: Rect[] = [];
  let ry = reposHeaderY + 38;
  const repoRowH = bp === 'mobile' ? 76 : 60;
  const repoGap = 3; // Android 17 M3 Expressive Grouped List Card seam
  const safeRepoCount = Math.max(1, repoCount);
  for (let i = 0; i < safeRepoCount; i++) {
    repoRows.push({ x: contentX, y: ry, w: contentW, h: repoRowH });
    ry += repoRowH + (i < safeRepoCount - 1 ? repoGap : 0);
  }
  const releasesEnd = ry + 32;

  // ---- Act 7: Quiet Zero-Pill Footer ----
  const footerStart = releasesEnd + 24;
  const footerDividerY = footerStart;
  const footerContentY = footerStart + 28;
  const footerH = bp === 'mobile' ? 148 + mobileBottomPad : 104;

  const telemetryW = bp === 'mobile' ? contentW : 368;
  const telemetryPill: Rect =
    bp === 'mobile'
      ? { x: contentX, y: footerContentY + 84, w: telemetryW, h: 32 }
      : { x: contentX + contentW - telemetryW, y: footerContentY + 2, w: telemetryW, h: 32 };

  const githubBtn: Rect =
    bp === 'mobile'
      ? { x: contentX, y: footerContentY + 44, w: 184, h: 34 }
      : { x: contentX, y: footerContentY + 28, w: 184, h: 28 };

  const totalHeight = footerStart + footerH + 24;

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

  const navScrollTargets = [
    0,
    archStart,
    privacyStart,
    bentoStart - 88,
    releasesStart - 88,
  ];

  return {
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
      modeToggle,
      compact,
    },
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
      proofStrip,
    },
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
      reposHeaderY,
      repoRows,
    },
    footer: {
      y: footerContentY,
      dividerY: footerDividerY,
      githubBtn,
      telemetryPill,
    },
    modal,
    mobileToolbar,
    navScrollTargets,
  };
}

export function buildHitTargets(
  layout: PageLayout,
  repos: readonly { readonly url: string }[],
  modalOpen: boolean,
): HitTarget[] {
  const targets: HitTarget[] = [];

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
    targets.push({
      id: 'mobile-fab',
      kind: 'sandbox-launch',
      rect: layout.mobileToolbar.fab,
      fixed: true,
      cursor: 'pointer',
    });
  }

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
  for (let i = 0; i < layout.releases.repoRows.length; i++) {
    targets.push({
      id: `repo-${i}`,
      kind: 'repo-row',
      rect: layout.releases.repoRows[i],
      fixed: false,
      index: i,
      url: repos[i]?.url ?? 'https://github.com/Yasvara',
      cursor: 'pointer',
    });
  }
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
): HitTarget | null {
  if (modalOpen) {
    for (const t of targets) {
      if (t.id === 'modal-backdrop') continue;
      if (pointInRect(clientX, clientY, t.rect)) return t;
    }
    if (!pointInRect(clientX, clientY, layout.modal.sheet)) {
      return targets.find((t) => t.id === 'modal-backdrop') ?? null;
    }
    return null;
  }

  for (const t of targets) {
    if (t.fixed && pointInRect(clientX, clientY, t.rect)) {
      return t;
    }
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
  const heroPhone: Rect = {
    x: layout.hero.phoneStage.x,
    y: layout.hero.phoneStage.y + pinnedHeroOffsetY,
    w: layout.hero.phoneStage.w,
    h: layout.hero.phoneStage.h,
  };
  if (pointInRect(clientX, clientY, heroPhone)) {
    return { id: 'phone-drag', kind: 'phone-drag', rect: heroPhone, fixed: true, cursor: 'grab' };
  }

  if (archVisible) {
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

  if (privacyVisible) {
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
