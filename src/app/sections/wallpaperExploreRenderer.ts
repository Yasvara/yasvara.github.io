import { evaluateStaggerReveal } from '../../engine/kacaEngine';
import { computeWallpaperExploreStickyState, Rect } from '../../engine/layout';
import { withAlpha } from '../../engine/m3Color';
import { lerpRgba } from '../../engine/motionPrimitives';
import { SdfIconId, SdfShapeType } from '../../engine/sdfBatch';
import type { TextStyle } from '../../engine/textEngine';
import {
  hexToRgba,
  WALLPAPER_THEMES,
  WALLPAPER_TONE_MODES,
  WallpaperToneMode,
} from '../../engine/wallpaperEngine';
import {
  getStyleCountForFilter,
  WALLPAPER_EXPLORE_PALETTES,
  WALLPAPER_FEED_AUTO_SCROLL_MAX,
  WALLPAPER_FEED_FILTERS,
  WALLPAPER_VIEW_MODES,
  WallpaperExplorePaletteFilter,
  WallpaperFeedFilter,
  WallpaperFeedItem,
  WallpaperViewMode,
} from '../../engine/wallpaperFeed';
import { drawCenteredIconLabel, YasvaraRenderContext } from '../appContext';
import { FONT_MONO_SM } from '../appTypography';

export interface WallpaperExploreRenderState {
  readonly viewMode: WallpaperViewMode;
  readonly filter: WallpaperFeedFilter;
  readonly explorePalette: WallpaperExplorePaletteFilter;
  readonly exploreTone: WallpaperToneMode;
  readonly items: readonly WallpaperFeedItem[];
  readonly stickyCollapsed: boolean;
  readonly searchQuery: string;
  readonly searchFocused: boolean;
  readonly savedOnly: boolean;
  readonly savedThemeIds: ReadonlySet<string>;
  readonly feedRevealProgress: number;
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
  studioEngineLabel?: string,
  studioActiveLabel?: string,
  customOffY?: number,
  glassScale = 1,
): void {
  const we = ctx.layout.wallpaperExplore;
  const sy = ctx.scrollY;
  const bp = ctx.layout.breakpoint;
  const p = ctx.palette;
  const rev = evaluateStaggerReveal(ctx.tabRevealProgress, 0);
  const offY = customOffY !== undefined ? customOffY : -sy + rev.translateY;
  const barY = we.modeBar.y + offY;
  if (barY + we.modeBar.h < -40 || barY > ctx.viewportH + 40) return;

  const isLight = p.mode === 'light';
  const trackFill = isLight
    ? withAlpha(p.surfaceContainer, 0.78 + (1 - glassScale) * 0.16)
    : withAlpha(p.surfaceContainerLow, 0.88 + (1 - glassScale) * 0.08);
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
    glass: 0.88 * glassScale,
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
    glass: 0.94 * glassScale,
    thickGlass: 0.9 * glassScale,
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

  if (viewMode === 'studio' && bp !== 'mobile' && studioActiveLabel) {
    const hintX = we.modeBar.x + we.modeBar.w + 16;
    const maxHintW = Math.max(120, ctx.layout.contentX + ctx.layout.contentW - hintX);
    const familyPrefix = studioEngineLabel || 'Studio';
    ctx.text.drawText(
      `${familyPrefix} · ${studioActiveLabel}  ·  ${WALLPAPER_THEMES.length} modular shaders`,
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
 * Layer 1 (scrollable): Renders the Editorial Status Subline, Portrait Gallery Card Shells,
 * and Whisper-Quiet Infinite Scroll Footer. Cards pass smoothly beneath the sticky Kaca toolbar.
 */
export function pushWallpaperExploreGrid(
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

  if (we.sectionEnd + offY < -80 || we.sectionTop + offY > viewportH + 80) {
    return [];
  }

  const isLight = p.mode === 'light';
  const strokeIdle = withAlpha(p.outlineVariant, isLight ? 0.52 : 0.34);

  // Editorial Status Subline
  const activeFilterSpec = WALLPAPER_FEED_FILTERS.find((f) => f.id === state.filter) ?? WALLPAPER_FEED_FILTERS[0];
  const styleCount = getStyleCountForFilter(state.filter, state.searchQuery, state.savedOnly, state.savedThemeIds);
  const toneLabel =
    state.exploreTone === 'auto'
      ? `${p.mode === 'dark' ? 'Dark' : 'Light'} (Auto)`
      : state.exploreTone === 'dark'
        ? 'Dark'
        : 'Light';
  const trimmedQ = state.searchQuery.trim();
  const statusLeft = state.savedOnly
    ? bp === 'mobile'
      ? `${styleCount} saved · ${toneLabel}`
      : `${styleCount} saved shader${styleCount === 1 ? '' : 's'} in ${activeFilterSpec.label}${trimmedQ ? ` matching "${trimmedQ}"` : ''}  ·  ${toneLabel} tone`
    : trimmedQ.length > 0
      ? bp === 'mobile'
        ? `${styleCount} matches for "${trimmedQ}"`
        : `${styleCount} matching shader${styleCount === 1 ? '' : 's'} for "${trimmedQ}" in ${activeFilterSpec.label}  ·  ${toneLabel} tone`
      : bp === 'mobile'
        ? `${styleCount} shaders · ${activeFilterSpec.mobileLabel} · ${toneLabel}`
        : `${styleCount} WebGL2 shaders in ${activeFilterSpec.label}  ·  ${toneLabel} tone  ·  Select any wallpaper to customize in Studio`;
  const statusY = we.statusRowY + offY;
  if (statusY > -30 && statusY < viewportH + 30) {
    ctx.text.drawText(
      statusLeft,
      ctx.layout.contentX + 2,
      statusY,
      { family: 'sans', weight: 500, size: bp === 'mobile' ? 11.5 : 12.2 },
      p.onSurfaceVariant,
      'left',
      ctx.layout.contentW - 4,
    );
  }

  // Portrait Wallpaper Gallery Cards with Staggered Wave Reveal + Tactile Hover Elevation
  const visibleSlots: WallpaperExploreCardSlot[] = [];
  const cardRadius = bp === 'mobile' ? 16 : 20;
  const count = Math.min(state.items.length, we.cards.length);
  if (count === 0) {
    const emptyY = we.statusRowY + 42 + offY;
    ctx.sdf.push({
      x: ctx.layout.contentX,
      y: emptyY,
      w: ctx.layout.contentW,
      h: 136,
      radius: 22,
      borderWidth: 1,
      fill: isLight ? withAlpha(p.surfaceContainerLow, 0.86) : withAlpha(p.surfaceContainerLow, 0.9),
      stroke: strokeIdle,
      glass: 0.4,
    });
    const emptyTitle = state.savedOnly
      ? 'No saved wallpapers in this view yet'
      : `No shaders match "${trimmedQ}"`;
    const emptySub = state.savedOnly
      ? 'Click the top-right badge on any wallpaper card to bookmark it here'
      : 'Try another keyword like Borobudur, Ijen, Batik, Sumba, or clear search';
    ctx.text.drawText(
      emptyTitle,
      ctx.layout.contentX + ctx.layout.contentW * 0.5,
      emptyY + 42,
      { family: 'sans', weight: 700, size: 16 },
      p.onSurface,
      'center',
      ctx.layout.contentW - 40,
    );
    ctx.text.drawText(
      emptySub,
      ctx.layout.contentX + ctx.layout.contentW * 0.5,
      emptyY + 72,
      { family: 'sans', weight: 400, size: 13 },
      p.onSurfaceVariant,
      'center',
      ctx.layout.contentW - 40,
    );
  }
  for (let i = 0; i < count; i++) {
    const r = we.cards[i];
    const hov = ctx.getHover(`wp-feed-card-${i}`);
    const cardRev = evaluateStaggerReveal(state.feedRevealProgress, i % 8);
    const liftY = -hov * 5.5 + cardRev.translateY * 0.85;
    const screenRect: Rect = {
      x: r.x,
      y: r.y + offY + liftY,
      w: r.w,
      h: r.h,
    };
    if (screenRect.y + screenRect.h < -80 || screenRect.y > viewportH + 120) continue;

    // Soft layered elevation shadow on hover so lifted card detaches tactilely from the canvas
    if (hov > 0.02) {
      ctx.sdf.push({
        x: screenRect.x + 3,
        y: screenRect.y + 8 + hov * 3,
        w: screenRect.w - 6,
        h: screenRect.h - 2,
        radius: cardRadius,
        fill: withAlpha(p.scrim, (isLight ? 0.16 : 0.44) * hov),
        glass: 0,
      });
    }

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

  // Whisper-quiet Seamless Infinite Footer (ZERO Load More button!)
  const hintY = we.autoScrollHintY + offY;
  if (count > 0 && hintY > -40 && hintY < viewportH + 40) {
    const isConstrained = state.savedOnly || trimmedQ.length > 0;
    const atCap = state.items.length >= WALLPAPER_FEED_AUTO_SCROLL_MAX || (isConstrained && state.items.length >= styleCount);
    const hintText = isConstrained
      ? `Showing ${state.items.length} of ${styleCount} matching shader${styleCount === 1 ? '' : 's'}`
      : atCap
        ? `${state.items.length} curated pieces shown  ·  Tap Shuffle for a fresh gallery`
        : 'Endless gallery  ·  Scroll smoothly to reveal more styles';
    ctx.text.drawText(
      hintText,
      ctx.layout.contentX + ctx.layout.contentW * 0.5,
      hintY,
      { family: 'mono', weight: 500, size: 11.5 },
      withAlpha(p.onSurfaceVariant, 0.78),
      'center',
      ctx.layout.contentW,
    );
  }

  return visibleSlots;
}

/**
 * Layer 2 (sticky Kaca overlay above scrolled wallpaper cards):
 * Renders the Explore controls seamlessly in-flow at scrollY=0, then pins them into a
 * frosted Kaca liquid glass command dock right below the floating navbar as you scroll!
 */
export function pushWallpaperExploreStickyToolbar(
  ctx: YasvaraRenderContext,
  state: WallpaperExploreRenderState,
): void {
  const we = ctx.layout.wallpaperExplore;
  const bp = ctx.layout.breakpoint;
  const p = ctx.palette;
  const rev = evaluateStaggerReveal(ctx.tabRevealProgress, 0);
  const sticky = computeWallpaperExploreStickyState(ctx.layout, ctx.scrollY, state.stickyCollapsed);
  const offY = sticky.offsetY + rev.translateY;

  const isLight = p.mode === 'light';
  const dockT = sticky.dockProgress;
  // Once pinned inside the frosted Kaca dock, inner controls drop their own backdrop glass
  // so they sit crisply ON TOP of the frosted dock veil instead of punching transparent holes
  // through to the dark/bright wallpaper cards scrolling beneath.
  const innerGlass = 1 - dockT;
  const trackFill = isLight
    ? withAlpha(p.surfaceContainer, 0.84 + dockT * 0.12)
    : withAlpha(p.surfaceContainerLow, 0.9 + dockT * 0.08);
  const controlFill = isLight
    ? withAlpha(p.surfaceContainerLowest, 0.88 + dockT * 0.1)
    : withAlpha(p.surfaceContainerHigh, 0.88 + dockT * 0.1);
  const controlHoverFill = isLight
    ? withAlpha(p.surfaceContainerLow, 0.96)
    : withAlpha(p.surfaceContainerHighest, 0.96);
  const strokeIdle = withAlpha(p.outlineVariant, isLight ? 0.58 + dockT * 0.12 : 0.5 + dockT * 0.12);
  const activeFilterSpec = WALLPAPER_FEED_FILTERS.find((f) => f.id === state.filter) ?? WALLPAPER_FEED_FILTERS[0];
  const activePalSpec =
    WALLPAPER_EXPLORE_PALETTES.find((pl) => pl.id === state.explorePalette) ?? WALLPAPER_EXPLORE_PALETTES[0];

  // Frosted Kaca Floating Dock Container (fades in seamlessly as the bar pins below navbar)
  if (dockT > 0.01) {
    const t = dockT;
    const dr = sticky.dockRect;
    const dockRadius = bp === 'mobile' && sticky.collapsed ? dr.h * 0.5 : 22;
    // Soft elevation shadow beneath floating dock
    ctx.sdf.push({
      x: dr.x + 2,
      y: dr.y + 6,
      w: dr.w - 4,
      h: dr.h,
      radius: dockRadius,
      fill: withAlpha(p.scrim, (isLight ? 0.12 : 0.38) * t),
      glass: 0,
    });
    // Real Kaca frosted liquid glass refraction over the scrolling wallpaper cards
    ctx.sdf.push({
      x: dr.x,
      y: dr.y,
      w: dr.w,
      h: dr.h,
      radius: dockRadius,
      borderWidth: 1.0,
      fill: withAlpha(isLight ? p.surfaceContainerLowest : p.surfaceContainerHigh, 0.94 * t),
      stroke: withAlpha(p.outlineVariant, (isLight ? 0.68 : 0.58) * t),
      glass: 0.92 * t,
    });
    // Milky / obsidian frosted surface veil guarantees rock-solid WCAG AA+ contrast over any wallpaper
    ctx.sdf.push({
      x: dr.x + 1,
      y: dr.y + 1,
      w: Math.max(0, dr.w - 2),
      h: Math.max(0, dr.h - 2),
      radius: Math.max(0, dockRadius - 1),
      fill: withAlpha(isLight ? p.surfaceContainerLowest : p.surfaceContainer, (isLight ? 0.84 : 0.86) * t),
      glass: 0,
    });
  }

  // MOBILE COMPACT STICKY PILL BAR (48px razor-thin command bar while scrolling!)
  if (bp === 'mobile' && sticky.pinned && sticky.collapsed) {
    const tb = sticky.toggleBtn;
    const tbHov = ctx.getHover('wp-explore-sticky-toggle');
    ctx.pushInteractivePill(
      'wp-explore-sticky-toggle',
      tb.x,
      tb.y,
      tb.w,
      tb.h,
      tb.h * 0.5,
      lerpRgba(p.primaryContainer, p.secondaryContainer, tbHov * 0.5),
      withAlpha(p.primary, 0.45),
      1,
      0,
    );
    // Colorway mini swatch dot inside mobile filter trigger
    const dotSize = 11;
    const dotX = tb.x + 11;
    const dotY = tb.y + (tb.h - dotSize) * 0.5;
    if (activePalSpec.id === 'curated') {
      ctx.sdf.push({
        x: dotX,
        y: dotY,
        w: dotSize,
        h: dotSize,
        radius: dotSize * 0.5,
        borderWidth: 1.6,
        fill: hexToRgba('#D99B26', 1),
        stroke: hexToRgba('#1E6B7B', 1),
        glass: 0,
      });
    } else {
      const swatchFill = activePalSpec.id === 'site' || !activePalSpec.swatchHex ? p.primary : hexToRgba(activePalSpec.swatchHex, 1);
      ctx.sdf.push({
        x: dotX,
        y: dotY,
        w: dotSize,
        h: dotSize,
        radius: dotSize * 0.5,
        borderWidth: 1,
        fill: swatchFill,
        stroke: isLight ? [1, 1, 1, 0.8] : [0.06, 0.08, 0.07, 0.8],
        glass: 0,
      });
    }
    ctx.text.drawText(
      `${activeFilterSpec.mobileLabel} · Filters ▾`,
      dotX + dotSize + 7,
      tb.y + (tb.h - 12) * 0.5,
      { family: 'sans', weight: 700, size: 12 },
      p.onPrimaryContainer,
      'left',
      Math.max(48, tb.w - 32),
    );

    if (sticky.compactToneBtn) {
      const ct = sticky.compactToneBtn;
      const ctHov = ctx.getHover('wp-explore-compact-tone');
      const toneTxt = state.exploreTone === 'auto' ? 'Auto' : state.exploreTone === 'dark' ? 'Dark' : 'Light';
      ctx.pushInteractivePill(
        'wp-explore-compact-tone',
        ct.x,
        ct.y,
        ct.w,
        ct.h,
        ct.h * 0.5,
        lerpRgba(controlFill, controlHoverFill, ctHov),
        strokeIdle,
        1,
        0,
      );
      ctx.text.drawText(
        toneTxt,
        ct.x + ct.w * 0.5,
        ct.y + (ct.h - 11.5) * 0.5,
        { family: 'sans', weight: 600, size: 11.5 },
        p.onSurface,
        'center',
      );
    }

    if (sticky.compactShuffleBtn) {
      const cs = sticky.compactShuffleBtn;
      const csHov = ctx.getHover('wp-feed-shuffle');
      ctx.pushInteractivePill(
        'wp-feed-shuffle',
        cs.x,
        cs.y,
        cs.w,
        cs.h,
        cs.h * 0.5,
        lerpRgba(p.secondaryContainer, p.primaryContainer, csHov),
        withAlpha(p.primary, 0.34),
        1,
        0,
      );
      drawCenteredIconLabel(
        ctx,
        cs,
        0,
        SdfIconId.Glass,
        12,
        'Mix',
        { family: 'sans', weight: 600, size: 11.5 },
        p.onSecondaryContainer,
        'wp-feed-shuffle',
        5,
      );
    }
    return;
  }

  // FULL OR COLLAPSED DESKTOP/TABLET BAR + IN-FLOW / EXPANDED MOBILE BAR
  const filtersVisible = we.filtersOpen && !sticky.collapsed;
  const hasCustomFilter = state.filter !== 'all' || state.explorePalette !== 'curated';
  pushWallpaperModeBar(ctx, state.viewMode, undefined, undefined, offY, innerGlass);

  // 0A. Dedicated Filter Drawer Toggle Button (present in-flow AND pinned on all breakpoints, zero overlap!)
  {
    const fb = we.filterToggleBtn;
    const fbY = fb.y + offY;
    const fbHov = ctx.getHover('wp-explore-sticky-toggle');
    const highlightFilter = filtersVisible || hasCustomFilter;
    ctx.pushInteractivePill(
      'wp-explore-sticky-toggle',
      fb.x,
      fbY,
      fb.w,
      fb.h,
      fb.h * 0.5,
      highlightFilter
        ? lerpRgba(p.primaryContainer, p.secondaryContainer, fbHov * 0.35)
        : lerpRgba(controlFill, controlHoverFill, fbHov),
      highlightFilter ? withAlpha(p.primary, isLight ? 0.45 : 0.55) : withAlpha(p.outlineVariant, isLight ? 0.5 : 0.36),
      1,
      (highlightFilter ? 0.72 : 0.36) * innerGlass,
    );
    const dotSize = bp === 'mobile' ? 10 : 11;
    const dotX = fb.x + (bp === 'mobile' ? 11 : 12);
    const dotY = fbY + (fb.h - dotSize) * 0.5;
    if (activePalSpec.id === 'curated') {
      ctx.sdf.push({
        x: dotX,
        y: dotY,
        w: dotSize,
        h: dotSize,
        radius: dotSize * 0.5,
        borderWidth: 1.6,
        fill: hexToRgba('#D99B26', 1),
        stroke: hexToRgba('#1E6B7B', 1),
        glass: 0,
      });
    } else {
      const swatchFill =
        activePalSpec.id === 'site' || !activePalSpec.swatchHex ? p.primary : hexToRgba(activePalSpec.swatchHex, 1);
      ctx.sdf.push({
        x: dotX,
        y: dotY,
        w: dotSize,
        h: dotSize,
        radius: dotSize * 0.5,
        borderWidth: 1,
        fill: swatchFill,
        stroke: isLight ? [1, 1, 1, 0.85] : [0.06, 0.08, 0.07, 0.82],
        glass: 0,
      });
    }
    const toggleLabel = filtersVisible
      ? bp === 'mobile'
        ? 'Hide Filters ▴'
        : 'Hide ▴'
      : bp === 'mobile'
        ? `Filters · ${activeFilterSpec.mobileLabel} ▾`
        : state.filter !== 'all'
          ? `${activeFilterSpec.mobileLabel} ▾`
          : 'Filters ▾';
    ctx.text.drawText(
      toggleLabel,
      dotX + dotSize + 7,
      fbY + (fb.h - 12) * 0.5,
      { family: 'sans', weight: highlightFilter ? 700 : 600, size: 12 },
      highlightFilter ? p.onPrimaryContainer : p.onSurface,
      'left',
      Math.max(40, fb.w - (dotSize + 24)),
    );
  }

  // 0B. Desktop & Tablet Quick Search in Row 1 (always accessible even when filter drawer is closed)
  if (bp !== 'mobile' && we.searchBar) {
    const sb = we.searchBar;
    const sbY = sb.y + offY;
    const sbHov = ctx.getHover('wp-explore-search');
    const blinkOn = Math.floor(ctx.elapsedSec * 2.2) % 2 === 0;
    ctx.pushInteractivePill(
      'wp-explore-search',
      sb.x,
      sbY,
      sb.w,
      sb.h,
      sb.h * 0.5,
      lerpRgba(controlFill, controlHoverFill, sbHov),
      state.searchFocused ? p.primary : withAlpha(p.outlineVariant, isLight ? 0.48 : 0.34),
      state.searchFocused ? 1.6 : 1,
      0.42 * innerGlass,
    );
    ctx.pushAnimatedIcon(
      SdfIconId.Search,
      sb.x + 17,
      sbY + sb.h * 0.5,
      13,
      state.searchFocused || state.searchQuery.length > 0 ? p.primary : p.onSurfaceVariant,
      'wp-explore-search',
    );
    const hasQuery = state.searchQuery.length > 0;
    const displayStr = hasQuery
      ? `${state.searchQuery}${state.searchFocused && blinkOn ? '|' : ''}`
      : state.searchFocused
        ? `${blinkOn ? '|' : ''}Search 174 shaders...`
        : 'Search 174 shaders...';
    ctx.text.drawText(
      displayStr,
      sb.x + 32,
      sbY + (sb.h - 12.2) * 0.5,
      { family: 'sans', weight: hasQuery ? 600 : 400, size: 12.2 },
      hasQuery ? p.onSurface : withAlpha(p.onSurfaceVariant, 0.82),
      'left',
      Math.max(40, sb.w - (hasQuery ? 60 : 42)),
    );
    if (hasQuery && we.searchClearBtn) {
      const cr = we.searchClearBtn;
      const crY = cr.y + offY;
      const crHov = ctx.getHover('wp-explore-search-clear');
      ctx.pushInteractivePill(
        'wp-explore-search-clear',
        cr.x,
        crY,
        cr.w,
        cr.h,
        cr.h * 0.5,
        withAlpha(p.onSurface, (isLight ? 0.08 : 0.14) + crHov * 0.1),
        undefined,
        0,
        0,
      );
      ctx.pushAnimatedIcon(SdfIconId.Close, cr.x + cr.w * 0.5, crY + cr.h * 0.5, 9.5, p.onSurfaceVariant, 'wp-explore-search-clear');
    }
  }

  // 0C. Saved Favorites Toggle (Row 1 on Desktop/Tablet, Row 2 on Mobile)
  {
    const sv = we.savedToggleBtn;
    const svY = sv.y + offY;
    const svHov = ctx.getHover('wp-explore-saved');
    const savedCount = state.savedThemeIds.size;
    ctx.pushInteractivePill(
      'wp-explore-saved',
      sv.x,
      svY,
      sv.w,
      sv.h,
      sv.h * 0.5,
      state.savedOnly ? p.primary : lerpRgba(controlFill, controlHoverFill, svHov),
      state.savedOnly ? withAlpha(p.primary, 0.85) : withAlpha(p.outlineVariant, isLight ? 0.48 : 0.34),
      state.savedOnly ? 1.2 : 1,
      (state.savedOnly ? 0.88 : 0.38) * innerGlass,
      state.savedOnly ? 0.88 * innerGlass : 0,
    );
    if (bp === 'mobile') {
      ctx.text.drawText(
        savedCount > 0 ? `Saved ${savedCount}` : 'Saved',
        sv.x + sv.w * 0.5,
        svY + (sv.h - 11.5) * 0.5,
        { family: 'sans', weight: state.savedOnly ? 700 : 600, size: 11.5 },
        state.savedOnly ? p.onPrimary : p.onSurface,
        'center',
      );
    } else {
      drawCenteredIconLabel(
        ctx,
        sv,
        offY,
        SdfIconId.Check,
        12,
        savedCount > 0 ? `Saved (${savedCount})` : 'Saved',
        { family: 'sans', weight: state.savedOnly ? 700 : 600, size: 12 },
        state.savedOnly ? p.onPrimary : p.onSurface,
        'wp-explore-saved',
        5,
      );
    }
  }

  // 1. Shuffle Gallery Button (Row 1 Desktop/Tablet, Row 2 Mobile)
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
    0.86 * innerGlass,
  );
  drawCenteredIconLabel(
    ctx,
    sh,
    offY,
    SdfIconId.Glass,
    12.5,
    bp === 'mobile' ? 'Mix' : 'Shuffle',
    { family: 'sans', weight: 600, size: bp === 'mobile' ? 11.5 : 12.5 },
    p.onSecondaryContainer,
    'wp-feed-shuffle',
    5,
  );

  // 2. Tone Segmented Switcher (Row 1 on Desktop/Tablet; inside Filter Drawer on Mobile)
  if (bp !== 'mobile' || filtersVisible) {
    const tb = we.toneBar;
    const tbY = tb.y + offY;
    ctx.sdf.push({
      x: tb.x,
      y: tbY,
      w: tb.w,
      h: tb.h,
      radius: tb.h * 0.5,
      borderWidth: 1,
      fill: trackFill,
      stroke: strokeIdle,
      glass: 0.86 * innerGlass,
    });
    for (let i = 0; i < we.toneTabs.length; i++) {
      const r = we.toneTabs[i];
      const ry = r.y + offY;
      const spec = WALLPAPER_TONE_MODES[i];
      const active = state.exploreTone === spec.id;
      const hov = ctx.getHover(`wp-explore-tone-${i}`);
      if (!active && hov > 0.02) {
        ctx.pushInteractivePill(
          `wp-explore-tone-${i}`,
          r.x,
          ry,
          r.w,
          r.h,
          r.h * 0.5,
          withAlpha(p.surfaceContainerLowest, (isLight ? 0.58 : 0.28) * hov),
          undefined,
          0,
          0,
        );
      }
    }
    ctx.pushLiquidBarCapsule('wp-explore-tone', we.toneTabs, offY, {
      fill: isLight ? [1, 1, 1, 0.98] : p.surfaceContainerHighest,
      stroke: withAlpha(p.primary, isLight ? 0.36 : 0.5),
      borderWidth: 1,
      glass: 0.65 * innerGlass,
      maxStretchPx: 72,
      radius: (we.toneTabs[0]?.h ?? 30) * 0.5,
    });
    for (let i = 0; i < we.toneTabs.length; i++) {
      const r = we.toneTabs[i];
      const ry = r.y + offY;
      const spec = WALLPAPER_TONE_MODES[i];
      const active = state.exploreTone === spec.id;
      const hov = ctx.getHover(`wp-explore-tone-${i}`);
      ctx.text.drawText(
        spec.label,
        r.x + r.w * 0.5,
        ry + (r.h - 12) * 0.5,
        { family: 'sans', weight: active ? 700 : 500, size: 12 },
        active ? p.primary : lerpRgba(p.onSurfaceVariant, p.onSurface, hov),
        'center',
      );
    }
  }

  // Stop here whenever the filter drawer is closed (both at scrollY=0 AND when pinned!)
  if (!filtersVisible) return;

  // 3. 17 Family Filter Chips (calmer matte hierarchy on inactive chips so active pill leads visually)
  const chipStrokeIdle = withAlpha(p.outlineVariant, isLight ? 0.44 + dockT * 0.1 : 0.28 + dockT * 0.12);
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
      11,
      active ? p.primary : lerpRgba(controlFill, controlHoverFill, hov),
      active ? withAlpha(p.primary, 0.85) : chipStrokeIdle,
      active ? 1.2 : 1,
      (active ? 0.92 : 0.24 + hov * 0.22) * innerGlass,
      active ? 0.92 * innerGlass : 0,
    );
    const label = bp === 'mobile' ? spec.mobileLabel : spec.label;
    ctx.text.drawText(
      label,
      r.x + r.w * 0.5,
      ry + (r.h - (bp === 'mobile' ? 11.5 : 12.5)) * 0.5,
      { family: 'sans', weight: active ? 700 : 500, size: bp === 'mobile' ? 11.5 : 12.5 },
      active ? p.onPrimary : p.onSurface,
      'center',
      r.w - 10,
    );
  }

  // 4. Frosted Colorway Swatch Rail (Curated + 12 Studio Colorways)
  const pb = we.paletteBar;
  const pbY = pb.y + offY;
  ctx.sdf.push({
    x: pb.x,
    y: pbY,
    w: pb.w,
    h: pb.h,
    radius: pb.h * 0.5,
    borderWidth: 1,
    fill: isLight
      ? withAlpha(p.surfaceContainerLowest, 0.82 + dockT * 0.14)
      : withAlpha(p.surfaceContainerLow, 0.86 + dockT * 0.12),
    stroke: strokeIdle,
    glass: 0.86 * innerGlass,
  });

  if (bp !== 'mobile') {
    ctx.text.drawText(
      'COLORWAY',
      pb.x + 18,
      pbY + (pb.h - 10.5) * 0.5,
      { family: 'mono', weight: 600, size: 10.5, letterSpacing: 0.75 },
      p.onSurfaceVariant,
      'left',
    );
  }

  for (let i = 0; i < we.paletteDots.length; i++) {
    const dr = we.paletteDots[i];
    const dry = dr.y + offY;
    const pal = WALLPAPER_EXPLORE_PALETTES[i];
    const active = state.explorePalette === pal.id;
    const hov = ctx.getHover(`wp-explore-palette-${i}`);
    const cx = dr.x + dr.w * 0.5;
    const cy = dry + dr.h * 0.5;

    if (active || hov > 0.05) {
      const ringSize = (bp === 'mobile' ? 22 : 24) + hov * 1.5;
      ctx.sdf.push({
        x: cx - ringSize * 0.5,
        y: cy - ringSize * 0.5,
        w: ringSize,
        h: ringSize,
        radius: ringSize * 0.5,
        borderWidth: active ? 1.8 : 1.1,
        fill: [0, 0, 0, 0],
        stroke: active ? p.primary : withAlpha(p.onSurface, 0.42 * hov),
        glass: 0,
      });
    }

    const dotSize = (bp === 'mobile' ? 15 : 17) + (active ? 0.8 : hov * 1.2);
    if (pal.id === 'curated') {
      ctx.sdf.push({
        x: cx - dotSize * 0.5,
        y: cy - dotSize * 0.5,
        w: dotSize,
        h: dotSize,
        radius: dotSize * 0.5,
        borderWidth: 2.2,
        fill: hexToRgba('#D99B26', 1),
        stroke: hexToRgba('#1E6B7B', 1),
        glass: 0,
      });
    } else {
      const fill = pal.id === 'site' || !pal.swatchHex ? p.primary : hexToRgba(pal.swatchHex, 1);
      ctx.sdf.push({
        x: cx - dotSize * 0.5,
        y: cy - dotSize * 0.5,
        w: dotSize,
        h: dotSize,
        radius: dotSize * 0.5,
        borderWidth: 1,
        fill,
        stroke: isLight ? [1, 1, 1, 0.85] : [0.06, 0.08, 0.07, 0.82],
        glass: 0,
      });
    }
  }

  if (bp !== 'mobile') {
    const palRightText =
      activePalSpec.id === 'curated'
        ? 'Curated Mix'
        : activePalSpec.id === 'site'
          ? 'Site M3 Accent'
          : activePalSpec.label;
    ctx.text.drawText(
      palRightText,
      pb.x + pb.w - 18,
      pbY + (pb.h - 11.5) * 0.5,
      { family: 'mono', weight: 600, size: 11.5 },
      p.onSurface,
      'right',
      160,
    );
  }

  // Mobile Expanded Sticky Drawer Footer ("Done ▴" collapse button)
  if (bp === 'mobile' && sticky.pinned && !sticky.collapsed) {
    const db = sticky.toggleBtn;
    const dbHov = ctx.getHover('wp-explore-sticky-toggle');
    ctx.pushInteractivePill(
      'wp-explore-sticky-toggle',
      db.x,
      db.y,
      db.w,
      db.h,
      db.h * 0.5,
      lerpRgba(p.primaryContainer, p.secondaryContainer, dbHov * 0.4),
      withAlpha(p.primary, 0.45),
      1,
      0,
    );
    ctx.text.drawText(
      'Hide Filters ▴',
      db.x + db.w * 0.5,
      db.y + (db.h - 12) * 0.5,
      { family: 'sans', weight: 700, size: 12 },
      p.onPrimaryContainer,
      'center',
    );
  }
}

/**
 * Draws crisp editorial frames and high-contrast bottom caption plates over rendered Explore grid cards.
 */
export function renderWallpaperExploreOverlays(
  ctx: YasvaraRenderContext,
  slots: readonly WallpaperExploreCardSlot[],
  savedThemeIds?: ReadonlySet<string>,
): number {
  if (slots.length === 0) return 0;
  const bp = ctx.layout.breakpoint;
  const p = ctx.palette;
  const isDark = p.mode === 'dark';
  const captionH = bp === 'mobile' ? 46 : 50;
  const favSize = bp === 'mobile' ? 28 : 30;
  const favInset = bp === 'mobile' ? 8 : 10;

  ctx.sdf.begin();
  for (const slot of slots) {
    const { rect, radius, hover, item, index } = slot;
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
    ctx.sdf.push({
      x: rect.x + 1,
      y: capY,
      w: rect.w - 2,
      h: 1,
      radius: 0,
      fill: [1, 1, 1, 0.16],
      glass: 0,
    });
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

    // Top-right Save/Favorite pill badge (always crisp when saved, subtle on hover/idle)
    const isSaved = savedThemeIds ? savedThemeIds.has(item.themeId) : false;
    const favHov = ctx.getHover(`wp-feed-fav-${index}`);
    const favVis = isSaved ? 1.0 : Math.max(bp === 'mobile' ? 0.56 : 0.38, hover * 0.92, favHov);
    if (favVis > 0.08) {
      const fx = rect.x + rect.w - favInset - favSize;
      const fy = rect.y + favInset;
      ctx.sdf.push({
        x: fx,
        y: fy,
        w: favSize,
        h: favSize,
        radius: favSize * 0.5,
        borderWidth: 1,
        fill: isSaved
          ? withAlpha(p.primary, 0.95)
          : [0.05, 0.07, 0.06, (0.58 + favHov * 0.28) * favVis],
        stroke: isSaved
          ? [1, 1, 1, 0.55]
          : [1, 1, 1, (0.24 + favHov * 0.36) * favVis],
        glass: 0,
      });
      if (isSaved) {
        ctx.sdf.pushIcon(
          SdfIconId.Check,
          fx + favSize * 0.5,
          fy + favSize * 0.5,
          12,
          p.onPrimary,
          0,
          undefined,
          false,
        );
      } else {
        const gemSize = 11 + favHov * 1.5;
        ctx.sdf.push({
          x: fx + (favSize - gemSize) * 0.5,
          y: fy + (favSize - gemSize) * 0.5,
          w: gemSize,
          h: gemSize,
          shapeType: SdfShapeType.ExpressiveMorph,
          morphFactor: 1.0,
          borderWidth: 1.4,
          fill: [0, 0, 0, 0],
          stroke: [1, 1, 1, (0.78 + favHov * 0.22) * favVis],
          glass: 0,
        });
      }
    }

    const padX = bp === 'mobile' ? 10 : 13;
    const textW = Math.max(60, rect.w - padX * 2 - (hover > 0.15 ? 42 : 0));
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
        'Studio →',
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
