/**
 * Universal Kotlin Stdlib, Android OS & Proxy Method Dispatcher
 * -------------------------------------------------------------
 */

import { clamp } from '../engine/spring';
import {
  DRAW_SCOPE_METHODS,
  extractPathSegment,
  samplePathCommands,
} from './composeDrawScope';
import type { ComposeVMHost } from './composeVMHost';
import { ANIM_MODE_INFINITE_REVERSE } from './kotlinWasmCompiler';
import {
  AsyncNetworkPendingSignal,
  getOrFetchUniversalHttp,
} from './kotlinStdlibNetwork';
import {
  boolVal,
  colorVal,
  formatKotlinString,
  humanizeKey,
  isTagged,
  numVal,
  strVal,
  type KAnimatableVal,
  type KArrangementVal,
  type KBitmapVal,
  type KBrushVal,
  type KClosureVal,
  type KColorVal,
  type KEnumVal,
  type KIntentVal,
  type KMatrixVal,
  type KModifierVal,
  type KObjVal,
  type KOffsetVal,
  type KPathMeasureVal,
  type KPathVal,
  type KProxyVal,
  type KShapeVal,
  type KStateSlot,
  type KTextStyleVal,
  type PathCmd,
  type Scope,
} from './runtimeTypes';

export function invokeMethod(
  vm: ComposeVMHost,
  receiver: unknown,
  method: string,
  pos: unknown[],
  named: Record<string, unknown>,
  lambda: KClosureVal | undefined,
  scope: Scope,
): unknown {
  // 0. Null-safe Kotlin stdlib extensions (`orEmpty()`)
  if (method === 'orEmpty') {
    if (typeof receiver === 'string') return receiver;
    if (Array.isArray(receiver)) return receiver;
    return '';
  }

  // 1. Kotlin scope functions on ANY non-null value (`let`, `also`, `apply`, `run`, `takeIf`)
  if (method === 'let' && lambda) {
    return receiver === null || receiver === undefined ? null : vm.invokeClosure(lambda, [receiver]);
  }
  if (method === 'also' && lambda) {
    if (receiver !== null && receiver !== undefined) vm.invokeClosure(lambda, [receiver]);
    return receiver;
  }
  if (method === 'apply' && lambda) {
    if (receiver !== null && receiver !== undefined) vm.invokeClosure(lambda, [], receiver);
    return receiver;
  }
  if (method === 'run' && lambda) {
    return vm.invokeClosure(lambda, [], receiver);
  }
  if (method === 'takeIf' && lambda) {
    return boolVal(vm.invokeClosure(lambda, [receiver])) ? receiver : null;
  }
  if (method === 'collectAsState' || method === 'collectAsStateWithLifecycle') {
    const initial = named.initial ?? pos[0] ?? receiver ?? { __k: 'proxy', kind: 'AppSettingsProxy', data: {} };
    return { __k: 'state', key: vm.nextSlotKey('flow'), value: initial } satisfies KStateSlot;
  }
  if (method === 'toString') return strVal(receiver);

  // 1b. Compose Animatable (`animateTo`, `snapTo`, `stop`)
  if (isTagged(receiver, 'animatable')) {
    const anim = receiver as KAnimatableVal;
    if (method === 'animateTo' || method === 'snapTo') {
      const target = named.targetValue ?? pos[0];
      if (target !== undefined) anim.value = target;
      return null;
    }
    if (method === 'stop') return null;
    return null;
  }

  // 1c. Compose Matrix (`scale`, `translate`, `rotateZ`, `reset`)
  if (isTagged(receiver, 'matrix')) {
    const mat = receiver as KMatrixVal;
    if (method === 'scale') {
      const sx = numVal(named.x ?? pos[0], 1);
      const sy = numVal(named.y ?? pos[1], sx);
      mat.sx *= sx;
      mat.sy *= sy;
    } else if (method === 'translate') {
      mat.tx += numVal(named.x ?? pos[0], 0);
      mat.ty += numVal(named.y ?? pos[1], 0);
    } else if (method === 'rotateZ') {
      mat.rotDeg += numVal(pos[0], 0);
    } else if (method === 'reset') {
      mat.sx = 1;
      mat.sy = 1;
      mat.tx = 0;
      mat.ty = 0;
      mat.rotDeg = 0;
    }
    return mat;
  }

  // 1d. Compose PathMeasure (`setPath`, `getSegment`)
  if (isTagged(receiver, 'pathMeasure')) {
    const pm = receiver as KPathMeasureVal;
    if (method === 'setPath') {
      const pObj = named.path ?? pos[0];
      const forceClosed = boolVal(named.forceClosed ?? pos[1]);
      if (isTagged(pObj, 'path')) {
        const sampled = samplePathCommands((pObj as KPathVal).cmds, forceClosed);
        pm.pts = sampled.pts;
        pm.length = sampled.length;
      } else {
        pm.pts = [];
        pm.length = 0;
      }
      return null;
    }
    if (method === 'getSegment') {
      const startD = numVal(named.startDistance ?? pos[0], 0);
      const stopD = numVal(named.stopDistance ?? pos[1], pm.length);
      const dst = named.destination ?? pos[2];
      const startWithMoveTo = named.startWithMoveTo !== undefined ? boolVal(named.startWithMoveTo) : pos[3] !== undefined ? boolVal(pos[3]) : true;
      if (isTagged(dst, 'path')) {
        return extractPathSegment(pm.pts, startD, stopD, dst as KPathVal, startWithMoveTo);
      }
      return false;
    }
    return null;
  }

  // 2. Modifier chain builders (`androidx.compose.ui.Modifier`)
  if (isTagged(receiver, 'modifier')) {
    return vm.applyModifierMethod(receiver as KModifierVal, method, pos, named, lambda);
  }

  // 3. Color methods (`androidx.compose.ui.graphics.Color`)
  if (isTagged(receiver, 'color')) {
    const c = (receiver as KColorVal).rgba;
    if (method === 'copy') {
      const a = named.alpha !== undefined ? numVal(named.alpha, c[3]) : pos[0] !== undefined ? numVal(pos[0], c[3]) : c[3];
      return { __k: 'color', rgba: [c[0], c[1], c[2], clamp(a, 0, 1)] } satisfies KColorVal;
    }
    if (method === 'compositeOver') {
      const bg = colorVal(pos[0], [0, 0, 0, 1]);
      const a = clamp(c[3], 0, 1);
      return {
        __k: 'color',
        rgba: [
          c[0] * a + bg[0] * (1 - a),
          c[1] * a + bg[1] * (1 - a),
          c[2] * a + bg[2] * (1 - a),
          1,
        ],
      } satisfies KColorVal;
    }
  }

  // 4. TextStyle.copy(...)
  if (isTagged(receiver, 'textStyle')) {
    const ts = receiver as KTextStyleVal;
    if (method === 'copy') {
      return {
        __k: 'textStyle',
        fontSize: named.fontSize !== undefined ? numVal(named.fontSize) : ts.fontSize,
        fontWeight: named.fontWeight !== undefined ? numVal(named.fontWeight) : ts.fontWeight,
        lineHeight: named.lineHeight !== undefined ? numVal(named.lineHeight) : ts.lineHeight,
        color: named.color !== undefined ? colorVal(named.color, [1, 1, 1, 1]) : ts.color,
        family: ts.family,
      } satisfies KTextStyleVal;
    }
  }

  // 5. Path (`androidx.compose.ui.graphics.Path`)
  if (isTagged(receiver, 'path')) {
    const path = receiver as KPathVal;
    if (method === 'moveTo') path.cmds.push({ op: 'M', x: numVal(pos[0]), y: numVal(pos[1]) });
    else if (method === 'lineTo') path.cmds.push({ op: 'L', x: numVal(pos[0]), y: numVal(pos[1]) });
    else if (method === 'relativeMoveTo' || method === 'relativeLineTo') {
      let lx = 0;
      let ly = 0;
      for (let i = path.cmds.length - 1; i >= 0; i--) {
        const c = path.cmds[i];
        if ('x' in c && 'y' in c) {
          lx = c.x;
          ly = c.y;
          break;
        }
      }
      path.cmds.push({ op: method === 'relativeMoveTo' ? 'M' : 'L', x: lx + numVal(pos[0]), y: ly + numVal(pos[1]) });
    } else if (method === 'quadraticTo' || method === 'quadraticBezierTo') {
      path.cmds.push({ op: 'Q', cx: numVal(pos[0]), cy: numVal(pos[1]), x: numVal(pos[2]), y: numVal(pos[3]) });
    } else if (method === 'cubicTo') {
      path.cmds.push({
        op: 'C',
        x1: numVal(pos[0]),
        y1: numVal(pos[1]),
        x2: numVal(pos[2]),
        y2: numVal(pos[3]),
        x: numVal(pos[4]),
        y: numVal(pos[5]),
      });
    } else if (method === 'addPath') {
      const other = named.path ?? pos[0];
      const off = isTagged(named.offset ?? pos[1], 'offset') ? ((named.offset ?? pos[1]) as KOffsetVal) : undefined;
      if (isTagged(other, 'path')) {
        const ox = off?.x ?? 0;
        const oy = off?.y ?? 0;
        for (const cmd of (other as KPathVal).cmds) {
          if (cmd.op === 'SVG') {
            path.cmds.push({ ...cmd, tx: (cmd.tx ?? 0) + ox, ty: (cmd.ty ?? 0) + oy });
          } else if (cmd.op === 'M' || cmd.op === 'L') {
            path.cmds.push({ op: cmd.op, x: cmd.x + ox, y: cmd.y + oy });
          } else if (cmd.op === 'Q') {
            path.cmds.push({ op: 'Q', cx: cmd.cx + ox, cy: cmd.cy + oy, x: cmd.x + ox, y: cmd.y + oy });
          } else if (cmd.op === 'C') {
            path.cmds.push({
              op: 'C',
              x1: cmd.x1 + ox,
              y1: cmd.y1 + oy,
              x2: cmd.x2 + ox,
              y2: cmd.y2 + oy,
              x: cmd.x + ox,
              y: cmd.y + oy,
            });
          } else {
            path.cmds.push({ op: 'Z' });
          }
        }
      }
    } else if (method === 'transform') {
      const matArg = pos[0];
      if (isTagged(matArg, 'matrix')) {
        const m = matArg as KMatrixVal;
        path.cmds = path.cmds.map((cmd): PathCmd => {
          if (cmd.op === 'SVG') {
            return {
              op: 'SVG',
              d: cmd.d,
              sx: (cmd.sx ?? 1) * m.sx,
              sy: (cmd.sy ?? 1) * m.sy,
              tx: (cmd.tx ?? 0) * m.sx + m.tx,
              ty: (cmd.ty ?? 0) * m.sy + m.ty,
            };
          }
          if (cmd.op === 'M' || cmd.op === 'L') {
            return { op: cmd.op, x: cmd.x * m.sx + m.tx, y: cmd.y * m.sy + m.ty };
          }
          if (cmd.op === 'Q') {
            return {
              op: 'Q',
              cx: cmd.cx * m.sx + m.tx,
              cy: cmd.cy * m.sy + m.ty,
              x: cmd.x * m.sx + m.tx,
              y: cmd.y * m.sy + m.ty,
            };
          }
          if (cmd.op === 'C') {
            return {
              op: 'C',
              x1: cmd.x1 * m.sx + m.tx,
              y1: cmd.y1 * m.sy + m.ty,
              x2: cmd.x2 * m.sx + m.tx,
              y2: cmd.y2 * m.sy + m.ty,
              x: cmd.x * m.sx + m.tx,
              y: cmd.y * m.sy + m.ty,
            };
          }
          return cmd;
        });
      }
    } else if (method === 'close') path.cmds.push({ op: 'Z' });
    else if (method === 'reset') path.cmds = [];
    else if (method === 'asComposePath') return path;
    return path;
  }

  // 6. Collections (`List`, `Iterable`)
  if (Array.isArray(receiver)) {
    const fnArg = lambda ?? (isTagged(pos[0], 'closure') || isTagged(pos[0], 'nativeFn') ? pos[0] : undefined);
    switch (method) {
      case 'isEmpty':
        return receiver.length === 0;
      case 'isNotEmpty':
        return receiver.length > 0;
      case 'first':
      case 'firstOrNull':
        return fnArg ? receiver.find((x) => boolVal(vm.invokeCallable(fnArg, [x]))) ?? null : receiver[0] ?? null;
      case 'last':
      case 'lastOrNull':
        return receiver[receiver.length - 1] ?? null;
      case 'take':
        return receiver.slice(0, Math.max(0, Math.trunc(numVal(pos[0]))));
      case 'drop':
        return receiver.slice(Math.max(0, Math.trunc(numVal(pos[0]))));
      case 'reversed':
        return [...receiver].reverse();
      case 'distinct':
        return receiver.filter((x, idx) => receiver.findIndex((y) => vm.kotlinEquals(x, y)) === idx);
      case 'filter':
        return fnArg ? receiver.filter((x) => boolVal(vm.invokeCallable(fnArg, [x]))) : receiver;
      case 'filterNot':
        return fnArg ? receiver.filter((x) => !boolVal(vm.invokeCallable(fnArg, [x]))) : receiver;
      case 'map':
        return fnArg ? receiver.map((x) => vm.invokeCallable(fnArg, [x])) : receiver;
      case 'mapNotNull':
        return fnArg
          ? receiver.map((x) => vm.invokeCallable(fnArg, [x])).filter((v) => v !== null && v !== undefined)
          : receiver;
      case 'flatMap':
        return fnArg
          ? receiver.flatMap((x) => {
              const r = vm.invokeCallable(fnArg, [x]);
              return Array.isArray(r) ? r : [];
            })
          : receiver;
      case 'forEach':
        if (fnArg) for (const x of receiver) vm.invokeCallable(fnArg, [x]);
        return null;
      case 'forEachIndexed':
        if (fnArg) for (let i = 0; i < receiver.length; i++) vm.invokeCallable(fnArg, [i, receiver[i]]);
        return null;
      case 'chunked': {
        const n = Math.max(1, Math.trunc(numVal(pos[0], 2)));
        const out: unknown[][] = [];
        for (let i = 0; i < receiver.length; i += n) out.push(receiver.slice(i, i + n));
        return out;
      }
      case 'count':
        if (fnArg) return receiver.filter((x) => boolVal(vm.invokeCallable(fnArg, [x]))).length;
        return receiver.length;
      case 'sumOf':
        if (fnArg) return receiver.reduce<number>((acc, x) => acc + numVal(vm.invokeCallable(fnArg, [x])), 0);
        return receiver.reduce<number>((acc, x) => acc + numVal(x), 0);
      case 'any':
        return fnArg ? receiver.some((x) => boolVal(vm.invokeCallable(fnArg, [x]))) : receiver.length > 0;
      case 'all':
        return fnArg ? receiver.every((x) => boolVal(vm.invokeCallable(fnArg, [x]))) : true;
      case 'none':
        return fnArg ? !receiver.some((x) => boolVal(vm.invokeCallable(fnArg, [x]))) : receiver.length === 0;
      case 'contains':
        return receiver.some((x) => vm.kotlinEquals(x, pos[0]));
      case 'indexOf':
        return receiver.findIndex((x) => vm.kotlinEquals(x, pos[0]));
      case 'joinToString': {
        const sep = strVal(named.separator ?? (isTagged(pos[0], 'closure') || isTagged(pos[0], 'nativeFn') ? ', ' : pos[0] ?? ', '));
        const xform = lambda;
        return receiver.map((x) => (xform ? strVal(vm.invokeClosure(xform, [x])) : strVal(x))).join(sep);
      }
      case 'withIndex':
        return receiver.map((value, index) => ({ __k: 'obj', typeName: 'IndexedValue', fields: { index, value } }));
      case 'sortedBy':
        if (!fnArg) return [...receiver];
        return [...receiver].sort((a, b) => {
          const ka = vm.invokeCallable(fnArg, [a]);
          const kb = vm.invokeCallable(fnArg, [b]);
          return strVal(ka).localeCompare(strVal(kb));
        });
      case 'getOrNull':
        return receiver[Math.trunc(numVal(pos[0]))] ?? null;
      case 'plus':
        return Array.isArray(pos[0]) ? [...receiver, ...pos[0]] : [...receiver, pos[0]];
      case 'add':
        receiver.push(pos[0]);
        return true;
      case 'addAll':
        if (Array.isArray(pos[0])) receiver.push(...pos[0]);
        return true;
      case 'removeAt': {
        const idx = Math.trunc(numVal(pos[0]));
        return idx >= 0 && idx < receiver.length ? receiver.splice(idx, 1)[0] : null;
      }
      case 'clear':
        receiver.length = 0;
        return null;
    }
  }

  // 7. String methods
  if (typeof receiver === 'string') {
    switch (method) {
      case 'isEmpty':
        return receiver.length === 0;
      case 'isNotEmpty':
        return receiver.length > 0;
      case 'isBlank':
        return receiver.trim().length === 0;
      case 'isNotBlank':
        return receiver.trim().length > 0;
      case 'trim':
        return receiver.trim();
      case 'trimStart':
        return receiver.trimStart();
      case 'trimEnd':
        return receiver.trimEnd();
      case 'lowercase':
        return receiver.toLowerCase();
      case 'uppercase':
        return receiver.toUpperCase();
      case 'contains': {
        const needle = strVal(pos[0]);
        return named.ignoreCase ? receiver.toLowerCase().includes(needle.toLowerCase()) : receiver.includes(needle);
      }
      case 'startsWith':
        return receiver.startsWith(strVal(pos[0]));
      case 'endsWith':
        return receiver.endsWith(strVal(pos[0]));
      case 'removePrefix': {
        const p = strVal(pos[0]);
        return receiver.startsWith(p) ? receiver.slice(p.length) : receiver;
      }
      case 'removeSuffix': {
        const s = strVal(pos[0]);
        return receiver.endsWith(s) ? receiver.slice(0, receiver.length - s.length) : receiver;
      }
      case 'substringBefore': {
        const d = strVal(pos[0]);
        const idx = receiver.indexOf(d);
        return idx === -1 ? (pos[1] !== undefined ? strVal(pos[1]) : receiver) : receiver.slice(0, idx);
      }
      case 'substringAfter': {
        const d = strVal(pos[0]);
        const idx = receiver.indexOf(d);
        return idx === -1 ? (pos[1] !== undefined ? strVal(pos[1]) : receiver) : receiver.slice(idx + d.length);
      }
      case 'substringBeforeLast': {
        const d = strVal(pos[0]);
        const idx = receiver.lastIndexOf(d);
        return idx === -1 ? (pos[1] !== undefined ? strVal(pos[1]) : receiver) : receiver.slice(0, idx);
      }
      case 'substringAfterLast': {
        const d = strVal(pos[0]);
        const idx = receiver.lastIndexOf(d);
        return idx === -1 ? (pos[1] !== undefined ? strVal(pos[1]) : receiver) : receiver.slice(idx + d.length);
      }
      case 'substring':
        return pos[1] !== undefined
          ? receiver.slice(Math.trunc(numVal(pos[0])), Math.trunc(numVal(pos[1])))
          : receiver.slice(Math.trunc(numVal(pos[0])));
      case 'replace':
        return receiver.split(strVal(pos[0])).join(strVal(pos[1]));
      case 'split':
        return receiver.split(strVal(pos[0]));
      case 'take':
        return receiver.slice(0, Math.max(0, Math.trunc(numVal(pos[0]))));
      case 'takeLast': {
        const n = Math.max(0, Math.trunc(numVal(pos[0])));
        return n === 0 ? '' : receiver.slice(-n);
      }
      case 'drop':
        return receiver.slice(Math.max(0, Math.trunc(numVal(pos[0]))));
      case 'dropLast': {
        const n = Math.max(0, Math.trunc(numVal(pos[0])));
        return receiver.slice(0, Math.max(0, receiver.length - n));
      }
      case 'padStart':
        return receiver.padStart(Math.trunc(numVal(pos[0])), strVal(pos[1] ?? ' '));
      case 'toInt':
      case 'toLong':
        return Math.trunc(Number(receiver)) || 0;
      case 'toIntOrNull': {
        const n = parseInt(receiver, 10);
        return Number.isNaN(n) ? null : n;
      }
      case 'toFloat':
      case 'toDouble':
        return Number(receiver) || 0;
      case 'toFloatOrNull':
      case 'toDoubleOrNull': {
        const n = Number(receiver);
        return Number.isFinite(n) && receiver.trim() !== '' ? n : null;
      }
      case 'format':
        return formatKotlinString(receiver, pos);
    }
  }

  // 8. Number / Unit methods
  if (typeof receiver === 'number' || isTagged(receiver, 'dp') || isTagged(receiver, 'sp')) {
    const v = numVal(receiver);
    if (method === 'coerceAtLeast') return Math.max(v, numVal(pos[0]));
    if (method === 'coerceAtMost') return Math.min(v, numVal(pos[0]));
    if (method === 'coerceIn') return clamp(v, numVal(pos[0]), numVal(pos[1]));
    if (method === 'roundToInt') return Math.round(v);
    if (method === 'toFloat' || method === 'toDouble') return v;
    if (method === 'toInt' || method === 'toLong') return Math.trunc(v);
    if (method === 'toPx') return v;
    if (method === 'toString') return String(v);
  }

  // 9. Data class `.copy(...)` and compiled extension methods!
  if (isTagged(receiver, 'obj')) {
    const o = receiver as KObjVal;
    if (method === 'copy') {
      return { __k: 'obj', typeName: o.typeName, fields: { ...o.fields, ...named } } satisfies KObjVal;
    }
    const clsMethod = vm.ir.objects[o.typeName]?.methods[method];
    if (clsMethod) return vm.invokeUserFun(clsMethod, pos, named, lambda, scope, o);
    const extFn = vm.ir.extFunctions[o.typeName]?.[method];
    if (extFn) return vm.invokeUserFun(extFn, pos, named, lambda, scope, o);
  }
  if (isTagged(receiver, 'enum')) {
    const e = receiver as KEnumVal;
    const extFn = vm.ir.extFunctions[e.enumName]?.[method];
    if (extFn) return vm.invokeUserFun(extFn, pos, named, lambda, scope, e);
  }

  // 10. Proxy / Companion / Android OS Shim methods
  if (isTagged(receiver, 'proxy')) {
    const pr = receiver as KProxyVal;
    switch (pr.kind) {
      case 'infiniteTransition': {
        if (method === 'animateFloat') {
          const initial = numVal(named.initialValue ?? pos[0], 0);
          const target = numVal(named.targetValue ?? pos[1], 1);
          const slotKey = vm.nextSlotKey(`inf:${strVal(pr.data.key)}`);
          const idx = vm.wasm.ensureAnimSlot(slotKey, initial, ANIM_MODE_INFINITE_REVERSE, 380, 28, 1.4);
          vm.wasm.setAnimTarget(idx, target, ANIM_MODE_INFINITE_REVERSE, 380, 28, 1.4);
          return { __k: 'state', key: slotKey, value: vm.wasm.getAnimValue(idx) } satisfies KStateSlot;
        }
        return null;
      }
      case 'url': {
        const url = strVal(pr.data.url);
        if (method === 'openConnection') {
          return { __k: 'proxy', kind: 'httpConnection', data: { url } } satisfies KProxyVal;
        }
        if (method === 'readText') {
          const entry = getOrFetchUniversalHttp(url, () => {
            vm.markStateMutated();
            vm.cb?.onWake();
          });
          if (!entry) throw new AsyncNetworkPendingSignal(url);
          return entry.body;
        }
        return null;
      }
      case 'httpConnection': {
        const url = strVal(pr.data.url);
        if (method === 'getInputStream' || method === 'inputStream') {
          return { __k: 'proxy', kind: 'inputStream', data: { url } } satisfies KProxyVal;
        }
        if (method === 'getResponseCode') {
          const entry = getOrFetchUniversalHttp(url, () => {
            vm.markStateMutated();
            vm.cb?.onWake();
          });
          if (!entry) throw new AsyncNetworkPendingSignal(url);
          return entry.status;
        }
        if (method === 'disconnect' || method === 'connect' || method === 'setRequestProperty' || method === 'setConnectTimeout' || method === 'setReadTimeout') {
          return null;
        }
        return null;
      }
      case 'inputStream': {
        const url = strVal(pr.data.url);
        if (method === 'bufferedReader') {
          return { __k: 'proxy', kind: 'bufferedReader', data: { url } } satisfies KProxyVal;
        }
        if (method === 'readText') {
          const entry = getOrFetchUniversalHttp(url, () => {
            vm.markStateMutated();
            vm.cb?.onWake();
          });
          if (!entry) throw new AsyncNetworkPendingSignal(url);
          return entry.body;
        }
        return null;
      }
      case 'bufferedReader': {
        const url = strVal(pr.data.url);
        if (method === 'use' && lambda) {
          return vm.invokeClosure(lambda, [pr], pr);
        }
        if (method === 'readText') {
          const entry = getOrFetchUniversalHttp(url, () => {
            vm.markStateMutated();
            vm.cb?.onWake();
          });
          if (!entry) throw new AsyncNetworkPendingSignal(url);
          return entry.body;
        }
        return null;
      }
      case 'jsonArray': {
        const items = (Array.isArray(pr.data.items) ? pr.data.items : []) as unknown[];
        if (method === 'length') return items.length;
        if (method === 'optJSONObject' || method === 'getJSONObject') {
          const item = items[Math.trunc(numVal(pos[0], 0))];
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            return { __k: 'proxy', kind: 'jsonObject', data: { obj: item as Record<string, unknown> } } satisfies KProxyVal;
          }
          return null;
        }
        if (method === 'optString' || method === 'getString') {
          const item = items[Math.trunc(numVal(pos[0], 0))];
          return item != null ? String(item) : strVal(pos[1]);
        }
        return null;
      }
      case 'jsonObject': {
        const obj = (pr.data.obj ?? {}) as Record<string, unknown>;
        const key = strVal(pos[0]);
        if (method === 'optString' || method === 'getString') {
          return obj[key] != null ? String(obj[key]) : strVal(pos[1]);
        }
        if (method === 'optInt' || method === 'getInt' || method === 'optDouble' || method === 'getDouble' || method === 'optLong' || method === 'getLong') {
          return obj[key] != null ? Number(obj[key]) : numVal(pos[1], 0);
        }
        if (method === 'optBoolean' || method === 'getBoolean') {
          return obj[key] != null ? Boolean(obj[key]) : boolVal(pos[1]);
        }
        if (method === 'optJSONObject' || method === 'getJSONObject') {
          const sub = obj[key];
          if (sub && typeof sub === 'object' && !Array.isArray(sub)) {
            return { __k: 'proxy', kind: 'jsonObject', data: { obj: sub as Record<string, unknown> } } satisfies KProxyVal;
          }
          return null;
        }
        if (method === 'optJSONArray' || method === 'getJSONArray') {
          const sub = obj[key];
          if (Array.isArray(sub)) {
            return { __k: 'proxy', kind: 'jsonArray', data: { items: sub } } satisfies KProxyVal;
          }
          return null;
        }
        if (method === 'has') return key in obj;
        return null;
      }
      case 'ObjectClass': {
        const objName = strVal(pr.data.name);
        const def = vm.ir.objects[objName];
        const fn = def?.methods[method] ?? vm.ir.extFunctions[objName]?.[method];
        if (fn) return vm.invokeUserFun(fn, pos, named, lambda, scope);
        // Nested data class / class constructor inside sealed interface or object (e.g. `Route.Group(g)`)
        const nestedDc = vm.ir.dataClasses[`${objName}.${method}`];
        if (nestedDc) return vm.instantiateDataClass(nestedDc, pos, named, scope);
        return null;
      }
      case 'System':
        if (method === 'getProperty') {
          const key = strVal(pos[0]);
          if (key === 'os.version') return '6.12.0-android17-yasvara';
          if (key === 'os.name') return 'Linux';
          if (key === 'os.arch') return 'aarch64';
          return pos[1] !== undefined ? strVal(pos[1]) : '';
        }
        if (method === 'currentTimeMillis') return Date.now();
        if (method === 'nanoTime') return Date.now() * 1e6;
        return null;
      case 'DateFormat':
        if (method === 'is24HourFormat') return true;
        return '';
      case 'ValueAnimator':
        if (method === 'areAnimatorsEnabled') return true;
        return null;
      case 'TextFieldDefaults':
      case 'OutlinedTextFieldDefaults':
        if (method === 'colors') {
          return {
            __k: 'obj',
            typeName: 'TextFieldColors',
            fields: { ...named },
          } satisfies KObjVal;
        }
        return null;
      case 'Arrangement':
        if (method === 'spacedBy') {
          return { __k: 'arrangement', kind: 'spacedBy', spaceDp: numVal(pos[0], 8) } satisfies KArrangementVal;
        }
        return { __k: 'arrangement', kind: 'start', spaceDp: 0 } satisfies KArrangementVal;
      case 'BrushCompanion': {
        const rawColors = Array.isArray(pos[0]) ? pos[0] : Array.isArray(named.colors) ? named.colors : [];
        const colors = rawColors.map((x) => colorVal(x, [0.1, 0.1, 0.12, 1]));
        return {
          __k: 'brush',
          colors: colors.length > 0 ? colors : [[0.1, 0.1, 0.12, 1], [0.05, 0.05, 0.06, 1]],
          vertical: method !== 'horizontalGradient',
        } satisfies KBrushVal;
      }
      case 'MaterialShapeDef':
        if (method === 'toShape') {
          const shapeName = strVal(pr.data.shape);
          if (shapeName.includes('Cookie')) {
            return { __k: 'shape', radii: [999, 999, 999, 999], cookie9: true } satisfies KShapeVal;
          }
          return { __k: 'shape', radii: [24, 24, 24, 24] } satisfies KShapeVal;
        }
        return null;
      case 'GridCells':
        return { __k: 'obj', typeName: 'GridCells', fields: { count: Math.max(1, Math.trunc(numVal(pos[0], 2))) } };
      case 'StringClass':
        if (method === 'format') return formatKotlinString(strVal(pos[0]), pos.slice(1));
        return '';
      case 'Result':
        if (method === 'getOrDefault') return pr.data.ok && pr.data.value !== null ? pr.data.value : pos[0];
        if (method === 'getOrNull') return pr.data.ok ? pr.data.value : null;
        return null;
      case 'Context':
        if (method === 'startActivity') {
          const intent = pos[0];
          if (isTagged(intent, 'intent') && (intent as KIntentVal).targetClass) {
            vm.onNavigateActivity?.((intent as KIntentVal).targetClass!);
          }
          return null;
        }
        if (method === 'getSystemService') {
          return { __k: 'proxy', kind: 'AudioManager', data: {} } satisfies KProxyVal;
        }
        if (method === 'getString') {
          const key = strVal(pos[0]);
          return formatKotlinString(vm.ir.strings[key] ?? humanizeKey(key), pos.slice(1));
        }
        return null;
      case 'AudioManager':
        if (method === 'getStreamMaxVolume') return 100;
        if (method === 'getStreamVolume') {
          const s = strVal(pos[0]);
          if (s.includes('MUSIC')) return 78;
          if (s.includes('RING')) return 95;
          if (s.includes('ALARM')) return 98;
          return 64;
        }
        return 75;
      case 'WallpaperManagerClass':
        if (method === 'getInstance') return { __k: 'proxy', kind: 'WallpaperManager', data: {} };
        return null;
      case 'WallpaperManager':
        if (method === 'getDrawable') return { __k: 'bitmap', label: 'Wallpaper' } satisfies KBitmapVal;
        if (method === 'getWallpaperId') return 1;
        return null;
      case 'CalendarClass':
        if (method === 'getInstance') {
          const now = new Date();
          return {
            __k: 'proxy',
            kind: 'Calendar',
            data: { HOUR_OF_DAY: now.getHours(), HOUR: now.getHours() % 12 || 12, MINUTE: now.getMinutes() },
          };
        }
        return null;
      case 'Calendar':
        if (method === 'get') return pr.data[strVal(pos[0])] ?? 0;
        return 0;
      case 'Settings.Secure':
      case 'Settings.System':
        if (method === 'getInt') {
          const key = strVal(pos[1]);
          const v = vm.mem.settings.get(key);
          return v !== undefined ? numVal(v) : numVal(pos[2], 0);
        }
        if (method === 'getString') {
          const key = strVal(pos[1]);
          return strVal(vm.mem.settings.get(key) ?? '');
        }
        return null;
      case 'NavController': {
        const slot = pr.data.routeSlot as KStateSlot | undefined;
        if (method === 'navigate' && slot) {
          const next = strVal(pos[0]);
          const stack = (pr.data.stack as string[]) ?? [];
          stack.push(next);
          slot.value = next;
        } else if (method === 'popBackStack' && slot) {
          const stack = (pr.data.stack as string[]) ?? [];
          if (stack.length > 1) {
            stack.pop();
            slot.value = stack[stack.length - 1];
          }
        }
        return true;
      }
      case 'EntryPointAccessors':
        return { __k: 'proxy', kind: 'HiltDeps', data: {} } satisfies KProxyVal;
      case 'HiltDeps': {
        if (method === 'settings') return { __k: 'proxy', kind: 'AppSettingsProxy', data: {} };
        if (method === 'appLists' || method === 'installedApps') {
          return { __k: 'proxy', kind: 'AppListsProxy', data: {} };
        }
        if (method === 'banners' || method === 'bitmaps') {
          return { __k: 'proxy', kind: 'BitmapCacheProxy', data: {} };
        }
        return { __k: 'proxy', kind: 'HiltDeps', data: {} };
      }
      case 'AppListsProxy':
        return [];
      case 'BitmapCacheProxy': {
        const label = strVal(pos[0]);
        if (method === 'getCached') return { __k: 'obj', typeName: 'CachedBitmap', fields: { localPath: label } };
        if (method === 'getImageBitmap' || method === 'get') {
          return { __k: 'bitmap', label } satisfies KBitmapVal;
        }
        return null;
      }
      case 'PathParser':
        if (method === 'createPathFromPathData') {
          return { __k: 'path', cmds: [{ op: 'SVG', d: strVal(pos[0]) }] } satisfies KPathVal;
        }
        return { __k: 'path', cmds: [] } satisfies KPathVal;
      case 'DrawScope': {
        if (DRAW_SCOPE_METHODS.has(method)) {
          return vm.invokeDrawScopeMethod(pr, method, pos, named, lambda);
        }
        const dsExt = vm.ir.extFunctions['DrawScope']?.[method];
        if (dsExt) return vm.invokeUserFun(dsExt, pos, named, lambda, scope, pr);
        return null;
      }
      case 'LazyListScope': {
        if (method === 'item' || method === 'items' || method === 'itemsIndexed') {
          return vm.invokeLazyScopeMethod(pr, method, pos, named, lambda);
        }
        const lzExt = vm.ir.extFunctions['LazyListScope']?.[method];
        if (lzExt) return vm.invokeUserFun(lzExt, pos, named, lambda, scope, pr);
        return null;
      }
      case 'WindowInsets':
        if (method === 'asPaddingValues') return { __k: 'padding', start: 0, top: 0, end: 0, bottom: 0 };
        return null;
      case 'Density':
        if (method === 'toPx') return numVal(pos[0]);
        if (method === 'toDp') return { __k: 'dp', v: numVal(pos[0]) };
        return numVal(pos[0]);
      default:
        return null;
    }
  }

  // 11. Bitmap `.toBitmap().asImageBitmap()`
  if (isTagged(receiver, 'bitmap')) {
    if (method === 'toBitmap' || method === 'asImageBitmap') return receiver;
    return receiver;
  }

  return null;
}

