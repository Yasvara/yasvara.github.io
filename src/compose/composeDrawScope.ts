/**
 * Jetpack Compose `Canvas` `DrawScope` & `PathMeasure` Graphics Engine
 * --------------------------------------------------------------------
 */

import { clamp } from '../engine/spring';
import { fillRoundRect, rgbaCss, strokeRoundRect } from './ComposeSurface';
import type { ComposeVMHost } from './composeVMHost';
import {
  boolVal,
  colorVal,
  isTagged,
  numVal,
  type KClosureVal,
  type KOffsetVal,
  type KPathVal,
  type KProxyVal,
  type KSizeVal,
  type KStrokeVal,
  type PathCmd,
} from './runtimeTypes';

export const PATH_METHODS = new Set([
  'moveTo',
  'lineTo',
  'relativeMoveTo',
  'relativeLineTo',
  'quadraticTo',
  'quadraticBezierTo',
  'cubicTo',
  'addPath',
  'transform',
  'close',
  'reset',
  'asComposePath',
]);

export const MATRIX_METHODS = new Set(['scale', 'translate', 'rotateZ', 'reset']);

export const DRAW_SCOPE_METHODS = new Set([
  'drawCircle',
  'drawRoundRect',
  'drawRect',
  'drawOval',
  'drawArc',
  'drawLine',
  'drawPath',
  'rotate',
  'translate',
  'scale',
  'inset',
  'clipRect',
  'clipPath',
  'withTransform',
  'onDrawBehind',
  'onDrawWithContent',
  'drawContent',
]);

export function traceManualPath(ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, cmds: readonly PathCmd[]): void {
  ctx.beginPath();
  for (const cmd of cmds) {
    if (cmd.op === 'M') ctx.moveTo(cmd.x, cmd.y);
    else if (cmd.op === 'L') ctx.lineTo(cmd.x, cmd.y);
    else if (cmd.op === 'Q') ctx.quadraticCurveTo(cmd.cx, cmd.cy, cmd.x, cmd.y);
    else if (cmd.op === 'C') ctx.bezierCurveTo(cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y);
    else if (cmd.op === 'Z') ctx.closePath();
  }
}

export function samplePathCommands(
  cmds: readonly PathCmd[],
  forceClosed: boolean,
): { pts: Array<{ x: number; y: number; dist: number; move?: boolean }>; length: number } {
  const pts: Array<{ x: number; y: number; dist: number; move?: boolean }> = [];
  let total = 0;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const pushPt = (x: number, y: number, move = false) => {
    if (!move && pts.length > 0) {
      total += Math.hypot(x - cx, y - cy);
    }
    pts.push({ x, y, dist: total, move });
    cx = x;
    cy = y;
  };

  for (const cmd of cmds) {
    if (cmd.op === 'M') {
      sx = cmd.x;
      sy = cmd.y;
      pushPt(cmd.x, cmd.y, true);
    } else if (cmd.op === 'L') {
      pushPt(cmd.x, cmd.y, false);
    } else if (cmd.op === 'Q') {
      const x0 = cx;
      const y0 = cy;
      const steps = 12;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        pushPt(mt * mt * x0 + 2 * mt * t * cmd.cx + t * t * cmd.x, mt * mt * y0 + 2 * mt * t * cmd.cy + t * t * cmd.y);
      }
    } else if (cmd.op === 'C') {
      const x0 = cx;
      const y0 = cy;
      const steps = 14;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        const x = mt * mt * mt * x0 + 3 * mt * mt * t * cmd.x1 + 3 * mt * t * t * cmd.x2 + t * t * t * cmd.x;
        const y = mt * mt * mt * y0 + 3 * mt * mt * t * cmd.y1 + 3 * mt * t * t * cmd.y2 + t * t * t * cmd.y;
        pushPt(x, y);
      }
    } else if (cmd.op === 'Z') {
      if (pts.length > 0 && (cx !== sx || cy !== sy)) pushPt(sx, sy);
    }
  }
  if (forceClosed && pts.length > 1 && (cx !== sx || cy !== sy)) {
    pushPt(sx, sy);
  }
  return { pts, length: total };
}

export function extractPathSegment(
  pts: readonly { x: number; y: number; dist: number; move?: boolean }[],
  startD: number,
  stopD: number,
  dst: KPathVal,
  startWithMoveTo: boolean,
): boolean {
  if (pts.length < 2 || stopD <= startD) return false;
  const s = Math.max(0, startD);
  const e = Math.min(pts[pts.length - 1].dist, stopD);
  if (e <= s) return false;

  let started = false;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (b.move) continue;
    if (b.dist < s || a.dist > e) continue;
    const segLen = Math.max(1e-6, b.dist - a.dist);
    const t0 = clamp((s - a.dist) / segLen, 0, 1);
    const t1 = clamp((e - a.dist) / segLen, 0, 1);
    const x0 = a.x + (b.x - a.x) * t0;
    const y0 = a.y + (b.y - a.y) * t0;
    const x1 = a.x + (b.x - a.x) * t1;
    const y1 = a.y + (b.y - a.y) * t1;
    if (!started) {
      dst.cmds.push({ op: startWithMoveTo ? 'M' : 'L', x: x0, y: y0 });
      started = true;
    }
    dst.cmds.push({ op: 'L', x: x1, y: y1 });
  }
  return started;
}


export function invokeDrawScopeMethod(
  vm: ComposeVMHost,
  pr: KProxyVal,
  method: string,
  pos: unknown[],
  named: Record<string, unknown>,
  lambda?: KClosureVal,
): null {
  const ctx = pr.data.ctx as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
  const ox = pr.data.ox as number;
  const oy = pr.data.oy as number;
  const w = pr.data.w as number;
  const h = pr.data.h as number;

  // CacheDrawScope callbacks (`onDrawBehind`, `onDrawWithContent`, `drawContent`)
  if (method === 'onDrawBehind' || method === 'onDrawWithContent') {
    const fn = lambda ?? (isTagged(named.block ?? pos[0], 'closure') ? ((named.block ?? pos[0]) as KClosureVal) : undefined);
    if (fn) vm.invokeClosure(fn, [], pr);
    return null;
  }
  if (method === 'drawContent') {
    return null;
  }

  // Transform & clipping scoped blocks (`rotate`, `translate`, `scale`, `inset`, `clipRect`, `clipPath`, `withTransform`)
  if (method === 'rotate') {
    const deg = numVal(named.degrees ?? pos[0], 0);
    const pivotArg = named.pivot ?? pos[1];
    const pivot = isTagged(pivotArg, 'offset')
      ? (pivotArg as KOffsetVal)
      : { __k: 'offset', x: w * 0.5, y: h * 0.5 };
    if (lambda) {
      ctx.save();
      ctx.translate(ox + pivot.x, oy + pivot.y);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.translate(-(ox + pivot.x), -(oy + pivot.y));
      vm.invokeClosure(lambda, [], pr);
      ctx.restore();
    }
    return null;
  }
  if (method === 'translate') {
    const dx = numVal(named.left ?? pos[0], 0);
    const dy = numVal(named.top ?? pos[1], 0);
    if (lambda) {
      ctx.save();
      ctx.translate(dx, dy);
      vm.invokeClosure(lambda, [], pr);
      ctx.restore();
    }
    return null;
  }
  if (method === 'scale') {
    const sx = numVal(named.scaleX ?? named.scale ?? pos[0], 1);
    const sy = numVal(named.scaleY ?? (named.scale !== undefined ? named.scale : pos[1] !== undefined && !isTagged(pos[1], 'offset') ? pos[1] : sx), sx);
    const pivotArg = named.pivot ?? (isTagged(pos[1], 'offset') ? pos[1] : isTagged(pos[2], 'offset') ? pos[2] : undefined);
    const pivot = isTagged(pivotArg, 'offset')
      ? (pivotArg as KOffsetVal)
      : { __k: 'offset', x: w * 0.5, y: h * 0.5 };
    if (lambda) {
      ctx.save();
      ctx.translate(ox + pivot.x, oy + pivot.y);
      ctx.scale(sx, sy);
      ctx.translate(-(ox + pivot.x), -(oy + pivot.y));
      vm.invokeClosure(lambda, [], pr);
      ctx.restore();
    }
    return null;
  }
  if (method === 'inset') {
    const left = numVal(named.left ?? named.horizontal ?? pos[0], 0);
    const top = numVal(named.top ?? named.vertical ?? pos[1] ?? left, left);
    const right = numVal(named.right ?? named.horizontal ?? pos[2] ?? left, left);
    const bottom = numVal(named.bottom ?? named.vertical ?? pos[3] ?? top, top);
    if (lambda) {
      const nw = Math.max(0, w - left - right);
      const nh = Math.max(0, h - top - bottom);
      const childScope: KProxyVal = {
        __k: 'proxy',
        kind: 'DrawScope',
        data: {
          ctx,
          ox: ox + left,
          oy: oy + top,
          w: nw,
          h: nh,
          size: { __k: 'size', width: nw, height: nh } satisfies KSizeVal,
          center: { __k: 'offset', x: nw * 0.5, y: nh * 0.5 } satisfies KOffsetVal,
        },
      };
      vm.invokeClosure(lambda, [], childScope);
    }
    return null;
  }
  if (method === 'clipRect') {
    const left = numVal(named.left ?? pos[0], 0);
    const top = numVal(named.top ?? pos[1], 0);
    const right = numVal(named.right ?? pos[2], w);
    const bottom = numVal(named.bottom ?? pos[3], h);
    if (lambda) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox + left, oy + top, Math.max(0, right - left), Math.max(0, bottom - top));
      ctx.clip();
      vm.invokeClosure(lambda, [], pr);
      ctx.restore();
    }
    return null;
  }
  if (method === 'clipPath') {
    const pObj = named.path ?? pos[0];
    if (lambda) {
      ctx.save();
      if (isTagged(pObj, 'path')) {
        ctx.translate(ox, oy);
        traceManualPath(ctx, (pObj as KPathVal).cmds);
        ctx.clip();
        ctx.translate(-ox, -oy);
      }
      vm.invokeClosure(lambda, [], pr);
      ctx.restore();
    }
    return null;
  }
  if (method === 'withTransform') {
    const xformLambda = isTagged(named.transformBlock ?? pos[0], 'closure')
      ? ((named.transformBlock ?? pos[0]) as KClosureVal)
      : undefined;
    const drawLambda = lambda ?? (isTagged(named.drawBlock ?? pos[1], 'closure') ? ((named.drawBlock ?? pos[1]) as KClosureVal) : undefined);
    ctx.save();
    if (xformLambda) vm.invokeClosure(xformLambda, [], pr);
    if (drawLambda) vm.invokeClosure(drawLambda, [], pr);
    ctx.restore();
    return null;
  }

  const col = colorVal(named.color ?? pos[0], vm.colorScheme.primary.rgba);
  const alpha = clamp(numVal(named.alpha, 1), 0, 1);
  const findStroke = (): KStrokeVal | undefined => {
    if (isTagged(named.style, 'stroke')) return named.style as KStrokeVal;
    for (const a of pos) {
      if (isTagged(a, 'stroke')) return a as KStrokeVal;
    }
    return undefined;
  };
  const stroke = findStroke();
  const css = rgbaCss(col, alpha);

  switch (method) {
    case 'drawCircle': {
      const radius = numVal(named.radius ?? pos[1], Math.min(w, h) * 0.5);
      const centerArg = named.center ?? pos[2];
      const center = isTagged(centerArg, 'offset')
        ? (centerArg as KOffsetVal)
        : { __k: 'offset', x: w * 0.5, y: h * 0.5 };
      ctx.save();
      ctx.beginPath();
      ctx.arc(ox + center.x, oy + center.y, Math.max(0.5, radius), 0, Math.PI * 2);
      if (stroke) {
        ctx.strokeStyle = css;
        ctx.lineWidth = stroke.width;
        ctx.lineCap = stroke.cap ?? 'round';
        ctx.lineJoin = stroke.join ?? 'round';
        ctx.stroke();
      } else {
        ctx.fillStyle = css;
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'drawRoundRect': {
      const tlArg = named.topLeft ?? (isTagged(pos[1], 'offset') ? pos[1] : undefined);
      const szArg = named.size ?? (isTagged(pos[2], 'size') ? pos[2] : undefined);
      const crArg = named.cornerRadius ?? (pos[3] !== undefined && !isTagged(pos[3], 'stroke') ? pos[3] : 0);
      const tl = isTagged(tlArg, 'offset') ? (tlArg as KOffsetVal) : { __k: 'offset', x: 0, y: 0 };
      const sz = isTagged(szArg, 'size') ? (szArg as KSizeVal) : { __k: 'size', width: w - tl.x, height: h - tl.y };
      const r = numVal(crArg, 0);
      if (sz.width <= 0.1 || sz.height <= 0.1) break;
      if (stroke) {
        strokeRoundRect(ctx, ox + tl.x, oy + tl.y, sz.width, sz.height, r, css, stroke.width);
      } else {
        fillRoundRect(ctx, ox + tl.x, oy + tl.y, sz.width, sz.height, r, css);
      }
      break;
    }
    case 'drawRect': {
      const tlArg = named.topLeft ?? (isTagged(pos[1], 'offset') ? pos[1] : undefined);
      const szArg = named.size ?? (isTagged(pos[2], 'size') ? pos[2] : undefined);
      const tl = isTagged(tlArg, 'offset') ? (tlArg as KOffsetVal) : { __k: 'offset', x: 0, y: 0 };
      const sz = isTagged(szArg, 'size') ? (szArg as KSizeVal) : { __k: 'size', width: w - tl.x, height: h - tl.y };
      if (sz.width <= 0.1 || sz.height <= 0.1) break;
      ctx.save();
      if (stroke) {
        ctx.strokeStyle = css;
        ctx.lineWidth = stroke.width;
        ctx.strokeRect(ox + tl.x, oy + tl.y, sz.width, sz.height);
      } else {
        ctx.fillStyle = css;
        ctx.fillRect(ox + tl.x, oy + tl.y, sz.width, sz.height);
      }
      ctx.restore();
      break;
    }
    case 'drawOval': {
      const tlArg = named.topLeft ?? (isTagged(pos[1], 'offset') ? pos[1] : undefined);
      const szArg = named.size ?? (isTagged(pos[2], 'size') ? pos[2] : undefined);
      const tl = isTagged(tlArg, 'offset') ? (tlArg as KOffsetVal) : { __k: 'offset', x: 0, y: 0 };
      const sz = isTagged(szArg, 'size') ? (szArg as KSizeVal) : { __k: 'size', width: w - tl.x, height: h - tl.y };
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ox + tl.x + sz.width * 0.5, oy + tl.y + sz.height * 0.5, Math.max(0.5, sz.width * 0.5), Math.max(0.5, sz.height * 0.5), 0, 0, Math.PI * 2);
      if (stroke) {
        ctx.strokeStyle = css;
        ctx.lineWidth = stroke.width;
        ctx.stroke();
      } else {
        ctx.fillStyle = css;
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'drawArc': {
      const startDeg = numVal(named.startAngle ?? pos[1], 0);
      const sweepDeg = numVal(named.sweepAngle ?? pos[2], 360);
      const useCenter = named.useCenter !== undefined ? boolVal(named.useCenter) : typeof pos[3] === 'boolean' ? pos[3] : false;
      const tlArg = named.topLeft ?? (isTagged(pos[4], 'offset') ? pos[4] : isTagged(pos[3], 'offset') ? pos[3] : undefined);
      const szArg = named.size ?? (isTagged(pos[5], 'size') ? pos[5] : isTagged(pos[4], 'size') ? pos[4] : undefined);
      const tl = isTagged(tlArg, 'offset') ? (tlArg as KOffsetVal) : { __k: 'offset', x: 0, y: 0 };
      const sz = isTagged(szArg, 'size') ? (szArg as KSizeVal) : { __k: 'size', width: w - tl.x, height: h - tl.y };
      const cx = ox + tl.x + sz.width * 0.5;
      const cy = oy + tl.y + sz.height * 0.5;
      const r = Math.max(0.5, Math.min(sz.width, sz.height) * 0.5);
      if (Math.abs(sweepDeg) < 0.05) break;
      const a0 = (startDeg * Math.PI) / 180;
      const a1 = ((startDeg + sweepDeg) * Math.PI) / 180;
      ctx.save();
      ctx.beginPath();
      if (useCenter) ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1, sweepDeg < 0);
      if (useCenter) ctx.closePath();
      if (stroke) {
        ctx.strokeStyle = css;
        ctx.lineWidth = stroke.width;
        ctx.lineCap = stroke.cap ?? 'round';
        ctx.lineJoin = stroke.join ?? 'round';
        ctx.stroke();
      } else {
        ctx.fillStyle = css;
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'drawLine': {
      const stArg = named.start ?? pos[1];
      const enArg = named.end ?? pos[2];
      const st = isTagged(stArg, 'offset') ? (stArg as KOffsetVal) : { __k: 'offset', x: 0, y: 0 };
      const en = isTagged(enArg, 'offset') ? (enArg as KOffsetVal) : { __k: 'offset', x: w, y: h };
      ctx.save();
      ctx.strokeStyle = css;
      ctx.lineWidth = numVal(named.strokeWidth ?? pos[3], 2);
      ctx.lineCap = (named.cap as CanvasLineCap) ?? (typeof pos[4] === 'string' ? (pos[4] as CanvasLineCap) : 'round');
      ctx.beginPath();
      ctx.moveTo(ox + st.x, oy + st.y);
      ctx.lineTo(ox + en.x, oy + en.y);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'drawPath': {
      const pObj = named.path ?? pos[0];
      if (!isTagged(pObj, 'path')) break;
      const pCol = colorVal(named.color ?? pos[1], vm.colorScheme.primary.rgba);
      const pAlpha = named.alpha !== undefined ? clamp(numVal(named.alpha, 1), 0, 1) : typeof pos[2] === 'number' ? clamp(pos[2], 0, 1) : 1;
      const pCss = rgbaCss(pCol, pAlpha);
      ctx.save();
      ctx.translate(ox, oy);
      for (const cmd of (pObj as KPathVal).cmds) {
        if (cmd.op === 'SVG' && typeof Path2D !== 'undefined') {
          ctx.save();
          if (cmd.tx || cmd.ty) ctx.translate(cmd.tx ?? 0, cmd.ty ?? 0);
          if (cmd.sx !== undefined || cmd.sy !== undefined) ctx.scale(cmd.sx ?? 1, cmd.sy ?? 1);
          const p2 = new Path2D(cmd.d);
          if (stroke) {
            ctx.strokeStyle = pCss;
            ctx.lineWidth = stroke.width / Math.max(0.01, Math.abs(cmd.sx ?? 1));
            ctx.lineCap = stroke.cap ?? 'round';
            ctx.lineJoin = stroke.join ?? 'round';
            ctx.stroke(p2);
          } else {
            ctx.fillStyle = pCss;
            ctx.fill(p2);
          }
          ctx.restore();
        }
      }
      const manual = (pObj as KPathVal).cmds.filter((c) => c.op !== 'SVG');
      if (manual.length > 0) {
        traceManualPath(ctx, manual);
        if (stroke) {
          ctx.strokeStyle = pCss;
          ctx.lineWidth = stroke.width;
          ctx.lineCap = stroke.cap ?? 'round';
          ctx.lineJoin = stroke.join ?? 'round';
          ctx.stroke();
        } else {
          ctx.fillStyle = pCss;
          ctx.fill();
        }
      }
      ctx.restore();
      break;
    }
  }
  return null;
}

