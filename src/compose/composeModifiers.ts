/**
 * Jetpack Compose `Modifier.*` Chain Evaluator
 * --------------------------------------------
 */

import type { RGBA } from '../engine/m3Color';
import { clamp } from '../engine/spring';
import type { ComposeVMHost } from './composeVMHost';
import {
  colorVal,
  isTagged,
  mergeModifier,
  numVal,
  promotePaddingToMargin,
  type KAlignmentVal,
  type KBorderStrokeVal,
  type KBrushVal,
  type KClosureVal,
  type KModifierVal,
  type KPaddingVal,
  type KProxyVal,
  type KShapeVal,
} from './runtimeTypes';

export function applyModifierMethod(
  vm: ComposeVMHost,
  mod: KModifierVal,
  method: string,
  pos: unknown[],
  named: Record<string, unknown>,
  lambda?: KClosureVal,
): KModifierVal {
  switch (method) {
    case 'fillMaxWidth':
      return { ...mod, fillMaxWidth: true, fillWidthFrac: pos[0] !== undefined ? numVal(pos[0], 1) : mod.fillWidthFrac };
    case 'fillMaxHeight':
      return { ...mod, fillMaxHeight: true };
    case 'fillMaxSize':
      return { ...mod, fillMaxWidth: true, fillMaxHeight: true };
    case 'width': {
      const base = promotePaddingToMargin(mod);
      return { ...base, widthDp: numVal(pos[0]) };
    }
    case 'height': {
      const base = promotePaddingToMargin(mod);
      return { ...base, heightDp: numVal(pos[0]) };
    }
    case 'heightIn':
      return { ...mod, minHeightDp: numVal(named.min ?? pos[0]) };
    case 'widthIn':
      return { ...mod, minWidthDp: numVal(named.min ?? pos[0]) };
    case 'defaultMinSize':
      return {
        ...mod,
        minWidthDp: named.minWidth !== undefined ? numVal(named.minWidth) : mod.minWidthDp,
        minHeightDp: named.minHeight !== undefined ? numVal(named.minHeight) : mod.minHeightDp,
      };
    case 'size':
    case 'requiredSize': {
      const base = promotePaddingToMargin(mod);
      const w = numVal(named.width ?? pos[0]);
      const h = numVal(named.height ?? pos[1] ?? w);
      return { ...base, widthDp: w, heightDp: h };
    }
    case 'weight':
      return { ...mod, weight: numVal(pos[0], 1) };
    case 'aspectRatio':
      return { ...mod, aspectRatio: numVal(pos[0], 1) };
    case 'padding': {
      if (pos[0] && isTagged(pos[0], 'padding')) {
        const pv = pos[0] as KPaddingVal;
        return {
          ...mod,
          padStart: mod.padStart + pv.start,
          padTop: mod.padTop + pv.top,
          padEnd: mod.padEnd + pv.end,
          padBottom: mod.padBottom + pv.bottom,
        };
      }
      if ('horizontal' in named || 'vertical' in named) {
        const h = numVal(named.horizontal, 0);
        const v = numVal(named.vertical, 0);
        return { ...mod, padStart: mod.padStart + h, padEnd: mod.padEnd + h, padTop: mod.padTop + v, padBottom: mod.padBottom + v };
      }
      if ('start' in named || 'top' in named || 'end' in named || 'bottom' in named) {
        return {
          ...mod,
          padStart: mod.padStart + numVal(named.start, 0),
          padTop: mod.padTop + numVal(named.top, 0),
          padEnd: mod.padEnd + numVal(named.end, 0),
          padBottom: mod.padBottom + numVal(named.bottom, 0),
        };
      }
      const all = numVal(pos[0], 0);
      return { ...mod, padStart: mod.padStart + all, padTop: mod.padTop + all, padEnd: mod.padEnd + all, padBottom: mod.padBottom + all };
    }
    case 'background': {
      const base = promotePaddingToMargin(mod);
      const bgArg = named.brush ?? named.color ?? pos[0];
      const shape = isTagged(named.shape ?? pos[1], 'shape') ? ((named.shape ?? pos[1]) as KShapeVal) : base.clipShape;
      const background: RGBA | KBrushVal = isTagged(bgArg, 'brush')
        ? (bgArg as KBrushVal)
        : colorVal(bgArg, [0.12, 0.12, 0.14, 1]);
      return { ...base, background, bgShape: shape };
    }
    case 'clip': {
      const base = promotePaddingToMargin(mod);
      const shape = isTagged(pos[0], 'shape') ? (pos[0] as KShapeVal) : undefined;
      return { ...base, clipShape: shape };
    }
    case 'border': {
      const base = promotePaddingToMargin(mod);
      if (isTagged(named.border ?? pos[0], 'borderStroke')) {
        const b = (named.border ?? pos[0]) as KBorderStrokeVal;
        const bs = isTagged(named.shape ?? pos[1], 'shape') ? ((named.shape ?? pos[1]) as KShapeVal) : base.clipShape;
        return { ...base, borderWidth: b.width, borderColor: b.color, borderShape: bs };
      }
      const bw = numVal(named.width ?? pos[0], 1);
      const bc = colorVal(named.color ?? pos[1], vm.palette.outlineVariant);
      const bs = isTagged(named.shape ?? pos[2], 'shape') ? ((named.shape ?? pos[2]) as KShapeVal) : base.clipShape;
      return { ...base, borderWidth: bw, borderColor: bc, borderShape: bs };
    }
    case 'drawBehind':
    case 'drawWithContent': {
      const base = promotePaddingToMargin(mod);
      const fn = (isTagged(named.onDraw, 'closure') ? (named.onDraw as KClosureVal) : lambda) ?? base.drawBehind;
      return { ...base, drawBehind: fn };
    }
    case 'graphicsLayer': {
      if (lambda) {
        const gl: KProxyVal = {
          __k: 'proxy',
          kind: 'GraphicsLayerScope',
          data: { alpha: 1, scaleX: 1, scaleY: 1, translationX: 0, translationY: 0, rotationZ: 0 },
        };
        try {
          vm.invokeClosure(lambda, [], gl);
        } catch {
          // ignore partial graphicsLayer errors
        }
        const a = clamp(numVal(gl.data.alpha, 1), 0, 1);
        const sx = numVal(gl.data.scaleX, 1);
        const sy = numVal(gl.data.scaleY, 1);
        const tx = numVal(gl.data.translationX, 0);
        const ty = numVal(gl.data.translationY, 0);
        return {
          ...mod,
          alpha: mod.alpha * a,
          scaleX: mod.scaleX * sx,
          scaleY: mod.scaleY * sy,
          offsetX: mod.offsetX + tx,
          offsetY: mod.offsetY + ty,
        };
      }
      return mod;
    }
    case 'align': {
      const al = isTagged(pos[0], 'alignment') ? (pos[0] as KAlignmentVal) : undefined;
      return { ...mod, align: al };
    }
    case 'offset': {
      const ox = numVal(named.x ?? pos[0], 0);
      const oy = numVal(named.y ?? pos[1], 0);
      return { ...mod, offsetX: mod.offsetX + ox, offsetY: mod.offsetY + oy };
    }
    case 'alpha':
      return { ...mod, alpha: mod.alpha * clamp(numVal(pos[0], 1), 0, 1) };
    case 'clickable': {
      const onClick = (isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : lambda) ?? mod.onClick;
      return { ...mod, onClick };
    }
    case 'then':
      return isTagged(pos[0], 'modifier') ? mergeModifier(mod, pos[0] as KModifierVal) : mod;
    default:
      return mod;
  }
}

// -------------------------------------------------------------------------
// Official Jetpack Compose Stdlib Composables & Constructors
// -------------------------------------------------------------------------

