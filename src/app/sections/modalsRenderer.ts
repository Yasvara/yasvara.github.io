import { BENTO_SUBSYSTEMS, DeviceRelease } from '../../data/content';
import { computeSelectedImagesSummary, DeviceDownloadState } from '../../engine/deviceDownloads';
import type { KacaUniformParams } from '../../engine/kacaEngine';
import type { Rect } from '../../engine/layout';
import { withAlpha } from '../../engine/m3Color';
import { computeMorphedSubRect, computeSharedElementFrame } from '../../engine/modalMotion';
import { lerpRgba } from '../../engine/motionPrimitives';
import { SdfIconId } from '../../engine/sdfBatch';
import { clamp, lerp } from '../../engine/spring';
import type { BentoMicroShaderRenderer } from '../../scenes/bentoMicroShaders';
import { drawCenteredIconLabel, YasvaraRenderContext } from '../appContext';
import { FONT_BODY_SM, FONT_BTN, FONT_MONO_MD, FONT_MONO_SM } from '../appTypography';

export interface BentoModalRenderState {
  readonly cardIndex: number;
  readonly sourceRect: Rect;
  readonly sourceShaderRect: Rect | null;
  readonly springValue: number;
  readonly shaderPulse: number;
  readonly currentFbo: WebGLFramebuffer | null;
  readonly kacaUniforms: KacaUniformParams;
  readonly skipBlur: boolean;
  readonly bentoShader: BentoMicroShaderRenderer;
  readonly glassCtx: {
    readonly sharpTex: WebGLTexture | null;
    readonly blurTex: WebGLTexture | null;
    readonly kacaParams: KacaUniformParams;
    readonly parallaxX: number;
    readonly parallaxY: number;
    readonly pointerPxX: number;
    readonly pointerPxY: number;
    readonly pointerAlpha: number;
  };
}

export function renderBentoDetailModal(
  ctx: YasvaraRenderContext,
  state: BentoModalRenderState,
): { readonly drawCalls: number; readonly renderedShader: boolean } {
  let drawCalls = 0;
  const p = ctx.palette;
  const w = ctx.viewportW;
  const h = ctx.viewportH;
  const bp = ctx.layout.breakpoint;
  const sub = BENTO_SUBSYSTEMS[state.cardIndex];
  const src = state.sourceRect;
  const dst = ctx.layout.modal.sheet;
  const frame = computeSharedElementFrame(src, dst, state.springValue, 30, 34, 18);
  const { x: mx, y: my, w: mw, h: mh } = frame.rect;

  const scrimOpacity = (p.mode === 'light' ? 0.18 : 0.44) * frame.scrimAlpha;
  ctx.setStackedAdaptiveInk(false, state.kacaUniforms);
  ctx.sdf.begin();
  ctx.sdf.push({ x: 0, y: 0, w, h, fill: withAlpha(p.scrim, scrimOpacity) });
  drawCalls += ctx.sdf.flush(w, h, ctx.elapsedSec);

  ctx.recaptureStackedGlassLayer(state.currentFbo, state.kacaUniforms, state.skipBlur);
  ctx.setStackedAdaptiveInk(false, state.kacaUniforms);

  ctx.sdf.begin();
  ctx.text.begin();

  ctx.sdf.push({
    x: mx,
    y: my,
    w: mw,
    h: mh,
    radius: frame.radius,
    borderWidth: 1,
    fill: p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.88) : withAlpha(p.surfaceContainerHigh, 0.92),
    stroke: withAlpha(p.outlineVariant, 0.56),
    glass: 0.94,
  });

  const modalShaderDrawRect = computeMorphedSubRect(
    state.sourceShaderRect ?? { x: src.x + 16, y: src.y + 16, w: src.w - 32, h: Math.max(80, src.h * 0.5) },
    ctx.layout.modal.shaderRect,
    state.springValue,
    frame.arcLiftPx,
  );

  const titleAlpha = clamp(frame.contentAlpha * 1.15, 0.25, 1);
  ctx.text.drawText(
    sub.title,
    mx + 24,
    my + 22,
    { family: 'sans', weight: 700, size: bp === 'mobile' ? 19 : 21, letterSpacing: -0.3 },
    withAlpha(p.onSurface, titleAlpha),
    'left',
    Math.max(80, mw - 96),
  );

  const alpha = frame.contentAlpha;
  if (alpha > 0.02) {
    const closeW = ctx.layout.modal.closeBtn.w;
    const closeH = ctx.layout.modal.closeBtn.h;
    const closeX = mx + mw - closeW - 18;
    const closeY = my + 16;
    const cHover = ctx.getHover('modal-close');
    const closeBg = lerpRgba(p.surfaceContainerLow, p.surfaceContainerHighest, cHover);
    ctx.pushInteractivePill('modal-close', closeX, closeY, closeW, closeH, closeH * 0.5, withAlpha(closeBg, closeBg[3] * 0.72 * alpha), withAlpha(p.outlineVariant, 0.45 * alpha), 0.9, 0.74 * alpha);
    ctx.pushAnimatedIcon(SdfIconId.Close, closeX + closeW * 0.5, closeY + closeH * 0.5, 14, withAlpha(p.onSurface, alpha), 'modal-close');

    const infoTop = modalShaderDrawRect.y + modalShaderDrawRect.h + 16;
    const infoH = Math.max(108, my + mh - infoTop - 20);
    const infoFill = p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.88 * alpha) : withAlpha(p.surfaceContainerLow, 0.9 * alpha);
    ctx.sdf.push({ x: mx + 24, y: infoTop, w: mw - 48, h: infoH, radius: 20, borderWidth: 1, fill: infoFill, stroke: withAlpha(p.outlineVariant, 0.42 * alpha), glass: 0.36 * alpha });

    const padIn = bp === 'mobile' ? 16 : 18;
    const afterSum = ctx.text.drawWrappedText(sub.detailSummary, mx + 24 + padIn, infoTop + 16, Math.max(120, mw - 48 - padIn * 2), FONT_BODY_SM, withAlpha(p.onSurface, alpha), 1.52, 3);
    const divY = Math.min(infoTop + infoH - 54, afterSum + 14);
    ctx.sdf.push({ x: mx + 24 + padIn, y: divY, w: Math.max(80, mw - 48 - padIn * 2), h: 1, fill: withAlpha(p.outlineVariant, 0.55 * alpha) });
    ctx.text.drawText(sub.service, mx + 24 + padIn, divY + 12, FONT_MONO_MD, withAlpha(p.primary, alpha), 'left', Math.max(80, mw - 48 - padIn * 2));
    ctx.text.drawText(sub.permission, mx + 24 + padIn, divY + 32, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, alpha), 'left', Math.max(80, mw - 48 - padIn * 2));
  }

  drawCalls += ctx.sdf.flush(w, h, ctx.elapsedSec);
  drawCalls += state.bentoShader.render(modalShaderDrawRect, w, h, ctx.elapsedSec, sub.shaderIndex, state.shaderPulse, p, 1, state.glassCtx);
  drawCalls += ctx.text.flush(w, h);
  return { drawCalls, renderedShader: true };
}

export interface DeviceDownloadModalRenderState {
  readonly downloadState: DeviceDownloadState;
  readonly devices: readonly DeviceRelease[];
  readonly sourceRect: Rect;
  readonly springValue: number;
  readonly currentFbo: WebGLFramebuffer | null;
  readonly kacaUniforms: KacaUniformParams;
  readonly skipBlur: boolean;
}

export function renderDeviceDownloadModal(
  ctx: YasvaraRenderContext,
  state: DeviceDownloadModalRenderState,
): number {
  let calls = 0;
  const p = ctx.palette;
  const w = ctx.viewportW;
  const h = ctx.viewportH;
  const bp = ctx.layout.breakpoint;
  const dm = ctx.layout.deviceDownloadModal;
  const dst = dm.sheet;
  const dev = state.devices[state.downloadState.deviceIndex] ?? state.devices[0];
  const isZip = state.downloadState.activeTab === 'zip';
  const frame = computeSharedElementFrame(state.sourceRect, dst, state.springValue, 26, 32, 16);
  const { x: mx, y: my, w: mw, h: mh } = frame.rect;

  const scrimOpacity = (p.mode === 'light' ? 0.18 : 0.44) * frame.scrimAlpha;
  ctx.setStackedAdaptiveInk(false, state.kacaUniforms);
  ctx.sdf.begin();
  ctx.sdf.push({ x: 0, y: 0, w, h, fill: withAlpha(p.scrim, scrimOpacity) });
  calls += ctx.sdf.flush(w, h, ctx.elapsedSec);

  ctx.recaptureStackedGlassLayer(state.currentFbo, state.kacaUniforms, state.skipBlur);
  ctx.setStackedAdaptiveInk(false, state.kacaUniforms);

  ctx.sdf.begin();
  ctx.text.begin();

  ctx.sdf.push({
    x: mx,
    y: my,
    w: mw,
    h: mh,
    radius: frame.radius,
    borderWidth: 1,
    fill: p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.88) : withAlpha(p.surfaceContainerHigh, 0.92),
    stroke: withAlpha(p.outlineVariant, 0.56),
    glass: 0.92,
  });

  if (frame.contentAlpha > 0.02) {
    const alpha = frame.contentAlpha;
    const pad = bp === 'mobile' ? 16 : 24;

    ctx.text.drawText(`${dev.name} · Downloads`, dst.x + pad, dst.y + 20, { family: 'sans', weight: 700, size: bp === 'mobile' ? 17 : 19, letterSpacing: -0.3 }, withAlpha(p.onSurface, alpha), 'left', dst.w - pad * 2 - 48);
    ctx.text.drawText(`${dev.codename} · ${dev.branch} · ${dev.androidVersion} · ${dev.buildDate}`, dst.x + pad, dst.y + 44, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, alpha), 'left', dst.w - pad * 2 - 48);

    const closeBtn = dm.closeBtn;
    const cHover = ctx.getHover('device-modal-close');
    ctx.pushInteractivePill('device-modal-close', closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h, closeBtn.h * 0.5, lerpRgba(p.surfaceContainerLow, p.surfaceContainerHighest, cHover), withAlpha(p.outlineVariant, alpha * 0.7), 1, 0);
    ctx.pushAnimatedIcon(SdfIconId.Close, closeBtn.x + closeBtn.w * 0.5, closeBtn.y + closeBtn.h * 0.5, 14, withAlpha(p.onSurface, alpha), 'device-modal-close');

    const zTab = dm.zipTab;
    const iTab = dm.imagesTab;
    const zHover = ctx.getHover('device-modal-tab-zip');
    const iHover = ctx.getHover('device-modal-tab-images');
    const segOuterR = zTab.h * 0.5;
    const segInnerR = 7;

    ctx.pushInteractiveCorners('device-modal-tab-zip', zTab.x, zTab.y, zTab.w, zTab.h, segOuterR, segInnerR, segInnerR, segOuterR, lerpRgba(p.surfaceContainerLow, p.surfaceContainerHighest, zHover), withAlpha(p.outlineVariant, 0.55), 1, 0);
    ctx.pushInteractiveCorners('device-modal-tab-images', iTab.x, iTab.y, iTab.w, iTab.h, segInnerR, segOuterR, segOuterR, segInnerR, lerpRgba(p.surfaceContainerLow, p.surfaceContainerHighest, iHover), withAlpha(p.outlineVariant, 0.55), 1, 0);
    ctx.pushLiquidBarCapsule('dev-modal-tabs', [zTab, iTab], 0, { fill: p.primary, glass: 0, thickGlass: 0.92, maxStretchPx: 120, minWidth: 16 });

    ctx.text.drawText('Flashable ZIP', zTab.x + zTab.w * 0.5, zTab.y + Math.round((zTab.h - 14) * 0.5), { family: 'sans', weight: 700, size: bp === 'mobile' ? 12.5 : 13.5 }, withAlpha(isZip ? p.onPrimary : p.onSurface, alpha), 'center');
    ctx.text.drawText(`Partition Images (${dev.partitionImages.length})`, iTab.x + iTab.w * 0.5, iTab.y + Math.round((iTab.h - 14) * 0.5), { family: 'sans', weight: 700, size: bp === 'mobile' ? 12.5 : 13.5 }, withAlpha(!isZip ? p.onPrimary : p.onSurface, alpha), 'center');

    const dmSwap = ctx.getSwap('dev-modal').getTransform(18, 4);
    const bodyAlpha = alpha * dmSwap.alpha;

    if (isZip) {
      const zc = dm.zipCard;
      const zip = dev.zipArtifact;
      const cPad = bp === 'mobile' ? 16 : 20;
      ctx.sdf.push({ x: zc.x, y: zc.y, w: zc.w, h: zc.h, radius: 22, borderWidth: 1, fill: p.surfaceContainerLow, stroke: withAlpha(p.outlineVariant, 0.55), glass: 0 });
      ctx.sdf.push({ x: zc.x + cPad, y: zc.y + 22, w: 8, h: 8, radius: 4, fill: p.primary });
      ctx.text.drawText('OFFICIAL FULL OTA · A/B CoW', zc.x + cPad + 14, zc.y + 18, FONT_MONO_SM, withAlpha(p.primary, alpha));
      ctx.text.drawText(zip.sizeLabel, zc.x + zc.w - cPad, zc.y + 18, { family: 'mono', weight: 700, size: 12 }, withAlpha(p.onSurface, alpha), 'right');
      ctx.text.drawText(zip.filename, zc.x + cPad, zc.y + 44, { family: 'mono', weight: 700, size: bp === 'mobile' ? 12.5 : 14.5 }, withAlpha(p.onSurface, alpha), 'left', zc.w - cPad * 2);
      ctx.text.drawText(`SHA-256 · ${zip.sha256.slice(0, 20)}...${zip.sha256.slice(-12)}`, zc.x + cPad, zc.y + 72, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, alpha), 'left', zc.w - cPad * 2);
      ctx.text.drawText('Includes full system, vendor, product, boot, init_boot, and dtbo payload.', zc.x + cPad, zc.y + 96, { family: 'sans', weight: 400, size: bp === 'mobile' ? 11.5 : 12.5 }, withAlpha(p.onSurfaceVariant, alpha), 'left', zc.w - cPad * 2);

      const zdBtn = dm.zipDownloadBtn;
      const zdHover = ctx.getHover('device-zip-download');
      ctx.pushInteractiveCorners('device-zip-download', zdBtn.x, zdBtn.y, zdBtn.w, zdBtn.h, lerp(22, 14, zdHover), 7, 7, lerp(22, 14, zdHover), p.primary, undefined, 0, 0, 0.96);
      drawCenteredIconLabel(ctx, zdBtn, 0, SdfIconId.Download, 14, bp === 'mobile' ? 'Download ZIP' : 'Download ROM ZIP', FONT_BTN, withAlpha(p.onPrimary, bodyAlpha), 'device-zip-download', 7);

      const zsBtn = dm.zipCopyShaBtn;
      const zsHover = ctx.getHover('device-zip-copy-sha');
      const zsCol = withAlpha(lerpRgba(p.onSecondaryContainer, p.onPrimaryContainer, zsHover), bodyAlpha);
      ctx.pushInteractiveCorners('device-zip-copy-sha', zsBtn.x, zsBtn.y, zsBtn.w, zsBtn.h, 7, lerp(22, 14, zsHover), lerp(22, 14, zsHover), 7, lerpRgba(p.secondaryContainer, p.primaryContainer, zsHover), undefined, 0, 0);
      drawCenteredIconLabel(ctx, zsBtn, 0, SdfIconId.Copy, 14, bp === 'mobile' ? 'SHA-256' : 'Copy SHA-256', FONT_BTN, zsCol, 'device-zip-copy-sha', 7);

      const sl = dm.sideloadCard;
      ctx.sdf.push({ x: sl.x, y: sl.y, w: sl.w, h: sl.h, radius: 18, borderWidth: 1, fill: p.surfaceContainerLow, stroke: withAlpha(p.outlineVariant, 0.52), glass: 0 });
      const slCopy = dm.zipCopySideloadBtn;
      const slHover = ctx.getHover('device-zip-copy-sideload');
      ctx.text.drawText('RECOVERY SIDELOAD', sl.x + 16, sl.y + 13, { family: 'mono', weight: 600, size: 10.5 }, withAlpha(p.onSurfaceVariant, bodyAlpha));
      ctx.text.drawText(zip.sideloadCmd, sl.x + 16, sl.y + 34, FONT_MONO_SM, withAlpha(p.onSurface, bodyAlpha), 'left', slCopy.x - sl.x - 28);
      ctx.pushInteractivePill('device-zip-copy-sideload', slCopy.x, slCopy.y, slCopy.w, slCopy.h, slCopy.h * 0.5, lerpRgba(p.surfaceContainerHighest, p.primaryContainer, slHover), withAlpha(p.outlineVariant, 0.55), 1, 0);
      const col = withAlpha(lerpRgba(p.onSurface, p.onPrimaryContainer, slHover), bodyAlpha);
      ctx.pushAnimatedIcon(SdfIconId.Copy, slCopy.x + 22, slCopy.y + slCopy.h * 0.5, 13, col, 'device-zip-copy-sideload');
      ctx.text.drawText('Copy', slCopy.x + 34, slCopy.y + 10, { family: 'sans', weight: 600, size: 12 }, col);

      const sw = dm.switchToImagesBtn;
      const swHover = ctx.getHover('device-switch-images');
      const swCol = lerpRgba(p.onSurface, p.onPrimaryContainer, swHover);
      ctx.pushInteractivePill('device-switch-images', sw.x, sw.y, sw.w, sw.h, 22, lerpRgba(p.surfaceContainerLow, p.primaryContainer, swHover), withAlpha(lerpRgba(p.outlineVariant, p.primary, swHover), 0.55), 1, 0);
      ctx.text.drawText(
        bp === 'mobile'
          ? 'Pick individual .img files (boot, init_boot...)'
          : 'Need individual fastboot .img files? Pick boot, init_boot, vendor_boot, dtbo...',
        sw.x + 18,
        sw.y + 14,
        { family: 'sans', weight: 600, size: bp === 'mobile' ? 11.5 : 12.5 },
        withAlpha(swCol, bodyAlpha),
        'left',
        sw.w - 48,
      );
      ctx.pushAnimatedIcon(SdfIconId.ChevronRight, sw.x + sw.w - 22, sw.y + sw.h * 0.5, 12, withAlpha(swCol, bodyAlpha), 'device-switch-images');
    } else {
      const images = dev.partitionImages;
      const selectedSet = new Set(state.downloadState.selectedImageIds);
      const summary = computeSelectedImagesSummary(state.downloadState.selectedImageIds, images);

      for (let i = 0; i < dm.presetChips.length; i++) {
        const chip = dm.presetChips[i];
        const cId = `device-img-preset-${chip.id}`;
        const hover = ctx.getHover(cId);
        const isMatch =
          (chip.id === 'all' && selectedSet.size === images.length) ||
          (chip.id === 'clear' && selectedSet.size === 0) ||
          (chip.id === 'boot-init' && selectedSet.size === 2 && selectedSet.has('boot') && selectedSet.has('init_boot')) ||
          (chip.id === 'clean' && selectedSet.size === 4 && selectedSet.has('boot') && selectedSet.has('init_boot') && selectedSet.has('vendor_boot') && selectedSet.has('dtbo'));

        ctx.pushInteractivePill(cId, chip.rect.x, chip.rect.y, chip.rect.w, chip.rect.h, chip.rect.h * 0.5, isMatch ? p.primaryContainer : lerpRgba(p.surfaceContainerLow, p.surfaceContainerHighest, hover), isMatch ? withAlpha(p.primary, 0.45) : withAlpha(p.outlineVariant, 0.55), 1, 0);
        ctx.text.drawText(chip.id === 'all' ? `All (${images.length})` : chip.label, chip.rect.x + chip.rect.w * 0.5, chip.rect.y + Math.round((chip.rect.h - 12) * 0.5), { family: 'sans', weight: isMatch ? 700 : 600, size: bp === 'mobile' ? 11 : 11.5 }, withAlpha(isMatch ? p.onPrimaryContainer : p.onSurfaceVariant, bodyAlpha), 'center');
      }

      for (let i = 0; i < Math.min(images.length, dm.imageCards.length); i++) {
        const img = images[i];
        const rect = dm.imageCards[i];
        const cardId = `device-img-card-${i}`;
        const hover = ctx.getHover(cardId);
        const isSelected = selectedSet.has(img.id);

        ctx.pushInteractivePill(cardId, rect.x, rect.y, rect.w, rect.h, 16, isSelected ? p.primaryContainer : lerpRgba(p.surfaceContainerLow, p.surfaceContainerHighest, hover), isSelected ? withAlpha(p.primary, 0.55) : withAlpha(p.outlineVariant, 0.52), isSelected ? 1.5 : 1, 0);
        const cbSize = bp === 'mobile' ? 18 : 20;
        const cbX = rect.x + (bp === 'mobile' ? 10 : 13);
        const cbY = rect.y + Math.round((rect.h - cbSize) * 0.5);
        ctx.sdf.push({ x: cbX, y: cbY, w: cbSize, h: cbSize, radius: 6, borderWidth: isSelected ? 0 : 1.5, fill: isSelected ? p.primary : [0, 0, 0, 0], stroke: isSelected ? undefined : withAlpha(p.outline, 0.75) });
        if (isSelected) {
          ctx.pushAnimatedIcon(SdfIconId.Check, cbX + cbSize * 0.5, cbY + cbSize * 0.5, 11, p.onPrimary, cardId);
        }

        const tx = cbX + cbSize + (bp === 'mobile' ? 8 : 11);
        const sizeW = bp === 'mobile' ? 0 : 56;
        const nameW = Math.max(60, rect.x + rect.w - tx - sizeW - 10);
        ctx.text.drawText(img.filename, tx, rect.y + (bp === 'mobile' ? 12 : 13), { family: 'mono', weight: 700, size: bp === 'mobile' ? 11.5 : 12.5 }, withAlpha(isSelected ? p.onPrimaryContainer : p.onSurface, bodyAlpha), 'left', nameW);
        ctx.text.drawText(bp === 'mobile' ? `${img.sizeLabel} · ${img.role}` : img.role, tx, rect.y + (bp === 'mobile' ? 34 : 35), { family: 'sans', weight: 400, size: bp === 'mobile' ? 10.5 : 11.5 }, withAlpha(isSelected ? withAlpha(p.onPrimaryContainer, 0.82) : p.onSurfaceVariant, bodyAlpha), 'left', rect.x + rect.w - tx - 10);
        if (bp !== 'mobile') {
          ctx.text.drawText(img.sizeLabel, rect.x + rect.w - 13, rect.y + 14, { family: 'mono', weight: 600, size: 11 }, withAlpha(isSelected ? p.primary : p.onSurfaceVariant, bodyAlpha), 'right');
        }
      }

      ctx.sdf.push({ x: dst.x + pad, y: dm.imagesDividerY, w: dst.w - pad * 2, h: 1, fill: withAlpha(p.outlineVariant, 0.5) });
      const summaryX = dst.x + pad;
      const summaryY = bp === 'mobile' ? dm.imagesDividerY + 10 : dm.imagesDownloadBtn.y + 4;
      const summaryW = bp === 'mobile' ? dst.w - pad * 2 : dm.imagesCopyCmdBtn.x - summaryX - 14;
      ctx.text.drawText(summary.count > 0 ? `${summary.count} image${summary.count > 1 ? 's' : ''} selected · ${summary.totalLabel}` : 'No images selected', summaryX, summaryY, { family: 'sans', weight: 700, size: bp === 'mobile' ? 12.5 : 13.5 }, withAlpha(p.onSurface, bodyAlpha), 'left', summaryW);
      ctx.text.drawText(summary.count > 0 ? 'Fastboot flash ready · A/B QSSI 17.0' : 'Tap any .img card above to include', summaryX, summaryY + 20, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, bodyAlpha), 'left', summaryW);

      const cpBtn = dm.imagesCopyCmdBtn;
      const cpHover = ctx.getHover('device-img-copy-cmd');
      const cpCol = summary.count === 0 ? withAlpha(p.onSurfaceVariant, 0.6) : lerpRgba(p.onSecondaryContainer, p.onPrimaryContainer, cpHover);
      ctx.pushInteractiveCorners('device-img-copy-cmd', cpBtn.x, cpBtn.y, cpBtn.w, cpBtn.h, lerp(22, 14, cpHover), 7, 7, lerp(22, 14, cpHover), summary.count === 0 ? p.surfaceContainerLow : lerpRgba(p.secondaryContainer, p.primaryContainer, cpHover), undefined, 0, 0);
      drawCenteredIconLabel(ctx, cpBtn, 0, SdfIconId.Copy, 13, bp === 'mobile' ? 'Fastboot' : 'Copy Fastboot', FONT_BTN, cpCol, 'device-img-copy-cmd', 7);

      const dlBtn = dm.imagesDownloadBtn;
      const dlHover = ctx.getHover('device-img-download');
      const hasSel = summary.count > 0;
      const dlCol = hasSel ? p.onPrimary : withAlpha(p.onSurfaceVariant, 0.65);
      ctx.pushInteractiveCorners('device-img-download', dlBtn.x, dlBtn.y, dlBtn.w, dlBtn.h, 7, lerp(22, 14, dlHover), lerp(22, 14, dlHover), 7, hasSel ? p.primary : p.surfaceContainerLow, undefined, 0, 0, hasSel ? 0.96 : undefined);
      drawCenteredIconLabel(ctx, dlBtn, 0, SdfIconId.Download, 14, hasSel ? `Download (${summary.count})` : 'Select Images', FONT_BTN, dlCol, 'device-img-download', 7);
    }
  }

  calls += ctx.sdf.flush(w, h, ctx.elapsedSec);
  calls += ctx.text.flush(w, h);
  return calls;
}
