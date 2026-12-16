import { HERO_SPEC } from '../../data/content';
import {
  AospWidgetState,
  computeQsTileCornerRadius,
  getAospWidgetCopy,
} from '../../engine/aospWidgets';
import {
  computeHeroDoodleBounds,
  HeroDoodleBounds,
  HeroDoodleState,
} from '../../engine/heroDoodle';
import { withAlpha } from '../../engine/m3Color';
import { lerpRgba } from '../../engine/motionPrimitives';
import { SdfIconId, SdfShapeType } from '../../engine/sdfBatch';
import { clamp, lerp } from '../../engine/spring';
import type { TextStyle } from '../../engine/textEngine';
import type { HeroTitleDoodleRenderer } from '../../scenes/heroDoodleShader';
import { drawCenteredIconLabel, YasvaraRenderContext } from '../appContext';
import { FONT_BTN, FONT_MONO_SM } from '../appTypography';

export interface HomeHeroRenderState {
  readonly heroOffsetY: number;
  readonly heroDoodle: HeroTitleDoodleRenderer;
  readonly heroDoodleState: HeroDoodleState;
  readonly heroDoodleMorphValue: number;
  readonly heroTitleBounceValue: number;
  readonly aospWidgetState: AospWidgetState;
  readonly rustWidgetValue: number;
  readonly framefxWidgetValue: number;
  readonly phoneHintAlpha: number;
  readonly kacaSharpTex: WebGLTexture | null;
  readonly kacaBlurTex: WebGLTexture | null;
}

export interface HomeHeroRenderResult {
  readonly drawCalls: number;
  readonly doodleBounds: HeroDoodleBounds;
}

export function renderHomeHeroSection(
  ctx: YasvaraRenderContext,
  state: HomeHeroRenderState,
): HomeHeroRenderResult {
  const p = ctx.palette;
  const bp = ctx.layout.breakpoint;
  const hl = ctx.layout.hero.leftCol;
  const hx = hl.x;
  const hy = hl.y + state.heroOffsetY;
  const heroOffsetY = state.heroOffsetY;

  const headStyle: TextStyle = {
    family: 'sans',
    weight: 700,
    size: bp === 'desktop' ? 68 : bp === 'tablet' ? 52 : 40,
    letterSpacing: bp === 'desktop' ? -2.2 : -1.4,
  };
  const headY = bp === 'mobile' ? hy : hy + 18;
  const subY = bp === 'desktop' ? hy + 106 : bp === 'tablet' ? hy + 88 : hy + 56;
  const wordmarkWidth =
    headStyle.size * 0.78 * 0.85 - headStyle.size * 0.088 + ctx.text.measureWidth('asvara AOSP', headStyle);
  const doodleBounds = computeHeroDoodleBounds(hx, headY, headStyle.size, wordmarkWidth, subY);

  const heroTitleHover = ctx.getHover('hero-title');
  const heroTitleBounce = clamp(state.heroTitleBounceValue, -0.3, 1.35);
  const drawCalls = 0;

  if (bp !== 'mobile') {
    ctx.text.drawText(
      'Android 17  ·  CodeLinaro QSSI 17.0  ·  ASB 2026-12-05',
      hx + 2,
      headY - 22,
      FONT_MONO_SM,
      withAlpha(p.onSurfaceVariant, 0.86),
      'left',
      hl.w,
    );
  }

  ctx.drawYasvaraWordmark(
    hx,
    headY,
    headStyle,
    'asvara AOSP',
    p.primary,
    p.onSurface,
    undefined,
    1 + heroTitleHover * 0.08 + heroTitleBounce * 0.18,
    -heroTitleHover * 1.4 - heroTitleBounce * 4.2,
    heroTitleHover * 2.0 + Math.max(0, heroTitleBounce) * 2.4,
  );

  ctx.text.drawWrappedText(
    HERO_SPEC.subline,
    hx,
    subY,
    hl.w,
    { family: 'sans', weight: bp === 'mobile' ? 400 : 400, size: bp === 'mobile' ? 14 : 16.5 },
    bp === 'mobile' ? lerpRgba(p.onSurface, p.onSurfaceVariant, 0.34) : p.onSurfaceVariant,
    bp === 'mobile' ? 1.46 : 1.58,
    4,
  );

  // M3 Expressive CTA Group (clean individual pills on mobile, connected seam on desktop/tablet)
  const pCta = ctx.layout.hero.primaryCta;
  const h1 = ctx.getHover('hero-download');
  const pOuter = bp === 'mobile' ? 14 : lerp(18, 14, h1);
  const pInner = bp === 'mobile' ? 14 : lerp(7, 12, h1);
  ctx.pushInteractiveCorners(
    'hero-download',
    pCta.x,
    pCta.y + heroOffsetY,
    pCta.w,
    pCta.h,
    pOuter,
    pInner,
    pInner,
    pOuter,
    p.primary,
    undefined,
    0,
    0,
    0.42,
  );
  drawCenteredIconLabel(
    ctx,
    pCta,
    heroOffsetY,
    SdfIconId.Download,
    15,
    HERO_SPEC.primaryCta,
    FONT_BTN,
    p.onPrimary,
    'hero-download',
    8,
  );

  const sCta = ctx.layout.hero.secondaryCta;
  const h2 = ctx.getHover('hero-github');
  const sOuter = bp === 'mobile' ? 14 : lerp(18, 14, h2);
  const sInner = bp === 'mobile' ? 14 : lerp(7, 12, h2);
  ctx.pushInteractiveCorners(
    'hero-github',
    sCta.x,
    sCta.y + heroOffsetY,
    sCta.w,
    sCta.h,
    sInner,
    sOuter,
    sOuter,
    sInner,
    lerpRgba(p.secondaryContainer, p.primaryContainer, h2),
  );
  const sCol = lerpRgba(p.onSecondaryContainer, p.onPrimaryContainer, h2);
  drawCenteredIconLabel(
    ctx,
    sCta,
    heroOffsetY,
    SdfIconId.GitHub,
    16,
    HERO_SPEC.secondaryCta,
    FONT_BTN,
    sCol,
    'hero-github',
    8,
  );

  // Cohesive AOSP Android 17 Quick Settings + System Status Widget Cluster
  const aw = ctx.layout.hero.aospWidgets;
  if (aw) {
    const copy = getAospWidgetCopy(state.aospWidgetState);
    const isTablet = bp === 'tablet';
    const wellSize = isTablet ? 32 : 36;
    const rustActiveVal = clamp(state.rustWidgetValue, 0, 1);
    const framefxActiveVal = clamp(state.framefxWidgetValue, 0, 1);
    const rustHover = ctx.getHover('aosp-widget-rust');
    const framefxHover = ctx.getHover('aosp-widget-framefx');
    const qssiHover = ctx.getHover('aosp-widget-qssi');
    const rustAngle =
      ctx.reducedMotion || !state.aospWidgetState.rustActive ? 0.35 : ctx.elapsedSec * 0.72;

    const qsTiles = [
      {
        id: 'aosp-widget-rust',
        rect: aw.rustTile,
        activeVal: rustActiveVal,
        hover: rustHover,
        icon: SdfIconId.RustGear,
        iconSize: isTablet ? 18 : 20,
        iconParam: rustAngle,
        title: copy.rustTitle,
        sub: copy.rustSub,
      },
      {
        id: 'aosp-widget-framefx',
        rect: aw.framefxTile,
        activeVal: framefxActiveVal,
        hover: framefxHover,
        icon: SdfIconId.Vulkan,
        iconSize: isTablet ? 16 : 18,
        iconParam: 0,
        title: copy.framefxTitle,
        sub: copy.framefxSub,
      },
    ] as const;

    for (let i = 0; i < qsTiles.length; i++) {
      const tile = qsTiles[i];
      const tr = tile.rect;
      const ty = tr.y + heroOffsetY;
      const isOn = tile.activeVal > 0.5;
      const tileRadius = computeQsTileCornerRadius(tr.h, tile.activeVal, tile.hover);
      const tileFill = lerpRgba(
        lerpRgba(p.surfaceContainerHigh, p.surfaceContainerHighest, tile.hover),
        lerpRgba(p.primaryContainer, p.secondaryContainer, tile.hover),
        tile.activeVal,
      );
      const tileStroke = lerpRgba(
        withAlpha(p.outlineVariant, 0.45),
        withAlpha(p.primary, 0.26),
        tile.activeVal,
      );

      ctx.pushInteractivePill(
        tile.id,
        tr.x,
        ty,
        tr.w,
        tr.h,
        tileRadius,
        tileFill,
        tileStroke,
        1,
        isOn ? 0.76 : 0.94,
      );

      const wx = tr.x + (isTablet ? 11 : 13);
      const wy = ty + Math.round((tr.h - wellSize) * 0.5);
      ctx.sdf.push({
        x: wx,
        y: wy,
        w: wellSize,
        h: wellSize,
        radius: lerp(11, wellSize * 0.5, tile.activeVal),
        fill: isOn ? p.primary : p.surfaceContainerHighest,
        glass: isOn ? 0 : 0.48,
        thickGlass: isOn ? 0.36 : undefined,
      });
      ctx.pushAnimatedIcon(
        tile.icon,
        wx + wellSize * 0.5,
        wy + wellSize * 0.5,
        tile.iconSize,
        isOn ? p.onPrimary : p.onSurfaceVariant,
        tile.id,
        tile.icon === SdfIconId.RustGear ? { customParam: tile.iconParam + tile.hover * 1.4 } : undefined,
      );

      const tx = wx + wellSize + 10;
      const tw = Math.max(60, tr.x + tr.w - tx - 14);
      ctx.text.drawText(
        tile.title,
        tx,
        ty + (isTablet ? 13 : 15),
        { family: 'sans', weight: 700, size: isTablet ? 12.5 : 13.5 },
        isOn ? p.onPrimaryContainer : p.onSurface,
        'left',
        tw,
      );
      ctx.text.drawText(
        tile.sub,
        tx,
        ty + (isTablet ? 33 : 36),
        { family: 'sans', weight: 500, size: isTablet ? 10.5 : 11.5 },
        isOn ? withAlpha(p.onPrimaryContainer, 0.8) : p.onSurfaceVariant,
        'left',
        tw,
      );
    }

    // Row 2: Full-width Android 17 AOSP System Info Widget (QSSI 17.0)
    const qw = aw.qssiWidget;
    const qy = qw.y + heroOffsetY;
    const qRadius = lerp(24, 28, qssiHover);
    ctx.pushInteractivePill(
      'aosp-widget-qssi',
      qw.x,
      qy,
      qw.w,
      qw.h,
      qRadius,
      lerpRgba(p.surfaceContainerHigh, p.primaryContainer, qssiHover),
      lerpRgba(withAlpha(p.outlineVariant, 0.45), withAlpha(p.primary, 0.3), qssiHover),
      1,
      lerp(0.94, 0.78, qssiHover),
    );

    const badgeSize = isTablet ? 34 : 38;
    const bx = qw.x + 14;
    const by = qy + Math.round((qw.h - badgeSize) * 0.5);
    ctx.sdf.push({
      x: bx,
      y: by,
      w: badgeSize,
      h: badgeSize,
      shapeType: SdfShapeType.ExpressiveMorph,
      morphFactor: 0.42,
      extra0: ctx.reducedMotion ? 0 : ctx.elapsedSec * 0.14,
      fill: lerpRgba(p.secondaryContainer, p.primary, qssiHover),
    });
    ctx.pushAnimatedIcon(
      SdfIconId.Android,
      bx + badgeSize * 0.5,
      by + badgeSize * 0.5,
      isTablet ? 16 : 18,
      lerpRgba(p.onSecondaryContainer, p.onPrimary, qssiHover),
      'aosp-widget-qssi',
    );

    const chipW = isTablet ? 78 : 88;
    const chipH = 30;
    const chipX = qw.x + qw.w - chipW - 14;
    const chipY = qy + Math.round((qw.h - chipH) * 0.5);
    ctx.sdf.push({
      x: chipX,
      y: chipY,
      w: chipW,
      h: chipH,
      radius: chipH * 0.5,
      fill: lerpRgba(p.surfaceContainerHighest, p.primary, qssiHover),
      glass: lerp(0.55, 0, qssiHover),
      thickGlass: qssiHover > 0.35 ? 0.36 : undefined,
    });
    ctx.text.drawText(
      copy.qssiChip,
      chipX + 12,
      chipY + 8,
      { family: 'mono', weight: 700, size: isTablet ? 10.5 : 11 },
      lerpRgba(p.onSurfaceVariant, p.onPrimary, qssiHover),
      'left',
    );
    ctx.pushAnimatedIcon(
      SdfIconId.ChevronRight,
      chipX + chipW - 13,
      chipY + chipH * 0.5,
      10,
      lerpRgba(p.onSurfaceVariant, p.onPrimary, qssiHover),
      'aosp-widget-qssi',
    );

    const qtx = bx + badgeSize + 12;
    const qtw = Math.max(80, chipX - qtx - 10);
    ctx.text.drawText(
      copy.qssiTitle,
      qtx,
      qy + (isTablet ? 14 : 16),
      { family: 'sans', weight: 700, size: isTablet ? 13 : 14 },
      lerpRgba(p.onSurface, p.onPrimaryContainer, qssiHover),
      'left',
      qtw,
    );
    ctx.text.drawText(
      copy.qssiSub,
      qtx,
      qy + (isTablet ? 35 : 38),
      { family: 'sans', weight: 400, size: isTablet ? 11 : 12 },
      lerpRgba(p.onSurfaceVariant, withAlpha(p.onPrimaryContainer, 0.85), qssiHover),
      'left',
      qtw,
    );
  }

  // Grounded 3-layer soft elliptical ambient shadow + quiet "Drag to rotate 360°" affordance beneath 3D POCO F7 stage
  const ps = ctx.layout.hero.phoneStage;
  const sb = ctx.layout.hero.sandboxBtn;
  const sbP = ctx.layout.hero.sandboxPentasBtn;
  const sbY = sb.y + heroOffsetY;
  const phoneCx = ps.x + ps.w * 0.5;
  const breathe = ctx.reducedMotion ? 0 : Math.sin(ctx.elapsedSec * 1.45);
  const shadowBaseW = bp === 'mobile' ? Math.min(156, ps.w * 0.48) : Math.min(198, ps.w * 0.40);
  const shadowY = sbY - (bp === 'mobile' ? 14 : 30);
  const shadowInk = p.mode === 'light' ? p.scrim : ([0, 0.01, 0.02, 1] as const);
  const shadowLayers: readonly [number, number, number, number][] = [
    [1.0 + breathe * 0.03, bp === 'mobile' ? 14 : 18, 0.028, 0.14],
    [0.72 + breathe * 0.025, bp === 'mobile' ? 9 : 11, 0.042, 0.22],
    [0.44 + breathe * 0.018, bp === 'mobile' ? 5 : 6, 0.055, 0.30],
  ];
  for (let i = 0; i < shadowLayers.length; i++) {
    const [wMul, lh, aLight, aDark] = shadowLayers[i];
    const lw = shadowBaseW * wMul;
    ctx.sdf.push({
      x: phoneCx - lw * 0.5,
      y: shadowY - lh * 0.5,
      w: lw,
      h: lh,
      radius: lh * 0.5,
      fill: withAlpha(shadowInk, p.mode === 'light' ? aLight : aDark),
    });
  }

  if (bp !== 'mobile' && state.phoneHintAlpha > 0.02) {
    const hintAlpha = clamp(state.phoneHintAlpha, 0, 1);
    ctx.text.drawText(
      'Drag to rotate 360°',
      phoneCx,
      sbY - 17,
      FONT_MONO_SM,
      withAlpha(p.onSurfaceVariant, 0.54 * hintAlpha),
      'center',
      ps.w - 32,
    );
  }

  // Connected Dual-Demo Dock inside Showcase Card: [ Laras Studio | Pentas HUD ]
  const larasHover = ctx.getHover('sandbox-launch');
  const pentasHover = ctx.getHover('sandbox-pentas');
  const dockOuterR = bp === 'mobile' ? 18 : 22;
  const dockInnerR = 7;

  const demoButtons = [
    {
      id: 'sandbox-launch',
      rect: sb,
      hover: larasHover,
      isLeft: true,
      primaryIcon: true,
      title: 'Laras Studio',
      sub: 'Live OKLab UI',
    },
    {
      id: 'sandbox-pentas',
      rect: sbP,
      hover: pentasHover,
      isLeft: false,
      primaryIcon: false,
      title: 'Pentas Sidebar',
      sub: 'Live game overlay',
    },
  ] as const;

  for (let i = 0; i < demoButtons.length; i++) {
    const btn = demoButtons[i];
    const r = btn.rect;
    const innerR = bp === 'mobile' ? dockOuterR : lerp(dockInnerR, 14, btn.hover);
    ctx.pushInteractiveCorners(
      btn.id,
      r.x,
      sbY,
      r.w,
      r.h,
      btn.isLeft ? dockOuterR : innerR,
      btn.isLeft ? innerR : dockOuterR,
      btn.isLeft ? innerR : dockOuterR,
      btn.isLeft ? dockOuterR : innerR,
      lerpRgba(p.surfaceContainerHigh, p.primaryContainer, btn.hover),
    );
    const playSize = bp === 'mobile' ? 30 : 34;
    const px = r.x + 10;
    const py = sbY + Math.round((r.h - playSize) * 0.5);
    ctx.sdf.push({
      x: px,
      y: py,
      w: playSize,
      h: playSize,
      radius: lerp(11, playSize * 0.5, btn.hover),
      fill: btn.primaryIcon ? p.primary : lerpRgba(p.secondaryContainer, p.primary, btn.hover),
      glass: btn.primaryIcon ? 0 : lerp(0.55, 0, btn.hover),
      thickGlass: btn.primaryIcon || btn.hover > 0.35 ? 0.36 : undefined,
    });
    ctx.pushAnimatedIcon(
      SdfIconId.Play,
      px + playSize * 0.5 + 1,
      py + playSize * 0.5,
      11,
      btn.primaryIcon ? p.onPrimary : lerpRgba(p.onSecondaryContainer, p.onPrimary, btn.hover),
      btn.id,
    );
    const tx = px + playSize + 10;
    const tw = Math.max(60, r.x + r.w - tx - 8);
    ctx.text.drawText(
      btn.title,
      tx,
      sbY + (bp === 'mobile' ? 10 : 12),
      { family: 'sans', weight: 700, size: bp === 'mobile' ? 12.5 : 14 },
      lerpRgba(p.onSurface, p.onPrimaryContainer, btn.hover),
      'left',
      tw,
    );
    ctx.text.drawText(
      btn.sub,
      tx,
      sbY + (bp === 'mobile' ? 28 : 33),
      { family: 'sans', weight: 400, size: bp === 'mobile' ? 11 : 12 },
      lerpRgba(p.onSurfaceVariant, p.onPrimaryContainer, btn.hover),
      'left',
      tw,
    );
  }

  return { drawCalls, doodleBounds };
}
