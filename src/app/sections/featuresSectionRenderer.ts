import { BENTO_SUBSYSTEMS, SECURITY_ROWS } from '../../data/content';
import type { FeatureCategoryFilter, SearchableFeature } from '../../data/featureSearch';
import { evaluateStaggerReveal } from '../../engine/kacaEngine';
import type { Rect } from '../../engine/layout';
import { RGBA, withAlpha } from '../../engine/m3Color';
import { computeBackgroundFlyAway, transformChildWithFlyAway } from '../../engine/modalMotion';
import { lerpRgba } from '../../engine/motionPrimitives';
import { SdfIconId } from '../../engine/sdfBatch';
import { lerp } from '../../engine/spring';
import type { YasvaraRenderContext } from '../appContext';
import {
  FONT_BODY_SM,
  FONT_BTN,
  FONT_CARD_TITLE,
  FONT_MONO_MD,
  FONT_MONO_SM,
  FONT_SECTION_TITLE,
  FONT_SECTION_TITLE_SM,
} from '../appTypography';

export interface FeatureSearchRenderState {
  readonly query: string;
  readonly category: FeatureCategoryFilter;
  readonly focused: boolean;
  readonly filtering: boolean;
  readonly filteredFeatures: readonly SearchableFeature[];
}

export interface VisibleBentoShader {
  readonly index: number;
  readonly rect: Rect;
  readonly alpha: number;
}

export function renderFeatureSearchSection(
  ctx: YasvaraRenderContext,
  state: FeatureSearchRenderState,
): void {
  const p = ctx.palette;
  const bp = ctx.layout.breakpoint;
  const sy = ctx.scrollY;
  const h = ctx.viewportH;
  const fs = ctx.layout.featureSearch;
  const fsRev = evaluateStaggerReveal(ctx.tabRevealProgress, 1);
  const barY = fs.searchBar.y - sy + fsRev.translateY;

  if (fs.endY - sy > -40 && barY < h + 40) {
    const searchHover = ctx.getHover('feature-search');
    ctx.sdf.push({
      x: fs.searchBar.x,
      y: barY,
      w: fs.searchBar.w,
      h: fs.searchBar.h,
      radius: fs.searchBar.h * 0.5,
      borderWidth: state.focused ? 2.0 : 1.0,
      fill: p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainerHigh,
      stroke: state.focused
        ? p.primary
        : lerpRgba(withAlpha(p.outlineVariant, 0.72), p.outline, searchHover),
      glass: 1.0,
    });
    ctx.pushAnimatedIcon(
      SdfIconId.Search,
      fs.searchBar.x + 24,
      barY + fs.searchBar.h * 0.5,
      18,
      state.focused ? p.primary : p.onSurfaceVariant,
      'feature-search',
      { extraHover: state.focused ? 0.65 : 0 },
    );

    const textX = fs.searchBar.x + 48;
    const textMaxW = fs.searchBar.w - 92;
    const textY = barY + Math.round((fs.searchBar.h - 15) * 0.5);
    const showCaret = state.focused && Math.floor(ctx.elapsedSec * 2) % 2 === 0;
    if (state.query.length > 0) {
      ctx.text.drawText(
        state.query + (showCaret ? '|' : ''),
        textX,
        textY,
        { family: 'sans', weight: 500, size: 15 },
        p.onSurface,
        'left',
        textMaxW,
      );
      const clearY = fs.clearBtn.y - sy + fsRev.translateY;
      const clearHover = ctx.getHover('feature-search-clear');
      ctx.pushInteractivePill(
        'feature-search-clear',
        fs.clearBtn.x,
        clearY,
        fs.clearBtn.w,
        fs.clearBtn.h,
        fs.clearBtn.h * 0.5,
        lerpRgba(p.surfaceContainer, p.surfaceContainerHighest, clearHover),
      );
      ctx.pushAnimatedIcon(
        SdfIconId.Close,
        fs.clearBtn.x + fs.clearBtn.w * 0.5,
        clearY + fs.clearBtn.h * 0.5,
        12,
        p.onSurfaceVariant,
        'feature-search-clear',
      );
    } else {
      const placeholder = state.focused
        ? showCaret
          ? '| Type to filter features...'
          : 'Type to filter features...'
        : bp === 'mobile'
          ? 'Search features...'
          : 'Search features (Lapis, Luwes, Lepas 120 FPS, Rust, Nada, Saring...)';
      ctx.text.drawText(
        placeholder,
        textX,
        textY,
        { family: 'sans', weight: 400, size: bp === 'mobile' ? 14 : 14.5 },
        withAlpha(p.onSurfaceVariant, 0.78),
        'left',
        textMaxW,
      );
    }

    const singleRowChips = fs.chips.length > 0 && fs.chips[0].rect.y === fs.chips[fs.chips.length - 1].rect.y;
    const chipOffY = -sy + fsRev.translateY;
    for (let i = 0; i < fs.chips.length; i++) {
      const chip = fs.chips[i];
      const cy = chip.rect.y + chipOffY;
      const selected = chip.id === state.category;
      const cHover = ctx.getHover(`feature-chip-${chip.id}`);
      const paintActiveBase = selected && !singleRowChips;
      ctx.pushInteractivePill(
        `feature-chip-${chip.id}`,
        chip.rect.x,
        cy,
        chip.rect.w,
        chip.rect.h,
        paintActiveBase ? chip.rect.h * 0.5 : lerp(10, 14, cHover),
        paintActiveBase
          ? p.primary
          : lerpRgba(
              p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.86) : p.surfaceContainer,
              p.surfaceContainerHigh,
              cHover,
            ),
        paintActiveBase ? undefined : withAlpha(p.outlineVariant, p.mode === 'light' ? 0.44 : 0.34),
        paintActiveBase ? 0 : 1,
        paintActiveBase ? 0 : 0.28 + cHover * 0.24,
        paintActiveBase ? 0.96 : undefined,
      );
    }
    if (singleRowChips) {
      ctx.pushLiquidBarCapsule(
        'feature-chips',
        fs.chips.map((c) => c.rect),
        chipOffY,
        { fill: p.primary, thickGlass: 0.96, maxStretchPx: 120 },
      );
    }
    for (let i = 0; i < fs.chips.length; i++) {
      const chip = fs.chips[i];
      const cy = chip.rect.y + chipOffY;
      const selected = chip.id === state.category;
      const cHover = ctx.getHover(`feature-chip-${chip.id}`);
      ctx.text.drawText(
        chip.label,
        chip.rect.x + chip.rect.w * 0.5,
        cy + Math.round((chip.rect.h - (bp === 'mobile' ? 12 : 13)) * 0.5),
        { family: 'sans', weight: selected ? 600 : 500, size: bp === 'mobile' ? 12 : 13 },
        selected ? p.onPrimary : lerpRgba(p.onSurfaceVariant, p.onSurface, cHover),
        'center',
        chip.rect.w - 6,
      );
    }
  }

  if (!state.filtering) return;

  const resHeaderY = fs.resultsHeaderY - sy;
  const countLabel =
    state.filteredFeatures.length === 1
      ? '1 matching feature'
      : `${state.filteredFeatures.length} matching features`;
  ctx.text.drawText(countLabel, ctx.layout.contentX, resHeaderY, FONT_MONO_MD, p.onSurfaceVariant);

  if (state.filteredFeatures.length > 0) {
    for (let i = 0; i < state.filteredFeatures.length; i++) {
      const item = state.filteredFeatures[i];
      const cr = fs.resultCards[i];
      if (!cr) continue;
      const cy = cr.y - sy;
      if (cy + cr.h < -30 || cy > h + 30) continue;
      const hover = ctx.getHover(`feature-result-${i}`);
      ctx.pushInteractivePill(
        `feature-result-${i}`,
        cr.x,
        cy - hover * 2,
        cr.w,
        cr.h,
        24,
        lerpRgba(p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainer, p.surfaceContainerHigh, hover),
        withAlpha(p.outlineVariant, 0.55),
        1,
      );
      const pad = 20;
      ctx.text.drawText(item.categoryLabel, cr.x + pad, cy + 16 - hover * 2, FONT_MONO_SM, p.primary, 'left', cr.w - pad * 2 - 36);
      ctx.text.drawText(
        item.title,
        cr.x + pad,
        cy + 36 - hover * 2,
        { family: 'sans', weight: 700, size: 17 },
        p.onSurface,
        'left',
        cr.w - pad * 2 - 36,
      );
      ctx.text.drawWrappedText(item.summary, cr.x + pad, cy + 62 - hover * 2, cr.w - pad * 2, FONT_BODY_SM, p.onSurfaceVariant, 1.4, 2);
      ctx.text.drawText(item.spec, cr.x + pad, cy + cr.h - 28 - hover * 2, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, 0.85), 'left', cr.w - pad * 2);

      const dSize = 30;
      const dx = cr.x + cr.w - pad - dSize;
      const dy = cy + 16 - hover * 2;
      ctx.sdf.push({
        x: dx,
        y: dy,
        w: dSize,
        h: dSize,
        radius: lerp(10, 15, hover),
        fill: lerpRgba(p.surfaceContainerHigh, p.primary, hover),
        glass: lerp(0.72, 0, hover),
        thickGlass: hover > 0.35 ? 0.92 : undefined,
      });
      ctx.pushAnimatedIcon(
        SdfIconId.ChevronRight,
        dx + dSize * 0.5,
        dy + dSize * 0.5,
        11,
        lerpRgba(p.onSurfaceVariant, p.onPrimary, hover),
        `feature-result-${i}`,
      );
    }
  } else {
    const ec = fs.emptyCard;
    const ey = ec.y - sy;
    ctx.sdf.push({
      x: ec.x,
      y: ey,
      w: ec.w,
      h: ec.h,
      radius: 26,
      borderWidth: 1,
      fill: p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainer,
      stroke: withAlpha(p.outlineVariant, 0.55),
      glass: 1.0,
    });
    ctx.text.drawText(`No features matched "${state.query}"`, ec.x + 24, ey + 26, FONT_CARD_TITLE, p.onSurface, 'left', ec.w - 48);
    ctx.text.drawText(
      'Try searching for Lapis, Luwes, Kelir, Lepas, 120 FPS, Rust, Nada, or Saring.',
      ec.x + 24,
      ey + 56,
      FONT_BODY_SM,
      p.onSurfaceVariant,
      'left',
      ec.w - 48,
    );
    const rb = fs.resetBtn;
    const ry = rb.y - sy;
    ctx.pushInteractivePill('feature-reset', rb.x, ry, rb.w, rb.h, rb.h * 0.5, p.primaryContainer);
    ctx.text.drawText('Clear search', rb.x + rb.w * 0.5, ry + Math.round((rb.h - 14) * 0.5), FONT_BTN, p.onPrimaryContainer, 'center');
  }
}

export function renderFeaturesBentoSection(
  ctx: YasvaraRenderContext,
  modalCardIndex: number | null,
  bentoModalT: number,
): VisibleBentoShader[] {
  const visibleBentoShaders: VisibleBentoShader[] = [];
  const sy = ctx.scrollY;
  const w = ctx.viewportW;
  const h = ctx.viewportH;
  const p = ctx.palette;
  const bp = ctx.layout.breakpoint;

  const bentoTopScreen = ctx.layout.bento.headerY - sy;
  const bentoBottomScreen = ctx.layout.bounds.bentoEnd - sy;
  if (bentoBottomScreen <= -40 || bentoTopScreen >= h + 40) return visibleBentoShaders;

  const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
  const hdrFly = computeBackgroundFlyAway({ x: ctx.layout.contentX, y: bentoTopScreen, w: 320, h: 42 }, w, h, bentoModalT, 0.95);
  if (hdrFly.visible) {
    ctx.text.drawText('Subsystems', ctx.layout.contentX + hdrFly.dx, bentoTopScreen + hdrFly.dy, titleStyle, withAlpha(p.onSurface, hdrFly.alpha));
  }

  for (let i = 0; i < BENTO_SUBSYSTEMS.length; i++) {
    if (modalCardIndex === i && bentoModalT > 0.005) continue;
    const sub = BENTO_SUBSYSTEMS[i];
    const card = ctx.layout.bento.cards[i];
    const cy = card.rect.y - sy;
    if (cy + card.rect.h < -20 || cy > h + 20) continue;

    const hover = ctx.getHover(`bento-${sub.id}`);
    const origRect: Rect = { x: card.rect.x, y: cy - hover * 3, w: card.rect.w, h: card.rect.h };
    const fly = computeBackgroundFlyAway(origRect, w, h, bentoModalT, 1.08);
    if (!fly.visible) continue;

    const fr = fly.rect;
    const fa = fly.alpha;
    const baseFill = lerpRgba(p.surfaceContainer, p.surfaceContainerHigh, hover);
    ctx.pushInteractivePill(
      `bento-${sub.id}`,
      fr.x,
      fr.y,
      fr.w,
      fr.h,
      30 * fly.scale,
      withAlpha(baseFill, baseFill[3] * fa),
      withAlpha(p.outlineVariant, 0.5 * fa),
      0,
      0.94 * fa,
    );

    const origShaderRect: Rect = {
      x: card.shaderRect.x,
      y: card.shaderRect.y - sy - hover * 3,
      w: card.shaderRect.w,
      h: card.shaderRect.h,
    };
    const movedShaderRect = transformChildWithFlyAway(origShaderRect, origRect, fly);
    visibleBentoShaders.push({ index: sub.shaderIndex, rect: movedShaderRect, alpha: fa });

    const padX = 20 * fly.scale;
    const textTop = movedShaderRect.y + movedShaderRect.h + 14 * fly.scale;
    ctx.text.drawText(sub.title, fr.x + padX, textTop, FONT_CARD_TITLE, withAlpha(p.onSurface, fa));

    const discSize = 32 * fly.scale;
    const discX = fr.x + fr.w - 18 * fly.scale - discSize;
    const discY = textTop - 4 * fly.scale;
    const discFill = lerpRgba(p.surfaceContainerHighest, p.primary, hover);
    ctx.sdf.push({
      x: discX,
      y: discY,
      w: discSize,
      h: discSize,
      radius: lerp(11, 16, hover) * fly.scale,
      borderWidth: lerp(0.8, 0, hover),
      fill: withAlpha(discFill, lerp(0.65, 0.98, hover) * fa),
      stroke: withAlpha(p.outlineVariant, 0.35 * fa),
      glass: lerp(0.72, 0, hover) * fa,
      thickGlass: hover > 0.35 ? 0.92 * fa : undefined,
    });
    ctx.pushAnimatedIcon(
      SdfIconId.ChevronRight,
      discX + discSize * 0.5,
      discY + discSize * 0.5,
      12 * fly.scale,
      withAlpha(lerpRgba(p.onSurfaceVariant, p.onPrimary, hover), fa),
      `bento-${sub.id}`,
    );
    ctx.text.drawWrappedText(
      sub.shortSpec,
      fr.x + padX,
      textTop + 28 * fly.scale,
      Math.max(80, fr.w - padX * 2),
      FONT_BODY_SM,
      withAlpha(p.onSurfaceVariant, fa),
      1.42,
      2,
    );
  }

  return visibleBentoShaders;
}

export function renderSecuritySection(ctx: YasvaraRenderContext, bentoModalT: number): void {
  const sy = ctx.scrollY;
  const w = ctx.viewportW;
  const h = ctx.viewportH;
  const p = ctx.palette;
  const bp = ctx.layout.breakpoint;

  const secTopScreen = ctx.layout.security.headerY - sy;
  const secBotScreen = ctx.layout.bounds.securityEnd - sy;
  if (secBotScreen <= -40 || secTopScreen >= h + 40) return;

  const secHdrFly = computeBackgroundFlyAway({ x: ctx.layout.contentX, y: secTopScreen, w: 360, h: 42 }, w, h, bentoModalT, 1.0);
  if (secHdrFly.visible) {
    const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
    ctx.text.drawText('Rule 0 & Security', ctx.layout.contentX + secHdrFly.dx, secTopScreen + secHdrFly.dy, titleStyle, withAlpha(p.onSurface, secHdrFly.alpha));
  }

  const totalRows = SECURITY_ROWS.length;
  if (totalRows === 0) return;

  const firstRowRect = ctx.layout.security.rows[0].rect;
  const lastRowRect = ctx.layout.security.rows[totalRows - 1].rect;
  const slabScreenRect: Rect = {
    x: firstRowRect.x,
    y: firstRowRect.y - sy,
    w: firstRowRect.w,
    h: lastRowRect.y + lastRowRect.h - firstRowRect.y,
  };
  const slabFly = computeBackgroundFlyAway(slabScreenRect, w, h, bentoModalT, 1.05);
  if (!slabFly.visible) return;

  const sr = slabFly.rect;
  const fa = slabFly.alpha;
  const sc = slabFly.scale;

  ctx.sdf.push({
    x: sr.x,
    y: sr.y,
    w: sr.w,
    h: sr.h,
    radius: 26 * sc,
    fill: withAlpha(p.surfaceContainerLow, p.surfaceContainerLow[3] * fa),
    glass: 0.96 * fa,
  });

  const pad = (bp === 'mobile' ? 18 : 24) * sc;
  const grooveInset = (bp === 'mobile' ? 16 : 22) * sc;
  const grooveDark: RGBA = p.mode === 'dark' ? [0.02, 0.04, 0.05, 0.44 * fa] : [0.06, 0.14, 0.12, 0.13 * fa];
  const grooveSpec: RGBA = p.mode === 'dark' ? [0.86, 0.95, 1.0, 0.15 * fa] : [1.0, 1.0, 1.0, 0.66 * fa];

  for (let i = 0; i < totalRows; i++) {
    const row = SECURITY_ROWS[i];
    const rr = ctx.layout.security.rows[i];
    const frX = sr.x;
    const frY = sr.y + (rr.rect.y - firstRowRect.y) * sc;
    const frW = sr.w;
    const frH = rr.rect.h * sc;

    if (i > 0) {
      const prevRect = ctx.layout.security.rows[i - 1].rect;
      const divY = sr.y + ((prevRect.y + prevRect.h + rr.rect.y) * 0.5 - firstRowRect.y) * sc;
      const divW = Math.max(20, frW - grooveInset * 2);
      ctx.sdf.push({ x: frX + grooveInset, y: divY - 0.5, w: divW, h: 1, fill: grooveDark });
      ctx.sdf.push({ x: frX + grooveInset, y: divY + 0.5, w: divW, h: 1, fill: grooveSpec });
    }

    if (frY + frH < -40 || frY > h + 40) continue;

    ctx.text.drawText(row.domain, frX + pad, frY + 18 * sc, { family: 'sans', weight: 600, size: 15.5 }, withAlpha(p.onSurface, fa));
    ctx.text.drawText(
      row.enforcement,
      frX + pad,
      frY + 40 * sc,
      FONT_MONO_SM,
      withAlpha(p.primary, fa),
      'left',
      bp === 'mobile' ? Math.max(80, frW - pad * 2) : Math.max(80, rr.leftW * sc - pad * 1.4),
    );

    const detailX = bp === 'mobile' ? frX + pad : frX + rr.leftW * sc + 10;
    const detailY = bp === 'mobile' ? frY + 64 * sc : frY + 20 * sc;
    const detailW = bp === 'mobile' ? Math.max(80, frW - pad * 2) : Math.max(80, frW - rr.leftW * sc - pad - 10);
    ctx.text.drawWrappedText(row.detail, detailX, detailY, detailW, FONT_BODY_SM, withAlpha(p.onSurfaceVariant, fa), 1.45, 3);
  }
}
