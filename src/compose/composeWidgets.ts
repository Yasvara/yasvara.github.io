/**
 * Jetpack Compose Material 3 & Foundation Widget Builders
 * -------------------------------------------------------
 */

import { clamp } from '../engine/spring';
import { mixColor, type CornerRadii } from './ComposeSurface';
import type { ComposeVMHost } from './composeVMHost';
import {
  ANIM_MODE_INFINITE_REVERSE,
  ANIM_MODE_SPRING,
  ANIM_MODE_TWEEN,
} from './kotlinWasmCompiler';
import {
  AsyncNetworkPendingSignal,
  getOrFetchUniversalHttp,
} from './kotlinStdlibNetwork';
import {
  argbToRgba,
  asModifier,
  boolVal,
  colorVal,
  emptyModifier,
  formatKotlinString,
  humanizeKey,
  isTagged,
  makeNode,
  numVal,
  promotePaddingToMargin,
  Scope,
  strVal,
  type KAlignmentVal,
  type KAnimatableVal,
  type KArrangementVal,
  type KBitmapVal,
  type KBorderStrokeVal,
  type KBrushVal,
  type KClosureVal,
  type KColorVal,
  type KIntentVal,
  type KMatrixVal,
  type KModifierVal,
  type KNativeFn,
  type KObjVal,
  type KOffsetVal,
  type KPaddingVal,
  type KPainterVal,
  type KPairVal,
  type KPathMeasureVal,
  type KPathVal,
  type KProxyVal,
  type KShapeVal,
  type KSizeVal,
  type KStateSlot,
  type KStrokeVal,
  type KTextStyleVal,
  type KVectorIconVal,
  type VNode,
  type VNodeKind,
} from './runtimeTypes';

export function tryInvokeComposeStdlib(
  vm: ComposeVMHost,
  name: string,
  pos: unknown[],
  named: Record<string, unknown>,
  lambda: KClosureVal | undefined,
  scope: Scope,
): { handled: boolean; value: unknown } {
  const mod = asModifier(named.modifier ?? (isTagged(pos[0], 'modifier') ? pos[0] : undefined));
  // Official Kotlin Compose allows passing the primary `@Composable` body either as trailing lambda OR named `content = ...`
  if (!lambda && isTagged(named.content, 'closure')) {
    lambda = named.content as KClosureVal;
  }

  // --- Kotlin / Compose Constructors & Utility Functions ---
  switch (name) {
    case 'listOf':
    case 'mutableListOf':
    case 'mutableStateListOf':
    case 'setOf':
    case 'arrayListOf':
      return { handled: true, value: [...pos] };
    case 'staticCompositionLocalOf':
    case 'compositionLocalOf':
      return { handled: true, value: { __k: 'proxy', kind: 'CompositionLocal', data: { current: null } } satisfies KProxyVal };
    case 'rememberNavController': {
      const slotKey = vm.nextSlotKey('navController');
      let slot = vm.mem.slots.get(slotKey);
      if (!slot) {
        slot = { __k: 'state', key: slotKey, value: '' };
        vm.mem.slots.set(slotKey, slot);
      }
      return {
        handled: true,
        value: { __k: 'proxy', kind: 'NavController', data: { routeSlot: slot, stack: [] } } satisfies KProxyVal,
      };
    }
    case 'entryProvider': {
      // Official AndroidX Navigation3 `entryProvider { entry<Route.Home> { ... } }`
      const entries = new Map<string, KClosureVal>();
      if (lambda) {
        const epScope = new Scope(lambda.env);
        epScope.define('entry', {
          __k: 'nativeFn',
          name: 'entry',
          fn: (_p, n, l) => {
            const typeKey = strVal(n.__typeArg ?? _p[0] ?? `entry_${entries.size}`);
            if (l) entries.set(typeKey, l);
            return null;
          },
        } satisfies KNativeFn);
        vm.execStmts(lambda.body, epScope);
      }
      return {
        handled: true,
        value: { __k: 'proxy', kind: 'EntryProvider', data: { entries } } satisfies KProxyVal,
      };
    }
    case 'NavDisplay': {
      // Official AndroidX Navigation3 `NavDisplay(backStack, entryProvider)`
      const stack = Array.isArray(named.backStack ?? pos[0]) ? ((named.backStack ?? pos[0]) as unknown[]) : [];
      const current = stack.length > 0 ? stack[stack.length - 1] : null;
      const ep = named.entryProvider ?? pos[1];
      if (isTagged(ep, 'proxy') && (ep as KProxyVal).kind === 'EntryProvider') {
        const entries = (ep as KProxyVal).data.entries as Map<string, KClosureVal>;
        const curKey = isTagged(current, 'obj')
          ? (current as KObjVal).typeName
          : isTagged(current, 'proxy')
            ? strVal((current as KProxyVal).data.name)
            : strVal(current);
        let matched: KClosureVal | undefined = entries.get(curKey);
        if (!matched && curKey) {
          for (const [k, fn] of entries) {
            if (k === curKey || k.endsWith(`.${curKey}`) || curKey.endsWith(`.${k}`)) {
              matched = fn;
              break;
            }
          }
        }
        if (!matched) matched = entries.values().next().value;
        if (matched) {
          vm.invokeClosure(matched, [current]);
        }
      }
      return { handled: true, value: null };
    }
    case 'NavHost': {
      // Official AndroidX Navigation Compose `NavHost(navController, startDestination) { composable("...") { ... } }`
      const ctrl = named.navController ?? pos[0];
      const startDest = strVal(named.startDestination ?? pos[1]);
      const activeDest =
        isTagged(ctrl, 'proxy') && isTagged((ctrl as KProxyVal).data.routeSlot, 'state')
          ? strVal(((ctrl as KProxyVal).data.routeSlot as KStateSlot).value) || startDest
          : startDest;
      const routes = new Map<string, KClosureVal>();
      if (lambda) {
        const nhScope = new Scope(lambda.env);
        nhScope.define('composable', {
          __k: 'nativeFn',
          name: 'composable',
          fn: (pArgs, nArgs, l) => {
            const r = strVal(nArgs.route ?? pArgs[0]);
            if (l) routes.set(r, l);
            return null;
          },
        } satisfies KNativeFn);
        vm.execStmts(lambda.body, nhScope);
      }
      const target = routes.get(activeDest) ?? routes.get(startDest) ?? routes.values().next().value;
      if (target) vm.invokeClosure(target, []);
      return { handled: true, value: null };
    }
    case 'SharedTransitionLayout': {
      if (lambda) {
        vm.invokeClosure(lambda, [], { __k: 'proxy', kind: 'SharedTransitionScope', data: {} } satisfies KProxyVal);
      }
      return { handled: true, value: null };
    }
    case 'emptyList':
    case 'emptySet':
      return { handled: true, value: [] };
    case 'mapOf': {
      const m: Record<string, unknown> = {};
      for (const item of pos) {
        if (isTagged(item, 'pair')) m[strVal((item as KPairVal).first)] = (item as KPairVal).second;
      }
      return { handled: true, value: m };
    }
    case 'repeat': {
      const times = Math.min(100, Math.max(0, Math.trunc(numVal(pos[0]))));
      if (lambda) for (let i = 0; i < times; i++) vm.invokeClosure(lambda, [i]);
      return { handled: true, value: null };
    }
    case 'abs':
      return { handled: true, value: Math.abs(numVal(pos[0])) };
    case 'min':
    case 'minOf':
      return { handled: true, value: Math.min(...pos.map((x) => numVal(x))) };
    case 'max':
    case 'maxOf':
      return { handled: true, value: Math.max(...pos.map((x) => numVal(x))) };
    case 'cos':
      return { handled: true, value: Math.cos(numVal(pos[0])) };
    case 'sin':
      return { handled: true, value: Math.sin(numVal(pos[0])) };
    case 'Color': {
      if (pos.length === 1) return { handled: true, value: { __k: 'color', rgba: argbToRgba(numVal(pos[0])) } satisfies KColorVal };
      return {
        handled: true,
        value: {
          __k: 'color',
          rgba: [numVal(pos[0]), numVal(pos[1]), numVal(pos[2]), pos[3] !== undefined ? numVal(pos[3]) : 1],
        } satisfies KColorVal,
      };
    }
    case 'SolidColor':
      return {
        handled: true,
        value: { __k: 'brush', colors: [colorVal(pos[0], [1, 1, 1, 1])], vertical: true } satisfies KBrushVal,
      };
    case 'lerp': {
      const t = clamp(numVal(pos[2], 0.5), 0, 1);
      if (isTagged(pos[0], 'color') || isTagged(pos[1], 'color')) {
        return {
          handled: true,
          value: {
            __k: 'color',
            rgba: mixColor(colorVal(pos[0], [0, 0, 0, 1]), colorVal(pos[1], [1, 1, 1, 1]), t),
          } satisfies KColorVal,
        };
      }
      return { handled: true, value: numVal(pos[0]) + (numVal(pos[1]) - numVal(pos[0])) * t };
    }
    case 'RoundedCornerShape': {
      let radii: CornerRadii;
      const pct = named.percent;
      if (pct !== undefined) {
        const p = numVal(pct, 50);
        const r = p >= 50 ? 999 : p * 0.64;
        radii = [r, r, r, r];
        return { handled: true, value: { __k: 'shape', radii, circle: p >= 50 } satisfies KShapeVal };
      }
      if ('topStart' in named || 'topEnd' in named || 'bottomEnd' in named || 'bottomStart' in named) {
        radii = [
          numVal(named.topStart, 0),
          numVal(named.topEnd, 0),
          numVal(named.bottomEnd, 0),
          numVal(named.bottomStart, 0),
        ];
      } else if (pos.length >= 4) {
        radii = [numVal(pos[0]), numVal(pos[1]), numVal(pos[2]), numVal(pos[3])];
      } else {
        const r = numVal(pos[0], 16);
        radii = [r, r, r, r];
      }
      return { handled: true, value: { __k: 'shape', radii } satisfies KShapeVal };
    }
    case 'URL': {
      const url = strVal(pos[0]);
      return { handled: true, value: { __k: 'proxy', kind: 'url', data: { url } } satisfies KProxyVal };
    }
    case 'InputStreamReader':
    case 'BufferedReader': {
      const src = pos[0];
      const srcData = isTagged(src, 'proxy') ? (src as KProxyVal).data : undefined;
      const url = srcData?.url !== undefined ? strVal(srcData.url) : '';
      const text = srcData?.text !== undefined ? strVal(srcData.text) : srcData?.body !== undefined ? strVal(srcData.body) : '';
      return {
        handled: true,
        value: { __k: 'proxy', kind: 'bufferedReader', data: { url, text } } satisfies KProxyVal,
      };
    }
    case 'JSONArray': {
      const raw = strVal(pos[0]);
      let items: unknown[] = [];
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) items = parsed;
      } catch {
        items = [];
      }
      return { handled: true, value: { __k: 'proxy', kind: 'jsonArray', data: { items } } satisfies KProxyVal };
    }
    case 'JSONObject': {
      const raw = strVal(pos[0]);
      let obj: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) obj = parsed as Record<string, unknown>;
      } catch {
        obj = {};
      }
      return { handled: true, value: { __k: 'proxy', kind: 'jsonObject', data: { obj } } satisfies KProxyVal };
    }
    case 'PaddingValues': {
      if ('horizontal' in named || 'vertical' in named) {
        const h = numVal(named.horizontal, 0);
        const v = numVal(named.vertical, 0);
        return { handled: true, value: { __k: 'padding', start: h, top: v, end: h, bottom: v } satisfies KPaddingVal };
      }
      if ('start' in named || 'top' in named || 'end' in named || 'bottom' in named) {
        return {
          handled: true,
          value: {
            __k: 'padding',
            start: numVal(named.start, 0),
            top: numVal(named.top, 0),
            end: numVal(named.end, 0),
            bottom: numVal(named.bottom, 0),
          } satisfies KPaddingVal,
        };
      }
      const a = numVal(pos[0], 0);
      return { handled: true, value: { __k: 'padding', start: a, top: a, end: a, bottom: a } satisfies KPaddingVal };
    }
    case 'TextStyle':
      return {
        handled: true,
        value: {
          __k: 'textStyle',
          fontSize: named.fontSize !== undefined ? numVal(named.fontSize) : undefined,
          fontWeight: named.fontWeight !== undefined ? numVal(named.fontWeight) : undefined,
          lineHeight: named.lineHeight !== undefined ? numVal(named.lineHeight) : undefined,
          color: named.color !== undefined ? colorVal(named.color, [1, 1, 1, 1]) : undefined,
        } satisfies KTextStyleVal,
      };
    case 'FontWeight':
      return { handled: true, value: numVal(pos[0], 500) };
    case 'Offset':
    case 'IntOffset':
    case 'TransformOrigin':
      return { handled: true, value: { __k: 'offset', x: numVal(pos[0]), y: numVal(pos[1]) } satisfies KOffsetVal };
    case 'Size':
    case 'IntSize':
      return { handled: true, value: { __k: 'size', width: numVal(pos[0]), height: numVal(pos[1]) } satisfies KSizeVal };
    case 'CornerRadius':
      return { handled: true, value: numVal(pos[0], 0) };
    case 'Stroke':
      return {
        handled: true,
        value: {
          __k: 'stroke',
          width: numVal(named.width ?? pos[0], 2),
          cap: (named.cap as CanvasLineCap) ?? (pos[2] as CanvasLineCap) ?? 'round',
          join: (named.join as CanvasLineJoin) ?? (pos[3] as CanvasLineJoin) ?? 'round',
        } satisfies KStrokeVal,
      };
    case 'BorderStroke':
      return {
        handled: true,
        value: {
          __k: 'borderStroke',
          width: numVal(named.width ?? pos[0], 1),
          color: colorVal(named.color ?? pos[1], vm.colorScheme.outlineVariant.rgba),
        } satisfies KBorderStrokeVal,
      };
    case 'Path':
      return { handled: true, value: { __k: 'path', cmds: [] } satisfies KPathVal };
    case 'PathMeasure':
      return { handled: true, value: { __k: 'pathMeasure', pts: [], length: 0 } satisfies KPathMeasureVal };
    case 'Matrix':
      return { handled: true, value: { __k: 'matrix', sx: 1, sy: 1, tx: 0, ty: 0, rotDeg: 0 } satisfies KMatrixVal };
    case 'Animatable':
      return { handled: true, value: { __k: 'animatable', value: named.initialValue ?? pos[0] ?? 0 } satisfies KAnimatableVal };
    case 'Pair':
      return { handled: true, value: { __k: 'pair', first: pos[0], second: pos[1] } satisfies KPairVal };
    case 'Triple':
      return {
        handled: true,
        value: { __k: 'obj', typeName: 'Triple', fields: { first: pos[0], second: pos[1], third: pos[2] } } satisfies KObjVal,
      };
    case 'FloatArray':
    case 'IntArray':
    case 'BooleanArray':
    case 'List': {
      const len = Math.min(200, Math.max(0, Math.trunc(numVal(pos[0], 0))));
      const arr: unknown[] = [];
      for (let i = 0; i < len; i++) {
        if (lambda) arr.push(vm.invokeClosure(lambda, [i]));
        else arr.push(name === 'BooleanArray' ? false : 0);
      }
      return { handled: true, value: arr };
    }
    case 'tween':
    case 'spring':
    case 'snap':
    case 'fadeIn':
    case 'fadeOut':
    case 'scaleIn':
    case 'scaleOut':
    case 'MutableInteractionSource':
    case 'FocusRequester':
    case 'SnackbarHostState':
      return { handled: true, value: { __k: 'proxy', kind: name, data: {} } satisfies KProxyVal };
    case 'GridItemSpan':
      return { handled: true, value: { __k: 'obj', typeName: 'GridItemSpan', fields: { full: true } } };
    case 'Intent': {
      const cls = pos[1];
      const targetClass = isTagged(cls, 'proxy') ? strVal((cls as KProxyVal).data.name) : undefined;
      return { handled: true, value: { __k: 'intent', targetClass, extras: {} } satisfies KIntentVal };
    }
    case 'stringResource': {
      const key = strVal(pos[0]);
      const raw = vm.ir.strings[key] ?? humanizeKey(key);
      return { handled: true, value: formatKotlinString(raw, pos.slice(1)) };
    }
    case 'pluralStringResource': {
      const key = strVal(pos[0]);
      const count = Math.trunc(numVal(pos[1], 0));
      const raw = vm.ir.strings[key] ?? `${count} ${humanizeKey(key)}`;
      return { handled: true, value: formatKotlinString(raw, pos.slice(2)) };
    }
    case 'painterResource':
      return { handled: true, value: { __k: 'painter', resName: strVal(pos[0]) } satisfies KPainterVal };
    case 'animateDpAsState':
    case 'animateFloatAsState': {
      const targetRaw = named.targetValue ?? pos[0];
      const targetNum = numVal(targetRaw, 0);
      const slotKey = vm.nextSlotKey(name);
      const idx = vm.wasm.ensureAnimSlot(slotKey, targetNum, ANIM_MODE_SPRING, 380, 28, 0.28);
      vm.wasm.setAnimTarget(idx, targetNum, ANIM_MODE_SPRING, 380, 28, 0.28);
      const curVal = vm.wasm.getAnimValue(idx);
      const out = name === 'animateDpAsState' ? { __k: 'dp', v: curVal } : curVal;
      return { handled: true, value: { __k: 'state', key: slotKey, value: out } satisfies KStateSlot };
    }
    case 'animateColorAsState': {
      const targetCol = colorVal(named.targetValue ?? pos[0], vm.colorScheme.primary.rgba);
      const slotKey = vm.nextSlotKey('animColor');
      const rIdx = vm.wasm.ensureAnimSlot(`${slotKey}:r`, targetCol[0], ANIM_MODE_TWEEN, 380, 28, 0.24);
      const gIdx = vm.wasm.ensureAnimSlot(`${slotKey}:g`, targetCol[1], ANIM_MODE_TWEEN, 380, 28, 0.24);
      const bIdx = vm.wasm.ensureAnimSlot(`${slotKey}:b`, targetCol[2], ANIM_MODE_TWEEN, 380, 28, 0.24);
      const aIdx = vm.wasm.ensureAnimSlot(`${slotKey}:a`, targetCol[3], ANIM_MODE_TWEEN, 380, 28, 0.24);
      vm.wasm.setAnimTarget(rIdx, targetCol[0], ANIM_MODE_TWEEN, 380, 28, 0.24);
      vm.wasm.setAnimTarget(gIdx, targetCol[1], ANIM_MODE_TWEEN, 380, 28, 0.24);
      vm.wasm.setAnimTarget(bIdx, targetCol[2], ANIM_MODE_TWEEN, 380, 28, 0.24);
      vm.wasm.setAnimTarget(aIdx, targetCol[3], ANIM_MODE_TWEEN, 380, 28, 0.24);
      const curColor: KColorVal = {
        __k: 'color',
        rgba: [
          clamp(vm.wasm.getAnimValue(rIdx), 0, 1),
          clamp(vm.wasm.getAnimValue(gIdx), 0, 1),
          clamp(vm.wasm.getAnimValue(bIdx), 0, 1),
          clamp(vm.wasm.getAnimValue(aIdx), 0, 1),
        ],
      };
      return { handled: true, value: { __k: 'state', key: slotKey, value: curColor } satisfies KStateSlot };
    }
    case 'rememberInfiniteTransition': {
      const slotKey = vm.nextSlotKey('infTrans');
      return {
        handled: true,
        value: { __k: 'proxy', kind: 'infiniteTransition', data: { key: slotKey, mode: ANIM_MODE_INFINITE_REVERSE } } satisfies KProxyVal,
      };
    }
    case 'withContext': {
      if (lambda) {
        try {
          return { handled: true, value: vm.invokeClosure(lambda, []) };
        } catch (err) {
          if (err instanceof AsyncNetworkPendingSignal) {
            return { handled: true, value: null };
          }
          throw err;
        }
      }
      return { handled: true, value: null };
    }
    case 'rememberLazyListState':
    case 'rememberLazyGridState':
    case 'rememberScrollState':
    case 'rememberCoroutineScope':
    case 'rememberPagerState':
    case 'rememberAppIconCache':
    case 'viewModel':
      return { handled: true, value: { __k: 'proxy', kind: name, data: { state: { __k: 'state', key: name, value: {} }, _httpReady: Boolean(getOrFetchUniversalHttp) } } satisfies KProxyVal };
  }

  // --- Official Jetpack Compose UI Primitives ---
  switch (name) {
    case 'Column': {
      const node = makeNode('column', mod);
      const va = named.verticalArrangement ?? pos[1];
      if (isTagged(va, 'arrangement')) node.arrangement = va as KArrangementVal;
      const ha = named.horizontalAlignment;
      if (isTagged(ha, 'alignment')) node.hAlign = (ha as KAlignmentVal).h;
      vm.emitNode(node);
      if (lambda) {
        vm.containerStack.push(node);
        vm.invokeClosure(lambda, []);
        vm.containerStack.pop();
      }
      return { handled: true, value: null };
    }

    case 'Row':
    case 'SingleChoiceSegmentedButtonRow':
    case 'PrimaryTabRow':
    case 'PrimaryScrollableTabRow':
    case 'NavigationBar': {
      const node = makeNode('row', name === 'NavigationBar' ? { ...promotePaddingToMargin(mod), fillMaxWidth: true, heightDp: 64, background: vm.colorScheme.surfaceContainer.rgba } : mod);
      const ha = named.horizontalArrangement ?? pos[1];
      if (isTagged(ha, 'arrangement')) node.arrangement = ha as KArrangementVal;
      else if (name === 'SingleChoiceSegmentedButtonRow' || name === 'PrimaryTabRow' || name === 'PrimaryScrollableTabRow') {
        node.arrangement = { __k: 'arrangement', kind: 'spacedBy', spaceDp: 6 };
      } else if (name === 'NavigationBar') {
        node.arrangement = { __k: 'arrangement', kind: 'spaceEvenly', spaceDp: 0 };
      }
      const va = named.verticalAlignment;
      if (isTagged(va, 'alignment')) node.vAlign = (va as KAlignmentVal).v;
      else if (name !== 'Row') node.vAlign = 'center';
      vm.emitNode(node);
      if (lambda) {
        vm.containerStack.push(node);
        vm.invokeClosure(lambda, []);
        vm.containerStack.pop();
      }
      return { handled: true, value: null };
    }

    case 'FlowRow': {
      const node = makeNode('flowRow', mod);
      const ha = named.horizontalArrangement;
      if (isTagged(ha, 'arrangement')) node.arrangement = ha as KArrangementVal;
      const va = named.verticalArrangement;
      if (isTagged(va, 'arrangement')) node.vArrangement = va as KArrangementVal;
      vm.emitNode(node);
      if (lambda) {
        vm.containerStack.push(node);
        vm.invokeClosure(lambda, []);
        vm.containerStack.pop();
      }
      return { handled: true, value: null };
    }

    case 'Box':
    case 'BoxWithConstraints':
    case 'PullToRefreshBox': {
      const node = makeNode('box', mod);
      const ca = named.contentAlignment;
      if (isTagged(ca, 'alignment')) node.contentAlign = ca as KAlignmentVal;
      vm.emitNode(node);
      if (lambda) {
        vm.containerStack.push(node);
        const boxScope = {
          __k: 'proxy',
          kind: 'BoxWithConstraintsScope',
          data: { maxWidth: { __k: 'dp', v: 360 }, maxHeight: { __k: 'dp', v: 680 } },
        } satisfies KProxyVal;
        vm.invokeClosure(lambda, [], boxScope);
        vm.containerStack.pop();
      }
      return { handled: true, value: null };
    }

    case 'Surface':
    case 'Card':
    case 'ElevatedCard':
    case 'OutlinedCard': {
      const baseMod = promotePaddingToMargin(mod);
      const shape = isTagged(named.shape, 'shape') ? (named.shape as KShapeVal) : ({ __k: 'shape', radii: [24, 24, 24, 24] } as KShapeVal);
      const bg = named.color !== undefined ? colorVal(named.color, vm.colorScheme.surfaceContainer.rgba) : undefined;
      const onClick = isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : baseMod.onClick;
      const borderArg = isTagged(named.border, 'borderStroke') ? (named.border as KBorderStrokeVal) : undefined;
      const smod: KModifierVal = {
        ...baseMod,
        clipShape: shape,
        bgShape: shape,
        background: bg ?? baseMod.background ?? vm.colorScheme.surfaceContainer.rgba,
        borderWidth: borderArg?.width ?? baseMod.borderWidth ?? (name === 'OutlinedCard' ? 1 : undefined),
        borderColor: borderArg?.color ?? baseMod.borderColor ?? (name === 'OutlinedCard' ? vm.colorScheme.outlineVariant.rgba : undefined),
        borderShape: shape,
        onClick,
      };
      const node = makeNode('surface', smod);
      vm.emitNode(node);
      if (lambda) {
        const hasCC = named.contentColor !== undefined;
        if (hasCC) vm.contentColorStack.push(colorVal(named.contentColor, vm.colorScheme.onSurface.rgba));
        vm.containerStack.push(node);
        vm.invokeClosure(lambda, []);
        vm.containerStack.pop();
        if (hasCC) vm.contentColorStack.pop();
      }
      return { handled: true, value: null };
    }

    case 'Scaffold': {
      const node = makeNode('scaffold', { ...mod, fillMaxWidth: true, fillMaxHeight: true });
      node.containerColor =
        named.containerColor !== undefined
          ? colorVal(named.containerColor, vm.colorScheme.background.rgba)
          : vm.colorScheme.background.rgba;
      vm.emitNode(node);

      if (isTagged(named.topBar, 'closure')) {
        const tb = makeNode('box', { ...emptyModifier(), fillMaxWidth: true });
        vm.containerStack.push(tb);
        vm.invokeClosure(named.topBar as KClosureVal, []);
        vm.containerStack.pop();
        node.topBar = tb;
      }
      if (isTagged(named.bottomBar, 'closure')) {
        const bb = makeNode('box', { ...emptyModifier(), fillMaxWidth: true });
        vm.containerStack.push(bb);
        vm.invokeClosure(named.bottomBar as KClosureVal, []);
        vm.containerStack.pop();
        node.bottomBar = bb;
      }
      if (lambda) {
        const pad: KPaddingVal = { __k: 'padding', start: 0, top: 0, end: 0, bottom: 0 };
        vm.containerStack.push(node);
        vm.invokeClosure(lambda, [pad]);
        vm.containerStack.pop();
      }
      return { handled: true, value: null };
    }

    case 'LargeTopAppBar':
    case 'MediumTopAppBar':
    case 'TopAppBar':
    case 'CenterAlignedTopAppBar': {
      const node = makeNode('topAppBar', { ...mod, fillMaxWidth: true });
      node.barLarge = name === 'LargeTopAppBar' || name === 'MediumTopAppBar';
      if (isTagged(named.title, 'closure')) {
        const t = makeNode('box');
        vm.containerStack.push(t);
        vm.invokeClosure(named.title as KClosureVal, []);
        vm.containerStack.pop();
        node.barTitle = t;
      }
      if (isTagged(named.navigationIcon, 'closure')) {
        const n = makeNode('box');
        n.contentAlign = { __k: 'alignment', h: 'center', v: 'center' };
        vm.containerStack.push(n);
        vm.invokeClosure(named.navigationIcon as KClosureVal, []);
        vm.containerStack.pop();
        node.barNav = n;
      }
      if (isTagged(named.actions, 'closure')) {
        const a = makeNode('row');
        a.vAlign = 'center';
        a.arrangement = { __k: 'arrangement', kind: 'spacedBy', spaceDp: 4 };
        vm.containerStack.push(a);
        vm.invokeClosure(named.actions as KClosureVal, []);
        vm.containerStack.pop();
        node.barActions = a;
      }
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'LazyColumn':
    case 'LazyRow':
    case 'LazyVerticalGrid': {
      const kind: VNodeKind = name === 'LazyRow' ? 'lazyRow' : name === 'LazyVerticalGrid' ? 'lazyGrid' : 'lazyColumn';
      const node = makeNode(kind, { ...mod, fillMaxWidth: kind !== 'lazyRow' ? true : mod.fillMaxWidth });
      if (isTagged(named.contentPadding, 'padding')) node.contentPadding = named.contentPadding as KPaddingVal;
      const arr = named.verticalArrangement ?? named.horizontalArrangement;
      if (isTagged(arr, 'arrangement')) node.arrangement = arr as KArrangementVal;
      if (kind === 'lazyGrid') {
        const colsArg = named.columns ?? pos[0];
        node.gridCols = isTagged(colsArg, 'obj') ? Math.max(1, numVal((colsArg as KObjVal).fields.count, 2)) : 2;
      }
      vm.emitNode(node);
      if (lambda) {
        vm.containerStack.push(node);
        const lazyScope: KProxyVal = { __k: 'proxy', kind: 'LazyListScope', data: { container: node } };
        vm.invokeClosure(lambda, [], lazyScope);
        vm.containerStack.pop();
      }
      return { handled: true, value: null };
    }

    case 'item':
    case 'items':
    case 'itemsIndexed': {
      const parent = vm.currentParent();
      if (parent) {
        const lazyProxy: KProxyVal = { __k: 'proxy', kind: 'LazyListScope', data: { container: parent } };
        vm.invokeLazyScopeMethod(lazyProxy, name, pos, named, lambda);
      }
      return { handled: true, value: null };
    }

    case 'Spacer': {
      vm.emitNode(makeNode('spacer', mod));
      return { handled: true, value: null };
    }

    case 'Text': {
      const txt = strVal(named.text ?? pos[0]);
      const textMod = asModifier(named.modifier ?? (isTagged(pos[1], 'modifier') ? pos[1] : undefined));
      const style = isTagged(named.style, 'textStyle') ? (named.style as KTextStyleVal) : undefined;
      const fontSize = named.fontSize !== undefined ? numVal(named.fontSize) : style?.fontSize ?? 14;
      const fontWeight = named.fontWeight !== undefined ? numVal(named.fontWeight) : style?.fontWeight ?? 400;
      const inheritedCol =
        vm.contentColorStack.length > 0
          ? vm.contentColorStack[vm.contentColorStack.length - 1]
          : vm.colorScheme.onSurface.rgba;
      const col =
        named.color !== undefined
          ? colorVal(named.color, inheritedCol)
          : style?.color ?? inheritedCol;
      const node = makeNode('text', textMod);
      node.text = txt;
      node.textStyle = { __k: 'textStyle', fontSize, fontWeight, lineHeight: style?.lineHeight, family: style?.family };
      node.textColor = col;
      node.maxLines = named.maxLines !== undefined ? Math.trunc(numVal(named.maxLines, 3)) : 3;
      if (typeof named.textAlign === 'string') node.textAlign = named.textAlign as CanvasTextAlign;
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'Icon': {
      const iconArg = named.painter ?? named.imageVector ?? pos[0];
      const rawMod = asModifier(named.modifier ?? (isTagged(pos[2], 'modifier') ? pos[2] : undefined));
      const iconMod = promotePaddingToMargin(rawMod);
      const node = makeNode('icon', iconMod);
      if (isTagged(iconArg, 'painter') || isTagged(iconArg, 'vectorIcon')) {
        node.icon = iconArg as KPainterVal | KVectorIconVal;
      }
      const inheritedCol =
        vm.contentColorStack.length > 0
          ? vm.contentColorStack[vm.contentColorStack.length - 1]
          : vm.colorScheme.onSurface.rgba;
      node.iconTint =
        named.tint !== undefined ? colorVal(named.tint, inheritedCol) : inheritedCol;
      node.iconSizeDp = iconMod.widthDp ?? iconMod.heightDp ?? 22;
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'Image': {
      const bmpArg = named.bitmap ?? named.painter ?? pos[0];
      const rawMod = asModifier(named.modifier ?? (isTagged(pos[2], 'modifier') ? pos[2] : undefined));
      const imgMod = promotePaddingToMargin(rawMod);
      const node = makeNode('image', imgMod);
      if (isTagged(bmpArg, 'bitmap')) node.bitmap = bmpArg as KBitmapVal;
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'Canvas': {
      const cMod = promotePaddingToMargin(asModifier(named.modifier ?? pos[0]));
      const drawLambda = (isTagged(named.onDraw, 'closure') ? (named.onDraw as KClosureVal) : lambda) ?? undefined;
      const node = makeNode('canvas', cMod);
      node.canvasDraw = drawLambda;
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'IconButton':
    case 'FilledTonalIconButton':
    case 'FilledIconToggleButton': {
      const baseMod = promotePaddingToMargin(mod);
      const onClick = (isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : isTagged(pos[0], 'closure') ? (pos[0] as KClosureVal) : undefined);
      const filled = name === 'FilledTonalIconButton' || name === 'FilledIconToggleButton';
      const btnMod: KModifierVal = {
        ...baseMod,
        widthDp: baseMod.widthDp ?? 40,
        heightDp: baseMod.heightDp ?? 40,
        clipShape: { __k: 'shape', radii: [999, 999, 999, 999], circle: true },
        bgShape: { __k: 'shape', radii: [999, 999, 999, 999], circle: true },
        background: filled ? vm.colorScheme.surfaceContainerHigh.rgba : baseMod.background,
        onClick,
      };
      const node = makeNode('box', btnMod);
      node.contentAlign = { __k: 'alignment', h: 'center', v: 'center' };
      vm.emitNode(node);
      if (lambda) {
        vm.containerStack.push(node);
        vm.invokeClosure(lambda, []);
        vm.containerStack.pop();
      }
      return { handled: true, value: null };
    }

    case 'Button':
    case 'FilledTonalButton':
    case 'OutlinedButton':
    case 'TextButton':
    case 'FloatingActionButton':
    case 'ExtendedFloatingActionButton':
    case 'SmallFloatingActionButton': {
      const baseMod = promotePaddingToMargin(mod);
      const onClick = (isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : isTagged(pos[0], 'closure') ? (pos[0] as KClosureVal) : undefined);
      const isPrimary = name === 'Button' || name.includes('FloatingActionButton');
      const isTonal = name === 'FilledTonalButton';
      const isOutlined = name === 'OutlinedButton';
      const btnMod: KModifierVal = {
        ...baseMod,
        heightDp: baseMod.heightDp ?? (name === 'FloatingActionButton' ? 56 : 40),
        widthDp: baseMod.widthDp ?? (name === 'FloatingActionButton' ? 56 : name === 'SmallFloatingActionButton' ? 40 : undefined),
        padStart: baseMod.padStart || (name === 'FloatingActionButton' ? 0 : 16),
        padEnd: baseMod.padEnd || (name === 'FloatingActionButton' ? 0 : 16),
        clipShape: { __k: 'shape', radii: [999, 999, 999, 999], circle: true },
        bgShape: { __k: 'shape', radii: [999, 999, 999, 999], circle: true },
        background: isPrimary
          ? vm.colorScheme.primary.rgba
          : isTonal
            ? vm.colorScheme.primaryContainer.rgba
            : undefined,
        borderWidth: isOutlined ? 1 : baseMod.borderWidth,
        borderColor: isOutlined ? vm.colorScheme.outline.rgba : baseMod.borderColor,
        onClick,
      };
      const node = makeNode('button', btnMod);
      node.arrangement = { __k: 'arrangement', kind: 'center', spaceDp: 6 };
      node.vAlign = 'center';
      vm.emitNode(node);
      const cc = isPrimary
        ? vm.colorScheme.onPrimary.rgba
        : isTonal
          ? vm.colorScheme.onPrimaryContainer.rgba
          : vm.colorScheme.primary.rgba;
      vm.contentColorStack.push(cc);
      vm.containerStack.push(node);
      if (isTagged(named.icon, 'closure')) vm.invokeClosure(named.icon as KClosureVal, []);
      if (isTagged(named.text, 'closure')) vm.invokeClosure(named.text as KClosureVal, []);
      if (lambda) vm.invokeClosure(lambda, []);
      vm.containerStack.pop();
      vm.contentColorStack.pop();
      return { handled: true, value: null };
    }

    case 'SegmentedButton':
    case 'Tab':
    case 'ToggleButton': {
      const baseMod = promotePaddingToMargin(mod);
      const selected = boolVal(named.selected ?? named.checked ?? pos[0]);
      const onClick = isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : undefined;
      const segMod: KModifierVal = {
        ...baseMod,
        weight: baseMod.weight ?? 1,
        heightDp: baseMod.heightDp ?? 38,
        padStart: 12,
        padEnd: 12,
        clipShape: { __k: 'shape', radii: [999, 999, 999, 999], circle: true },
        bgShape: { __k: 'shape', radii: [999, 999, 999, 999], circle: true },
        background: selected ? vm.colorScheme.primaryContainer.rgba : vm.colorScheme.surfaceContainerHigh.rgba,
        onClick,
      };
      const node = makeNode('button', segMod);
      node.arrangement = { __k: 'arrangement', kind: 'center', spaceDp: 6 };
      node.vAlign = 'center';
      vm.emitNode(node);
      const cc = selected ? vm.colorScheme.onPrimaryContainer.rgba : vm.colorScheme.onSurfaceVariant.rgba;
      vm.contentColorStack.push(cc);
      vm.containerStack.push(node);
      if (isTagged(named.label, 'closure')) vm.invokeClosure(named.label as KClosureVal, []);
      if (isTagged(named.text, 'closure')) vm.invokeClosure(named.text as KClosureVal, []);
      if (lambda) vm.invokeClosure(lambda, []);
      vm.containerStack.pop();
      vm.contentColorStack.pop();
      return { handled: true, value: null };
    }

    case 'NavigationBarItem': {
      const selected = boolVal(named.selected ?? pos[0]);
      const onClick = isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : undefined;
      const node = makeNode('column', { ...promotePaddingToMargin(mod), weight: 1, padTop: 6, padBottom: 6, onClick });
      node.hAlign = 'center';
      node.arrangement = { __k: 'arrangement', kind: 'spacedBy', spaceDp: 3 };
      vm.emitNode(node);
      const cc = selected ? vm.colorScheme.primary.rgba : vm.colorScheme.onSurfaceVariant.rgba;
      vm.contentColorStack.push(cc);
      vm.containerStack.push(node);
      if (isTagged(named.icon, 'closure')) vm.invokeClosure(named.icon as KClosureVal, []);
      if (isTagged(named.label, 'closure')) vm.invokeClosure(named.label as KClosureVal, []);
      vm.containerStack.pop();
      vm.contentColorStack.pop();
      return { handled: true, value: null };
    }

    case 'Switch': {
      const checked = boolVal(named.checked ?? pos[0]);
      const onChanged = (isTagged(named.onCheckedChange, 'closure') ? (named.onCheckedChange as KClosureVal) : isTagged(pos[1], 'closure') ? (pos[1] as KClosureVal) : undefined);
      const node = makeNode('switch', { ...promotePaddingToMargin(mod), widthDp: 48, heightDp: 28 });
      node.checked = checked;
      node.onCheckedChange = onChanged;
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'Checkbox': {
      const checked = boolVal(named.checked ?? pos[0]);
      const onChanged = (isTagged(named.onCheckedChange, 'closure') ? (named.onCheckedChange as KClosureVal) : isTagged(pos[1], 'closure') ? (pos[1] as KClosureVal) : undefined);
      const node = makeNode('checkbox', { ...promotePaddingToMargin(mod), widthDp: 22, heightDp: 22 });
      node.checked = checked;
      node.onCheckedChange = onChanged;
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'RadioButton': {
      const selected = boolVal(named.selected ?? pos[0]);
      const onClick = (isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : isTagged(pos[1], 'closure') ? (pos[1] as KClosureVal) : undefined);
      const node = makeNode('radio', { ...promotePaddingToMargin(mod), widthDp: 22, heightDp: 22, onClick });
      node.checked = selected;
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'Slider':
    case 'RangeSlider': {
      const val = numVal(named.value ?? pos[0], 0.5);
      const range = named.valueRange;
      let minV = 0;
      let maxV = 1;
      if (Array.isArray(range) && range.length >= 2) {
        minV = numVal(range[0], 0);
        maxV = numVal(range[range.length - 1], 1);
      }
      const node = makeNode('slider', { ...promotePaddingToMargin(mod), fillMaxWidth: true, heightDp: 28 });
      node.sliderValue = val;
      node.sliderMin = minV;
      node.sliderMax = maxV > minV ? maxV : 1;
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'LinearProgressIndicator': {
      const pArg = named.progress ?? pos[0];
      const progress = isTagged(pArg, 'closure') ? numVal(vm.invokeClosure(pArg as KClosureVal, []), 0.65) : numVal(pArg, 0.65);
      const node = makeNode('linearProgress', { ...promotePaddingToMargin(mod), fillMaxWidth: mod.widthDp === undefined, heightDp: mod.heightDp ?? 6 });
      node.sliderValue = clamp(progress, 0, 1);
      node.progressColor = named.color !== undefined ? colorVal(named.color, vm.colorScheme.primary.rgba) : vm.colorScheme.primary.rgba;
      node.trackColor = named.trackColor !== undefined ? colorVal(named.trackColor, vm.colorScheme.surfaceContainerHighest.rgba) : vm.colorScheme.surfaceContainerHighest.rgba;
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'CircularProgressIndicator': {
      const pArg = named.progress ?? pos[0];
      const progress = isTagged(pArg, 'closure') ? numVal(vm.invokeClosure(pArg as KClosureVal, []), 0.72) : numVal(pArg, 0.72);
      const baseMod = promotePaddingToMargin(mod);
      const node = makeNode('circularProgress', { ...baseMod, widthDp: baseMod.widthDp ?? 36, heightDp: baseMod.heightDp ?? 36 });
      node.sliderValue = clamp(progress, 0, 1);
      node.progressColor = named.color !== undefined ? colorVal(named.color, vm.colorScheme.primary.rgba) : vm.colorScheme.primary.rgba;
      node.trackColor = named.trackColor !== undefined ? colorVal(named.trackColor, vm.colorScheme.surfaceContainerHighest.rgba) : vm.colorScheme.surfaceContainerHighest.rgba;
      node.strokeWidth = numVal(named.strokeWidth, 3.5);
      vm.emitNode(node);
      return { handled: true, value: null };
    }

    case 'BadgedBox': {
      const node = makeNode('box', mod);
      vm.emitNode(node);
      if (lambda) {
        vm.containerStack.push(node);
        vm.invokeClosure(lambda, []);
        vm.containerStack.pop();
      }
      if (isTagged(named.badge, 'closure')) {
        const bWrap = makeNode('box', {
          ...emptyModifier(),
          align: { __k: 'alignment', h: 'end', v: 'top' },
          offsetX: 6,
          offsetY: -4,
        });
        vm.containerStack.push(bWrap);
        vm.invokeClosure(named.badge as KClosureVal, []);
        vm.containerStack.pop();
        node.children.push(bWrap);
      }
      return { handled: true, value: null };
    }

    case 'Badge': {
      const bgCol = named.containerColor !== undefined ? colorVal(named.containerColor, vm.colorScheme.primary.rgba) : vm.colorScheme.primary.rgba;
      const ccCol = named.contentColor !== undefined ? colorVal(named.contentColor, vm.colorScheme.onPrimary.rgba) : vm.colorScheme.onPrimary.rgba;
      const node = makeNode('badge', {
        ...promotePaddingToMargin(mod),
        padStart: 5,
        padEnd: 5,
        padTop: 1,
        padBottom: 1,
        clipShape: { __k: 'shape', radii: [999, 999, 999, 999], circle: true },
        bgShape: { __k: 'shape', radii: [999, 999, 999, 999], circle: true },
        background: bgCol,
      });
      vm.emitNode(node);
      if (lambda) {
        vm.contentColorStack.push(ccCol);
        vm.containerStack.push(node);
        vm.invokeClosure(lambda, []);
        vm.containerStack.pop();
        vm.contentColorStack.pop();
      }
      return { handled: true, value: null };
    }

    case 'FilterChip': {
      const baseMod = promotePaddingToMargin(mod);
      const selected = boolVal(named.selected ?? pos[0]);
      const onClick = isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : undefined;
      const chipMod: KModifierVal = {
        ...baseMod,
        heightDp: 32,
        padStart: 12,
        padEnd: 12,
        clipShape: { __k: 'shape', radii: [10, 10, 10, 10] },
        bgShape: { __k: 'shape', radii: [10, 10, 10, 10] },
        background: selected ? vm.colorScheme.primaryContainer.rgba : vm.colorScheme.surfaceContainerHigh.rgba,
        onClick,
      };
      const node = makeNode('row', chipMod);
      node.vAlign = 'center';
      node.arrangement = { __k: 'arrangement', kind: 'spacedBy', spaceDp: 6 };
      vm.emitNode(node);
      vm.contentColorStack.push(selected ? vm.colorScheme.onPrimaryContainer.rgba : vm.colorScheme.onSurfaceVariant.rgba);
      vm.containerStack.push(node);
      if (isTagged(named.leadingIcon, 'closure')) vm.invokeClosure(named.leadingIcon as KClosureVal, []);
      if (isTagged(named.label, 'closure')) vm.invokeClosure(named.label as KClosureVal, []);
      vm.containerStack.pop();
      vm.contentColorStack.pop();
      return { handled: true, value: null };
    }

    case 'HorizontalDivider':
    case 'Divider': {
      vm.emitNode(makeNode('divider', { ...promotePaddingToMargin(mod), fillMaxWidth: true, heightDp: 1 }));
      return { handled: true, value: null };
    }

    case 'VerticalDivider': {
      vm.emitNode(makeNode('divider', { ...promotePaddingToMargin(mod), widthDp: 1, heightDp: mod.heightDp ?? 24 }));
      return { handled: true, value: null };
    }

    case 'AnimatedContent':
    case 'Crossfade': {
      const target = named.targetState ?? pos[0];
      if (lambda) vm.invokeClosure(lambda, [target]);
      return { handled: true, value: null };
    }

    case 'AnimatedVisibility': {
      const vis = boolVal(named.visible ?? pos[0]);
      if (vis && lambda) vm.invokeClosure(lambda, []);
      return { handled: true, value: null };
    }

    case 'CompositionLocalProvider': {
      // Real Jetpack Compose CompositionLocalProvider(LocalX provides v, ...) { ... }
      const savedLocals: Array<{ local: KProxyVal; prev: unknown }> = [];
      for (const pArg of pos) {
        if (isTagged(pArg, 'pair')) {
          const pair = pArg as KPairVal;
          if (isTagged(pair.first, 'proxy') && (pair.first as KProxyVal).kind === 'CompositionLocal') {
            const loc = pair.first as KProxyVal;
            savedLocals.push({ local: loc, prev: loc.data.current });
            loc.data.current = pair.second;
          }
        }
      }
      if (lambda) vm.invokeClosure(lambda, []);
      for (let i = savedLocals.length - 1; i >= 0; i--) {
        savedLocals[i].local.data.current = savedLocals[i].prev;
      }
      return { handled: true, value: null };
    }

    case 'MaterialTheme':
    case 'MaterialExpressiveTheme':
    case 'ProvideTextStyle':
    case 'SelectionContainer':
    case 'ExposedDropdownMenuBox':
    case 'SharedTransitionScope': {
      if (lambda) vm.invokeClosure(lambda, []);
      return { handled: true, value: null };
    }

    case 'BasicTextField':
    case 'OutlinedTextField':
    case 'TextField': {
      const baseMod = promotePaddingToMargin(mod);
      const val = strVal(named.value ?? pos[0]);
      const isOutlined = name === 'OutlinedTextField';
      const isBasic = name === 'BasicTextField';
      const colorsObj = isTagged(named.colors, 'obj') ? (named.colors as KObjVal).fields : undefined;
      const containerBg =
        colorsObj && (colorsObj.unfocusedContainerColor !== undefined || colorsObj.focusedContainerColor !== undefined)
          ? colorVal(colorsObj.unfocusedContainerColor ?? colorsObj.focusedContainerColor, vm.colorScheme.surfaceContainerHigh.rgba)
          : isBasic || isOutlined
            ? undefined
            : vm.colorScheme.surfaceContainerHigh.rgba;
      const shape: KShapeVal = isTagged(named.shape, 'shape')
        ? (named.shape as KShapeVal)
        : isOutlined
          ? { __k: 'shape', radii: [14, 14, 14, 14] }
          : { __k: 'shape', radii: [28, 28, 28, 28] };
      const tfMod: KModifierVal = {
        ...baseMod,
        fillMaxWidth: baseMod.widthDp === undefined ? true : baseMod.fillMaxWidth,
        minHeightDp: isBasic ? baseMod.minHeightDp ?? 28 : baseMod.minHeightDp ?? 52,
        padStart: isBasic ? baseMod.padStart : 16,
        padEnd: isBasic ? baseMod.padEnd : 12,
        padTop: isBasic ? baseMod.padTop : 8,
        padBottom: isBasic ? baseMod.padBottom : 8,
        clipShape: isBasic ? baseMod.clipShape : shape,
        bgShape: isBasic ? baseMod.bgShape : shape,
        background: containerBg ?? baseMod.background,
        borderWidth: isOutlined ? 1 : baseMod.borderWidth,
        borderColor: isOutlined ? vm.colorScheme.outline.rgba : baseMod.borderColor,
      };
      const row = makeNode('row', tfMod);
      row.vAlign = 'center';
      row.arrangement = { __k: 'arrangement', kind: 'spacedBy', spaceDp: 12 };
      vm.emitNode(row);
      vm.containerStack.push(row);

      if (isTagged(named.leadingIcon, 'closure')) {
        vm.contentColorStack.push(vm.colorScheme.onSurfaceVariant.rgba);
        vm.invokeClosure(named.leadingIcon as KClosureVal, []);
        vm.contentColorStack.pop();
      }

      const textWrap = makeNode('box', { ...emptyModifier(), weight: 1 });
      textWrap.contentAlign = { __k: 'alignment', h: 'start', v: 'center' };
      vm.emitNode(textWrap);
      vm.containerStack.push(textWrap);
      if (val) {
        const tNode = makeNode('text', emptyModifier());
        tNode.text = val;
        tNode.textStyle = { __k: 'textStyle', fontSize: 15, fontWeight: 400 };
        tNode.textColor = vm.colorScheme.onSurface.rgba;
        tNode.maxLines = 1;
        vm.emitNode(tNode);
      } else if (isTagged(named.placeholder, 'closure')) {
        vm.contentColorStack.push(vm.colorScheme.onSurfaceVariant.rgba);
        vm.invokeClosure(named.placeholder as KClosureVal, []);
        vm.contentColorStack.pop();
      } else if (isTagged(named.label, 'closure')) {
        vm.contentColorStack.push(vm.colorScheme.onSurfaceVariant.rgba);
        vm.invokeClosure(named.label as KClosureVal, []);
        vm.contentColorStack.pop();
      }
      vm.containerStack.pop();

      if (isTagged(named.trailingIcon, 'closure')) {
        vm.contentColorStack.push(vm.colorScheme.onSurfaceVariant.rgba);
        vm.invokeClosure(named.trailingIcon as KClosureVal, []);
        vm.contentColorStack.pop();
      }

      vm.containerStack.pop();
      return { handled: true, value: null };
    }

    case 'DisposableEffect':
    case 'LifecycleResumeEffect':
    case 'SideEffect':
    case 'BackHandler':
    case 'ModalBottomSheet':
    case 'AlertDialog':
    case 'Dialog':
    case 'DropdownMenu':
    case 'ExposedDropdownMenu':
    case 'SnackbarHost':
      return { handled: true, value: null };
  }

  void scope;
  return { handled: false, value: null };
}


export function invokeLazyScopeMethod(
  vm: ComposeVMHost,
  pr: KProxyVal,
  method: string,
  pos: unknown[],
  named: Record<string, unknown>,
  lambda?: KClosureVal,
): null {
  const container = pr.data.container as VNode | undefined;
  if (!container || !lambda) return null;
  const spanFull = 'span' in named;

  if (method === 'item') {
    const wrap = makeNode('box', { ...emptyModifier(), fillMaxWidth: true });
    wrap.spanFull = spanFull;
    vm.containerStack.push(wrap);
    vm.invokeClosure(lambda, []);
    vm.containerStack.pop();
    container.children.push(wrap);
    return null;
  }

  if (method === 'items' || method === 'itemsIndexed') {
    const listOrCount = named.items ?? named.count ?? pos[0];
    const list: unknown[] =
      typeof listOrCount === 'number'
        ? Array.from({ length: Math.min(60, Math.max(0, Math.trunc(listOrCount))) }, (_, i) => i)
        : Array.isArray(listOrCount)
          ? listOrCount
          : [];
    for (let i = 0; i < list.length; i++) {
      if (--vm.stepBudget <= 0) break;
      const wrap = makeNode('box', { ...emptyModifier(), fillMaxWidth: true });
      wrap.spanFull = spanFull;
      vm.containerStack.push(wrap);
      if (method === 'itemsIndexed') vm.invokeClosure(lambda, [i, list[i]]);
      else vm.invokeClosure(lambda, [list[i]]);
      vm.containerStack.pop();
      container.children.push(wrap);
    }
    return null;
  }
  return null;
}

// -------------------------------------------------------------------------
