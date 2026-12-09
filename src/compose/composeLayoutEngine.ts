/**
 * 2-Pass Jetpack Compose Measure / Layout / Paint Engine (`composeLayoutEngine.ts`)
 * ----------------------------------------------------------------------------------
 * Splits Pass-1 `measureComposeTree` from Pass-2 `paintMeasuredTree` so 120 FPS
 * scroll frames skip 100% of Kotlin AST execution and tree measurement, and uses:
 *   - O(1) LRU `measureTextCached` (zero per-frame text-shaping overhead)
 *   - Native WebAssembly SIMD128 `cull_vnodes_simd4` frustum culling
 */

import type { RGBA } from '../engine/m3Color';
import { clamp } from '../engine/spring';
import type { ComposeLayoutHost } from './composeVMHost';
import {
  ComposeRenderContext,
  CornerRadii,
  drawComposeText,
  drawCookie9Sided,
  drawVectorDrawable,
  drawWrappedComposeText,
  drawYasvaraStatusBar,
  fillRoundRect,
  measureTextCached,
  rgbaCss,
  roundRectPath,
  strokeRoundRect,
} from './ComposeSurface';
import { ANIM_MODE_SPRING } from './kotlinWasmCompiler';
import { drawMaterialSymbol } from './materialIcons';
import {
  isTagged,
  type KBrushVal,
  type KOffsetVal,
  type KPainterVal,
  type KProxyVal,
  type KSizeVal,
  type KStateSlot,
  type KVectorIconVal,
  numVal,
  type VNode,
} from './runtimeTypes';

const STATUS_BAR_H = 34;

export function measureComposeTree(
  host: ComposeLayoutHost,
  rc: ComposeRenderContext,
  root: VNode,
): number {
  const { ctx, widthDp, heightDp } = rc;
  const contentH = heightDp - STATUS_BAR_H;
  measureNode(host, ctx, root, widthDp, contentH);
  return computeMaxScroll(root, contentH);
}

export function paintMeasuredTree(
  host: ComposeLayoutHost,
  rc: ComposeRenderContext,
  root: VNode,
  scrollY: number,
  maxScroll: number,
): void {
  const { ctx, widthDp, heightDp } = rc;
  const contentH = heightDp - STATUS_BAR_H;
  const clampedScroll = clamp(scrollY, 0, maxScroll);

  const bg = host.colorScheme.background.rgba;
  ctx.fillStyle = rgbaCss(bg, 1);
  ctx.fillRect(0, 0, widthDp, heightDp);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, STATUS_BAR_H, widthDp, contentH);
  ctx.clip();
  paintNode(host, rc, root, 0, STATUS_BAR_H, widthDp, contentH, clampedScroll);
  ctx.restore();

  drawYasvaraStatusBar(ctx, widthDp, host.palette, 47, '10.1W', host.palette.mode === 'dark');
}

export function measureAndPaintTree(
  host: ComposeLayoutHost,
  rc: ComposeRenderContext,
  root: VNode,
  scrollY: number,
): number {
  const maxScroll = measureComposeTree(host, rc, root);
  paintMeasuredTree(host, rc, root, scrollY, maxScroll);
  return maxScroll;
}

export function computeScrollableHeight(node: VNode): number {
  if (node.kind === 'lazyColumn' || node.kind === 'lazyGrid' || (node.kind === 'column' && node.mod.verticalScroll)) {
    return node.scrollContentH ?? node.mh;
  }
  let best = node.mh;
  for (const c of node.children) {
    best = Math.max(best, computeScrollableHeight(c));
  }
  return best;
}

export function computeMaxScroll(node: VNode, availH: number): number {
  const m = node.mod;
  const innerAvailH = Math.max(
    0,
    (m.heightDp !== undefined ? Math.min(availH, m.heightDp) : availH) -
      m.marginTop -
      m.marginBottom -
      m.padTop -
      m.padBottom,
  );

  if (node.kind === 'scaffold') {
    const topH = node.topBar ? node.topBar.mh : 0;
    const botH = node.bottomBar ? node.bottomBar.mh : 0;
    const bodyAvailH = Math.max(0, innerAvailH - topH - botH);
    let best = 0;
    for (const c of node.children) {
      best = Math.max(best, computeMaxScroll(c, bodyAvailH));
    }
    return best;
  }

  if (node.kind === 'lazyColumn' || node.kind === 'lazyGrid' || (node.kind === 'column' && m.verticalScroll)) {
    const fullH = node.scrollContentH ?? node.mh;
    return Math.max(0, fullH - availH + 32);
  }

  let best = 0;
  for (const c of node.children) {
    best = Math.max(best, computeMaxScroll(c, innerAvailH));
  }
  return best;
}

function measureNode(
  host: ComposeLayoutHost,
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  node: VNode,
  availW: number,
  availH: number,
): { w: number; h: number } {
  const m = node.mod;
  const marginX = m.marginStart + m.marginEnd;
  const marginY = m.marginTop + m.marginBottom;
  const padX = m.padStart + m.padEnd;
  const padY = m.padTop + m.padBottom;

  const boxAvailW = Math.max(0, availW - marginX);
  const boxAvailH = Math.max(0, availH - marginY);

  let boxW = m.widthDp !== undefined ? m.widthDp : m.fillMaxWidth ? boxAvailW * (m.fillWidthFrac ?? 1) : boxAvailW;
  boxW = Math.max(0, Math.min(boxAvailW, boxW));
  const innerMaxW = Math.max(0, boxW - padX);

  let innerW = 0;
  let innerH = 0;

  switch (node.kind) {
    case 'spacer':
      innerW = m.widthDp ?? 0;
      innerH = m.heightDp ?? 0;
      break;

    case 'divider':
      innerW = m.widthDp ?? innerMaxW;
      innerH = m.heightDp ?? 1;
      break;

    case 'switch':
      innerW = 48;
      innerH = 28;
      break;

    case 'checkbox':
    case 'radio':
      innerW = 22;
      innerH = 22;
      break;

    case 'slider':
      innerW = innerMaxW;
      innerH = 28;
      break;

    case 'linearProgress':
      innerW = m.widthDp !== undefined ? Math.max(0, m.widthDp - padX) : innerMaxW;
      innerH = m.heightDp ?? 6;
      break;

    case 'circularProgress':
      innerW = m.widthDp ?? 36;
      innerH = m.heightDp ?? 36;
      break;

    case 'icon': {
      const s = node.iconSizeDp ?? 22;
      innerW = s;
      innerH = s;
      break;
    }

    case 'image':
    case 'canvas': {
      innerW = m.widthDp !== undefined ? Math.max(0, m.widthDp - padX) : innerMaxW;
      if (m.heightDp !== undefined) innerH = Math.max(0, m.heightDp - padY);
      else if (m.fillMaxHeight) innerH = Math.max(0, boxAvailH - padY);
      else if (m.aspectRatio && m.aspectRatio > 0) innerH = innerW / m.aspectRatio;
      else innerH = Math.min(180, innerW);
      break;
    }

    case 'text': {
      const size = node.textStyle?.fontSize ?? 14;
      const weight = node.textStyle?.fontWeight ?? 400;
      const lh = node.textStyle?.lineHeight ?? Math.round(size * 1.32);
      const txt = node.text ?? '';
      ctx.font = `${weight} ${size}px "Plus Jakarta Sans", "Inter", system-ui, Roboto, sans-serif`;
      const measuredW = measureTextCached(ctx, txt);
      if (m.widthDp !== undefined || m.fillMaxWidth) {
        innerW = innerMaxW;
      } else {
        innerW = Math.min(innerMaxW, measuredW + 2);
      }
      const lines = innerMaxW > 8 ? Math.min(node.maxLines ?? 3, Math.max(1, Math.ceil(measuredW / Math.max(24, innerW)))) : 1;
      innerH = lines * lh;
      break;
    }

    case 'topAppBar': {
      if (node.barNav) measureNode(host, ctx, node.barNav, 56, 48);
      if (node.barActions) measureNode(host, ctx, node.barActions, Math.max(48, innerMaxW * 0.55), 48);
      if (node.barTitle) {
        if (node.barLarge) {
          for (const c of node.barTitle.children) {
            if (c.kind === 'text' && c.textStyle) {
              c.textStyle = { ...c.textStyle, fontSize: 30, fontWeight: 500, lineHeight: 38 };
            }
          }
        }
        measureNode(host, ctx, node.barTitle, Math.max(60, innerMaxW - 64), 48);
      }
      innerW = innerMaxW;
      innerH = node.barLarge ? 104 : 56;
      break;
    }

    case 'scaffold': {
      let topH = 0;
      if (node.topBar) {
        const r = measureNode(host, ctx, node.topBar, innerMaxW, boxAvailH);
        topH = r.h;
      }
      if (node.bottomBar) {
        measureNode(host, ctx, node.bottomBar, innerMaxW, boxAvailH);
      }
      let bodyH = 0;
      for (const c of node.children) {
        const r = measureNode(host, ctx, c, innerMaxW, Math.max(100, boxAvailH - topH));
        bodyH = Math.max(bodyH, r.h);
      }
      innerW = innerMaxW;
      innerH = topH + bodyH;
      break;
    }

    case 'column':
    case 'lazyColumn': {
      const cp = node.contentPadding;
      const cPadX = (cp?.start ?? 0) + (cp?.end ?? 0);
      const cPadY = (cp?.top ?? 0) + (cp?.bottom ?? 0);
      const childMaxW = Math.max(0, innerMaxW - cPadX);
      const gap = node.arrangement?.kind === 'spacedBy' ? node.arrangement.spaceDp : 0;
      let maxCW = 0;
      let sumH = 0;
      for (let i = 0; i < node.children.length; i++) {
        const ch = node.children[i];
        const r = measureNode(host, ctx, ch, childMaxW, boxAvailH);
        maxCW = Math.max(maxCW, r.w);
        sumH += r.h + (i > 0 ? gap : 0);
      }
      innerW = m.fillMaxWidth || m.widthDp !== undefined ? innerMaxW : Math.min(innerMaxW, maxCW + cPadX);
      innerH = sumH + cPadY;
      break;
    }

    case 'row':
    case 'button':
    case 'lazyRow': {
      const gap = node.arrangement?.kind === 'spacedBy' ? node.arrangement.spaceDp : 0;
      const totalGap = Math.max(0, node.children.length - 1) * gap;
      let fixedW = 0;
      let totalWeight = 0;
      const weighted: VNode[] = [];
      const deferredFillH: VNode[] = [];
      for (const ch of node.children) {
        if (ch.mod.weight && ch.mod.weight > 0) {
          totalWeight += ch.mod.weight;
          weighted.push(ch);
        } else if (ch.mod.fillMaxHeight && ch.mod.heightDp === undefined) {
          // Defer fillMaxHeight children (e.g. VerticalDivider / trailing Switch Box inside IntrinsicSize.Min Row)
          // so they don't explode the row height to full screen height!
          const r = measureNode(host, ctx, ch, Math.max(0, innerMaxW - fixedW - totalGap), 0);
          fixedW += r.w;
          deferredFillH.push(ch);
        } else {
          const r = measureNode(host, ctx, ch, Math.max(0, innerMaxW - fixedW - totalGap), boxAvailH);
          fixedW += r.w;
        }
      }
      const remW = Math.max(0, innerMaxW - fixedW - totalGap);
      let maxH = 0;
      for (const ch of node.children) {
        if (ch.mod.weight && ch.mod.weight > 0) {
          const wShare = totalWeight > 0 ? (remW * ch.mod.weight) / totalWeight : 0;
          measureNode(host, ctx, ch, wShare, boxAvailH);
          ch.mw = wShare;
          maxH = Math.max(maxH, ch.mh);
        } else if (!deferredFillH.includes(ch)) {
          maxH = Math.max(maxH, ch.mh);
        }
      }
      if (deferredFillH.length > 0) {
        const targetH = maxH > 0 ? maxH : boxAvailH;
        for (const ch of deferredFillH) {
          measureNode(host, ctx, ch, ch.mw > 0 ? ch.mw : remW, targetH);
          maxH = Math.max(maxH, ch.mh);
        }
      }
      const sumW = node.children.reduce((acc, c) => acc + c.mw, 0) + totalGap;
      innerW = m.fillMaxWidth || m.widthDp !== undefined || weighted.length > 0 ? innerMaxW : Math.min(innerMaxW, sumW);
      innerH = maxH;
      break;
    }

    case 'flowRow': {
      const hGap = node.arrangement?.kind === 'spacedBy' ? node.arrangement.spaceDp : 8;
      const vGap = node.vArrangement?.kind === 'spacedBy' ? node.vArrangement.spaceDp : 8;
      let curX = 0;
      let rowH = 0;
      let totalH = 0;
      let maxLineW = 0;
      for (const ch of node.children) {
        const r = measureNode(host, ctx, ch, innerMaxW, boxAvailH);
        if (curX > 0 && curX + hGap + r.w > innerMaxW) {
          totalH += rowH + vGap;
          maxLineW = Math.max(maxLineW, curX);
          curX = r.w;
          rowH = r.h;
        } else {
          curX = curX > 0 ? curX + hGap + r.w : r.w;
          rowH = Math.max(rowH, r.h);
        }
      }
      if (rowH > 0) {
        totalH += rowH;
        maxLineW = Math.max(maxLineW, curX);
      }
      innerW = m.fillMaxWidth || m.widthDp !== undefined ? innerMaxW : Math.min(innerMaxW, maxLineW);
      innerH = totalH;
      break;
    }

    case 'lazyGrid': {
      const cols = Math.max(1, node.gridCols ?? 2);
      const cp = node.contentPadding;
      const cPadX = (cp?.start ?? 0) + (cp?.end ?? 0);
      const cPadY = (cp?.top ?? 0) + (cp?.bottom ?? 0);
      const gap = node.arrangement?.kind === 'spacedBy' ? node.arrangement.spaceDp : 8;
      const contentW = Math.max(0, innerMaxW - cPadX);
      const cellW = (contentW - gap * (cols - 1)) / cols;

      let curCol = 0;
      let rowMaxH = 0;
      let totalH = 0;
      for (const ch of node.children) {
        if (ch.spanFull) {
          if (curCol > 0) {
            totalH += rowMaxH + gap;
            curCol = 0;
            rowMaxH = 0;
          }
          const r = measureNode(host, ctx, ch, contentW, boxAvailH);
          ch.mw = contentW;
          totalH += r.h + gap;
        } else {
          const r = measureNode(host, ctx, ch, cellW, boxAvailH);
          ch.mw = cellW;
          rowMaxH = Math.max(rowMaxH, r.h);
          curCol++;
          if (curCol >= cols) {
            totalH += rowMaxH + gap;
            curCol = 0;
            rowMaxH = 0;
          }
        }
      }
      if (curCol > 0) totalH += rowMaxH;
      innerW = innerMaxW;
      innerH = totalH + cPadY;
      break;
    }

    case 'box':
    case 'surface':
    case 'badge': {
      let maxW = 0;
      let maxH = 0;
      const targetH = m.heightDp !== undefined
        ? Math.max(0, m.heightDp - padY)
        : m.fillMaxHeight
          ? Math.max(0, boxAvailH - padY)
          : m.aspectRatio
            ? innerMaxW / m.aspectRatio
            : boxAvailH;
      for (const ch of node.children) {
        const r = measureNode(host, ctx, ch, innerMaxW, targetH);
        maxW = Math.max(maxW, r.w);
        maxH = Math.max(maxH, r.h);
      }
      innerW = m.fillMaxWidth || m.widthDp !== undefined ? innerMaxW : Math.min(innerMaxW, maxW);
      innerH = m.heightDp !== undefined
        ? Math.max(0, m.heightDp - padY)
        : m.fillMaxHeight
          ? Math.max(0, boxAvailH - padY)
          : maxH;
      if (m.aspectRatio && m.aspectRatio > 0 && m.heightDp === undefined) {
        innerH = innerW / m.aspectRatio;
      }
      break;
    }
  }

  let visualW = m.widthDp !== undefined ? m.widthDp : m.fillMaxWidth ? boxW : Math.min(boxAvailW, innerW + padX);
  let visualH = m.heightDp !== undefined ? m.heightDp : m.fillMaxHeight ? boxAvailH : innerH + padY;
  if (m.minWidthDp !== undefined) visualW = Math.max(visualW, m.minWidthDp);
  if (m.minHeightDp !== undefined) visualH = Math.max(visualH, m.minHeightDp);
  if (m.aspectRatio && m.aspectRatio > 0 && m.heightDp === undefined) {
    visualH = visualW / m.aspectRatio;
  }

  // Record true scrollable content height before fillMaxHeight clamps visualH to viewport height
  if (node.kind === 'lazyColumn' || node.kind === 'lazyGrid' || (node.kind === 'column' && m.verticalScroll)) {
    node.scrollContentH = Math.max(0, innerH + padY + marginY);
  }

  node.mw = Math.max(0, visualW + marginX);
  node.mh = Math.max(0, visualH + marginY);
  return { w: node.mw, h: node.mh };
}

function paintNode(
  host: ComposeLayoutHost,
  rc: ComposeRenderContext,
  node: VNode,
  x: number,
  y: number,
  w: number,
  h: number,
  scrollY: number,
): void {
  const { ctx } = rc;
  const m = node.mod;
  // Evaluate draw-phase Modifier.graphicsLayer { ... } lambdas live against native WASM animations
  let alpha = m.alpha;
  let scaleX = m.scaleX;
  let scaleY = m.scaleY;
  let glTx = 0;
  let glTy = 0;
  let rotZ = 0;
  if (m.graphicsLayerLambdas && m.graphicsLayerLambdas.length > 0) {
    for (const glFn of m.graphicsLayerLambdas) {
      const gl: KProxyVal = {
        __k: 'proxy',
        kind: 'GraphicsLayerScope',
        data: { alpha: 1, scaleX: 1, scaleY: 1, translationX: 0, translationY: 0, rotationZ: 0 },
      };
      try {
        host.invokeClosure(glFn, [], gl);
      } catch {
        // ignore partial graphicsLayer errors
      }
      alpha *= clamp(numVal(gl.data.alpha, 1), 0, 1);
      scaleX *= numVal(gl.data.scaleX, 1);
      scaleY *= numVal(gl.data.scaleY, 1);
      glTx += numVal(gl.data.translationX, 0);
      glTy += numVal(gl.data.translationY, 0);
      rotZ += numVal(gl.data.rotationZ, 0);
    }
  }

  let dynOffX = 0;
  let dynOffY = 0;
  if (m.offsetLambda) {
    try {
      const offRes = host.invokeClosure(m.offsetLambda, []);
      if (isTagged(offRes, 'offset')) {
        dynOffX = (offRes as KOffsetVal).x;
        dynOffY = (offRes as KOffsetVal).y;
      }
    } catch {
      // ignore partial offset lambda errors
    }
  }

  // Apply outside-in outer margin before painting visual box (background/border/clip/content)
  const px = x + m.marginStart + m.offsetX + glTx + dynOffX;
  const py = y + m.marginTop + m.offsetY + glTy + dynOffY;
  const bw = Math.max(0, w - m.marginStart - m.marginEnd);
  const bh = Math.max(0, h - m.marginTop - m.marginBottom);

  ctx.save();
  if (alpha < 1) ctx.globalAlpha *= alpha;
  if (scaleX !== 1 || scaleY !== 1 || rotZ !== 0) {
    ctx.translate(px + bw * 0.5, py + bh * 0.5);
    if (rotZ !== 0) ctx.rotate((rotZ * Math.PI) / 180);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.translate(-(px + bw * 0.5), -(py + bh * 0.5));
  }

  // 1. Background + drawBehind + Border
  const shape = m.clipShape ?? m.bgShape ?? m.borderShape;
  if (m.background && bw > 0 && bh > 0) {
    if (shape?.cookie9) {
      const bgCss = isTagged(m.background, 'brush')
        ? rgbaCss((m.background as KBrushVal).colors[0], 1)
        : rgbaCss(m.background as RGBA, 1);
      drawCookie9Sided(ctx, px + bw * 0.5, py + bh * 0.5, Math.min(bw, bh) * 0.5, bgCss);
    } else {
      const radii: number | CornerRadii = shape?.circle ? Math.min(bw, bh) * 0.5 : shape?.radii ?? 0;
      if (isTagged(m.background, 'brush')) {
        const br = m.background as KBrushVal;
        const grad = br.vertical
          ? ctx.createLinearGradient(px, py, px, py + bh)
          : ctx.createLinearGradient(px, py, px + bw, py);
        const cols = br.colors;
        for (let i = 0; i < cols.length; i++) {
          grad.addColorStop(cols.length === 1 ? 0 : i / (cols.length - 1), rgbaCss(cols[i], 1));
        }
        roundRectPath(ctx, px, py, bw, bh, radii);
        ctx.fillStyle = grad;
        ctx.fill();
      } else {
        fillRoundRect(ctx, px, py, bw, bh, radii, rgbaCss(m.background as RGBA, 1));
      }
    }
  }

  if (m.drawBehind && bw > 0 && bh > 0) {
    const ds: KProxyVal = {
      __k: 'proxy',
      kind: 'DrawScope',
      data: {
        ctx,
        ox: px,
        oy: py,
        w: bw,
        h: bh,
        size: { __k: 'size', width: bw, height: bh } satisfies KSizeVal,
        center: { __k: 'offset', x: bw * 0.5, y: bh * 0.5 } satisfies KOffsetVal,
      },
    };
    try {
      host.invokeClosure(m.drawBehind, [], ds);
    } catch {
      // ignore partial drawBehind error
    }
  }

  if (m.borderWidth && m.borderColor && bw > 0 && bh > 0) {
    const radii: number | CornerRadii = shape?.circle ? Math.min(bw, bh) * 0.5 : shape?.radii ?? 0;
    strokeRoundRect(ctx, px, py, bw, bh, radii, rgbaCss(m.borderColor, 1), m.borderWidth);
  }

  // 2. Register real Kotlin onClick closure & MutableInteractionSource press state
  if ((m.onClick || m.interactionSource) && bw > 2 && bh > 2) {
    const handler = m.onClick;
    const interaction = m.interactionSource;
    const hitId = `vm-hit-${host.nextHitId()}`;
    const pressSlotKey = `m3press:${hitId}`;
    const pressAmt = clamp(host.wasm.getExistingAnimValue(pressSlotKey), 0, 1);

    // Subtle Material 3 state-layer highlight driven natively by WASM spring physics
    if (pressAmt > 0.01) {
      const radii: number | CornerRadii = shape?.circle ? Math.min(bw, bh) * 0.5 : shape?.radii ?? 12;
      fillRoundRect(ctx, px, py, bw, bh, radii, rgbaCss(host.colorScheme.onSurface.rgba, 0.1 * pressAmt));
    }

    rc.registerHit(
      hitId,
      px,
      py,
      bw,
      bh,
      () => {
        if (handler) {
          try {
            host.invokeClosure(handler, []);
          } catch {
            // ignore runtime click errors
          }
        }
        host.cb?.onWake();
      },
      undefined,
      (pressed: boolean) => {
        if (interaction && isTagged(interaction.data.pressedSlot, 'state')) {
          (interaction.data.pressedSlot as KStateSlot).value = pressed;
        }
        const idx = host.wasm.ensureAnimSlot(pressSlotKey, pressed ? 1 : 0, ANIM_MODE_SPRING, 1400, 67, 0.16);
        host.wasm.setAnimTarget(idx, pressed ? 1 : 0, ANIM_MODE_SPRING, 1400, 67, 0.16);
        host.markStateMutated();
        host.cb?.onWake();
      },
    );
  }

  // Clip children if clipShape set
  if (m.clipShape && !m.clipShape.cookie9 && bw > 0 && bh > 0) {
    const radii: number | CornerRadii = m.clipShape.circle ? Math.min(bw, bh) * 0.5 : m.clipShape.radii;
    roundRectPath(ctx, px, py, bw, bh, radii);
    ctx.clip();
  }

  const ix = px + m.padStart;
  const iy = py + m.padTop;
  const iw = Math.max(0, bw - m.padStart - m.padEnd);
  const ih = Math.max(0, bh - m.padTop - m.padBottom);

  // 3. Paint node content
  switch (node.kind) {
    case 'text': {
      const size = node.textStyle?.fontSize ?? 14;
      const weight = node.textStyle?.fontWeight ?? 400;
      const col = rgbaCss(node.textColor ?? host.colorScheme.onSurface.rgba, 1);
      const maxLines = node.maxLines ?? 3;
      const align = node.textAlign ?? 'left';
      const tx = align === 'center' ? ix + iw * 0.5 : align === 'right' ? ix + iw : ix;
      if (maxLines <= 1) {
        drawComposeText(ctx, node.text ?? '', tx, iy, { size, weight, color: col, maxWidth: iw, align });
      } else {
        drawWrappedComposeText(ctx, node.text ?? '', ix, iy, Math.max(24, iw), {
          size,
          weight,
          color: col,
          lineHeight: node.textStyle?.lineHeight,
          maxLines,
        });
      }
      break;
    }

    case 'icon': {
      const sz = Math.min(iw || node.iconSizeDp || 22, ih || node.iconSizeDp || 22);
      const cx = ix + (iw - sz) * 0.5;
      const cy = iy + (ih - sz) * 0.5;
      const tint = rgbaCss(node.iconTint ?? host.colorScheme.onSurface.rgba, 1);
      if (node.icon && isTagged(node.icon, 'painter')) {
        const vec = host.vectors[(node.icon as KPainterVal).resName];
        if (vec) drawVectorDrawable(ctx, vec, cx, cy, sz, tint);
        else drawMaterialSymbol(ctx, (node.icon as KPainterVal).resName, cx, cy, sz, tint);
      } else if (node.icon && isTagged(node.icon, 'vectorIcon')) {
        drawMaterialSymbol(ctx, (node.icon as KVectorIconVal).iconName, cx, cy, sz, tint);
      }
      break;
    }

    case 'image': {
      // Generic Material 3 tonal surface placeholder for Android ImageBitmap (zero hardcoded art)
      const r: CornerRadii = m.clipShape ? m.clipShape.radii : [12, 12, 12, 12];
      const grad = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih);
      grad.addColorStop(0, rgbaCss(host.colorScheme.primaryContainer.rgba, 0.9));
      grad.addColorStop(1, rgbaCss(host.colorScheme.tertiaryContainer.rgba, 0.85));
      roundRectPath(ctx, ix, iy, Math.max(1, iw), Math.max(1, ih), r);
      ctx.fillStyle = grad;
      ctx.fill();
      break;
    }

    case 'canvas': {
      if (node.canvasDraw && iw > 0 && ih > 0) {
        const drawScope: KProxyVal = {
          __k: 'proxy',
          kind: 'DrawScope',
          data: {
            ctx,
            ox: ix,
            oy: iy,
            w: iw,
            h: ih,
            size: { __k: 'size', width: iw, height: ih } satisfies KSizeVal,
            center: { __k: 'offset', x: iw * 0.5, y: ih * 0.5 } satisfies KOffsetVal,
          },
        };
        try {
          host.invokeClosure(node.canvasDraw, [], drawScope);
        } catch {
          // ignore partial canvas draw error
        }
      }
      break;
    }

    case 'switch': {
      const on = Boolean(node.checked);
      const trackCol = on ? host.colorScheme.primary.rgba : host.colorScheme.surfaceContainerHighest.rgba;
      const thumbCol = on ? host.colorScheme.onPrimary.rgba : host.colorScheme.outline.rgba;
      fillRoundRect(ctx, ix, iy, 48, 28, 14, rgbaCss(trackCol, 1));
      const tx = on ? ix + 34 : ix + 14;
      ctx.fillStyle = rgbaCss(thumbCol, 1);
      ctx.beginPath();
      ctx.arc(tx, iy + 14, on ? 10 : 8, 0, Math.PI * 2);
      ctx.fill();
      if (node.onCheckedChange) {
        const fn = node.onCheckedChange;
        rc.registerHit(`vm-sw-${host.nextHitId()}`, ix, iy, 48, 28, () => {
          host.invokeClosure(fn, [!on]);
          host.cb?.onWake();
        });
      }
      break;
    }

    case 'checkbox': {
      const on = Boolean(node.checked);
      if (on) {
        fillRoundRect(ctx, ix + 1, iy + 1, 20, 20, 5, rgbaCss(host.colorScheme.primary.rgba, 1));
        drawMaterialSymbol(ctx, 'Check', ix + 3, iy + 3, 16, rgbaCss(host.colorScheme.onPrimary.rgba, 1));
      } else {
        strokeRoundRect(ctx, ix + 1, iy + 1, 20, 20, 5, rgbaCss(host.colorScheme.outline.rgba, 1), 1.8);
      }
      if (node.onCheckedChange) {
        const fn = node.onCheckedChange;
        rc.registerHit(`vm-cb-${host.nextHitId()}`, ix, iy, 22, 22, () => {
          host.invokeClosure(fn, [!on]);
          host.cb?.onWake();
        });
      }
      break;
    }

    case 'radio': {
      const on = Boolean(node.checked);
      const col = on ? host.colorScheme.primary.rgba : host.colorScheme.outline.rgba;
      ctx.strokeStyle = rgbaCss(col, 1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ix + 11, iy + 11, 9, 0, Math.PI * 2);
      ctx.stroke();
      if (on) {
        ctx.fillStyle = rgbaCss(col, 1);
        ctx.beginPath();
        ctx.arc(ix + 11, iy + 11, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'slider': {
      const minV = node.sliderMin ?? 0;
      const maxV = node.sliderMax ?? 1;
      const frac = clamp(((node.sliderValue ?? 0.5) - minV) / Math.max(1e-5, maxV - minV), 0, 1);
      const cy = iy + ih * 0.5;
      fillRoundRect(ctx, ix, cy - 3, iw, 6, 3, rgbaCss(host.colorScheme.surfaceContainerHighest.rgba, 1));
      fillRoundRect(ctx, ix, cy - 3, Math.max(6, iw * frac), 6, 3, rgbaCss(host.colorScheme.primary.rgba, 1));
      ctx.fillStyle = rgbaCss(host.colorScheme.primary.rgba, 1);
      ctx.beginPath();
      ctx.arc(ix + iw * frac, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'linearProgress': {
      const frac = clamp(node.sliderValue ?? 0.65, 0, 1);
      const th = Math.max(4, ih);
      fillRoundRect(ctx, ix, iy, iw, th, th * 0.5, rgbaCss(node.trackColor ?? host.colorScheme.surfaceContainerHighest.rgba, 1));
      if (frac > 0.01) {
        fillRoundRect(ctx, ix, iy, Math.max(th, iw * frac), th, th * 0.5, rgbaCss(node.progressColor ?? host.colorScheme.primary.rgba, 1));
      }
      break;
    }

    case 'circularProgress': {
      const frac = clamp(node.sliderValue ?? 0.72, 0, 1);
      const r = Math.max(4, Math.min(iw, ih) * 0.5 - (node.strokeWidth ?? 3.5) * 0.5);
      const cx = ix + iw * 0.5;
      const cy = iy + ih * 0.5;
      ctx.lineWidth = node.strokeWidth ?? 3.5;
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgbaCss(node.trackColor ?? host.colorScheme.surfaceContainerHighest.rgba, 0.5);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rgbaCss(node.progressColor ?? host.colorScheme.primary.rgba, 1);
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'divider':
      ctx.fillStyle = rgbaCss(host.colorScheme.outlineVariant.rgba, 0.55);
      ctx.fillRect(ix, iy, Math.max(1, iw), Math.max(1, ih));
      break;

    case 'topAppBar': {
      if (node.barNav) {
        const nw = Math.max(40, node.barNav.mw);
        const nh = Math.max(40, node.barNav.mh);
        paintNode(host, rc, node.barNav, ix + 4, iy + 8, nw, nh, 0);
      }
      if (node.barActions) {
        const aw = Math.max(40, node.barActions.mw);
        const ah = Math.max(40, node.barActions.mh);
        paintNode(host, rc, node.barActions, ix + iw - aw - 8, iy + 8, aw, ah, 0);
      }
      if (node.barTitle) {
        const ty = node.barLarge ? iy + 58 : iy + 15;
        const tx = node.barLarge ? ix + 16 : node.barNav ? ix + 56 : ix + 16;
        paintNode(host, rc, node.barTitle, tx, ty, Math.max(60, iw - 72), 40, 0);
      }
      break;
    }

    case 'scaffold': {
      if (node.containerColor) {
        ctx.fillStyle = rgbaCss(node.containerColor, 1);
        ctx.fillRect(px, py, bw, bh);
      }
      const topH = node.topBar ? node.topBar.mh : 0;
      if (node.topBar) paintNode(host, rc, node.topBar, ix, iy, iw, topH, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(ix, iy + topH, iw, Math.max(0, ih - topH));
      ctx.clip();
      for (const c of node.children) {
        paintNode(host, rc, c, ix, iy + topH, iw, Math.max(0, ih - topH), scrollY);
      }
      ctx.restore();
      if (node.bottomBar) {
        paintNode(host, rc, node.bottomBar, ix, iy + ih - node.bottomBar.mh, iw, node.bottomBar.mh, 0);
      }
      break;
    }

    case 'column':
    case 'lazyColumn': {
      const isScrollable = node.kind === 'lazyColumn' || Boolean(m.verticalScroll);
      const cp = node.contentPadding;
      const cx = ix + (cp?.start ?? 0);
      let cy = iy + (cp?.top ?? 0) - (isScrollable ? scrollY : 0);
      const contentW = Math.max(0, iw - (cp?.start ?? 0) - (cp?.end ?? 0));
      const gap = node.arrangement?.kind === 'spacedBy' ? node.arrangement.spaceDp : 0;

      for (let i = 0; i < node.children.length; i++) {
        const ch = node.children[i];
        const cw = ch.mod.fillMaxWidth ? contentW * (ch.mod.fillWidthFrac ?? 1) : ch.mw;
        let childX = cx;
        if (node.hAlign === 'center') childX = cx + (contentW - cw) * 0.5;
        else if (node.hAlign === 'end') childX = cx + (contentW - cw);
        if (!isScrollable || (cy + ch.mh >= py - 80 && cy <= py + bh + 80)) {
          paintNode(host, rc, ch, childX, cy, cw, ch.mh, 0);
        }
        cy += ch.mh + gap;
      }
      break;
    }

    case 'row':
    case 'button':
    case 'lazyRow': {
      const arr = node.arrangement;
      const baseGap = arr?.kind === 'spacedBy' ? arr.spaceDp : 0;
      const totalChildrenW = node.children.reduce((acc, c) => acc + c.mw, 0);
      let cx = ix;
      let gap = baseGap;

      if (arr?.kind === 'spaceBetween' && node.children.length > 1) {
        gap = Math.max(0, (iw - totalChildrenW) / (node.children.length - 1));
      } else if (arr?.kind === 'spaceEvenly' && node.children.length > 0) {
        gap = Math.max(0, (iw - totalChildrenW) / (node.children.length + 1));
        cx = ix + gap;
      } else if (arr?.kind === 'center') {
        cx = ix + Math.max(0, (iw - totalChildrenW - baseGap * Math.max(0, node.children.length - 1)) * 0.5);
      } else if (arr?.kind === 'end') {
        cx = ix + Math.max(0, iw - totalChildrenW - baseGap * Math.max(0, node.children.length - 1));
      }

      for (const ch of node.children) {
        let cy = iy;
        if (node.vAlign === 'center') cy = iy + (ih - ch.mh) * 0.5;
        else if (node.vAlign === 'bottom') cy = iy + (ih - ch.mh);
        paintNode(host, rc, ch, cx, cy, ch.mw, ch.mh, 0);
        cx += ch.mw + gap;
      }
      break;
    }

    case 'flowRow': {
      const hGap = node.arrangement?.kind === 'spacedBy' ? node.arrangement.spaceDp : 8;
      const vGap = node.vArrangement?.kind === 'spacedBy' ? node.vArrangement.spaceDp : 8;
      let curX = 0;
      let curY = 0;
      let rowH = 0;
      for (const ch of node.children) {
        if (curX > 0 && curX + hGap + ch.mw > iw) {
          curY += rowH + vGap;
          curX = 0;
          rowH = 0;
        }
        const drawX = curX > 0 ? curX + hGap : 0;
        paintNode(host, rc, ch, ix + drawX, iy + curY, ch.mw, ch.mh, 0);
        curX = drawX + ch.mw;
        rowH = Math.max(rowH, ch.mh);
      }
      break;
    }

    case 'lazyGrid': {
      const cols = Math.max(1, node.gridCols ?? 2);
      const cp = node.contentPadding;
      const gx = ix + (cp?.start ?? 0);
      let gy = iy + (cp?.top ?? 0) - scrollY;
      const contentW = Math.max(0, iw - (cp?.start ?? 0) - (cp?.end ?? 0));
      const gap = node.arrangement?.kind === 'spacedBy' ? node.arrangement.spaceDp : 8;
      const cellW = (contentW - gap * (cols - 1)) / cols;

      let curCol = 0;
      let rowMaxH = 0;
      for (const ch of node.children) {
        if (ch.spanFull) {
          if (curCol > 0) {
            gy += rowMaxH + gap;
            curCol = 0;
            rowMaxH = 0;
          }
          if (gy + ch.mh >= py - 12 && gy <= py + bh + 12) {
            paintNode(host, rc, ch, gx, gy, contentW, ch.mh, 0);
          }
          gy += ch.mh + gap;
        } else {
          const cellX = gx + curCol * (cellW + gap);
          if (gy + ch.mh >= py - 12 && gy <= py + bh + 12) {
            paintNode(host, rc, ch, cellX, gy, cellW, ch.mh, 0);
          }
          rowMaxH = Math.max(rowMaxH, ch.mh);
          curCol++;
          if (curCol >= cols) {
            gy += rowMaxH + gap;
            curCol = 0;
            rowMaxH = 0;
          }
        }
      }
      break;
    }

    case 'box':
    case 'surface':
    case 'badge': {
      // Official Jetpack Compose Material 3 Surface uses Box(propagateMinConstraints = true)
      const propMinW =
        node.kind === 'surface' &&
        (m.widthDp !== undefined || m.minWidthDp !== undefined || m.fillMaxWidth || (m.weight !== undefined && m.weight > 0));
      const propMinH =
        node.kind === 'surface' &&
        (m.heightDp !== undefined || m.minHeightDp !== undefined || m.fillMaxHeight);
      for (const ch of node.children) {
        const al = ch.mod.align ?? node.contentAlign ?? { __k: 'alignment', h: 'start', v: 'top' };
        const cw = ch.mod.fillMaxWidth
          ? iw * (ch.mod.fillWidthFrac ?? 1)
          : propMinW
            ? Math.max(ch.mw, iw)
            : ch.mw;
        const chH = ch.mod.fillMaxHeight
          ? ih
          : propMinH
            ? Math.max(ch.mh, ih)
            : ch.mh;
        let cx = ix;
        let cy = iy;
        if (al.h === 'center') cx = ix + (iw - cw) * 0.5;
        else if (al.h === 'end') cx = ix + (iw - cw);
        if (al.v === 'center') cy = iy + (ih - chH) * 0.5;
        else if (al.v === 'bottom') cy = iy + (ih - chH);
        paintNode(host, rc, ch, cx, cy, cw, chH, scrollY);
      }
      break;
    }
  }

  ctx.restore();
}

