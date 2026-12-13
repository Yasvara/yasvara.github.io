import { evaluateStaggerReveal } from '../../engine/kacaEngine';
import type { Rect } from '../../engine/layout';
import { withAlpha } from '../../engine/m3Color';
import { lerpRgba } from '../../engine/motionPrimitives';
import { SdfIconId, SdfShapeType } from '../../engine/sdfBatch';
import type { TextStyle } from '../../engine/textEngine';
import { WALLPAPER_THEMES } from '../../engine/wallpaperEngine';
import {
  WALLPAPER_FEED_FILTERS,
  WALLPAPER_VIEW_MODES,
  WallpaperFeedFilter,
  WallpaperFeedItem,
  WallpaperViewMode,
} from '../../engine/wallpaperFeed';
import { drawCenteredIconLabel, YasvaraRenderContext } from '../appContext';
import { FONT_BTN, FONT_MONO_SM } from '../appTypography';

export interface WallpaperExploreRenderState {
  readonly viewMode: WallpaperViewMode;
  readonly filter: WallpaperFeedFilter;
  readonly items: readonly WallpaperFeedItem[];
}

export interface WallpaperExploreCardSlot {
  readonly index: number;
  readonly item: WallpaperFeedItem;
  readonly rect: Rect;
  readonly radius: number;
  readonly hover: number;
}

/**
 * Renders the unified Explore | Studio segmented switcher at the top of the Wallpapers page.
 */
export function pushWallpaperModeBar(
  ctx: YasvaraRenderContext,
  viewMode: WallpaperViewMode,
  studioActiveLabel?: string,
): void {
  const we = ctx.layout.wallpaperExplore;
  const sy = ctx.scrollY;
  const bp = ctx.layout.breakpoint;
  const p = ctx.palette;
  const rev = evaluateStaggerReveal(ctx.tabRevealProgress, 0);
  const offY = -sy + rev.translateY;
  const barY = we.modeBar.y + offY;
  if (barY + we.modeBar.h < -40 || barY > ctx.viewportH + 40) return;

  const isLight = p.mode === 'light';
  const trackFill = isLight ? withAlpha(p.surfaceContainer, 0.78) : withAlpha(p.surfaceContainerLow, 0.88);
  const strokeIdle = withAlpha(p.outlineVariant, isLight ? 0.56 : 0.48);

  ctx.sdf.push({
    x: we.modeBar.x,
    y: barY,
    w: we.modeBar.w,
    h: we.modeBar.h,
    radius: we.modeBar.h * 0.5,
    borderWidth: 1,
    fill: trackFill,
    stroke: strokeIdle,
    glass: 0.88,
  });

  for (let i = 0; i < we.modeTabs.length; i++) {
    const tr = we.modeTabs[i];
    const tryY = tr.y + offY;
    const spec = WALLPAPER_VIEW_MODES[i];
    const active = viewMode === spec.id;
    const hov = ctx.getHover(`wp-view-mode-${i}`);
    if (!active && hov > 0.02) {
      ctx.pushInteractivePill(
        `wp-view-mode-${i}`,
        tr.x,
        tryY,
        tr.w,
        tr.h,
        tr.h * 0.5,
        withAlpha(p.surfaceContainerLowest, (isLight ? 0.62 : 0.28) * hov),
        undefined,
        0,
        0,
      );
    }
  }

  ctx.pushLiquidBarCapsule('wp-view-mode', we.modeTabs, offY, {
    fill: p.primary,
    glass: 0.94,
    thickGlass: 0.9,
    maxStretchPx: 96,
    radius: (we.modeTabs[0]?.h ?? 32) * 0.5,
  });

  for (let i = 0; i < we.modeTabs.length; i++) {
    const tr = we.modeTabs[i];
    const tryY = tr.y + offY;
    const spec = WALLPAPER_VIEW_MODES[i];
    const active = viewMode === spec.id;
    const hov = ctx.getHover(`wp-view-mode-${i}`);
    ctx.text.drawText(
      spec.label,
      tr.x + tr.w * 0.5,
      tryY + (tr.h - 13) * 0.5,
      { family: 'sans', weight: active ? 700 : 600, size: 13 },
      active ? p.onPrimary : lerpRgba(p.onSurfaceVariant, p.onSurface, hov),
      'center',
    );
  }

  // Subtle context hint beside switcher in Studio desktop mode
  if (viewMode === 'studio' && bp !== 'mobile' && studioActiveLabel) {
    const hintX = we.modeBar.x + we.modeBar.w + 16;
    const maxHintW = Math.max(120, ctx.layout.contentX + ctx.layout.contentW - hintX);
    ctx.text.drawText(
      `Editing ${studioActiveLabel}  ·  Switch to Explore anytime to browse all ${WALLPAPER_THEMES.length} styles`,
      hintX,
      barY + (we.modeBar.h - 12.5) * 0.5,
      { family: 'sans', weight: 500, size: 12.5 },
      p.onSurfaceVariant,
      'left',
      maxHintW,
    );
  }
}

/**
 * Renders the default Endless Wallpaper Explore Grid chrome (filter chips, shuffle, card frames, Load More)
 * and returns visible portrait card slots to be painted by GenerativeWallpaperRenderer in Layer 1B.
 */
export function pushWallpaperExploreUI(
  ctx: YasvaraRenderContext,
  state: WallpaperExploreRenderState,
): readonly WallpaperExploreCardSlot[] {
  const we = ctx.layout.wallpaperExplore;
  const sy = ctx.scrollY;
  const viewportH = ctx.viewportH;
  const bp = ctx.layout.breakpoint;
  const p = ctx.palette;
  const rev = evaluateStaggerReveal(ctx.tabRevealProgress, 1);
  const offY = -sy + rev.translateY;

  pushWallpaperModeBar(ctx, state.viewMode);

  if (we.sectionEnd + offY < -80 || we.sectionTop + offY > viewportH + 80) {
    return [];
  }

  const isLight = p.mode === 'light';
  const controlFill = isLight ? withAlpha(p.surfaceContainerLowest, 0.84) : withAlpha(p.surfaceContainerHigh, 0.86);
  const controlHoverFill = isLight ? withAlpha(p.surfaceContainerLow, 0.96) : withAlpha(p.surfaceContainerHighest, 0.96);
  const strokeIdle = withAlpha(p.outlineVariant, isLight ? 0.56 : 0.48);

  // 1. Engine Filter Chips (All | Expressive | Paper | Glass | Caustic)
  const mobileChipLabels: Record<WallpaperFeedFilter, string> = {
    all: 'All',
    expressive: 'M3E',
    paper: 'Paper',
    glass: 'Glass',
    caustic: 'Caustic',
  };
  for (let i = 0; i < we.filterChips.length; i++) {
    const r = we.filterChips[i];
    const ry = r.y + offY;
    const spec = WALLPAPER_FEED_FILTERS[i];
    const active = state.filter === spec.id;
    const hov = ctx.getHover(`wp-feed-filter-${i}`);
    ctx.pushInteractivePill(
      `wp-feed-filter-${i}`,
      r.x,
      ry,
      r.w,
      r.h,
      r.h * 0.5,
      active ? p.secondaryContainer : lerpRgba(controlFill, controlHoverFill, hov),
      active ? withAlpha(p.primary, isLight ? 0.65 : 0.58) : strokeIdle,
      active ? 1.4 : 1,
      active ? 0.55 : 0.78,
    );
    const label = bp === 'mobile' ? mobileChipLabels[spec.id] : spec.label;
    ctx.text.drawText(
      label,
      r.x + r.w * 0.5,
      ry + (r.h - (bp === 'mobile' ? 11.5 : 12.5)) * 0.5,
      { family: 'sans', weight: active ? 700 : 500, size: bp === 'mobile' ? 11.5 : 12.5 },
      active ? p.onSecondaryContainer : p.onSurface,
      'center',
      r.w - 8,
    );
  }

  // 2. Shuffle Feed Button
  const sh = we.shuffleBtn;
  const shY = sh.y + offY;
  const shHov = ctx.getHover('wp-feed-shuffle');
  ctx.pushInteractivePill(
    'wp-feed-shuffle',
    sh.x,
    shY,
    sh.w,
    sh.h,
    sh.h * 0.5,
    lerpRgba(p.secondaryContainer, p.primaryContainer, shHov),
    withAlpha(p.primary, 0.34),
    1,
    0.86,
  );
  drawCenteredIconLabel(
    ctx,
    sh,
    offY,
    SdfIconId.Glass,
    13,
    'Shuffle',
    { family: 'sans', weight: 600, size: bp === 'mobile' ? 12 : 12.5 },
    p.onSecondaryContainer,
    'wp-feed-shuffle',
    6,
  );

  // 3. Editorial Status Subline
  const activeFilterSpec = WALLPAPER_FEED_FILTERS.find((f) => f.id === state.filter) ?? WALLPAPER_FEED_FILTERS[0];
  const styleCount = state.filter === 'all' ? WALLPAPER_THEMES.length : 6;
  const statusLeft =
    bp === 'mobile'
      ? `${state.items.length} wallpapers · Tap to customize`
      : `${state.items.length} endless ${activeFilterSpec.id === 'all' ? 'procedural' : activeFilterSpec.label.toLowerCase()} wallpapers  ·  ${styleCount} shader styles  ·  Click any card to open in Studio`;
  const statusMaxW = bp === 'mobile' ? Math.max(120, sh.x - ctx.layout.contentX - 10) : ctx.layout.contentW;
  ctx.text.drawText(
    statusLeft,
    ctx.layout.contentX + 2,
    we.statusRowY + offY,
    { family: 'sans', weight: 500, size: bp === 'mobile' ? 11.5 : 12.5 },
    p.onSurfaceVariant,
    'left',
    statusMaxW,
  );

  // 4. Portrait Wallpaper Gallery Cards (Base placeholder frame + visible slot collection)
  const visibleSlots: WallpaperExploreCardSlot[] = [];
  const cardRadius = bp === 'mobile' ? 16 : 20;
  const count = Math.min(state.items.length, we.cards.length);
  for (let i = 0; i < count; i++) {
    const r = we.cards[i];
    const hov = ctx.getHover(`wp-feed-card-${i}`);
    const liftY = -hov * 3;
    const screenRect: Rect = {
      x: r.x,
      y: r.y + offY + liftY,
      w: r.w,
      h: r.h,
    };
    if (screenRect.y + screenRect.h < -80 || screenRect.y > viewportH + 120) continue;

    // Subtle tinted card backing visible during 1-frame lazy FBO bake
    ctx.sdf.push({
      x: screenRect.x,
      y: screenRect.y,
      w: screenRect.w,
      h: screenRect.h,
      radius: cardRadius,
      borderWidth: 1,
      fill: isLight ? withAlpha(p.surfaceContainerLow, 0.92) : withAlpha(p.surfaceContainer, 0.92),
      stroke: hov > 0.05 ? withAlpha(p.primary, 0.72) : strokeIdle,
      glass: 0,
    });

    visibleSlots.push({
      index: i,
      item: state.items[i],
      rect: screenRect,
      radius: cardRadius,
      hover: hov,
    });
  }

  // 5. Load More Button below the endless grid
  const lm = we.loadMoreBtn;
  const lmY = lm.y + offY;
  if (lmY + lm.h > -40 && lmY < viewportH + 60) {
    const lmHov = ctx.getHover('wp-feed-load-more');
    ctx.pushInteractivePill(
      'wp-feed-load-more',
      lm.x,
      lmY,
      lm.w,
      lm.h,
      lm.h * 0.5,
      lerpRgba(controlFill, p.primaryContainer, lmHov),
      lerpRgba(strokeIdle, withAlpha(p.primary, 0.62), lmHov),
      1.2,
      0.88,
    );
    ctx.text.drawText(
      'Load More Wallpapers',
      lm.x + lm.w * 0.5,
      lmY + (lm.h - 13.5) * 0.5,
      FONT_BTN,
      lerpRgba(p.onSurface, p.onPrimaryContainer, lmHov),
      'center',
    );
  }

  return visibleSlots;
}

/**
 * Draws crisp editorial frames and high-contrast bottom caption plates over rendered Explore grid cards.
 */
export function renderWallpaperExploreOverlays(
  ctx: YasvaraRenderContext,
  slots: readonly WallpaperExploreCardSlot[],
): number {
  if (slots.length === 0) return 0;
  const bp = ctx.layout.breakpoint;
  const p = ctx.palette;
  const isDark = p.mode === 'dark';
  const captionH = bp === 'mobile' ? 46 : 50;

  ctx.sdf.begin();
  for (const slot of slots) {
    const { rect, radius, hover, item } = slot;
    // Bottom high-contrast translucent caption plate matching the card's bottom rounded corners
    const capY = rect.y + rect.h - captionH;
    ctx.sdf.push({
      x: rect.x,
      y: capY,
      w: rect.w,
      h: captionH,
      shapeType: SdfShapeType.PerCornerRect,
      extra0: 0,
      extra1: 0,
      extra2: radius,
      extra3: radius,
      borderWidth: 0,
      fill: [0.05, 0.07, 0.06, 0.72 + hover * 0.12],
      glass: 0,
    });
    // Subtle top hairline divider on caption plate
    ctx.sdf.push({
      x: rect.x + 1,
      y: capY,
      w: rect.w - 2,
      h: 1,
      radius: 0,
      fill: [1, 1, 1, 0.16],
      glass: 0,
    });
    // Crisp outer rim bezel around card
    ctx.sdf.push({
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      radius,
      borderWidth: hover > 0.05 ? 1.8 : 1.0,
      fill: [0, 0, 0, 0],
      stroke:
        hover > 0.05
          ? withAlpha(p.primary, 0.88)
          : isDark
            ? [1, 1, 1, 0.18]
            : [0.06, 0.08, 0.07, 0.16],
      glass: 0,
    });

    const padX = bp === 'mobile' ? 10 : 13;
    const textW = Math.max(60, rect.w - padX * 2 - (hover > 0.15 ? 36 : 0));
    const titleStyle: TextStyle = {
      family: 'sans',
      weight: 700,
      size: bp === 'mobile' ? 12 : 13,
    };
    const subStyle: TextStyle = {
      family: 'mono',
      weight: 500,
      size: bp === 'mobile' ? 9.5 : 10.5,
    };
    ctx.text.drawText(
      item.themeLabel,
      rect.x + padX,
      capY + (bp === 'mobile' ? 8 : 9),
      titleStyle,
      [0.98, 0.99, 0.98, 0.98],
      'left',
      textW,
    );
    ctx.text.drawText(
      bp === 'mobile' ? item.engineLabel : `${item.engineLabel} · ${item.seedCode}`,
      rect.x + padX,
      capY + (bp === 'mobile' ? 26 : 28),
      subStyle,
      [0.86, 0.91, 0.89, 0.82],
      'left',
      rect.w - padX * 2,
    );

    if (hover > 0.15 && bp !== 'mobile') {
      ctx.text.drawText(
        'Edit →',
        rect.x + rect.w - padX,
        capY + 10,
        FONT_MONO_SM,
        withAlpha([0.96, 0.99, 0.97, 1], hover),
        'right',
      );
    }
  }
  return ctx.sdf.flush(ctx.viewportW, ctx.viewportH, ctx.elapsedSec);
}
