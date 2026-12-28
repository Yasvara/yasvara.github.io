import { getTabIndex, NAV_ITEMS } from '../../data/content';
import {
  evaluateStaggerReveal,
  getKacaArchetypeSpec,
  KACA_ARCHETYPE_SPECS,
  KacaArchetype,
} from '../../engine/kacaEngine';
import { withAlpha, YASVARA_SEEDS } from '../../engine/m3Color';
import { computeLiquidCapsule, computeNavScrollMorph, lerpRgba } from '../../engine/motionPrimitives';
import { SdfIconId, SdfShapeType } from '../../engine/sdfBatch';
import { clamp, lerp } from '../../engine/spring';
import type { YasvaraRenderContext } from '../appContext';
import { FONT_BRAND, FONT_BRAND_SM, FONT_MONO_SM } from '../appTypography';

export interface NavbarRenderState {
  readonly navScrollValue: number;
  readonly scrollProgress: number;
  readonly seedMorphValues: readonly number[];
  readonly brandBounceValue: number;
  readonly brandRippleActive: boolean;
  readonly brandEasterEggTaps: number;
  readonly glassMenuValue: number;
  readonly modeIconValue: number;
}

export function pushFloatingNavbarShell(ctx: YasvaraRenderContext, state: NavbarRenderState): void {
  const p = ctx.palette;
  const nav = ctx.layout.nav;
  const morph = computeNavScrollMorph(state.navScrollValue, nav.compact);

  let pillBounds: { x: number; y: number; w: number; h: number } | null = null;
  if (nav.compact) {
    if (morph.pillAlpha > 0.01) {
      const insetX = 6 * morph.progress;
      const insetY = 3 * morph.progress;
      const px = nav.pill.x + insetX;
      const py = nav.pill.y + insetY;
      const pw = nav.pill.w - insetX * 2;
      const ph = nav.pill.h - insetY * 2;
      pillBounds = { x: px, y: py, w: pw, h: ph };
      ctx.sdf.push({
        x: px,
        y: py,
        w: pw,
        h: ph,
        radius: ph * 0.5 * morph.progress,
        borderWidth: 1.0,
        fill: withAlpha(
          p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainerHigh,
          0.94 * morph.pillAlpha,
        ),
        stroke: withAlpha(p.outlineVariant, 0.42 * morph.borderAlpha),
        glass: morph.glassStrength,
      });
    }
  } else if (morph.pillAlpha > 0.01) {
    const px = nav.pill.x + morph.insetPx;
    const py = nav.pill.y + morph.heightDeltaPx * 0.5;
    const pw = nav.pill.w - morph.insetPx * 2;
    const ph = nav.pill.h - morph.heightDeltaPx;
    pillBounds = { x: px, y: py, w: pw, h: ph };
    ctx.sdf.push({
      x: px,
      y: py,
      w: pw,
      h: ph,
      radius: ph * 0.5,
      borderWidth: 1.0,
      fill: withAlpha(
        p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainerHigh,
        0.94 * morph.pillAlpha,
      ),
      stroke: withAlpha(p.outlineVariant, 0.42 * morph.borderAlpha),
      glass: morph.glassStrength,
    });
  }

  // Razor-thin reading/scroll progress hairline nestled inside the floating navbar's bottom rim
  if (pillBounds && state.scrollProgress > 0.004 && !ctx.isAnyModalOpen) {
    const prog = clamp(state.scrollProgress, 0, 1);
    const padX = Math.min(pillBounds.h * 0.52, pillBounds.w * 0.14);
    const trackW = Math.max(0, pillBounds.w - padX * 2);
    const fillW = Math.max(6, trackW * prog);
    const barY = pillBounds.y + pillBounds.h - 2.4;
    if (trackW > 24) {
      ctx.sdf.push({
        x: pillBounds.x + padX,
        y: barY,
        w: trackW,
        h: 2.0,
        radius: 1.0,
        fill: withAlpha(p.outlineVariant, p.mode === 'light' ? 0.24 : 0.2),
      });
      ctx.sdf.push({
        x: pillBounds.x + padX,
        y: barY,
        w: fillW,
        h: 2.0,
        radius: 1.0,
        fill: withAlpha(p.primary, 0.88),
      });
    }
  }

  if (!nav.compact && nav.items.length > 0) {
    const navBar = ctx.getLiquidBar('desktop-nav');
    const cap = computeLiquidCapsule(navBar.leadX.value, navBar.trailX.value, 24, 2.2, 160);
    const underlineY = nav.items[0].y + nav.items[0].h - 4.0;
    ctx.sdf.push({
      x: cap.x,
      y: underlineY,
      w: cap.w,
      h: Math.min(2.2, cap.h),
      radius: 1.1,
      fill: p.primary,
    });

    const activeNavIdx = getTabIndex(ctx.activeTab);
    for (let i = 0; i < nav.items.length; i++) {
      const r = nav.items[i];
      const active = i === activeNavIdx;
      const hover = ctx.getHover(`nav-item-${i}`);
      const col = active ? p.onSurface : lerpRgba(p.onSurfaceVariant, p.onSurface, hover);
      ctx.text.drawText(
        NAV_ITEMS[i].label,
        r.x + r.w * 0.5,
        r.y + (r.h - 14) * 0.5,
        { family: 'sans', weight: active ? 600 : 500, size: 13.5 },
        col,
        'center',
        r.w - 8,
      );
    }
  }

  // Desktop & Tablet: Material 3 Expressive Seed Swatches live in the top floating bar
  if (!nav.compact) {
    for (let i = 0; i < nav.seedDots.length; i++) {
      const dot = nav.seedDots[i];
      const spec = YASVARA_SEEDS[i];
      const rawM = state.seedMorphValues[i] ?? (spec.id === p.seed ? 1 : 0);
      const m = clamp(rawM, 0, 1);
      const mSpatial = clamp(rawM, -0.1, 1.24);
      const hover = ctx.getHover(`seed-${dot.id}`);

      const restShrink = lerp(4.5, 2.2, hover);
      const shrink = lerp(restShrink, 0, mSpatial);
      const sx = dot.rect.x + shrink;
      const sy = dot.rect.y + shrink;
      const sw = dot.rect.w - shrink * 2;
      const sh = dot.rect.h - shrink * 2;

      if (m > 0.02) {
        ctx.sdf.push({
          x: sx,
          y: sy,
          w: sw,
          h: sh,
          shapeType: SdfShapeType.ExpressiveMorph,
          morphFactor: m * 2.0,
          fill: spec.swatch,
        });
        if (m > 0.15) {
          ctx.sdf.pushIcon(
            SdfIconId.Check,
            dot.rect.x + dot.rect.w * 0.5,
            dot.rect.y + dot.rect.h * 0.5,
            11 * lerp(0.65, 1.0, m),
            [1, 1, 1, 0.96 * m],
            0,
            undefined,
            false,
          );
        }
      } else {
        ctx.sdf.push({
          x: sx,
          y: sy,
          w: sw,
          h: sh,
          radius: sw * 0.5,
          fill: spec.swatch,
        });
      }
    }
  }

  // Mobile M3 Expressive Floating Bottom Navigation Bar (animated SDF icons + crisp short labels)
  const tb = ctx.layout.mobileToolbar;
  if (tb && !ctx.isAnyModalOpen) {
    const shadowCol = withAlpha(p.scrim, p.mode === 'light' ? 0.14 : 0.36);
    if (ctx.kacaArchetype <= KacaArchetype.StockAosp) {
      ctx.sdf.push({
        x: tb.pill.x + 1,
        y: tb.pill.y + 4,
        w: tb.pill.w - 2,
        h: tb.pill.h,
        radius: tb.pill.h * 0.5,
        fill: shadowCol,
      });
    }
    ctx.sdf.push({
      x: tb.pill.x,
      y: tb.pill.y,
      w: tb.pill.w,
      h: tb.pill.h,
      radius: tb.pill.h * 0.5,
      borderWidth: 1.0,
      fill:
        p.mode === 'light'
          ? withAlpha(p.surfaceContainerLowest, 0.94)
          : withAlpha(p.surfaceContainerHigh, 0.94),
      stroke: withAlpha(p.outlineVariant, 0.72),
      glass: 0.78,
    });

    const activeTabIdx = getTabIndex(ctx.activeTab);
    if (tb.tabs.length > 0) {
      ctx.pushLiquidBarCapsule(
        'mobile-nav',
        tb.tabs.map((t) => t.rect),
        0,
        {
          fill: p.primaryContainer,
          stroke: withAlpha(p.primary, 0.36),
          borderWidth: 1,
          glass: 0.32,
          maxStretchPx: 110,
          interactiveId: `mobile-tb-${activeTabIdx}`,
        },
      );
    }

    const mobileTabIcons: readonly SdfIconId[] = [
      SdfIconId.Emblem,
      SdfIconId.RustGear,
      SdfIconId.PhoneOutline,
      SdfIconId.Glass,
      SdfIconId.Copy,
      SdfIconId.GitHub,
    ];

    for (let i = 0; i < tb.tabs.length; i++) {
      const tab = tb.tabs[i];
      const isAct = i === activeTabIdx;
      const iconId = mobileTabIcons[i] ?? SdfIconId.Emblem;
      const tabCol = isAct ? p.onPrimaryContainer : withAlpha(p.onSurface, 0.82);
      const cx = tab.rect.x + tab.rect.w * 0.5;
      ctx.pushAnimatedIcon(
        iconId,
        cx,
        tab.rect.y + 15,
        isAct ? 15.5 : 14,
        isAct ? p.primary : withAlpha(p.onSurfaceVariant, 0.92),
        `mobile-tb-${i}`,
        { extraHover: isAct ? 0.35 : 0, adaptive: false },
      );
      ctx.text.drawText(
        tab.label,
        cx,
        tab.rect.y + 27,
        { family: 'sans', weight: isAct ? 700 : 500, size: 10.5 },
        tabCol,
        'center',
        tab.rect.w - 2,
      );
    }

    if (tb.fab) {
      const fabHover = ctx.getHover('mobile-fab');
      const fabR = lerp(18, 27, fabHover);
      ctx.sdf.push({
        x: tb.fab.x + 1,
        y: tb.fab.y + 4,
        w: tb.fab.w - 2,
        h: tb.fab.h,
        radius: fabR,
        fill: shadowCol,
      });
      ctx.pushInteractivePill(
        'mobile-fab',
        tb.fab.x,
        tb.fab.y,
        tb.fab.w,
        tb.fab.h,
        fabR,
        p.primary,
        undefined,
        0,
        0.3,
      );
      ctx.pushAnimatedIcon(
        SdfIconId.Play,
        tb.fab.x + tb.fab.w * 0.5 + 1.5,
        tb.fab.y + tb.fab.h * 0.5,
        16,
        p.onPrimary,
        'mobile-fab',
        { adaptive: false },
      );
    }
  }
}

export function pushFloatingNavbarControls(ctx: YasvaraRenderContext, state: NavbarRenderState): void {
  const p = ctx.palette;
  const nav = ctx.layout.nav;
  const morph = computeNavScrollMorph(state.navScrollValue, nav.compact);

  // Interactive Yasvara AOSP brand pill
  const bHover = ctx.getHover('nav-brand');
  const bBounce = clamp(state.brandBounceValue, -0.3, 1.35);
  const pillVis = clamp(Math.max(bHover, Math.abs(bBounce) * 1.4, state.brandRippleActive ? 0.65 : 0), 0, 1);
  if (pillVis > 0.015) {
    const pillX = nav.brand.x - 9;
    const pillY = nav.brand.y + 1;
    const pillW = nav.brand.w + 12;
    const pillH = nav.brand.h - 2;
    ctx.pushInteractivePill(
      'nav-brand',
      pillX,
      pillY,
      pillW,
      pillH,
      lerp(13, pillH * 0.5, bHover),
      withAlpha(
        state.brandEasterEggTaps >= 3 ? p.primaryContainer : p.surfaceContainerHighest,
        pillVis * lerp(0.78, 0.64, morph.pillAlpha),
      ),
      withAlpha(p.outlineVariant, 0.36 * pillVis),
      0.8,
      pillVis * 0.92,
    );
  }
  const brandCy = nav.brand.y + nav.brand.h * 0.5;
  const bStyle = nav.compact ? FONT_BRAND_SM : FONT_BRAND;
  const logoScale = 1 + bHover * 0.14 + bBounce * 0.24;
  const logoOffsetY = -bHover * 0.9 - bBounce * 2.8;
  const textShiftX = bHover * 1.4 + Math.max(0, bBounce) * 1.6;
  ctx.drawYasvaraWordmark(
    nav.brand.x + 2,
    brandCy - bStyle.size * 0.51,
    bStyle,
    'asvara AOSP',
    state.brandEasterEggTaps >= 3 ? p.tertiary : p.primary,
    p.onSurface,
    undefined,
    logoScale,
    logoOffsetY,
    textShiftX,
  );

  // Live Kaca Glass / Appearance Selector Pill
  const gt = nav.glassToggle;
  const gHover = ctx.getHover('glass-toggle');
  const gOpenT = clamp(state.glassMenuValue, 0, 1);
  const gtIdleFill = lerpRgba(
    p.mode === 'dark' ? withAlpha(p.surfaceContainerHigh, 0.84) : p.surfaceContainerHigh,
    p.surfaceContainerHighest,
    gHover,
  );
  ctx.pushInteractivePill(
    'glass-toggle',
    gt.x,
    gt.y,
    gt.w,
    gt.h,
    10,
    lerpRgba(gtIdleFill, p.primaryContainer, gOpenT),
    lerpRgba(withAlpha(p.outlineVariant, p.mode === 'dark' ? 0.34 : 0.44), withAlpha(p.primary, 0.58), gOpenT),
    1.0,
    0.34,
  );
  if (nav.compact) {
    ctx.pushAnimatedIcon(
      SdfIconId.Glass,
      gt.x + gt.w * 0.5,
      gt.y + gt.h * 0.5,
      19,
      lerpRgba(p.primary, p.onPrimaryContainer, gOpenT),
      'glass-toggle',
      { extraHover: gOpenT * 0.75 },
    );
  } else {
    const glassSpec = getKacaArchetypeSpec(ctx.kacaArchetype);
    ctx.pushAnimatedIcon(
      SdfIconId.Glass,
      gt.x + 17,
      gt.y + gt.h * 0.5,
      15.5,
      lerpRgba(p.primary, p.onPrimaryContainer, gOpenT),
      'glass-toggle',
      { extraHover: gOpenT * 0.75 },
    );
    ctx.text.drawText(
      glassSpec.shortLabel,
      gt.x + 31,
      gt.y + Math.round((gt.h - 13) * 0.5),
      { family: 'sans', weight: 600, size: 12.5 },
      lerpRgba(p.onSurface, p.onPrimaryContainer, gOpenT),
      'left',
      gt.w - 38,
    );
  }

  // M3 Expressive Squircle Theme Toggle
  const mt = nav.modeToggle;
  const mHover = ctx.getHover('mode-toggle');
  ctx.pushInteractivePill(
    'mode-toggle',
    mt.x,
    mt.y,
    mt.w,
    mt.h,
    10,
    lerpRgba(
      p.mode === 'dark' ? withAlpha(p.surfaceContainerHigh, 0.84) : p.surfaceContainerHigh,
      p.primaryContainer,
      mHover,
    ),
    withAlpha(p.outlineVariant, p.mode === 'dark' ? 0.34 : 0.42),
    1.0,
    0.26,
  );
  const modeHoverShift = mHover * (p.mode === 'dark' ? -0.16 : 0.16);
  ctx.pushAnimatedIcon(
    SdfIconId.SunMoon,
    mt.x + mt.w * 0.5,
    mt.y + mt.h * 0.5,
    18,
    p.primary,
    'mode-toggle',
    { customParam: clamp(state.modeIconValue + modeHoverShift, 0, 1) },
  );
}

export function pushGlassPopoverMenu(ctx: YasvaraRenderContext, glassMenuValue: number): void {
  const p = ctx.palette;
  const nav = ctx.layout.nav;
  const gm = nav.glassMenu;
  const t = clamp(glassMenuValue, 0, 1);
  const spatialT = clamp(glassMenuValue, -0.06, 1.22);
  const scaleX = lerp(0.90, 1.0, spatialT);
  const scaleY = lerp(0.86, 1.0, spatialT);
  const scale = (scaleX + scaleY) * 0.5;
  const mw = gm.w * scaleX;
  const mh = gm.h * scaleY;
  const mx = gm.x + (gm.w - mw);
  const my = gm.y + (1 - spatialT) * -12;

  if (ctx.kacaArchetype <= KacaArchetype.StockAosp) {
    ctx.sdf.push({
      x: mx + 2,
      y: my + 6,
      w: mw - 4,
      h: mh,
      radius: 22 * scale,
      fill: withAlpha(p.scrim, (p.mode === 'light' ? 0.14 : 0.42) * t),
    });
  }

  ctx.sdf.push({
    x: mx,
    y: my,
    w: mw,
    h: mh,
    radius: 22 * scale,
    borderWidth: 1.0,
    fill: withAlpha(p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainerHigh, t),
    stroke: withAlpha(p.outlineVariant, 0.58 * t),
    glass: 1.0 * t,
  });
  // Soft inner surface veil keeps liquid glass caustic rims intact while guaranteeing crisp menu legibility
  if (ctx.kacaArchetype > KacaArchetype.StockAosp) {
    ctx.sdf.push({
      x: mx + 1.5,
      y: my + 1.5,
      w: Math.max(0, mw - 3),
      h: Math.max(0, mh - 3),
      radius: Math.max(0, 22 * scale - 1.5),
      fill: withAlpha(
        p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainer,
        (p.mode === 'light' ? 0.76 : 0.78) * t,
      ),
    });
  }

  const dxOff = mx - gm.x;
  const dyOff = my - gm.y;

  ctx.sdf.pushIcon(SdfIconId.Glass, gm.x + dxOff + 24, my + 24, 16, withAlpha(p.primary, t));
  ctx.text.drawText(
    nav.compact ? 'Appearance' : 'Kaca Glass',
    gm.x + dxOff + 38,
    my + 17,
    { family: 'sans', weight: 700, size: 13.5 },
    withAlpha(p.onSurface, t),
  );
  ctx.text.drawText(
    nav.compact ? 'Seeds · Glass' : 'theme-core',
    mx + mw - 16,
    my + 19,
    FONT_MONO_SM,
    withAlpha(p.onSurfaceVariant, 0.8 * t),
    'right',
  );
  ctx.sdf.push({
    x: mx + 12,
    y: my + 42,
    w: mw - 24,
    h: 1,
    fill: withAlpha(p.outlineVariant, 0.42 * t),
  });

  // Mobile Appearance Popover: Spacious 38px Nusantara Seed Swatch Cookies + labels
  if (nav.compact) {
    for (let i = 0; i < nav.seedDots.length; i++) {
      const dot = nav.seedDots[i];
      const spec = YASVARA_SEEDS[i];
      const selected = spec.id === p.seed;
      const hover = ctx.getHover(`seed-${dot.id}`);
      const sx = dot.rect.x + dxOff;
      const sy = dot.rect.y + dyOff;
      const sw = dot.rect.w * scale;
      const sh = dot.rect.h * scale;
      const shrink = selected ? 0 : lerp(4, 1.5, hover);
      if (selected) {
        ctx.sdf.push({
          x: sx + shrink,
          y: sy + shrink,
          w: sw - shrink * 2,
          h: sh - shrink * 2,
          shapeType: SdfShapeType.ExpressiveMorph,
          morphFactor: 2.0,
          fill: withAlpha(spec.swatch, t),
        });
        ctx.sdf.pushIcon(
          SdfIconId.Check,
          sx + sw * 0.5,
          sy + sh * 0.5,
          13,
          [1, 1, 1, 0.96 * t],
          0,
          undefined,
          false,
        );
      } else {
        ctx.sdf.push({
          x: sx + shrink,
          y: sy + shrink,
          w: sw - shrink * 2,
          h: sh - shrink * 2,
          radius: (sw - shrink * 2) * 0.5,
          fill: withAlpha(spec.swatch, t),
        });
      }
      ctx.text.drawText(
        spec.label,
        sx + sw * 0.5,
        sy + sh + 5,
        { family: 'mono', weight: selected ? 600 : 500, size: 10.5 },
        withAlpha(selected ? p.primary : p.onSurfaceVariant, t),
        'center',
      );
    }
    ctx.sdf.push({
      x: mx + 12,
      y: my + 114,
      w: mw - 24,
      h: 1,
      fill: withAlpha(p.outlineVariant, 0.36 * t),
    });
  }

  for (let i = 0; i < nav.glassOptions.length; i++) {
    const opt = nav.glassOptions[i];
    const spec = KACA_ARCHETYPE_SPECS[i];
    if (!spec) continue;
    const selected = ctx.kacaArchetype === opt.archetype;
    const hover = ctx.getHover(`glass-opt-${opt.archetype}`);
    const rowRev = evaluateStaggerReveal(t, i * 0.35);
    const rowAlpha = t * rowRev.alpha;
    const ox = opt.rect.x + dxOff;
    const oy = opt.rect.y + dyOff + rowRev.translateY * 0.45;
    const ow = opt.rect.w * scale;

    if (selected || hover > 0.02) {
      ctx.pushInteractivePill(
        `glass-opt-${opt.archetype}`,
        ox,
        oy,
        ow,
        opt.rect.h,
        13,
        withAlpha(
          selected ? p.primaryContainer : p.surfaceContainerHighest,
          (selected ? 0.62 : hover * 0.56) * rowAlpha,
        ),
        undefined,
        0,
        selected ? 0.84 : 0.68,
      );
    }

    ctx.text.drawText(
      spec.label,
      ox + 12,
      oy + 7,
      { family: 'sans', weight: selected ? 700 : 600, size: 13 },
      withAlpha(selected ? p.onPrimaryContainer : p.onSurface, rowAlpha),
      'left',
      ow - 40,
    );
    ctx.text.drawText(
      spec.detail,
      ox + 12,
      oy + 24,
      { family: 'mono', weight: 400, size: 10.5 },
      withAlpha(selected ? p.onPrimaryContainer : p.onSurfaceVariant, (selected ? 0.88 : 0.8) * rowAlpha),
      'left',
      ow - 40,
    );

    if (selected) {
      ctx.sdf.pushIcon(
        SdfIconId.Check,
        ox + ow - 18,
        oy + opt.rect.h * 0.5,
        13,
        withAlpha(p.primary, rowAlpha),
      );
    }
  }
}

/**
 * Shared floating toast renderer used both over the main scene and over the Compose sandbox.
 */
export function renderToastNotification(
  ctx: YasvaraRenderContext,
  toastText: string,
  toastSpringValue: number,
  bottomOffset: number,
  glassAmount = 0.18,
): number {
  if (toastSpringValue <= 0.02 || !toastText) return 0;
  const p = ctx.palette;
  const w = ctx.viewportW;
  const h = ctx.viewportH;
  const tv = clamp(toastSpringValue, 0, 1);
  const spatialT = clamp(toastSpringValue, -0.04, 1.24);
  const baseW = Math.min(w - 32, Math.max(240, ctx.text.measureWidth(toastText, FONT_MONO_SM) + 60));
  const scaleX = lerp(0.92, 1.0, spatialT);
  const scaleY = lerp(0.88, 1.0, spatialT);
  const tw = baseW * scaleX;
  const th = 42 * scaleY;
  const tx = Math.round((w - tw) * 0.5);
  const ty = h - bottomOffset - th * spatialT;

  ctx.sdf.begin();
  ctx.text.begin();
  ctx.sdf.push({
    x: tx,
    y: ty,
    w: tw,
    h: th,
    radius: th * 0.5,
    borderWidth: glassAmount > 0 ? 1.0 : 0,
    fill: withAlpha(p.inverseSurface, tv),
    stroke: glassAmount > 0 ? withAlpha(p.inverseOnSurface, 0.16 * tv) : undefined,
    glass: glassAmount,
  });
  ctx.sdf.pushIcon(SdfIconId.Check, tx + 22, ty + th * 0.5, 13, withAlpha(p.inversePrimary, tv), 0, undefined, false);
  ctx.text.drawText(
    toastText,
    tx + 40,
    ty + (th - 12) * 0.5,
    FONT_MONO_SM,
    withAlpha(p.inverseOnSurface, tv),
    'left',
    tw - 54,
  );
  return ctx.sdf.flush(w, h, ctx.elapsedSec) + ctx.text.flush(w, h);
}
