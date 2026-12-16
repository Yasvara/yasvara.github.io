import { evaluateStaggerReveal } from '../../engine/kacaEngine';
import type { Rect } from '../../engine/layout';
import { RGBA, withAlpha } from '../../engine/m3Color';
import { lerpRgba } from '../../engine/motionPrimitives';
import { SdfIconId } from '../../engine/sdfBatch';
import { clamp } from '../../engine/spring';
import type { TextStyle } from '../../engine/textEngine';
import {
  buildThemePreviewConfig,
  computePreviewFrameRect,
  decodeDnaChromosome,
  encodeSeedCode,
  formatAspectRatio,
  getThemesForEngine,
  getWallpaperEngineSpec,
  hexToRgba,
  isRuntimeDnaStyle,
  serializeWallpaperConfig,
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
  WallpaperConfig,
  WallpaperExportSpec,
  WallpaperInspectorTab,
  WallpaperMotionMode,
  WallpaperOverlayMode,
} from '../../engine/wallpaperEngine';
import { drawCenteredIconLabel, YasvaraRenderContext } from '../appContext';
import { FONT_BTN, FONT_MONO_MD, FONT_MONO_SM } from '../appTypography';

export interface WallpaperStudioRenderState {
  readonly config: WallpaperConfig;
  readonly exportSpec: WallpaperExportSpec;
  readonly inspectorTab: WallpaperInspectorTab;
  readonly themePage: number;
  readonly history: readonly WallpaperConfig[];
  readonly appliedWallpaper: WallpaperConfig | null;
  readonly focusedField: null | 'seed' | 'width' | 'height';
  readonly editBuffer: string;
  readonly loopExportProgress: number | null;
  readonly seedCopied?: boolean;
}

export interface WallpaperThemeThumbnail {
  readonly rect: Rect;
  readonly radius: number;
  readonly config: WallpaperConfig;
}

export interface WallpaperStudioRenderResult {
  readonly previewFrame: Rect;
  readonly themeThumbnails: readonly WallpaperThemeThumbnail[];
}

export function pushWallpaperStudioUI(
  ctx: YasvaraRenderContext,
  state: WallpaperStudioRenderState,
): WallpaperStudioRenderResult | null {
  const wp = ctx.layout.wallpaperStudio;
  const sy = ctx.scrollY;
  const viewportH = ctx.viewportH;
  const bp = ctx.layout.breakpoint;
  const p = ctx.palette;
  const rev = evaluateStaggerReveal(ctx.tabRevealProgress, 1);
  const offY = -sy + rev.translateY;
  if (wp.sectionEnd + offY < -60 || wp.sectionTop + offY > viewportH + 60) {
    return null;
  }

  const cfg = state.config;
  const exp = state.exportSpec;
  const seedCode = encodeSeedCode(cfg.engine, cfg.seed, cfg.variant);
  const ratioStr = formatAspectRatio(exp.width, exp.height);
  const orientLabel = exp.width === exp.height ? 'Square' : exp.height > exp.width ? 'Portrait' : 'Landscape';
  const isLight = p.mode === 'light';
  const cardFill = isLight ? withAlpha(p.surfaceContainerLowest, 0.74) : withAlpha(p.surfaceContainerLow, 0.8);
  const controlFill = isLight ? withAlpha(p.surfaceContainerLowest, 0.84) : withAlpha(p.surfaceContainerHigh, 0.86);
  const controlHoverFill = isLight ? withAlpha(p.surfaceContainerLow, 0.94) : withAlpha(p.surfaceContainerHighest, 0.94);
  const strokeIdle = withAlpha(p.outlineVariant, isLight ? 0.56 : 0.48);
  const secLabelStyle: TextStyle = { family: 'mono', weight: 600, size: 11, letterSpacing: 0.7 };
  const blinkOn = Math.floor(ctx.elapsedSec * 2.2) % 2 === 0;

  // LEFT COLUMN: WYSIWYG STUDIO PLINTH + METADATA + MOTION TOGGLE + OVERLAY SWITCHER
  const stageRect: Rect = {
    x: wp.previewStage.x,
    y: wp.previewStage.y + offY,
    w: wp.previewStage.w,
    h: wp.previewStage.h,
  };
  ctx.sdf.push({
    x: stageRect.x,
    y: stageRect.y,
    w: stageRect.w,
    h: stageRect.h,
    radius: 26,
    borderWidth: 1,
    fill: cardFill,
    stroke: strokeIdle,
    glass: 0.92,
  });

  const previewPad = bp === 'mobile' ? 16 : 24;
  const previewFrame = computePreviewFrameRect(stageRect, exp.width, exp.height, previewPad);

  const metaY = wp.metaRowY + offY;
  const motionTag = cfg.motionMode === 'loop' ? ` · ${cfg.loopDuration}s Loop` : '';
  const dnaTag = isRuntimeDnaStyle(cfg.engine, cfg.variant)
    ? ` · ${decodeDnaChromosome(cfg.seed, cfg.variant).dnaSignatureLabel}`
    : '';
  const metaText =
    bp === 'mobile'
      ? `${exp.width}×${exp.height} · ${seedCode}${dnaTag}${motionTag}`
      : `${exp.width} × ${exp.height} · ${ratioStr} · ${seedCode}${dnaTag}${motionTag}`;
  const metaRightLimit =
    bp === 'mobile'
      ? stageRect.x + stageRect.w - 4
      : (wp.motionTabs[0]?.x ?? stageRect.x + stageRect.w) - 10;
  const metaVertOffset = bp === 'mobile' ? 2 : Math.round(((wp.overlayToggleTabs[0]?.h ?? 34) - 12) * 0.5);
  ctx.text.drawText(
    metaText,
    stageRect.x + 4,
    metaY + metaVertOffset,
    FONT_MONO_SM,
    p.onSurfaceVariant,
    'left',
    Math.max(80, metaRightLimit - stageRect.x - 4),
  );

  // Plinth Motion Switcher (Static | Live)
  for (let i = 0; i < wp.motionTabs.length; i++) {
    const r = wp.motionTabs[i];
    const ry = r.y + offY;
    const hov = ctx.getHover(`wp-motion-${i}`);
    const isFirst = i === 0;
    const isLast = i === wp.motionTabs.length - 1;
    ctx.pushInteractiveCorners(
      `wp-motion-${i}`,
      r.x,
      ry,
      r.w,
      r.h,
      isFirst ? 17 : 5,
      isLast ? 17 : 5,
      isLast ? 17 : 5,
      isFirst ? 17 : 5,
      lerpRgba(controlFill, controlHoverFill, hov),
      strokeIdle,
      1,
      0.84,
    );
  }
  ctx.pushLiquidBarCapsule('wp-motion', wp.motionTabs, offY, {
    fill: cfg.motionMode === 'loop' ? p.primary : p.secondaryContainer,
    stroke: withAlpha(p.primary, 0.48),
    borderWidth: 1,
    glass: 0.78,
    thickGlass: cfg.motionMode === 'loop' ? 0.92 : 0,
    maxStretchPx: 64,
    radius: 16,
    minWidth: 10,
  });
  for (let i = 0; i < wp.motionTabs.length; i++) {
    const r = wp.motionTabs[i];
    const ry = r.y + offY;
    const spec = WALLPAPER_MOTION_MODES[i];
    const active = cfg.motionMode === spec.id;
    const ink = active ? (cfg.motionMode === 'loop' ? p.onPrimary : p.onSecondaryContainer) : p.onSurface;
    ctx.text.drawText(
      spec.shortLabel,
      r.x + r.w * 0.5,
      ry + (r.h - 11.5) * 0.5,
      { family: 'sans', weight: active ? 700 : 500, size: 11.5 },
      ink,
      'center',
    );
  }

  // Plinth Overlay Switcher (Clean | Lock | Home)
  for (let i = 0; i < wp.overlayToggleTabs.length; i++) {
    const r = wp.overlayToggleTabs[i];
    const ry = r.y + offY;
    const hov = ctx.getHover(`wp-overlay-${i}`);
    const isFirst = i === 0;
    const isLast = i === wp.overlayToggleTabs.length - 1;
    ctx.pushInteractiveCorners(
      `wp-overlay-${i}`,
      r.x,
      ry,
      r.w,
      r.h,
      isFirst ? 17 : 5,
      isLast ? 17 : 5,
      isLast ? 17 : 5,
      isFirst ? 17 : 5,
      lerpRgba(controlFill, controlHoverFill, hov),
      strokeIdle,
      1,
      0.84,
    );
  }
  ctx.pushLiquidBarCapsule('wp-overlay', wp.overlayToggleTabs, offY, {
    fill: p.secondaryContainer,
    stroke: withAlpha(p.primary, 0.48),
    borderWidth: 1,
    glass: 0.72,
    maxStretchPx: 72,
    radius: 16,
    minWidth: 10,
  });
  for (let i = 0; i < wp.overlayToggleTabs.length; i++) {
    const r = wp.overlayToggleTabs[i];
    const ry = r.y + offY;
    const ov = WALLPAPER_OVERLAY_MODES[i];
    const active = exp.overlayMode === ov.id;
    ctx.text.drawText(
      ov.shortLabel,
      r.x + r.w * 0.5,
      ry + (r.h - 11.5) * 0.5,
      { family: 'sans', weight: active ? 700 : 500, size: 11.5 },
      active ? p.onSecondaryContainer : p.onSurface,
      'center',
    );
  }

  // RIGHT COLUMN: KACA STUDIO CONTROL DOCK
  const dockY = wp.dock.y + offY;
  ctx.sdf.push({
    x: wp.dock.x,
    y: dockY,
    w: wp.dock.w,
    h: wp.dock.h,
    radius: 26,
    borderWidth: 1,
    fill: cardFill,
    stroke: strokeIdle,
    glass: 0.94,
  });

  // 1. 10-Family Engine Selector Grid (2 rows × 5 columns)
  const engStyle: TextStyle = { family: 'sans', weight: 600, size: bp === 'mobile' ? 11.2 : 11.8 };
  for (let i = 0; i < wp.engineTabs.length; i++) {
    const r = wp.engineTabs[i];
    const ry = r.y + offY;
    const spec = WALLPAPER_ENGINES[i];
    const active = cfg.engine === spec.id;
    const hov = ctx.getHover(`wp-engine-${i}`);
    ctx.pushInteractivePill(
      `wp-engine-${i}`,
      r.x,
      ry,
      r.w,
      r.h,
      10,
      active ? p.primary : lerpRgba(controlFill, controlHoverFill, hov),
      active ? withAlpha(p.primary, 0.85) : strokeIdle,
      active ? 1.2 : 1,
      active ? 0.94 : 0.72,
      active ? 0.92 : 0,
    );
    ctx.text.drawText(
      bp === 'mobile' ? spec.mobileLabel : spec.shortLabel,
      r.x + r.w * 0.5,
      ry + (r.h - engStyle.size) * 0.5,
      { ...engStyle, weight: active ? 700 : 500 },
      active ? p.onPrimary : p.onSurface,
      'center',
      r.w - 6,
    );
  }

  // 2. Seed Header + Recent Roll History Dots
  const seedHdrY = wp.seedHeaderY + offY;
  ctx.text.drawText('SEED', wp.seedBox.x + 2, seedHdrY + 3, secLabelStyle, p.onSurfaceVariant);
  const histStartX = wp.historyDots[0]?.x ?? wp.seedBox.x;
  if (bp !== 'mobile') {
    ctx.text.drawText(
      'HISTORY',
      histStartX - 8,
      seedHdrY + 3,
      { family: 'mono', weight: 500, size: 10.5, letterSpacing: 0.6 },
      withAlpha(p.onSurfaceVariant, 0.75),
      'right',
    );
  }
  for (let i = 0; i < wp.historyDots.length; i++) {
    const dr = wp.historyDots[i];
    const dry = dr.y + offY;
    const saved = state.history[i];
    const isCurrent = saved ? encodeSeedCode(saved.engine, saved.seed, saved.variant) === seedCode : false;
    const hov = ctx.getHover(`wp-history-${i}`);
    const dotR = isCurrent ? 6.5 : saved ? 5.2 + hov * 1.2 : 4.0;
    ctx.sdf.push({
      x: dr.x + (dr.w - dotR * 2) * 0.5,
      y: dry + (dr.h - dotR * 2) * 0.5,
      w: dotR * 2,
      h: dotR * 2,
      radius: dotR,
      borderWidth: saved ? 0 : 1.1,
      fill: isCurrent ? p.primary : saved ? withAlpha(p.primary, 0.36 + hov * 0.32) : [0, 0, 0, 0],
      stroke: saved ? undefined : withAlpha(p.outlineVariant, 0.65),
      glass: 0,
    });
  }

  // Seed Input Box + Copy + Randomize
  const sb = wp.seedBox;
  const sbY = sb.y + offY;
  const seedFocused = state.focusedField === 'seed';
  const sbHover = ctx.getHover('wp-seed-input');
  ctx.pushInteractivePill(
    'wp-seed-input',
    sb.x,
    sbY,
    sb.w,
    sb.h,
    12,
    controlFill,
    seedFocused ? p.primary : lerpRgba(strokeIdle, p.outline, sbHover),
    seedFocused ? 2 : 1,
    0.72,
  );
  const shownSeed = seedFocused ? `${state.editBuffer}${blinkOn ? '|' : ''}` : seedCode;
  ctx.text.drawText(shownSeed, sb.x + 14, sbY + (sb.h - 13) * 0.5, FONT_MONO_MD, p.onSurface, 'left', sb.w - 24);

  const cp = wp.seedCopyBtn;
  const cpY = cp.y + offY;
  const cpHover = ctx.getHover('wp-seed-copy');
  const cpCopied = Boolean(state.seedCopied);
  ctx.pushInteractivePill(
    'wp-seed-copy',
    cp.x,
    cpY,
    cp.w,
    cp.h,
    12,
    cpCopied ? p.primaryContainer : lerpRgba(controlFill, controlHoverFill, cpHover),
    cpCopied ? withAlpha(p.primary, 0.72) : strokeIdle,
    cpCopied ? 1.3 : 1,
    0.78,
  );
  ctx.pushAnimatedIcon(
    cpCopied ? SdfIconId.Check : SdfIconId.Copy,
    cp.x + cp.w * 0.5,
    cpY + cp.h * 0.5,
    14,
    cpCopied ? p.primary : p.onSurface,
    'wp-seed-copy',
  );

  const rb = wp.randomizeBtn;
  const rbY = rb.y + offY;
  const rbHover = ctx.getHover('wp-randomize');
  ctx.pushInteractivePill(
    'wp-randomize',
    rb.x,
    rbY,
    rb.w,
    rb.h,
    12,
    lerpRgba(p.secondaryContainer, p.primaryContainer, rbHover),
    withAlpha(p.primary, 0.28),
    1,
    0.88,
  );
  drawCenteredIconLabel(
    ctx,
    rb,
    offY,
    SdfIconId.Glass,
    13,
    bp === 'mobile' ? 'Random' : 'Randomize',
    { family: 'sans', weight: 600, size: 12.5 },
    p.onSecondaryContainer,
    'wp-randomize',
    6,
  );

  // 3. 3-Way Inspector Sub-Tab Bar (Themes | Tune | Export)
  const ib = wp.inspectorTabBar;
  const ibY = ib.y + offY;
  ctx.sdf.push({
    x: ib.x,
    y: ibY,
    w: ib.w,
    h: ib.h,
    radius: 13,
    borderWidth: 1,
    fill: isLight ? withAlpha(p.surfaceContainer, 0.72) : withAlpha(p.surfaceContainer, 0.82),
    stroke: withAlpha(p.outlineVariant, 0.42),
    glass: 0,
  });
  for (let i = 0; i < wp.inspectorTabs.length; i++) {
    const tr = wp.inspectorTabs[i];
    const tryY = tr.y + offY;
    const tabSpec = WALLPAPER_INSPECTOR_TABS[i];
    const active = state.inspectorTab === tabSpec.id;
    const hov = ctx.getHover(`wp-inspector-tab-${i}`);
    if (!active && hov > 0.02) {
      ctx.pushInteractivePill(
        `wp-inspector-tab-${i}`,
        tr.x,
        tryY,
        tr.w,
        tr.h,
        10,
        withAlpha(p.surfaceContainerLowest, (isLight ? 0.55 : 0.28) * hov),
        undefined,
        0,
        0,
      );
    }
  }
  ctx.pushLiquidBarCapsule('wp-inspector', wp.inspectorTabs, offY, {
    fill: isLight ? [1, 1, 1, 0.96] : p.surfaceContainerHighest,
    stroke: withAlpha(p.primary, isLight ? 0.34 : 0.48),
    borderWidth: 1,
    glass: 0.55,
    maxStretchPx: 96,
    radius: 10,
  });
  for (let i = 0; i < wp.inspectorTabs.length; i++) {
    const tr = wp.inspectorTabs[i];
    const tryY = tr.y + offY;
    const tabSpec = WALLPAPER_INSPECTOR_TABS[i];
    const active = state.inspectorTab === tabSpec.id;
    const hov = ctx.getHover(`wp-inspector-tab-${i}`);
    ctx.text.drawText(
      tabSpec.label,
      tr.x + tr.w * 0.5,
      tryY + (tr.h - 12.5) * 0.5,
      { family: 'sans', weight: active ? 700 : 500, size: 12.5 },
      active ? p.primary : lerpRgba(p.onSurfaceVariant, p.onSurface, hov),
      'center',
    );
  }

  // 4. Dynamic Inspector Body
  const insBodyOffY = offY + ctx.getSwap('wp-inspector').getTransform(16, 6).offsetY;
  const themeThumbnails: WallpaperThemeThumbnail[] = [];

  if (state.inspectorTab === 'themes') {
    const engSpec = getWallpaperEngineSpec(cfg.engine);
    const engineThemes = getThemesForEngine(cfg.engine);
    const pageCount = wp.themePageCount;
    const clampedPage = Math.max(0, Math.min(pageCount - 1, state.themePage));
    const pageStart = clampedPage * WALLPAPER_THEMES_PER_PAGE;
    const pageThemes = engineThemes.slice(pageStart, pageStart + WALLPAPER_THEMES_PER_PAGE);

    const thHdrY = wp.themeHeaderY + offY;
    ctx.text.drawText(
      `${engSpec.label.toUpperCase()} (${engineThemes.length})`,
      wp.inspectorTabBar.x + 2,
      thHdrY + 2,
      secLabelStyle,
      p.onSurfaceVariant,
      'left',
      Math.max(120, wp.themePrevBtn.x - wp.inspectorTabBar.x - 10),
    );

    // Pagination buttons (< 1/2 >)
    const prevR = wp.themePrevBtn;
    const nextR = wp.themeNextBtn;
    const prevY = prevR.y + offY;
    const nextY = nextR.y + offY;
    const canPrev = clampedPage > 0;
    const canNext = clampedPage < pageCount - 1;
    const prevHov = ctx.getHover('wp-theme-prev');
    const nextHov = ctx.getHover('wp-theme-next');

    ctx.pushInteractivePill(
      'wp-theme-prev',
      prevR.x,
      prevY,
      prevR.w,
      prevR.h,
      8,
      canPrev ? lerpRgba(controlFill, controlHoverFill, prevHov) : withAlpha(controlFill, 0.42),
      strokeIdle,
      1,
      0.6,
    );
    ctx.text.drawText(
      '‹',
      prevR.x + prevR.w * 0.5,
      prevY + (prevR.h - 15) * 0.5,
      { family: 'sans', weight: 700, size: 15 },
      canPrev ? p.onSurface : withAlpha(p.onSurfaceVariant, 0.4),
      'center',
    );
    ctx.text.drawText(
      `${clampedPage + 1}/${pageCount}`,
      (prevR.x + prevR.w + nextR.x) * 0.5,
      prevY + (prevR.h - 11) * 0.5,
      { family: 'mono', weight: 600, size: 11 },
      p.onSurfaceVariant,
      'center',
    );
    ctx.pushInteractivePill(
      'wp-theme-next',
      nextR.x,
      nextY,
      nextR.w,
      nextR.h,
      8,
      canNext ? lerpRgba(controlFill, controlHoverFill, nextHov) : withAlpha(controlFill, 0.42),
      strokeIdle,
      1,
      0.6,
    );
    ctx.text.drawText(
      '›',
      nextR.x + nextR.w * 0.5,
      nextY + (nextR.h - 15) * 0.5,
      { family: 'sans', weight: 700, size: 15 },
      canNext ? p.onSurface : withAlpha(p.onSurfaceVariant, 0.4),
      'center',
    );

    const thumbPad = 6;
    const thumbRadius = 8;
    for (let i = 0; i < Math.min(pageThemes.length, wp.themeCards.length); i++) {
      const theme = pageThemes[i];
      const r = wp.themeCards[i];
      const ry = r.y + offY;
      const active = cfg.variant === theme.variant;
      const hov = ctx.getHover(`wp-theme-${i}`);
      ctx.pushInteractivePill(
        `wp-theme-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        14,
        active ? p.primaryContainer : lerpRgba(controlFill, controlHoverFill, hov),
        active ? withAlpha(p.primary, isLight ? 0.78 : 0.72) : strokeIdle,
        active ? 1.6 : 1,
        active ? 0.36 : 0.72,
      );

      const thumbH = Math.max(36, r.h - thumbPad * 2);
      const thumbW = bp === 'mobile' ? 40 : Math.min(52, Math.max(44, Math.round(thumbH * 0.94)));
      const thumbRect: Rect = {
        x: r.x + thumbPad,
        y: ry + thumbPad,
        w: thumbW,
        h: thumbH,
      };
      ctx.sdf.push({
        x: thumbRect.x - 1,
        y: thumbRect.y - 1,
        w: thumbRect.w + 2,
        h: thumbRect.h + 2,
        radius: thumbRadius + 1,
        borderWidth: 1,
        fill: isLight ? withAlpha(p.surfaceContainerLow, 0.65) : withAlpha(p.surfaceContainerHighest, 0.75),
        stroke: active ? withAlpha(p.primary, 0.55) : withAlpha(p.outlineVariant, isLight ? 0.62 : 0.45),
        glass: 0,
      });
      if (thumbRect.y + thumbRect.h > -20 && thumbRect.y < viewportH + 20) {
        themeThumbnails.push({
          rect: thumbRect,
          radius: thumbRadius,
          config: buildThemePreviewConfig(theme, cfg),
        });
      }

      const textX = thumbRect.x + thumbRect.w + (bp === 'mobile' ? 8 : 10);
      const textW = Math.max(48, r.x + r.w - textX - 8);
      ctx.text.drawText(
        theme.label,
        textX,
        ry + 10,
        { family: 'sans', weight: active ? 700 : 600, size: bp === 'mobile' ? 11.8 : 12.6 },
        active ? p.onPrimaryContainer : p.onSurface,
        'left',
        textW,
      );
      ctx.text.drawWrappedText(
        theme.subtitle,
        textX,
        ry + 28,
        textW,
        { family: 'sans', weight: 400, size: bp === 'mobile' ? 9.8 : 10.3 },
        active ? withAlpha(p.onPrimaryContainer, 0.85) : p.onSurfaceVariant,
        1.22,
        2,
      );
    }

    // Colorway Header + Inline Studio Tone Switcher (Auto | Dark | Light)
    const palHdrY = wp.paletteHeaderY + offY;
    ctx.text.drawText('COLORWAY', wp.inspectorTabBar.x + 2, palHdrY + 4, secLabelStyle, p.onSurfaceVariant);

    for (let i = 0; i < wp.studioToneTabs.length; i++) {
      const r = wp.studioToneTabs[i];
      const ry = r.y + offY;
      const tone = WALLPAPER_TONE_MODES[i];
      const active = cfg.toneOverride === tone.id;
      const hov = ctx.getHover(`wp-studio-tone-${i}`);
      const isFirst = i === 0;
      const isLast = i === wp.studioToneTabs.length - 1;
      ctx.pushInteractiveCorners(
        `wp-studio-tone-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        isFirst ? 12 : 4,
        isLast ? 12 : 4,
        isLast ? 12 : 4,
        isFirst ? 12 : 4,
        active ? p.secondaryContainer : lerpRgba(controlFill, controlHoverFill, hov),
        active ? withAlpha(p.primary, 0.55) : strokeIdle,
        1,
        0.65,
      );
      ctx.text.drawText(
        tone.label,
        r.x + r.w * 0.5,
        ry + (r.h - 10.5) * 0.5,
        { family: 'sans', weight: active ? 700 : 500, size: 10.5 },
        active ? p.onSecondaryContainer : p.onSurfaceVariant,
        'center',
      );
    }

    // 12 Colorway Chips
    for (let i = 0; i < wp.paletteChips.length; i++) {
      const pal = WALLPAPER_PALETTES[i];
      const r = wp.paletteChips[i];
      const ry = r.y + offY;
      const active = cfg.paletteId === pal.id;
      const hov = ctx.getHover(`wp-palette-${i}`);
      ctx.pushInteractivePill(
        `wp-palette-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        9,
        active ? p.primaryContainer : lerpRgba(controlFill, controlHoverFill, hov),
        active ? withAlpha(p.primary, isLight ? 0.78 : 0.72) : strokeIdle,
        active ? 1.5 : 1,
        active ? 0.36 : 0.72,
      );
      const dotColor = pal.id === 'site' ? p.primary : hexToRgba(pal.swatchHex, 1);
      ctx.sdf.push({
        x: r.x + 6,
        y: ry + (r.h - 9) * 0.5,
        w: 9,
        h: 9,
        radius: 4.5,
        borderWidth: 1,
        fill: dotColor,
        stroke: isLight ? [1, 1, 1, 0.82] : [0.05, 0.07, 0.06, 0.8],
        glass: 0,
      });
      ctx.text.drawText(
        pal.label,
        r.x + 19,
        ry + (r.h - 10.5) * 0.5,
        { family: 'sans', weight: active ? 700 : 500, size: 10.5 },
        active ? p.onPrimaryContainer : p.onSurface,
        'left',
        r.w - 22,
      );
    }
  } else if (state.inspectorTab === 'tune') {
    const tuneHdrY = wp.tuneHeaderY + offY;
    ctx.text.drawText('PARAMETERS', wp.inspectorTabBar.x + 2, tuneHdrY + 2, secLabelStyle, p.onSurfaceVariant);

    const trb = wp.tuneResetBtn;
    const trbY = trb.y + offY;
    const trbHov = ctx.getHover('wp-tune-reset');
    ctx.pushInteractivePill(
      'wp-tune-reset',
      trb.x,
      trbY,
      trb.w,
      trb.h,
      12,
      lerpRgba(controlFill, p.primaryContainer, trbHov),
      strokeIdle,
      1,
      0.55,
    );
    ctx.text.drawText(
      'Reset Tune',
      trb.x + trb.w * 0.5,
      trbY + (trb.h - 11) * 0.5,
      { family: 'sans', weight: 600, size: 11 },
      lerpRgba(p.onSurfaceVariant, p.onPrimaryContainer, trbHov),
      'center',
    );

    const sliderLblStyle: TextStyle = { family: 'sans', weight: 600, size: 12 };
    for (let i = 0; i < wp.sliders.length; i++) {
      const sl = wp.sliders[i];
      const spec = WALLPAPER_SLIDERS[i];
      const val = cfg[spec.id];
      const norm = clamp((val - spec.min) / Math.max(0.0001, spec.max - spec.min), 0, 1);
      const lblY = sl.labelY + offY;
      const trackY = sl.track.y + offY;
      const hov = ctx.getHover(`wp-slider-${spec.id}`);

      ctx.text.drawText(spec.label, sl.track.x, lblY, sliderLblStyle, p.onSurface);
      ctx.text.drawText(spec.format(val), sl.track.x + sl.track.w, lblY + 1, FONT_MONO_SM, p.onSurfaceVariant, 'right');

      ctx.sdf.push({
        x: sl.track.x,
        y: trackY,
        w: sl.track.w,
        h: sl.track.h,
        radius: sl.track.h * 0.5,
        fill: withAlpha(p.outlineVariant, isLight ? 0.62 : 0.52),
        glass: 0,
      });
      ctx.sdf.push({
        x: sl.track.x,
        y: trackY,
        w: Math.max(sl.track.h, sl.track.w * norm),
        h: sl.track.h,
        radius: sl.track.h * 0.5,
        fill: p.primary,
        glass: 0,
      });
      const thumbSize = 16 + hov * 2.4;
      ctx.sdf.push({
        x: sl.track.x + sl.track.w * norm - thumbSize * 0.5,
        y: trackY + sl.track.h * 0.5 - thumbSize * 0.5,
        w: thumbSize,
        h: thumbSize,
        radius: thumbSize * 0.5,
        borderWidth: 2,
        fill: isLight ? [1, 1, 1, 0.98] : p.surfaceContainerHighest,
        stroke: p.primary,
        glass: 0.72,
      });
    }

    // Seamless Live Wallpaper Loop Controls
    const motHdrY = wp.motionHeaderY + offY;
    ctx.text.drawText('LIVE LOOP MOTION', wp.inspectorTabBar.x + 2, motHdrY + 2, secLabelStyle, p.onSurfaceVariant);
    ctx.text.drawText(
      cfg.motionMode === 'loop' ? 'Seamless start = end' : 'Static still frame',
      wp.inspectorTabBar.x + wp.inspectorTabBar.w,
      motHdrY + 2,
      { family: 'mono', weight: 500, size: 10.5 },
      withAlpha(p.onSurfaceVariant, 0.8),
      'right',
    );

    for (let i = 0; i < wp.tuneMotionTabs.length; i++) {
      const r = wp.tuneMotionTabs[i];
      const ry = r.y + offY;
      const spec = WALLPAPER_MOTION_MODES[i];
      const active = cfg.motionMode === spec.id;
      const hov = ctx.getHover(`wp-tune-motion-${i}`);
      const isFirst = i === 0;
      const isLast = i === wp.tuneMotionTabs.length - 1;
      ctx.pushInteractiveCorners(
        `wp-tune-motion-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        isFirst ? 12 : 4,
        isLast ? 12 : 4,
        isLast ? 12 : 4,
        isFirst ? 12 : 4,
        active ? (spec.id === 'loop' ? p.primary : p.secondaryContainer) : lerpRgba(controlFill, controlHoverFill, hov),
        active ? withAlpha(p.primary, 0.65) : strokeIdle,
        1,
        0.78,
        active && spec.id === 'loop' ? 0.92 : 0,
      );
      ctx.text.drawText(
        spec.label,
        r.x + r.w * 0.5,
        ry + (r.h - 11.5) * 0.5,
        { family: 'sans', weight: active ? 700 : 500, size: 11.5 },
        active ? (spec.id === 'loop' ? p.onPrimary : p.onSecondaryContainer) : p.onSurface,
        'center',
      );
    }

    for (let i = 0; i < wp.loopDurationTabs.length; i++) {
      const r = wp.loopDurationTabs[i];
      const ry = r.y + offY;
      const dur = WALLPAPER_LOOP_DURATIONS[i];
      const active = cfg.loopDuration === dur;
      const isLoop = cfg.motionMode === 'loop';
      const hov = ctx.getHover(`wp-loop-dur-${i}`);
      const isFirst = i === 0;
      const isLast = i === wp.loopDurationTabs.length - 1;
      ctx.pushInteractiveCorners(
        `wp-loop-dur-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        isFirst ? 12 : 4,
        isLast ? 12 : 4,
        isLast ? 12 : 4,
        isFirst ? 12 : 4,
        active && isLoop ? p.primaryContainer : lerpRgba(controlFill, controlHoverFill, hov),
        active && isLoop ? withAlpha(p.primary, 0.62) : strokeIdle,
        1,
        isLoop ? 0.78 : 0.45,
      );
      ctx.text.drawText(
        `${dur}s`,
        r.x + r.w * 0.5,
        ry + (r.h - 11.5) * 0.5,
        { family: 'mono', weight: active ? 700 : 500, size: 11.5 },
        active && isLoop ? p.onPrimaryContainer : isLoop ? p.onSurface : withAlpha(p.onSurfaceVariant, 0.62),
        'center',
      );
    }
  } else {
    const szHdrY = wp.sizeHeaderY + offY;
    ctx.text.drawText('OUTPUT SIZE', wp.widthInput.x + 2, szHdrY + 2, secLabelStyle, p.onSurfaceVariant);
    ctx.text.drawText(
      `${ratioStr} · ${orientLabel}`,
      wp.swapBtn.x + wp.swapBtn.w,
      szHdrY + 2,
      { family: 'mono', weight: 500, size: 11 },
      p.onSurfaceVariant,
      'right',
    );

    for (let i = 0; i < wp.sizePresets.length; i++) {
      const r = wp.sizePresets[i];
      const ry = r.y + offY;
      const sz = WALLPAPER_SIZE_PRESETS[i];
      const active = exp.width === sz.width && exp.height === sz.height;
      const hov = ctx.getHover(`wp-size-${i}`);
      ctx.pushInteractivePill(
        `wp-size-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        12,
        active ? p.primaryContainer : lerpRgba(controlFill, controlHoverFill, hov),
        active ? withAlpha(p.primary, isLight ? 0.75 : 0.68) : strokeIdle,
        active ? 1.5 : 1,
        active ? 0.38 : 0.72,
      );
      ctx.text.drawText(
        sz.label,
        r.x + 12,
        ry + 9,
        { family: 'sans', weight: active ? 700 : 600, size: 12.2 },
        active ? p.onPrimaryContainer : p.onSurface,
        'left',
        r.w - 24,
      );
      ctx.text.drawText(
        `${sz.width} × ${sz.height}`,
        r.x + 12,
        ry + 27,
        { family: 'mono', weight: 500, size: 10.8 },
        active ? withAlpha(p.onPrimaryContainer, 0.82) : p.onSurfaceVariant,
        'left',
        r.w - 24,
      );
    }

    const wi = wp.widthInput;
    const hi = wp.heightInput;
    const sw = wp.swapBtn;
    const dimY = wi.y + offY;
    const wFocused = state.focusedField === 'width';
    const hFocused = state.focusedField === 'height';
    const wHov = ctx.getHover('wp-width-input');
    const hHov = ctx.getHover('wp-height-input');
    const swHov = ctx.getHover('wp-swap-orient');

    ctx.pushInteractivePill(
      'wp-width-input',
      wi.x,
      dimY,
      wi.w,
      wi.h,
      11,
      controlFill,
      wFocused ? p.primary : lerpRgba(strokeIdle, p.outline, wHov),
      wFocused ? 2 : 1,
      0.72,
    );
    ctx.text.drawText('W', wi.x + 12, dimY + (wi.h - 11.5) * 0.5, secLabelStyle, p.onSurfaceVariant);
    ctx.text.drawText(
      wFocused ? `${state.editBuffer}${blinkOn ? '|' : ''}` : `${exp.width}`,
      wi.x + wi.w - 12,
      dimY + (wi.h - 13) * 0.5,
      FONT_MONO_MD,
      p.onSurface,
      'right',
    );

    ctx.text.drawText(
      '×',
      wi.x + wi.w + (hi.x - (wi.x + wi.w)) * 0.5,
      dimY + (wi.h - 14) * 0.5,
      { family: 'sans', weight: 600, size: 14 },
      p.onSurfaceVariant,
      'center',
    );

    ctx.pushInteractivePill(
      'wp-height-input',
      hi.x,
      dimY,
      hi.w,
      hi.h,
      11,
      controlFill,
      hFocused ? p.primary : lerpRgba(strokeIdle, p.outline, hHov),
      hFocused ? 2 : 1,
      0.72,
    );
    ctx.text.drawText('H', hi.x + 12, dimY + (hi.h - 11.5) * 0.5, secLabelStyle, p.onSurfaceVariant);
    ctx.text.drawText(
      hFocused ? `${state.editBuffer}${blinkOn ? '|' : ''}` : `${exp.height}`,
      hi.x + hi.w - 12,
      dimY + (hi.h - 13) * 0.5,
      FONT_MONO_MD,
      p.onSurface,
      'right',
    );

    ctx.pushInteractivePill(
      'wp-swap-orient',
      sw.x,
      dimY,
      sw.w,
      sw.h,
      11,
      lerpRgba(controlFill, controlHoverFill, swHov),
      strokeIdle,
      1,
      0.78,
    );
    ctx.text.drawText('⇄', sw.x + sw.w * 0.5, dimY + (sw.h - 16) * 0.5, { family: 'sans', weight: 600, size: 16 }, p.onSurface, 'center');

    const eoHdrY = wp.exportOverlayHeaderY + offY;
    ctx.text.drawText('PREVIEW OVERLAY', wi.x + 2, eoHdrY + 2, secLabelStyle, p.onSurfaceVariant);
    ctx.text.drawText(
      'Exports clean',
      sw.x + sw.w,
      eoHdrY + 2,
      { family: 'mono', weight: 500, size: 10.5 },
      withAlpha(p.onSurfaceVariant, 0.78),
      'right',
    );

    for (let i = 0; i < wp.exportOverlayTabs.length; i++) {
      const r = wp.exportOverlayTabs[i];
      const ry = r.y + insBodyOffY;
      const hov = ctx.getHover(`wp-export-overlay-${i}`);
      const isFirst = i === 0;
      const isLast = i === wp.exportOverlayTabs.length - 1;
      ctx.pushInteractiveCorners(
        `wp-export-overlay-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        isFirst ? 12 : 4,
        isLast ? 12 : 4,
        isLast ? 12 : 4,
        isFirst ? 12 : 4,
        lerpRgba(controlFill, controlHoverFill, hov),
        strokeIdle,
        1,
        0.78,
      );
    }
    ctx.pushLiquidBarCapsule('wp-export-overlay', wp.exportOverlayTabs, insBodyOffY, {
      fill: p.secondaryContainer,
      stroke: withAlpha(p.primary, 0.45),
      borderWidth: 1,
      glass: 0.72,
      maxStretchPx: 96,
      radius: 12,
    });
    for (let i = 0; i < wp.exportOverlayTabs.length; i++) {
      const r = wp.exportOverlayTabs[i];
      const ry = r.y + insBodyOffY;
      const ov = WALLPAPER_OVERLAY_MODES[i];
      const active = exp.overlayMode === ov.id;
      ctx.text.drawText(
        ov.label,
        r.x + r.w * 0.5,
        ry + (r.h - 12) * 0.5,
        { family: 'sans', weight: active ? 700 : 500, size: 12 },
        active ? p.onSecondaryContainer : p.onSurface,
        'center',
      );
    }

    // Seamless Live Loop WebM Export Button inside Export Tab
    const lb = wp.exportLoopBtn;
    const lbY = lb.y + offY;
    const lbHov = ctx.getHover('wp-export-loop');
    const isRecording = state.loopExportProgress !== null;
    ctx.pushInteractivePill(
      'wp-export-loop',
      lb.x,
      lbY,
      lb.w,
      lb.h,
      14,
      isRecording ? p.primaryContainer : lerpRgba(p.secondaryContainer, p.primaryContainer, lbHov),
      withAlpha(p.primary, 0.44),
      1.1,
      0.86,
    );
    const loopBtnLabel = isRecording
      ? `Recording Seamless Loop · ${Math.round((state.loopExportProgress ?? 0) * 100)}%`
      : cfg.motionMode === 'loop'
        ? `Download Static PNG Still (${exp.width}×${exp.height})`
        : `Export Seamless Live Loop (${cfg.loopDuration}s WebM)`;
    drawCenteredIconLabel(
      ctx,
      lb,
      offY,
      cfg.motionMode === 'loop' && !isRecording ? SdfIconId.Download : SdfIconId.Play,
      13.5,
      loopBtnLabel,
      { family: 'sans', weight: 600, size: 12.5 },
      isRecording ? p.onPrimaryContainer : p.onSecondaryContainer,
      'wp-export-loop',
      7,
    );
  }

  // 5. Persistent Bottom Action Row
  const dl = wp.downloadBtn;
  const ap = wp.applyBtn;
  const rs = wp.resetBtn;
  const dlY = dl.y + offY;
  const apY = ap.y + offY;
  const rsY = rs.y + offY;
  const isAppliedCurrent =
    state.appliedWallpaper !== null &&
    serializeWallpaperConfig(state.appliedWallpaper) === serializeWallpaperConfig(cfg);
  const hasAppliedAny = state.appliedWallpaper !== null;
  const apHov = ctx.getHover('wp-apply-site');
  const rsHov = ctx.getHover('wp-reset-site');

  if (bp === 'mobile') {
    ctx.pushInteractivePill('wp-download-png', dl.x, dlY, dl.w, dl.h, dl.h * 0.5, p.primary, undefined, 0, 0.96, 0.95);
    ctx.pushInteractiveCorners(
      'wp-apply-site',
      ap.x,
      apY,
      ap.w,
      ap.h,
      22,
      6,
      6,
      22,
      isAppliedCurrent ? p.primaryContainer : lerpRgba(controlFill, controlHoverFill, apHov),
      isAppliedCurrent ? withAlpha(p.primary, 0.52) : strokeIdle,
      1,
      0.86,
    );
    ctx.pushInteractiveCorners(
      'wp-reset-site',
      rs.x,
      rsY,
      rs.w,
      rs.h,
      6,
      22,
      22,
      6,
      lerpRgba(controlFill, controlHoverFill, rsHov),
      strokeIdle,
      1,
      0.82,
    );
  } else {
    ctx.pushInteractiveCorners('wp-download-png', dl.x, dlY, dl.w, dl.h, 24, 6, 6, 24, p.primary, undefined, 0, 0.96, 0.95);
    ctx.pushInteractiveCorners(
      'wp-apply-site',
      ap.x,
      apY,
      ap.w,
      ap.h,
      6,
      6,
      6,
      6,
      isAppliedCurrent ? p.primaryContainer : lerpRgba(controlFill, controlHoverFill, apHov),
      isAppliedCurrent ? withAlpha(p.primary, 0.52) : strokeIdle,
      1,
      0.86,
    );
    ctx.pushInteractiveCorners(
      'wp-reset-site',
      rs.x,
      rsY,
      rs.w,
      rs.h,
      6,
      24,
      24,
      6,
      lerpRgba(controlFill, controlHoverFill, rsHov),
      strokeIdle,
      1,
      0.82,
    );
  }

  const primaryLabel =
    state.loopExportProgress !== null
      ? `Recording ${Math.round(state.loopExportProgress * 100)}%`
      : cfg.motionMode === 'loop'
        ? `Download ${cfg.loopDuration}s Loop`
        : 'Download PNG';
  drawCenteredIconLabel(
    ctx,
    dl,
    offY,
    cfg.motionMode === 'loop' ? SdfIconId.Play : SdfIconId.Download,
    14,
    primaryLabel,
    FONT_BTN,
    p.onPrimary,
    'wp-download-png',
    7,
  );

  const apLbl = isAppliedCurrent ? 'Applied' : 'Apply to Site';
  const apStyle: TextStyle = { family: 'sans', weight: 600, size: 13.5 };
  const apInk = isAppliedCurrent ? p.onPrimaryContainer : p.onSurface;
  if (isAppliedCurrent) {
    drawCenteredIconLabel(ctx, ap, offY, SdfIconId.Check, 13, apLbl, apStyle, apInk, 'wp-apply-site', 6);
  } else {
    ctx.text.drawText(apLbl, ap.x + ap.w * 0.5, apY + (ap.h - 13.5) * 0.5, apStyle, apInk, 'center', ap.w - 10);
  }

  ctx.text.drawText(
    'Reset',
    rs.x + rs.w * 0.5,
    rsY + (rs.h - 13) * 0.5,
    { family: 'sans', weight: 600, size: 13 },
    hasAppliedAny ? p.onSurface : withAlpha(p.onSurfaceVariant, 0.65),
    'center',
  );

  return { previewFrame, themeThumbnails };
}

export function renderWallpaperFrameOverlay(
  ctx: YasvaraRenderContext,
  frame: Rect,
  frameRadius: number,
  overlayMode: WallpaperOverlayMode,
  motionMode: WallpaperMotionMode = 'static',
  loopPhase01 = 0,
): number {
  const p = ctx.palette;
  const isDark = p.mode === 'dark';

  ctx.sdf.begin();
  ctx.sdf.push({
    x: frame.x,
    y: frame.y,
    w: frame.w,
    h: frame.h,
    radius: frameRadius,
    borderWidth: 1.25,
    fill: [0, 0, 0, 0],
    stroke: isDark ? [1, 1, 1, 0.22] : [0.06, 0.08, 0.07, 0.16],
    glass: 0,
  });

  // Subtle hairline seamless loop phase indicator at the very bottom edge in Live Loop mode
  if (motionMode === 'loop' && overlayMode === 'clean' && frame.w > 120) {
    const trackPad = Math.max(18, frameRadius);
    const trackW = Math.max(40, frame.w - trackPad * 2);
    const trackY = frame.y + frame.h - 9;
    ctx.sdf.push({
      x: frame.x + trackPad,
      y: trackY,
      w: trackW,
      h: 2.5,
      radius: 1.25,
      fill: [1, 1, 1, 0.22],
      glass: 0,
    });
    ctx.sdf.push({
      x: frame.x + trackPad,
      y: trackY,
      w: Math.max(4, trackW * clamp(loopPhase01, 0, 1)),
      h: 2.5,
      radius: 1.25,
      fill: withAlpha(p.primary, 0.92),
      glass: 0,
    });
  }

  if (overlayMode !== 'clean') {
    const isPortrait = frame.h >= frame.w;
    const fg: RGBA = [0.98, 0.99, 0.98, 0.96];
    const shadow: RGBA = [0.03, 0.05, 0.04, 0.55];
    const fgMuted: RGBA = [0.95, 0.97, 0.96, 0.84];

    if (isPortrait && frame.w >= 140) {
      const camR = Math.max(4, Math.min(6, frame.w * 0.022));
      ctx.sdf.push({ x: frame.x + frame.w * 0.5 - camR, y: frame.y + 10, w: camR * 2, h: camR * 2, radius: camR, fill: [0.03, 0.04, 0.04, 0.86], glass: 0 });
    }

    const statusSize = Math.max(9.5, Math.min(11.5, frame.w * 0.038));
    const statusStyle: TextStyle = { family: 'mono', weight: 600, size: statusSize };
    const padX = Math.max(14, Math.min(22, frame.w * 0.07));
    ctx.text.drawText('13:42', frame.x + padX, frame.y + 11, statusStyle, shadow);
    ctx.text.drawText('13:42', frame.x + padX, frame.y + 10, statusStyle, fgMuted);
    ctx.text.drawText('5G · 94%', frame.x + frame.w - padX, frame.y + 11, statusStyle, shadow, 'right');
    ctx.text.drawText('5G · 94%', frame.x + frame.w - padX, frame.y + 10, statusStyle, fgMuted, 'right');

    if (overlayMode === 'lockscreen') {
      if (frame.h >= 220 && isPortrait) {
        const fpSize = Math.min(34, frame.w * 0.14);
        const fpY = frame.y + frame.h - 52;
        ctx.sdf.push({ x: frame.x + (frame.w - fpSize) * 0.5, y: fpY - fpSize * 0.5, w: fpSize, h: fpSize, radius: fpSize * 0.5, borderWidth: 1.5, fill: [0.05, 0.07, 0.06, 0.34], stroke: fgMuted, glass: 0 });
      }
      const clockSize = isPortrait ? Math.max(36, Math.min(62, Math.round(frame.w * 0.23))) : Math.max(34, Math.min(54, Math.round(frame.h * 0.16)));
      const clockStyle: TextStyle = { family: 'sans', weight: 700, size: clockSize, letterSpacing: -2.0 };
      const clockY = frame.y + (isPortrait ? Math.round(frame.h * 0.16) : Math.round(frame.h * 0.2));
      const cx = frame.x + frame.w * 0.5;
      ctx.text.drawText('13:42', cx, clockY + 1.5, clockStyle, shadow, 'center');
      ctx.text.drawText('13:42', cx, clockY, clockStyle, fg, 'center');
      const dateStyle: TextStyle = { family: 'sans', weight: 500, size: Math.max(11, Math.min(14, Math.round(clockSize * 0.25))) };
      const dateY = clockY + clockSize + 6;
      ctx.text.drawText('Thu, Dec 12 · Yasvara 17', cx, dateY + 1, dateStyle, shadow, 'center');
      ctx.text.drawText('Thu, Dec 12 · Yasvara 17', cx, dateY, dateStyle, fgMuted, 'center');
    } else {
      const innerX = frame.x + padX;
      const innerW = frame.w - padX * 2;
      const glanceY = frame.y + Math.max(34, Math.round(frame.h * 0.085));
      const glanceStyle: TextStyle = { family: 'sans', weight: 600, size: Math.max(10.5, Math.min(13.5, Math.round(frame.w * 0.044))) };
      ctx.text.drawText('Thu, Dec 12 · 26°C', innerX, glanceY + 1, glanceStyle, shadow);
      ctx.text.drawText('Thu, Dec 12 · 26°C', innerX, glanceY, glanceStyle, fg);

      const wGap = Math.max(8, Math.round(innerW * 0.045));
      const wW = Math.min(126, Math.floor((innerW - wGap) * 0.5));
      const wH = Math.min(92, Math.max(60, Math.round(wW * 0.78)));
      const wY = glanceY + Math.max(20, Math.round(frame.h * 0.045));
      const darkWidgetFill: RGBA = [0.11, 0.14, 0.12, 0.86];
      const lightWidgetFill: RGBA = [0.86, 0.93, 0.88, 0.86];

      ctx.sdf.push({ x: innerX, y: wY, w: wW, h: wH, radius: Math.min(20, wH * 0.24), fill: darkWidgetFill, glass: 0 });
      const wClkSize = Math.max(20, Math.min(34, Math.round(wH * 0.42)));
      ctx.text.drawText('13:42', innerX + wW * 0.5, wY + Math.round((wH - wClkSize) * 0.5), { family: 'sans', weight: 700, size: wClkSize, letterSpacing: -1.2 }, [0.95, 0.98, 0.95, 0.96], 'center');

      const rx = innerX + wW + wGap;
      ctx.sdf.push({ x: rx, y: wY, w: wW, h: wH, radius: Math.min(20, wH * 0.24), fill: darkWidgetFill, glass: 0 });
      const barPad = Math.max(8, Math.round(wW * 0.11));
      const barH = Math.max(10, Math.round(wH * 0.2));
      ctx.sdf.push({ x: rx + barPad, y: wY + barPad, w: wW - barPad * 2, h: barH, radius: barH * 0.35, fill: [0.34, 0.38, 0.36, 0.75], glass: 0 });
      ctx.sdf.push({ x: rx + barPad, y: wY + barPad, w: (wW - barPad * 2) * 0.82, h: barH, radius: barH * 0.35, fill: withAlpha(p.primaryContainer, 0.95), glass: 0 });
      const batSize = Math.max(14, Math.min(22, Math.round(wH * 0.28)));
      ctx.text.drawText('94%', rx + wW * 0.5, wY + wH - batSize - Math.max(9, Math.round(wH * 0.14)), { family: 'sans', weight: 700, size: batSize }, [0.94, 0.98, 0.95, 0.95], 'center');

      const searchH = Math.max(20, Math.min(28, Math.round(frame.h * 0.058)));
      const searchY = frame.y + frame.h - 20 - searchH;
      const dockW = Math.min(innerW, isPortrait ? innerW : Math.min(300, frame.w * 0.62));
      const dockX = frame.x + (frame.w - dockW) * 0.5;
      ctx.sdf.push({ x: dockX, y: searchY, w: dockW, h: searchH, radius: searchH * 0.5, fill: lightWidgetFill, glass: 0 });
      const gDot = Math.max(7, Math.round(searchH * 0.38));
      ctx.sdf.push({ x: dockX + 10, y: searchY + (searchH - gDot) * 0.5, w: gDot, h: gDot, radius: gDot * 0.5, fill: p.primary, glass: 0 });

      const iconCount = 5;
      const iconSize = Math.max(18, Math.min(30, Math.floor((dockW - 32) / iconCount)));
      const iconGap = (dockW - iconCount * iconSize) / (iconCount - 1);
      const iconY = searchY - iconSize - Math.max(10, Math.round(frame.h * 0.022));
      const icons: readonly SdfIconId[] = [SdfIconId.PhoneOutline, SdfIconId.Search, SdfIconId.Play, SdfIconId.Glass, SdfIconId.Android];
      for (let k = 0; k < iconCount; k++) {
        const ix = dockX + k * (iconSize + iconGap);
        ctx.sdf.push({ x: ix, y: iconY, w: iconSize, h: iconSize, radius: iconSize * 0.5, fill: lightWidgetFill, glass: 0 });
        ctx.sdf.pushIcon(icons[k], ix + iconSize * 0.5, iconY + iconSize * 0.5, iconSize * 0.46, [0.12, 0.18, 0.14, 0.92]);
      }
    }

    if (frame.h >= 200) {
      const barW = Math.min(92, frame.w * 0.34);
      ctx.sdf.push({ x: frame.x + (frame.w - barW) * 0.5, y: frame.y + frame.h - 10, w: barW, h: 3.5, radius: 1.75, fill: fgMuted, glass: 0 });
    }
  }

  return ctx.sdf.flush(ctx.viewportW, ctx.viewportH, ctx.elapsedSec);
}
