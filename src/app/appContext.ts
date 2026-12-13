import type { PageTab } from '../data/content';
import type { KacaArchetype, KacaUniformParams } from '../engine/kacaEngine';
import type { PageLayout, Rect } from '../engine/layout';
import type { M3Palette, RGBA } from '../engine/m3Color';
import type { SdfBatchRenderer, SdfIconId } from '../engine/sdfBatch';
import type { TextEngine, TextStyle } from '../engine/textEngine';
import type { DirectionalSwapController, LiquidBarController } from '../engine/uiMotion';
import type { AnimatedIconOptions, LiquidBarCapsuleOptions } from './appTypography';

/**
 * Shared render context passed to modular section renderers so each page section,
 * navbar layer, and modal stays self-contained, strongly typed, and free of circular imports.
 */
export interface YasvaraRenderContext {
  readonly sdf: SdfBatchRenderer;
  readonly text: TextEngine;
  readonly palette: M3Palette;
  readonly layout: PageLayout;
  readonly viewportW: number;
  readonly viewportH: number;
  readonly scrollY: number;
  readonly elapsedSec: number;
  readonly reducedMotion: boolean;
  readonly activeTab: PageTab;
  readonly tabRevealProgress: number;
  readonly kacaArchetype: KacaArchetype;
  readonly isAnyModalOpen: boolean;

  getHover(id: string): number;
  getLiquidBar(key: string): LiquidBarController;
  getSwap(key: string): DirectionalSwapController;
  pushLiquidBarCapsule(key: string, rects: readonly Rect[], offsetY: number, opts: LiquidBarCapsuleOptions): void;
  pushAnimatedIcon(
    iconId: SdfIconId,
    cx: number,
    cy: number,
    size: number,
    color: RGBA,
    hoverId?: string,
    opts?: AnimatedIconOptions,
  ): void;
  pushInteractivePill(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    fill: RGBA,
    stroke?: RGBA,
    borderWidth?: number,
    glass?: number,
    thickGlass?: number,
  ): void;
  pushInteractiveCorners(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    rTL: number,
    rTR: number,
    rBR: number,
    rBL: number,
    fill: RGBA,
    stroke?: RGBA,
    borderWidth?: number,
    glass?: number,
    thickGlass?: number,
  ): void;
  drawYasvaraWordmark(
    x: number,
    topY: number,
    style: TextStyle,
    suffix: string,
    logoColor: RGBA,
    textColor: RGBA,
    maxWidth?: number,
    logoScale?: number,
    logoOffsetY?: number,
    textShiftX?: number,
  ): void;
  setStackedAdaptiveInk(enabled: boolean, kacaUniforms: KacaUniformParams): void;
  recaptureStackedGlassLayer(
    currentFbo: WebGLFramebuffer | null,
    kacaUniforms: KacaUniformParams,
    skipBlur?: boolean,
  ): void;
}

/**
 * Shared helper for drawing a centered animated SDF icon + text label inside any CTA button.
 * Eliminates repeated measureWidth/centering boilerplate across Hero, Devices, Wallpapers, and Modals.
 */
export function drawCenteredIconLabel(
  ctx: YasvaraRenderContext,
  rect: Rect,
  offsetY: number,
  iconId: SdfIconId,
  iconSize: number,
  label: string,
  style: TextStyle,
  color: RGBA,
  hoverId: string,
  gap = 8,
): void {
  const labelW = ctx.text.measureWidth(label, style);
  const groupW = iconSize + gap + labelW;
  const startX = rect.x + (rect.w - groupW) * 0.5;
  const ry = rect.y + offsetY;
  ctx.pushAnimatedIcon(iconId, startX + iconSize * 0.5, ry + rect.h * 0.5, iconSize, color, hoverId);
  ctx.text.drawText(label, startX + iconSize + gap, ry + (rect.h - style.size) * 0.5, style, color);
}
