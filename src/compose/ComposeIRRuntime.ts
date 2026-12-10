/**
 * Universal Android Jetpack Compose & Kotlin Expression VM (`ComposeIRRuntime.ts`)
 * --------------------------------------------------------------------------------
 * 100% App-Agnostic, Modular & 120 FPS Accelerated:
 *   - `wasmBinaryEmitter.ts`    — W3C WebAssembly SIMD128 + SIMD64x2 kernel emitter
 *   - `kotlinWasmCompiler.ts`   — Pure Kotlin AST -> .wasm compiler & runtime
 *   - `composeThemeBuilder.ts`  — Live M3 Expressive ColorScheme, Typography & Shapes
 *   - `composeVMHost.ts`        — Shared strongly-typed VM/layout host contract
 *   - `composeDrawScope.ts`     — Canvas DrawScope & PathMeasure graphics engine
 *   - `composeModifiers.ts`     — Modifier.* chain evaluator
 *   - `composeWidgets.ts`       — Material 3 & Foundation widget builders
 *   - `kotlinMethodDispatch.ts` — Kotlin stdlib, Android OS & Proxy method dispatch
 *   - `composeLayoutEngine.ts`  — 2-Pass Measure/Paint + LRU text + SIMD128 culling
 *   - `ComposeIRRuntime.ts`     — Core AST VM + 120 FPS Recomposition-Skip Cache
 */

import type { SandboxCallbacks } from '../app/SandboxOverlay';
import { M3Palette, RGBA } from '../engine/m3Color';
import type {
  CompiledVectorDrawable,
  KActivityDef,
  KCallArg,
  KDataClassDef,
  KEnumDef,
  KExpr,
  KFunDef,
  KLambdaExpr,
  KParamDef,
  KStmt,
  UniversalComposeAppIR,
} from './composeIR';
import { ComposeRenderContext } from './ComposeSurface';
import { KotlinWasmRuntime } from './kotlinWasmCompiler';
import {
  measureAndPaintTree,
  measureComposeTree,
  paintMeasuredTree,
} from './composeLayoutEngine';
import { buildM3Theme } from './composeThemeBuilder';
import {
  DRAW_SCOPE_METHODS,
  invokeDrawScopeMethod as invokeDrawScopeMethodImpl,
  MATRIX_METHODS,
  PATH_METHODS,
} from './composeDrawScope';
import { applyModifierMethod as applyModifierMethodImpl } from './composeModifiers';
import { invokeMethod as invokeMethodImpl } from './kotlinMethodDispatch';
import { resolveMapMember } from './kotlinCollections';
import {
  AsyncNetworkPendingSignal,
  getOrFetchUniversalHttp,
} from './kotlinStdlibNetwork';
import {
  invokeLazyScopeMethod as invokeLazyScopeMethodImpl,
  tryInvokeComposeStdlib as tryInvokeComposeStdlibImpl,
} from './composeWidgets';
import type {
  AppRuntimeMemory,
  CachedHitEntry,
  ComposeVMHost,
} from './composeVMHost';
import {
  boolVal,
  BreakSignal,
  colorVal,
  ContinueSignal,
  emptyModifier,
  extractPrefDefault,
  extractPrefKey,
  isTagged,
  kMapGet,
  kMapSet,
  makeNode,
  numVal,
  promotePaddingToMargin,
  ReturnSignal,
  Scope,
  strVal,
  type ComposeVMResult,
  type KAlignmentVal,
  type KAnimatableVal,
  type KArrangementVal,
  type KClosureVal,
  type KColorVal,
  type KEnumVal,
  type KMapVal,
  type KModifierVal,
  type KNativeFn,
  type KObjVal,
  type KOffsetVal,
  type KPaddingVal,
  type KPairVal,
  type KPathMeasureVal,
  type KProxyVal,
  type KShapeVal,
  type KSizeVal,
  type KStateSlot,
  type KTextStyleVal,
  type KUnitVal,
  type KVectorIconVal,
  type LiveSlotEntry,
  type VNode,
} from './runtimeTypes';

export type { ComposeVMResult, LiveSlotEntry } from './runtimeTypes';

// ---------------------------------------------------------------------------
// 1. Persistent Remember Slot Table, WASM Cache & 120 FPS Recomposition-Skip Cache
// ---------------------------------------------------------------------------

interface CachedComposeFrame {
  readonly stateEpoch: number;
  readonly screenId: string;
  readonly paletteKey: string;
  readonly widthDp: number;
  readonly heightDp: number;
  readonly root: VNode;
  readonly rootComposable: string;
  readonly activeScreenId: string;
  readonly vm: UniversalComposeVM;
  readonly maxScrollY: number;
  readonly readFiniteAnimInComposition: boolean;
  readonly hadActiveFiniteAnimInComp: boolean;
  lastScrollY: number;
  hits: CachedHitEntry[];
}

const appMemories = new Map<string, AppRuntimeMemory>();
const appSettingsStores = new Map<string, Map<string, unknown>>();
const appWasmCache = new Map<string, { fingerprint: string; runtime: KotlinWasmRuntime }>();
let storagePersistListener: ((appId: string, entries: Record<string, unknown>) => void) | null = null;
let lastRenderedSurfaceKey = '';
let lastRenderedCtx: unknown = null;

const PREFS_STORAGE_PREFIX = 'yasvara_vm_prefs_v1:';

export function setComposeVMStorageListener(
  fn: ((appId: string, entries: Record<string, unknown>) => void) | null,
): void {
  storagePersistListener = fn;
}

export function hydrateComposeVMStorage(allApps: Record<string, Record<string, unknown>>): void {
  for (const [appId, entries] of Object.entries(allApps)) {
    const store = getAppSettingsStore(appId);
    for (const [k, v] of Object.entries(entries)) {
      store.set(k, v);
    }
  }
}

function getAppSettingsStore(appId: string): Map<string, unknown> {
  let store = appSettingsStores.get(appId);
  if (!store) {
    store = new Map();
    if (typeof globalThis.localStorage !== 'undefined') {
      try {
        const raw = globalThis.localStorage.getItem(`${PREFS_STORAGE_PREFIX}${appId}`);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            for (const [k, v] of Object.entries(parsed)) {
              store.set(k, v);
            }
          }
        }
      } catch {
        // Ignore storage read errors in restricted sandboxes
      }
    }
    appSettingsStores.set(appId, store);
  }
  return store;
}

function persistAppSettingsStore(appId: string, store: Map<string, unknown>): void {
  const plain: Record<string, unknown> = {};
  for (const [k, v] of store.entries()) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) {
      plain[k] = v;
    } else if (Array.isArray(v)) {
      plain[k] = v.filter((x) => typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean');
    }
  }
  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      globalThis.localStorage.setItem(`${PREFS_STORAGE_PREFIX}${appId}`, JSON.stringify(plain));
    } catch {
      // Ignore quota / sandbox errors
    }
  }
  storagePersistListener?.(appId, plain);
}

export function getAppWasmRuntime(appIR: UniversalComposeAppIR): KotlinWasmRuntime {
  const fp = `${appIR.appId}@${appIR.commit}:${appIR.totalAstNodes}:${Object.keys(appIR.functions).length}`;
  const cached = appWasmCache.get(appIR.appId);
  if (cached && cached.fingerprint === fp) return cached.runtime;
  const runtime = new KotlinWasmRuntime(appIR);
  appWasmCache.set(appIR.appId, { fingerprint: fp, runtime });
  return runtime;
}

function getAppMemory(memoryKey: string): AppRuntimeMemory {
  let m = appMemories.get(memoryKey);
  if (!m) {
    const appId = memoryKey.split(':')[0] || memoryKey;
    m = {
      slots: new Map(),
      effectsRan: new Set(),
      effectKeys: new Map(),
      settings: getAppSettingsStore(appId),
      hostInstances: new Map(),
      timeSec: 0,
      stateEpoch: 1,
    };
    appMemories.set(memoryKey, m);
  }
  return m;
}

export function resetComposeVMMemory(appId?: string): void {
  lastRenderedSurfaceKey = '';
  lastRenderedCtx = null;
  if (!appId) {
    appMemories.clear();
    appSettingsStores.clear();
    return;
  }
  appSettingsStores.delete(appId);
  for (const k of Array.from(appMemories.keys())) {
    if (k.startsWith(`${appId}:`)) appMemories.delete(k);
  }
}

// ---------------------------------------------------------------------------
// 2. Universal Kotlin + Jetpack Compose VM Engine
// ---------------------------------------------------------------------------

export class UniversalComposeVM implements ComposeVMHost {
  public readonly ir: UniversalComposeAppIR;
  public readonly palette: M3Palette;
  public readonly vectors: Readonly<Record<string, CompiledVectorDrawable>>;
  public readonly mem: AppRuntimeMemory;
  public readonly wasm: KotlinWasmRuntime;
  public readonly cb?: SandboxCallbacks;
  public readonly onNavigateActivity?: (className: string) => void;

  private readonly enumCache = new Map<string, Record<string, KEnumVal>>();
  private readonly dynamicEnumRegistry = new Map<string, Map<string, KEnumVal>>();
  private readonly propCache = new Map<string, unknown>();
  public readonly executedComposables: string[] = [];

  public containerStack: VNode[] = [];
  public contentColorStack: RGBA[] = [];
  private readonly sourceFileStack: string[] = [];
  public get currentSourceFile(): string | undefined {
    return this.sourceFileStack[this.sourceFileStack.length - 1];
  }
  private slotPath: string[] = [];
  private slotCounterStack: number[] = [0];
  private callDepth = 0;
  public stepBudget = 36000;
  private hitCounter = 0;
  private inDrawPhase = false;
  public readFiniteAnimInComposition = false;
  public activeRouteKey?: string;

  public noteFiniteAnimReadInComposition(): void {
    if (!this.inDrawPhase) {
      this.readFiniteAnimInComposition = true;
    }
  }

  public readonly colorScheme: Record<string, KColorVal>;
  private readonly typography: Record<string, KTextStyleVal>;
  public readonly m3Shapes: Record<string, KShapeVal>;

  constructor(opts: {
    ir: UniversalComposeAppIR;
    palette: M3Palette;
    vectors: Readonly<Record<string, CompiledVectorDrawable>>;
    memoryKey: string;
    wasm: KotlinWasmRuntime;
    cb?: SandboxCallbacks;
    onNavigateActivity?: (className: string) => void;
  }) {
    this.ir = opts.ir;
    this.palette = opts.palette;
    this.vectors = opts.vectors;
    this.mem = getAppMemory(opts.memoryKey);
    this.wasm = opts.wasm;
    this.cb = opts.cb;
    this.onNavigateActivity = opts.onNavigateActivity;

    const theme = buildM3Theme(opts.palette);
    this.colorScheme = theme.colorScheme;
    this.typography = theme.typography;
    this.m3Shapes = theme.m3Shapes;
  }

  public nextHitId(): string {
    return String(this.hitCounter++);
  }

  public markStateMutated(): void {
    this.mem.stateEpoch++;
    if (this.mem.settings.size > 0) {
      persistAppSettingsStore(this.ir.appId, this.mem.settings);
    }
  }

  public nextSlotKey(tag: string): string {
    const idx = this.slotCounterStack[this.slotCounterStack.length - 1]++;
    return `${this.slotPath.join('/')}/${tag}#${idx}`;
  }

  public pushSlotFrame(label: string): void {
    const callIdx = this.slotCounterStack[this.slotCounterStack.length - 1]++;
    this.slotPath.push(`${label}@${callIdx}`);
    this.slotCounterStack.push(0);
  }

  public popSlotFrame(): void {
    this.slotPath.pop();
    this.slotCounterStack.pop();
  }

  public currentParent(): VNode {
    return this.containerStack[this.containerStack.length - 1];
  }

  public emitNode(node: VNode): void {
    const parent = this.currentParent();
    if (parent) parent.children.push(node);
  }

  // -------------------------------------------------------------------------
  // Entry Execution
  // -------------------------------------------------------------------------

  public executeScreen(screenId?: string): { root: VNode; rootComposable: string; activeScreenId: string } {
    const root = makeNode('box', { ...emptyModifier(), fillMaxWidth: true, fillMaxHeight: true });
    this.containerStack = [root];

    const screen =
      this.ir.screens.find((s) => s.id === screenId || s.activityClass === screenId || s.rootComposable === screenId) ??
      this.ir.screens.find((s) => s.id === this.ir.entryScreenId) ??
      this.ir.screens[0];

    const globalScope = this.createGlobalScope();
    if (!screen) {
      return { root, rootComposable: 'Empty', activeScreenId: 'empty' };
    }

    if (screen.activityClass && this.ir.activities[screen.activityClass]) {
      const act: KActivityDef = this.ir.activities[screen.activityClass];
      this.executedComposables.push(act.className);
      this.pushSlotFrame(act.className);
      const actScope = new Scope(globalScope, this.createContextObject());
      // Hydrate Activity class member properties (e.g. `private var startRoute by mutableStateOf(...)`)
      const clsObj = this.ir.objects[act.className];
      if (clsObj) {
        for (const [propName, propDef] of Object.entries(clsObj.props)) {
          if (propDef.init) {
            const val = this.evalExpr(propDef.init, actScope);
            if (isTagged(val, 'state')) {
              actScope.define(propName, val, true);
            } else {
              actScope.define(propName, val, false);
            }
          }
        }
      }
      this.execStmts(act.setContent, actScope);
      this.popSlotFrame();
      return { root, rootComposable: act.className, activeScreenId: screen.id };
    }

    const fn = this.ir.composables[screen.rootComposable];
    if (fn) {
      this.invokeUserFun(fn, [], {}, undefined, globalScope);
      return { root, rootComposable: fn.name, activeScreenId: screen.id };
    }

    return { root, rootComposable: screen.rootComposable, activeScreenId: screen.id };
  }

  private cachedGlobalScope?: Scope;

  private createGlobalScope(): Scope {
    if (this.cachedGlobalScope) return this.cachedGlobalScope;
    const s = new Scope(null);
    s.define('Modifier', emptyModifier());
    s.define('Unit', null);
    this.cachedGlobalScope = s;
    return s;
  }

  private createContextObject(): KProxyVal {
    return {
      __k: 'proxy',
      kind: 'Context',
      data: {
        applicationContext: { __k: 'proxy', kind: 'ApplicationContext', data: {} },
        contentResolver: { __k: 'proxy', kind: 'ContentResolver', data: {} },
        packageManager: { __k: 'proxy', kind: 'PackageManager', data: {} },
        packageName: this.ir.appId,
      },
    };
  }

  // -------------------------------------------------------------------------
  // Enum & Object Lazy Materialization
  // -------------------------------------------------------------------------

  private getEnumMap(enumName: string): Record<string, KEnumVal> | null {
    const cached = this.enumCache.get(enumName);
    if (cached) return cached;
    const def: KEnumDef | undefined = this.ir.enums[enumName];
    if (!def) return null;

    const map: Record<string, KEnumVal> = {};
    this.enumCache.set(enumName, map);
    const scope = this.createGlobalScope();

    for (const entry of def.entries) {
      const fields: Record<string, unknown> = {
        name: entry.name,
        ordinal: entry.ordinal,
      };
      const posArgs: unknown[] = [];
      const namedArgs: Record<string, unknown> = {};
      for (const a of entry.args) {
        const val = this.evalExpr(a.value, scope);
        if (a.name) namedArgs[a.name] = val;
        else posArgs.push(val);
      }
      for (let i = 0; i < def.params.length; i++) {
        const param = def.params[i];
        if (param.name in namedArgs) fields[param.name] = namedArgs[param.name];
        else if (i < posArgs.length) fields[param.name] = posArgs[i];
        else if (param.defaultExpr) fields[param.name] = this.evalExpr(param.defaultExpr, scope);
        else fields[param.name] = null;
      }
      map[entry.name] = {
        __k: 'enum',
        enumName,
        name: entry.name,
        ordinal: entry.ordinal,
        fields,
      };
    }
    return map;
  }

  private evalObjectProp(objName: string, propName: string, _scope: Scope): { found: boolean; value: unknown } {
    const def = this.ir.objects[objName];
    if (!def) return { found: false, value: undefined };
    const prop = def.props[propName];
    if (!prop) return { found: false, value: undefined };

    const objReceiver: KProxyVal = { __k: 'proxy', kind: 'ObjectClass', data: { name: objName } };
    const objScope = new Scope(this.createGlobalScope(), objReceiver);
    if (prop.getter) {
      const val = this.execFunBody(prop.getter, objScope);
      return { found: true, value: val };
    }
    if (prop.init) {
      const cacheKey = `${objName}.${propName}`;
      if (this.propCache.has(cacheKey)) return { found: true, value: this.propCache.get(cacheKey) };
      const val = this.evalExpr(prop.init, objScope);
      this.propCache.set(cacheKey, val);
      return { found: true, value: val };
    }
    return { found: true, value: null };
  }

  private isIntExpr(expr: KExpr, evaluatedVal: unknown, scope: Scope): boolean {
    if (typeof evaluatedVal !== 'number' || !Number.isInteger(evaluatedVal)) return false;
    switch (expr.k) {
      case 'lit':
        return typeof expr.v === 'number' && !expr.float;
      case 'ident':
        return scope.isIntVar(expr.name);
      case 'index':
        return true;
      case 'member':
        return (
          expr.prop === 'size' ||
          expr.prop === 'length' ||
          expr.prop === 'ordinal' ||
          expr.prop === 'lastIndex' ||
          expr.prop === 'toInt' ||
          expr.prop === 'toLong'
        );
      case 'call':
        return (
          expr.callee.k === 'member' &&
          (expr.callee.prop === 'toInt' || expr.callee.prop === 'toLong' || expr.callee.prop === 'roundToInt')
        );
      case 'unary':
        return this.isIntExpr(expr.arg, evaluatedVal, scope);
      case 'bin':
        return (
          (expr.op === '+' || expr.op === '-' || expr.op === '*' || expr.op === '/' || expr.op === '%') &&
          this.isIntExpr(expr.l, 0, scope) &&
          this.isIntExpr(expr.r, 0, scope)
        );
      default:
        return false;
    }
  }

  // -------------------------------------------------------------------------
  // Statement & Expression Evaluator
  // -------------------------------------------------------------------------

  public execStmts(stmts: readonly KStmt[], scope: Scope): unknown {
    let last: unknown = undefined;
    for (const s of stmts) {
      if (--this.stepBudget <= 0) break;
      last = this.execStmt(s, scope);
    }
    return last;
  }

  private execFunBody(stmts: readonly KStmt[], scope: Scope): unknown {
    try {
      return this.execStmts(stmts, scope);
    } catch (e) {
      if (e instanceof ReturnSignal) return e.value;
      throw e;
    }
  }

  private execStmt(stmt: KStmt, scope: Scope): unknown {
    switch (stmt.k) {
      case 'decl': {
        const val = this.evalExpr(stmt.init, scope);
        if (stmt.names.length === 1) {
          const name = stmt.names[0];
          if (stmt.byDelegate) {
            // Wrap raw values in a state slot if delegate didn't return one
            const stateSlot: KStateSlot = isTagged(val, 'state')
              ? (val as KStateSlot)
              : { __k: 'state', key: this.nextSlotKey(`del:${name}`), value: val };
            scope.define(name, stateSlot, true);
          } else {
            scope.define(name, val, false, this.isIntExpr(stmt.init, val, scope));
          }
        } else if (stmt.names.length > 1) {
          if (isTagged(val, 'pair')) {
            const pr = val as KPairVal;
            scope.define(stmt.names[0], pr.first);
            if (stmt.names[1]) scope.define(stmt.names[1], pr.second);
          } else if (Array.isArray(val)) {
            for (let i = 0; i < stmt.names.length; i++) {
              scope.define(stmt.names[i], val[i]);
            }
          } else if (isTagged(val, 'obj')) {
            const vals = Object.values((val as KObjVal).fields);
            for (let i = 0; i < stmt.names.length; i++) {
              scope.define(stmt.names[i], vals[i]);
            }
          }
        }
        return val;
      }

      case 'assign': {
        const rhs = this.evalExpr(stmt.value, scope);
        if (stmt.target.k === 'ident') {
          const cur = scope.get(stmt.target.name).value;
          const next =
            stmt.op === '+='
              ? typeof cur === 'string' || typeof rhs === 'string'
                ? strVal(cur) + strVal(rhs)
                : numVal(cur) + numVal(rhs)
              : stmt.op === '-='
                ? numVal(cur) - numVal(rhs)
                : rhs;
          if (!scope.set(stmt.target.name, next)) {
            const thisVal = scope.getThis();
            if (isTagged(thisVal, 'proxy')) {
              (thisVal as KProxyVal).data[stmt.target.name] = next;
            } else if (isTagged(thisVal, 'obj')) {
              (thisVal as KObjVal).fields[stmt.target.name] = next;
            }
          }
          return next;
        }
        if (stmt.target.k === 'member') {
          const obj = this.evalExpr(stmt.target.obj, scope);
          if (isTagged(obj, 'state') && stmt.target.prop === 'value') {
            (obj as KStateSlot).value = rhs;
          } else if (isTagged(obj, 'obj')) {
            (obj as KObjVal).fields[stmt.target.prop] = rhs;
          } else if (isTagged(obj, 'proxy')) {
            (obj as KProxyVal).data[stmt.target.prop] = rhs;
          }
        }
        if (stmt.target.k === 'index') {
          const obj = this.evalExpr(stmt.target.obj, scope);
          const idx = this.evalExpr(stmt.target.idx, scope);
          if (Array.isArray(obj)) {
            obj[Math.trunc(numVal(idx))] = rhs;
          } else if (isTagged(obj, 'map')) {
            kMapSet(obj as KMapVal, idx, rhs);
          } else if (isTagged(obj, 'proxy')) {
            const k = extractPrefKey(idx);
            this.mem.settings.set(k, rhs);
            this.markStateMutated();
          } else if (obj && typeof obj === 'object') {
            (obj as Record<string, unknown>)[strVal(idx)] = rhs;
          }
        }
        return rhs;
      }

      case 'expr':
        return this.evalExpr(stmt.expr, scope);

      case 'if': {
        const cond = boolVal(this.evalExpr(stmt.cond, scope));
        if (cond) return this.execStmts(stmt.thenB, new Scope(scope));
        if (stmt.elseB) return this.execStmts(stmt.elseB, new Scope(scope));
        return undefined;
      }

      case 'when':
        return this.evalWhen(stmt.subj, stmt.branches, scope);

      case 'for': {
        const iter = this.evalExpr(stmt.iter, scope);
        const list = Array.isArray(iter) ? iter : [];
        const vars = stmt.itemVar.split(',').map((s) => s.trim());
        const isIntIter =
          (stmt.iter.k === 'bin' &&
            (stmt.iter.op === '..' || stmt.iter.op === 'until' || stmt.iter.op === '..<')) ||
          (stmt.iter.k === 'member' && stmt.iter.prop === 'indices');
        for (let i = 0; i < list.length; i++) {
          if (--this.stepBudget <= 0) break;
          const loopScope = new Scope(scope);
          const item = list[i];
          if (vars.length === 2 && isTagged(item, 'pair')) {
            loopScope.define(vars[0], (item as KPairVal).first);
            loopScope.define(vars[1], (item as KPairVal).second);
          } else if (vars.length === 2 && isTagged(item, 'obj')) {
            const f = (item as KObjVal).fields;
            loopScope.define(vars[0], f.index ?? i, false, true);
            loopScope.define(vars[1], f.value ?? item);
          } else {
            loopScope.define(
              vars[0],
              item,
              false,
              isIntIter && typeof item === 'number' && Number.isInteger(item),
            );
          }
          try {
            this.execStmts(stmt.body, loopScope);
          } catch (e) {
            if (e instanceof ContinueSignal) continue;
            if (e instanceof BreakSignal) break;
            throw e;
          }
        }
        return undefined;
      }

      case 'return': {
        const val = stmt.value ? this.evalExpr(stmt.value, scope) : undefined;
        throw new ReturnSignal(val);
      }

      case 'continue':
        throw new ContinueSignal();

      case 'break':
        throw new BreakSignal();
    }
  }

  private evalWhen(
    subjExpr: KExpr | undefined,
    branches: readonly { readonly conds: readonly KExpr[] | null; readonly body: readonly KStmt[] }[],
    scope: Scope,
  ): unknown {
    const hasSubj = subjExpr !== undefined;
    const subj = hasSubj ? this.evalExpr(subjExpr, scope) : undefined;
    const branchScope = new Scope(scope);
    if (hasSubj) branchScope.define('__when_subj__', subj);

    for (const br of branches) {
      if (br.conds === null) {
        return this.execStmts(br.body, new Scope(scope));
      }
      for (const condExpr of br.conds) {
        if (hasSubj) {
          // Handle `is Type` / `in range` encoded with `__when_subj__`
          if (condExpr.k === 'bin' && condExpr.l.k === 'ident' && condExpr.l.name === '__when_subj__') {
            if (boolVal(this.evalExpr(condExpr, branchScope))) {
              return this.execStmts(br.body, new Scope(scope));
            }
            continue;
          }
          const cv = this.evalExpr(condExpr, branchScope);
          if (this.kotlinEquals(subj, cv)) {
            return this.execStmts(br.body, new Scope(scope));
          }
        } else {
          if (boolVal(this.evalExpr(condExpr, scope))) {
            return this.execStmts(br.body, new Scope(scope));
          }
        }
      }
    }
    return undefined;
  }

  public kotlinEquals(a: unknown, b: unknown): boolean {
    if (isTagged(a, 'state')) a = (a as KStateSlot).value;
    if (isTagged(b, 'state')) b = (b as KStateSlot).value;
    if (a === b) return true;
    if (isTagged(a, 'enum') && isTagged(b, 'enum')) {
      const ea = a as KEnumVal;
      const eb = b as KEnumVal;
      return ea.enumName === eb.enumName && ea.name === eb.name;
    }
    if (isTagged(a, 'dp') && isTagged(b, 'dp')) return (a as KUnitVal).v === (b as KUnitVal).v;
    if (isTagged(a, 'sp') && isTagged(b, 'sp')) return (a as KUnitVal).v === (b as KUnitVal).v;
    if (isTagged(a, 'obj') && isTagged(b, 'obj')) {
      const oa = a as KObjVal;
      const ob = b as KObjVal;
      return oa.typeName === ob.typeName && JSON.stringify(oa.fields) === JSON.stringify(ob.fields);
    }
    return false;
  }

  public evalExpr(expr: KExpr, scope: Scope): unknown {
    if (--this.stepBudget <= 0) return null;

    switch (expr.k) {
      case 'lit':
        return expr.v;

      case 'unit':
        return { __k: expr.u, v: expr.v } satisfies KUnitVal;

      case 'template':
        return expr.parts.map((p) => strVal(this.evalExpr(p, scope))).join('');

      case 'ident':
        return this.resolveIdentifier(expr.name, scope);

      case 'unary': {
        const v = this.evalExpr(expr.arg, scope);
        if (expr.op === '!') return !boolVal(v);
        if (expr.op === '-') {
          if (isTagged(v, 'dp') || isTagged(v, 'sp')) return { __k: (v as KUnitVal).__k, v: -(v as KUnitVal).v };
          return -numVal(v);
        }
        return numVal(v);
      }

      case 'bin': {
        if (expr.op === '&&') return boolVal(this.evalExpr(expr.l, scope)) && boolVal(this.evalExpr(expr.r, scope));
        if (expr.op === '||') return boolVal(this.evalExpr(expr.l, scope)) || boolVal(this.evalExpr(expr.r, scope));
        if (expr.op === '?:') {
          const lv = this.evalExpr(expr.l, scope);
          return lv !== null && lv !== undefined ? lv : this.evalExpr(expr.r, scope);
        }
        const lv = this.evalExpr(expr.l, scope);
        const rv = this.evalExpr(expr.r, scope);
        switch (expr.op) {
          case '==':
          case '===':
            return this.kotlinEquals(lv, rv);
          case '!=':
          case '!==':
            return !this.kotlinEquals(lv, rv);
          case '<':
            return numVal(lv) < numVal(rv);
          case '<=':
            return numVal(lv) <= numVal(rv);
          case '>':
            return numVal(lv) > numVal(rv);
          case '>=':
            return numVal(lv) >= numVal(rv);
          case '+':
            if (typeof lv === 'string' || typeof rv === 'string') return strVal(lv) + strVal(rv);
            if (Array.isArray(lv) && Array.isArray(rv)) return [...lv, ...rv];
            if (isTagged(lv, 'offset') && isTagged(rv, 'offset')) {
              return { __k: 'offset', x: (lv as KOffsetVal).x + (rv as KOffsetVal).x, y: (lv as KOffsetVal).y + (rv as KOffsetVal).y } satisfies KOffsetVal;
            }
            if (isTagged(lv, 'dp') || isTagged(rv, 'dp')) return { __k: 'dp', v: numVal(lv) + numVal(rv) };
            return numVal(lv) + numVal(rv);
          case '-':
            if (isTagged(lv, 'offset') && isTagged(rv, 'offset')) {
              return { __k: 'offset', x: (lv as KOffsetVal).x - (rv as KOffsetVal).x, y: (lv as KOffsetVal).y - (rv as KOffsetVal).y } satisfies KOffsetVal;
            }
            if (isTagged(lv, 'dp') || isTagged(rv, 'dp')) return { __k: 'dp', v: numVal(lv) - numVal(rv) };
            return numVal(lv) - numVal(rv);
          case '*':
            if (isTagged(lv, 'offset')) {
              const f = numVal(rv, 1);
              return { __k: 'offset', x: (lv as KOffsetVal).x * f, y: (lv as KOffsetVal).y * f } satisfies KOffsetVal;
            }
            if (isTagged(lv, 'dp')) return { __k: 'dp', v: numVal(lv) * numVal(rv) };
            return numVal(lv) * numVal(rv);
          case '/': {
            const d = numVal(rv, 1);
            if (isTagged(lv, 'offset')) {
              return d === 0
                ? { __k: 'offset', x: 0, y: 0 }
                : { __k: 'offset', x: (lv as KOffsetVal).x / d, y: (lv as KOffsetVal).y / d };
            }
            if (
              d !== 0 &&
              !isTagged(lv, 'dp') &&
              !isTagged(rv, 'dp') &&
              this.isIntExpr(expr.l, lv, scope) &&
              this.isIntExpr(expr.r, rv, scope)
            ) {
              return Math.trunc(numVal(lv) / d);
            }
            const res = d === 0 ? 0 : numVal(lv) / d;
            return isTagged(lv, 'dp') ? { __k: 'dp', v: res } : res;
          }
          case '%': {
            const d = numVal(rv, 1);
            return d === 0 ? 0 : numVal(lv) % d;
          }
          case 'to':
            return { __k: 'pair', first: lv, second: rv } satisfies KPairVal;
          case 'provides':
          case 'providesDefault':
          case 'providesComputed':
            return { __k: 'pair', first: lv, second: rv } satisfies KPairVal;
          case '..': {
            const a = Math.round(numVal(lv));
            const b = Math.round(numVal(rv));
            const arr: number[] = [];
            for (let i = a; i <= b && arr.length < 200; i++) arr.push(i);
            return arr;
          }
          case '..<':
          case 'until': {
            const a = Math.round(numVal(lv));
            const b = Math.round(numVal(rv));
            const arr: number[] = [];
            for (let i = a; i < b && arr.length < 200; i++) arr.push(i);
            return arr;
          }
          case 'in':
            if (Array.isArray(rv)) return rv.some((x) => this.kotlinEquals(lv, x));
            return false;
          case '!in':
            if (Array.isArray(rv)) return !rv.some((x) => this.kotlinEquals(lv, x));
            return true;
          case 'is': {
            const targetType = strVal(rv);
            if (isTagged(lv, 'obj')) {
              const t = (lv as KObjVal).typeName;
              return t === targetType || t.endsWith(`.${targetType}`);
            }
            if (typeof lv === 'string') return lv === targetType || lv.endsWith(`.${targetType}`);
            return false;
          }
          case '!is': {
            const targetType = strVal(rv);
            if (isTagged(lv, 'obj')) {
              const t = (lv as KObjVal).typeName;
              return !(t === targetType || t.endsWith(`.${targetType}`));
            }
            return true;
          }
          case 'shl':
            return numVal(lv) << numVal(rv);
          case 'shr':
            return numVal(lv) >> numVal(rv);
          case 'and':
            return numVal(lv) & numVal(rv);
          case 'or':
            return numVal(lv) | numVal(rv);
          default:
            return lv;
        }
      }

      case 'index': {
        const obj = this.evalExpr(expr.obj, scope);
        const idx = this.evalExpr(expr.idx, scope);
        if (Array.isArray(obj)) return obj[Math.trunc(numVal(idx))];
        if (typeof obj === 'string') return obj[Math.trunc(numVal(idx))] ?? '';
        if (isTagged(obj, 'map')) return kMapGet(obj as KMapVal, idx);
        if (isTagged(obj, 'proxy')) {
          const k = extractPrefKey(idx);
          if (this.mem.settings.has(k)) return this.mem.settings.get(k);
          if (k in (obj as KProxyVal).data) return (obj as KProxyVal).data[k];
          return extractPrefDefault(idx);
        }
        if (obj && typeof obj === 'object') return (obj as Record<string, unknown>)[strVal(idx)];
        return null;
      }

      case 'member': {
        const obj = this.evalExpr(expr.obj, scope);
        if (expr.safe && (obj === null || obj === undefined)) return null;
        return this.resolveMember(obj, expr.prop, scope);
      }

      case 'call':
        return this.evalCall(expr.callee, expr.args, expr.lambda, scope);

      case 'if': {
        const cond = boolVal(this.evalExpr(expr.cond, scope));
        if (cond) return this.execStmts(expr.thenB, new Scope(scope));
        if (expr.elseB) return this.execStmts(expr.elseB, new Scope(scope));
        return null;
      }

      case 'when':
        return this.evalWhen(expr.subj, expr.branches, scope);

      case 'try': {
        let res: unknown = null;
        try {
          res = this.execStmts(expr.tryB, new Scope(scope));
        } catch (err) {
          if (
            err instanceof ReturnSignal ||
            err instanceof ContinueSignal ||
            err instanceof BreakSignal ||
            err instanceof AsyncNetworkPendingSignal
          ) {
            throw err;
          }
          if (expr.catchB) {
            const catchScope = new Scope(scope);
            if (expr.catchVar) {
              const msg = err instanceof Error ? err.message : String(err);
              catchScope.define(expr.catchVar, {
                __k: 'obj',
                typeName: 'Exception',
                fields: { message: msg },
              } satisfies KObjVal);
            }
            res = this.execStmts(expr.catchB, catchScope);
          }
        } finally {
          if (expr.finallyB) {
            this.execStmts(expr.finallyB, new Scope(scope));
          }
        }
        return res;
      }

      case 'return': {
        const val = expr.value ? this.evalExpr(expr.value, scope) : undefined;
        throw new ReturnSignal(val);
      }

      case 'continue':
        throw new ContinueSignal();

      case 'break':
        throw new BreakSignal();

      case 'lambda':
        return { __k: 'closure', params: expr.params, body: expr.body, env: scope } satisfies KClosureVal;
    }
  }

  private resolveIdentifier(name: string, scope: Scope): unknown {
    // 1. Lexical scope
    const found = scope.get(name);
    if (found.found) return found.value;

    // 2. `this` or member of `this` (inside extension property/function or DrawScope!)
    const thisVal = scope.getThis();
    if (name === 'this') return thisVal;
    if (thisVal !== undefined) {
      if (isTagged(thisVal, 'enum')) {
        const e = thisVal as KEnumVal;
        if (name in e.fields) return e.fields[name];
      } else if (isTagged(thisVal, 'obj')) {
        const o = thisVal as KObjVal;
        if (name in o.fields) return o.fields[name];
      } else if (isTagged(thisVal, 'proxy')) {
        const pr = thisVal as KProxyVal;
        if (pr.kind === 'ObjectClass') {
          const ev = this.evalObjectProp(strVal(pr.data.name), name, scope);
          if (ev.found) return ev.value;
        }
        if (name in pr.data) return pr.data[name];
      }
    }

    // 3. Compiled top-level property (file-scoped first to prevent cross-file private collisions!)
    const curFile = this.currentSourceFile;
    const scopedProp = curFile ? this.ir.scopedProperties?.[curFile]?.[name] : undefined;
    const topProp = scopedProp ?? this.ir.properties[name];
    if (topProp) {
      const cacheKey = scopedProp && curFile ? `${curFile}::${name}` : name;
      if (topProp.getter) return this.execFunBody(topProp.getter, new Scope(this.createGlobalScope()));
      if (topProp.init) {
        if (this.propCache.has(cacheKey)) return this.propCache.get(cacheKey);
        const v = this.evalExpr(topProp.init, this.createGlobalScope());
        this.propCache.set(cacheKey, v);
        return v;
      }
    }

    // 4. Compiled enum class / object / data class / activity namespace
    if (this.ir.enums[name]) return { __k: 'proxy', kind: 'EnumClass', data: { name } } satisfies KProxyVal;
    if (this.ir.objects[name]) return { __k: 'proxy', kind: 'ObjectClass', data: { name } } satisfies KProxyVal;
    if (this.ir.activities[name]) return { __k: 'proxy', kind: 'ClassRef', data: { name } } satisfies KProxyVal;

    // 5. Official Android & Jetpack Compose Stdlib Symbols
    switch (name) {
      case 'Modifier':
        return emptyModifier();
      case 'MaterialTheme':
        return { __k: 'proxy', kind: 'MaterialTheme', data: {} } satisfies KProxyVal;
      case 'Color':
        return { __k: 'proxy', kind: 'ColorCompanion', data: {} } satisfies KProxyVal;
      case 'Brush':
        return { __k: 'proxy', kind: 'BrushCompanion', data: {} } satisfies KProxyVal;
      case 'CircleShape':
        return { __k: 'shape', radii: [999, 999, 999, 999], circle: true } satisfies KShapeVal;
      case 'Arrangement':
        return { __k: 'proxy', kind: 'Arrangement', data: {} } satisfies KProxyVal;
      case 'Alignment':
        return { __k: 'proxy', kind: 'Alignment', data: {} } satisfies KProxyVal;
      case 'FontWeight':
        return { __k: 'proxy', kind: 'FontWeight', data: {} } satisfies KProxyVal;
      case 'TextOverflow':
        return { __k: 'proxy', kind: 'TextOverflow', data: {} } satisfies KProxyVal;
      case 'TextAlign':
        return { __k: 'proxy', kind: 'TextAlign', data: {} } satisfies KProxyVal;
      case 'ContentScale':
        return { __k: 'proxy', kind: 'ContentScale', data: {} } satisfies KProxyVal;
      case 'StrokeCap':
        return { __k: 'proxy', kind: 'StrokeCap', data: {} } satisfies KProxyVal;
      case 'StrokeJoin':
        return { __k: 'proxy', kind: 'StrokeJoin', data: {} } satisfies KProxyVal;
      case 'Icons':
        return { __k: 'proxy', kind: 'Icons', data: {} } satisfies KProxyVal;
      case 'MaterialShapes':
        return { __k: 'proxy', kind: 'MaterialShapes', data: {} } satisfies KProxyVal;
      case 'GridCells':
        return { __k: 'proxy', kind: 'GridCells', data: {} } satisfies KProxyVal;
      case 'LocalContext':
        return { __k: 'proxy', kind: 'CompositionLocal', data: { current: this.createContextObject() } } satisfies KProxyVal;
      case 'LocalContentColor':
        return {
          __k: 'proxy',
          kind: 'CompositionLocal',
          data: {
            current: {
              __k: 'color',
              rgba:
                this.contentColorStack.length > 0
                  ? this.contentColorStack[this.contentColorStack.length - 1]
                  : this.colorScheme.onSurface.rgba,
            } satisfies KColorVal,
          },
        } satisfies KProxyVal;
      case 'LocalDensity':
        return { __k: 'proxy', kind: 'CompositionLocal', data: { current: { __k: 'proxy', kind: 'Density', data: { density: 1 } } } } satisfies KProxyVal;
      case 'LocalHapticFeedback':
      case 'LocalConfiguration':
        return {
          __k: 'proxy',
          kind: 'CompositionLocal',
          data: { current: { __k: 'proxy', kind: 'LocalConfig', data: { screenWidthDp: 392, screenHeightDp: 760, orientation: 1 } } },
        } satisfies KProxyVal;
      case 'R':
        return { __k: 'proxy', kind: 'R', data: {} } satisfies KProxyVal;
      case 'Build':
        return { __k: 'proxy', kind: 'Build', data: {} } satisfies KProxyVal;
      case 'System':
        return { __k: 'proxy', kind: 'System', data: {} } satisfies KProxyVal;
      case 'DateFormat':
        return { __k: 'proxy', kind: 'DateFormat', data: {} } satisfies KProxyVal;
      case 'ValueAnimator':
        return { __k: 'proxy', kind: 'ValueAnimator', data: {} } satisfies KProxyVal;
      case 'Settings':
        return { __k: 'proxy', kind: 'AndroidSettings', data: {} } satisfies KProxyVal;
      case 'AudioManager':
        return { __k: 'proxy', kind: 'AudioManagerClass', data: {} } satisfies KProxyVal;
      case 'WallpaperManager':
        return { __k: 'proxy', kind: 'WallpaperManagerClass', data: {} } satisfies KProxyVal;
      case 'Calendar':
        return { __k: 'proxy', kind: 'CalendarClass', data: {} } satisfies KProxyVal;
      case 'EntryPointAccessors':
        return { __k: 'proxy', kind: 'EntryPointAccessors', data: {} } satisfies KProxyVal;
      case 'String':
        return { __k: 'proxy', kind: 'StringClass', data: {} } satisfies KProxyVal;
      case 'Dispatchers':
        return { __k: 'proxy', kind: 'Dispatchers', data: { IO: 'IO', Default: 'Default', Main: 'Main' } } satisfies KProxyVal;
      case 'WindowInsets':
        return { __k: 'proxy', kind: 'WindowInsets', data: {} } satisfies KProxyVal;
      case 'TopAppBarDefaults':
      case 'ButtonDefaults':
      case 'SwitchDefaults':
      case 'FilterChipDefaults':
      case 'CardDefaults':
      case 'TextFieldDefaults':
      case 'OutlinedTextFieldDefaults':
      case 'SliderDefaults':
      case 'SegmentedButtonDefaults':
      case 'NavigationBarItemDefaults':
      case 'ProgressIndicatorDefaults':
        return { __k: 'proxy', kind: name, data: {} } satisfies KProxyVal;
      case 'PathParser':
        return { __k: 'proxy', kind: 'PathParser', data: {} } satisfies KProxyVal;
      case 'PI':
        return Math.PI;
      default:
        // Unknown class/package prefix (e.g. `android`, `java`, `kotlin`) -> return safe proxy namespace
        return { __k: 'proxy', kind: 'Namespace', data: { name } } satisfies KProxyVal;
    }
  }

  private resolveMember(obj: unknown, prop: string, scope: Scope): unknown {
    if (obj === null || obj === undefined) return null;
    if (isTagged(obj, 'state')) {
      if (prop === 'value') return (obj as KStateSlot).value;
      return this.resolveMember((obj as KStateSlot).value, prop, scope);
    }

    if (isTagged(obj, 'animatable')) {
      const anim = obj as KAnimatableVal;
      if (anim.wasmSlot !== undefined) {
        anim.value = this.wasm.getAnimValue(anim.wasmSlot);
      }
      if (prop === 'value') {
        this.noteFiniteAnimReadInComposition();
        return anim.value;
      }
      if (prop === 'targetValue') return anim.targetValue ?? anim.value;
      return this.resolveMember(anim.value, prop, scope);
    }
    if (isTagged(obj, 'pathMeasure')) {
      if (prop === 'length') return (obj as KPathMeasureVal).length;
      return null;
    }

    // Class ref `Foo::class.java`
    if (prop === '::class') {
      const name = isTagged(obj, 'proxy') ? strVal((obj as KProxyVal).data.name) : strVal(obj);
      return { __k: 'proxy', kind: 'KClass', data: { name } } satisfies KProxyVal;
    }
    // Bound callable method reference `obj::method` (e.g. `prefs::isChanged`)
    if (prop.startsWith('::')) {
      const boundMethod = prop.slice(2);
      return {
        __k: 'nativeFn',
        name: boundMethod,
        fn: (pArgs, nArgs, lam) => this.invokeMethod(obj, boundMethod, pArgs, nArgs, lam, scope),
      } satisfies KNativeFn;
    }
    if (prop === 'java' && isTagged(obj, 'proxy') && (obj as KProxyVal).kind === 'KClass') {
      return obj;
    }

    // Numeric / Unit members
    if (typeof obj === 'number' || isTagged(obj, 'dp') || isTagged(obj, 'sp')) {
      const v = numVal(obj);
      if (prop === 'dp') return { __k: 'dp', v } satisfies KUnitVal;
      if (prop === 'sp') return { __k: 'sp', v } satisfies KUnitVal;
      if (prop === 'value') return v;
      if (prop === 'toPx') return v;
      if (prop === 'toFloat' || prop === 'toDouble') return v;
      if (prop === 'toInt' || prop === 'toLong') return Math.trunc(v);
      return v;
    }

    // String members
    if (typeof obj === 'string') {
      if (prop === 'length') return obj.length;
      if (prop === 'indices') return Array.from({ length: obj.length }, (_, i) => i);
      return null;
    }

    // Array / List members
    if (Array.isArray(obj)) {
      if (prop === 'size' || prop === 'length') return obj.length;
      if (prop === 'indices') return Array.from({ length: obj.length }, (_, i) => i);
      if (prop === 'lastIndex') return obj.length - 1;
      return null;
    }

    // Kotlin Map (`KMapVal`) members
    if (isTagged(obj, 'map')) {
      return resolveMapMember(obj as KMapVal, prop);
    }

    // Pair
    if (isTagged(obj, 'pair')) {
      const pr = obj as KPairVal;
      if (prop === 'first') return pr.first;
      if (prop === 'second') return pr.second;
      return null;
    }

    // Offset / Size
    if (isTagged(obj, 'offset')) {
      const o = obj as KOffsetVal;
      if (prop === 'x') return o.x;
      if (prop === 'y') return o.y;
    }
    if (isTagged(obj, 'size')) {
      const sz = obj as KSizeVal;
      if (prop === 'width') return sz.width;
      if (prop === 'height') return sz.height;
      if (prop === 'minDimension') return Math.min(sz.width, sz.height);
      if (prop === 'maxDimension') return Math.max(sz.width, sz.height);
    }

    // Enum entry + extension properties!
    if (isTagged(obj, 'enum')) {
      const e = obj as KEnumVal;
      if (prop === 'name') return e.name;
      if (prop === 'ordinal') return e.ordinal;
      if (prop in e.fields) return e.fields[prop];
      // Compiled extension property on this enum (e.g. `val SystemGroup.wide get() = ...`)!
      const extProp = this.ir.extProperties[e.enumName]?.[prop];
      if (extProp) {
        const extScope = new Scope(this.createGlobalScope(), e);
        if (extProp.getter) return this.execFunBody(extProp.getter, extScope);
        if (extProp.init) return this.evalExpr(extProp.init, extScope);
      }
      return null;
    }

    // Data class / Object instance + extension properties!
    if (isTagged(obj, 'obj')) {
      const o = obj as KObjVal;
      if (prop in o.fields) return o.fields[prop];
      const extProp = this.ir.extProperties[o.typeName]?.[prop];
      if (extProp) {
        const extScope = new Scope(this.createGlobalScope(), o);
        if (extProp.getter) return this.execFunBody(extProp.getter, extScope);
        if (extProp.init) return this.evalExpr(extProp.init, extScope);
      }
      return null;
    }

    // Proxy / Companion / Stdlib Namespaces
    if (isTagged(obj, 'proxy')) {
      const pr = obj as KProxyVal;
      switch (pr.kind) {
        case 'EnumClass': {
          const enumName = strVal(pr.data.name);
          const map = this.getEnumMap(enumName);
          if (!map) return null;
          if (prop === 'entries') return Object.values(map);
          if (prop in map) return map[prop];
          return null;
        }
        case 'ObjectClass': {
          const objName = strVal(pr.data.name);
          const ev = this.evalObjectProp(objName, prop, scope);
          if (ev.found) return ev.value;
          // Check nested dataClass/object (`Route.Group`)
          const qual = `${objName}.${prop}`;
          if (this.ir.objects[qual]) return { __k: 'proxy', kind: 'ObjectClass', data: { name: qual } };
          if (this.ir.dataClasses[qual]) return { __k: 'proxy', kind: 'DataClassRef', data: { name: qual } };
          return null;
        }
        case 'MaterialTheme':
          if (prop === 'colorScheme') return { __k: 'proxy', kind: 'ColorScheme', data: this.colorScheme };
          if (prop === 'typography') return { __k: 'proxy', kind: 'Typography', data: this.typography };
          if (prop === 'shapes') return { __k: 'proxy', kind: 'Shapes', data: this.m3Shapes };
          if (prop === 'motionScheme') return { __k: 'proxy', kind: 'MotionScheme', data: {} };
          return null;
        case 'ColorScheme':
          return pr.data[prop] ?? this.colorScheme.primary;
        case 'Typography':
          return pr.data[prop] ?? this.typography.bodyMedium;
        case 'Shapes':
          return pr.data[prop] ?? this.m3Shapes.medium;
        case 'httpConnection': {
          const url = strVal(pr.data.url);
          if (prop === 'inputStream') return { __k: 'proxy', kind: 'inputStream', data: { url } } satisfies KProxyVal;
          if (prop === 'responseCode') {
            const entry = getOrFetchUniversalHttp(url, () => {
              this.markStateMutated();
              this.cb?.onWake();
            });
            if (!entry) throw new AsyncNetworkPendingSignal(url);
            return entry.status;
          }
          return null;
        }
        case 'ColorCompanion': {
          const namedColors: Record<string, RGBA> = {
            White: [1, 1, 1, 1],
            Black: [0, 0, 0, 1],
            Transparent: [0, 0, 0, 0],
            Red: [0.95, 0.25, 0.25, 1],
            Green: [0.25, 0.85, 0.42, 1],
            Blue: [0.25, 0.55, 0.98, 1],
            Gray: [0.55, 0.55, 0.58, 1],
            DarkGray: [0.25, 0.25, 0.28, 1],
            LightGray: [0.8, 0.8, 0.82, 1],
            Unspecified: [0, 0, 0, 0],
          };
          return { __k: 'color', rgba: namedColors[prop] ?? [1, 1, 1, 1] } satisfies KColorVal;
        }
        case 'Arrangement': {
          const map: Record<string, KArrangementVal['kind']> = {
            Start: 'start',
            Top: 'start',
            End: 'end',
            Bottom: 'end',
            Center: 'center',
            SpaceBetween: 'spaceBetween',
            SpaceEvenly: 'spaceEvenly',
            SpaceAround: 'spaceAround',
          };
          return { __k: 'arrangement', kind: map[prop] ?? 'start', spaceDp: 0 } satisfies KArrangementVal;
        }
        case 'Alignment': {
          const map: Record<string, [KAlignmentVal['h'], KAlignmentVal['v']]> = {
            TopStart: ['start', 'top'],
            TopCenter: ['center', 'top'],
            TopEnd: ['end', 'top'],
            CenterStart: ['start', 'center'],
            Center: ['center', 'center'],
            CenterEnd: ['end', 'center'],
            BottomStart: ['start', 'bottom'],
            BottomCenter: ['center', 'bottom'],
            BottomEnd: ['end', 'bottom'],
            Start: ['start', 'center'],
            End: ['end', 'center'],
            Top: ['center', 'top'],
            Bottom: ['center', 'bottom'],
            CenterHorizontally: ['center', 'center'],
            CenterVertically: ['center', 'center'],
          };
          const [h, v] = map[prop] ?? ['start', 'top'];
          return { __k: 'alignment', h, v } satisfies KAlignmentVal;
        }
        case 'FontWeight': {
          const w: Record<string, number> = {
            Thin: 200,
            ExtraLight: 250,
            Light: 300,
            Normal: 400,
            Medium: 500,
            SemiBold: 600,
            Bold: 700,
            ExtraBold: 800,
            Black: 900,
          };
          return w[prop] ?? 500;
        }
        case 'StrokeCap':
          return prop === 'Round' ? 'round' : prop === 'Square' ? 'square' : 'butt';
        case 'StrokeJoin':
          return prop === 'Round' ? 'round' : prop === 'Bevel' ? 'bevel' : 'miter';
        case 'TextAlign':
          return prop === 'Center' ? 'center' : prop === 'End' || prop === 'Right' ? 'right' : 'left';
        case 'Icons':
          return { __k: 'proxy', kind: 'IconsGroup', data: { group: prop } };
        case 'IconsGroup':
          if (
            prop === 'Rounded' ||
            prop === 'Filled' ||
            prop === 'Outlined' ||
            prop === 'Sharp' ||
            prop === 'TwoTone' ||
            prop === 'Default' ||
            prop === 'AutoMirrored'
          ) {
            return pr;
          }
          return { __k: 'vectorIcon', iconName: prop } satisfies KVectorIconVal;
        case 'MaterialShapes':
          return { __k: 'proxy', kind: 'MaterialShapeDef', data: { shape: prop } };
        case 'CompositionLocal':
          return pr.data[prop] ?? null;
        case 'R':
          return { __k: 'proxy', kind: `R.${prop}`, data: {} };
        case 'R.string':
        case 'R.plurals':
        case 'R.drawable':
          return prop;
        case 'Build':
          if (prop === 'VERSION') {
            return {
              __k: 'proxy',
              kind: 'BuildVersion',
              data: { RELEASE: '17', SDK_INT: 36, SECURITY_PATCH: '2026-09-01', CODENAME: 'Yasvara' },
            };
          }
          if (prop === 'VERSION_CODES') return { __k: 'proxy', kind: 'VersionCodes', data: { UPSIDE_DOWN_CAKE: 34 } };
          if (prop === 'MODEL') return 'POCO F7';
          if (prop === 'DEVICE') return 'onyx';
          return '';
        case 'AndroidSettings':
          return { __k: 'proxy', kind: `Settings.${prop}`, data: {} };
        case 'AudioManagerClass':
          return prop;
        case 'CalendarClass':
          return prop;
        case 'WindowInsets':
          return { __k: 'padding', start: 0, top: 0, end: 0, bottom: 0 } satisfies KPaddingVal;
        case 'HiltDeps':
        case 'AppSettingsProxy': {
          // Generic reactive MutableState properties (zero app-specific string assumptions)
          if (prop.endsWith('State')) {
            const key = `pref:${prop}`;
            let slot = this.mem.slots.get(key);
            if (!slot) {
              slot = { __k: 'state', key, value: false };
              this.mem.slots.set(key, slot);
            }
            return slot;
          }
          if (prop in pr.data) return pr.data[prop];
          return this.mem.settings.get(prop) ?? null;
        }
        case 'Namespace': {
          const nsName = strVal(pr.data.name);
          if (nsName === 'Offset') {
            if (prop === 'Zero' || prop === 'Unspecified') return { __k: 'offset', x: 0, y: 0 } satisfies KOffsetVal;
            if (prop === 'Infinite') return { __k: 'offset', x: 1e6, y: 1e6 } satisfies KOffsetVal;
          }
          if (nsName === 'Size') {
            if (prop === 'Zero' || prop === 'Unspecified') return { __k: 'size', width: 0, height: 0 } satisfies KSizeVal;
          }
          if (
            prop === 'Build' ||
            prop === 'Settings' ||
            prop === 'PathParser' ||
            prop === 'DateFormat' ||
            prop === 'ValueAnimator' ||
            prop === 'System'
          ) {
            return this.resolveIdentifier(prop, scope);
          }
          // Cross-module Kotlin enum constants (ALL_CAPS on a top-level type name, e.g. `Tier.BASIC`)
          if (/^[A-Z][A-Z0-9_]*$/.test(prop) && /^[A-Z]/.test(nsName) && !nsName.includes('.')) {
            let reg = this.dynamicEnumRegistry.get(nsName);
            if (!reg) {
              reg = new Map();
              this.dynamicEnumRegistry.set(nsName, reg);
            }
            let ev = reg.get(prop);
            if (!ev) {
              ev = { __k: 'enum', enumName: nsName, name: prop, ordinal: reg.size, fields: {} };
              reg.set(prop, ev);
            }
            return ev;
          }
          return { __k: 'proxy', kind: 'Namespace', data: { name: `${nsName}.${prop}` } };
        }
        default:
          if (prop in pr.data) return pr.data[prop];
          return null;
      }
    }

    return null;
  }

  // -------------------------------------------------------------------------
  // Function & Composable Call Dispatch
  // -------------------------------------------------------------------------

  private evalArgs(args: readonly KCallArg[], scope: Scope): { pos: unknown[]; named: Record<string, unknown> } {
    const pos: unknown[] = [];
    const named: Record<string, unknown> = {};
    for (const a of args) {
      const v = this.evalExpr(a.value, scope);
      if (a.name) named[a.name] = v;
      else pos.push(v);
    }
    return { pos, named };
  }

  private evalCall(
    callee: KExpr,
    rawArgs: readonly KCallArg[],
    rawLambda: KLambdaExpr | undefined,
    scope: Scope,
  ): unknown {
    const lambda: KClosureVal | undefined = rawLambda
      ? { __k: 'closure', params: rawLambda.params, body: rawLambda.body, env: scope }
      : undefined;

    // 1. Postfix `++` / `--` helper
    if (callee.k === 'ident' && (callee.name === '__inc__' || callee.name === '__dec__')) {
      const target = rawArgs[0]?.value;
      if (target && target.k === 'ident') {
        const cur = numVal(scope.get(target.name).value);
        const next = callee.name === '__inc__' ? cur + 1 : cur - 1;
        scope.set(target.name, next);
        return cur;
      }
      return 0;
    }

    // 2. Method call `receiver.method(args) { lambda }`
    if (callee.k === 'member') {
      const receiver = this.evalExpr(callee.obj, scope);
      if (callee.safe && (receiver === null || receiver === undefined)) return null;
      const { pos, named } = this.evalArgs(rawArgs, scope);
      return this.invokeMethod(receiver, callee.prop, pos, named, lambda, scope);
    }

    // 3. Direct identifier call `Foo(args) { lambda }`
    if (callee.k === 'ident') {
      const name = callee.name;

      // Lazy short-circuit / state primitives (`remember`, `rememberSaveable`, `produceState`, `LaunchedEffect`)
      if (name === 'remember' || name === 'rememberSaveable') {
        const { pos } = this.evalArgs(rawArgs, scope);
        const keySig = pos.map((x) => strVal(x)).join(',');
        const slotKey = this.nextSlotKey(`${name}(${keySig})`);
        const existing = this.mem.slots.get(slotKey);
        if (existing) return existing.value;
        let val: unknown;
        if (lambda) {
          this.slotPath.push(slotKey);
          this.slotCounterStack.push(0);
          try {
            val = this.invokeClosure(lambda, []);
          } finally {
            this.slotPath.pop();
            this.slotCounterStack.pop();
          }
        } else {
          val = pos[0] ?? null;
        }
        this.mem.slots.set(slotKey, { __k: 'state', key: slotKey, value: val });
        return val;
      }
      if (name === 'mutableStateOf' || name === 'mutableIntStateOf' || name === 'mutableFloatStateOf') {
        const { pos } = this.evalArgs(rawArgs, scope);
        const slotKey = this.nextSlotKey(name);
        let slot = this.mem.slots.get(slotKey);
        if (!slot) {
          slot = { __k: 'state', key: slotKey, value: pos[0] ?? null };
          this.mem.slots.set(slotKey, slot);
        }
        return slot;
      }
      if (name === 'derivedStateOf') {
        const val = lambda ? this.invokeClosure(lambda, []) : null;
        return { __k: 'state', key: this.nextSlotKey('derived'), value: val } satisfies KStateSlot;
      }
      if (name === 'produceState') {
        const { pos, named } = this.evalArgs(rawArgs, scope);
        const initial = named.initialValue ?? pos[0] ?? null;
        const slotKey = this.nextSlotKey('produceState');
        let slot = this.mem.slots.get(slotKey);
        if (!slot) {
          slot = { __k: 'state', key: slotKey, value: initial };
          this.mem.slots.set(slotKey, slot);
          if (lambda) {
            this.slotPath.push(slotKey);
            this.slotCounterStack.push(0);
            try {
              // Execute producer block with `value` bound to the state slot
              const prodScope = new Scope(lambda.env, slot);
              prodScope.define('value', slot, true);
              this.execStmts(lambda.body, prodScope);
            } catch {
              // ignore non-critical producer errors
            } finally {
              this.slotPath.pop();
              this.slotCounterStack.pop();
            }
          }
        }
        return slot;
      }
      if (name === 'LaunchedEffect') {
        const { pos } = this.evalArgs(rawArgs, scope);
        const effSlot = this.nextSlotKey('effect');
        const effKey = `${effSlot}:${pos.map((x) => strVal(x)).join('|')}`;
        if (!this.mem.effectsRan.has(effKey) && lambda) {
          this.mem.effectsRan.add(effKey);
          this.slotPath.push(effSlot);
          this.slotCounterStack.push(0);
          try {
            this.invokeClosure(lambda, []);
          } catch (err) {
            if (err instanceof AsyncNetworkPendingSignal) {
              this.mem.effectsRan.delete(effKey);
            }
          } finally {
            this.slotPath.pop();
            this.slotCounterStack.pop();
          }
        }
        return null;
      }
      if (name === 'withContext') {
        return lambda ? this.invokeClosure(lambda, []) : null;
      }
      if (name === 'runCatching') {
        try {
          const val = lambda ? this.invokeClosure(lambda, []) : null;
          return { __k: 'proxy', kind: 'Result', data: { ok: true, value: val } };
        } catch {
          return { __k: 'proxy', kind: 'Result', data: { ok: false, value: null } };
        }
      }
      if (name === 'buildList') {
        const list: unknown[] = [];
        if (lambda) {
          const bScope = new Scope(lambda.env);
          bScope.define('add', {
            __k: 'nativeFn',
            name: 'add',
            fn: (a) => {
              list.push(a[0]);
              return true;
            },
          } satisfies KNativeFn);
          this.execStmts(lambda.body, bScope);
        }
        return list;
      }
      if (name === 'buildString') {
        let out = '';
        if (lambda) {
          const bScope = new Scope(lambda.env);
          bScope.define('append', {
            __k: 'nativeFn',
            name: 'append',
            fn: (a) => {
              out += strVal(a[0]);
              return out;
            },
          } satisfies KNativeFn);
          this.execStmts(lambda.body, bScope);
        }
        return out;
      }

      // Check local closure / nativeFn variable first!
      const local = scope.get(name);
      if (local.found) {
        const { pos, named } = this.evalArgs(rawArgs, scope);
        if (isTagged(local.value, 'closure')) {
          return this.invokeClosure(local.value as KClosureVal, pos);
        }
        if (isTagged(local.value, 'nativeFn')) {
          return (local.value as KNativeFn).fn(pos, named, lambda);
        }
      }

      const { pos, named } = this.evalArgs(rawArgs, scope);

      // 3b. Unqualified implicit `this` receiver calls inside lambdas with receiver!
      //     (e.g., `Canvas { drawRoundRect(...); sun(...) }`, `Path().apply { moveTo(...) }`,
      //      `Matrix().apply { scale(...) }`, `LazyColumn { homeContent(...) }`)
      const thisVal = scope.getThis();
      if (thisVal !== undefined && thisVal !== null) {
        if (isTagged(thisVal, 'path') && PATH_METHODS.has(name)) {
          return this.invokeMethod(thisVal, name, pos, named, lambda, scope);
        }
        if (isTagged(thisVal, 'matrix') && MATRIX_METHODS.has(name)) {
          return this.invokeMethod(thisVal, name, pos, named, lambda, scope);
        }
        if (isTagged(thisVal, 'pathMeasure') && (name === 'setPath' || name === 'getSegment')) {
          return this.invokeMethod(thisVal, name, pos, named, lambda, scope);
        }
        if (isTagged(thisVal, 'proxy')) {
          const pr = thisVal as KProxyVal;
          if (pr.kind === 'DrawScope') {
            if (DRAW_SCOPE_METHODS.has(name)) {
              return this.invokeDrawScopeMethod(pr, name, pos, named, lambda);
            }
            const dsExt = this.ir.extFunctions['DrawScope']?.[name];
            if (dsExt) return this.invokeUserFun(dsExt, pos, named, lambda, scope, thisVal);
          } else if (pr.kind === 'LazyListScope') {
            const lzExt = this.ir.extFunctions['LazyListScope']?.[name];
            if (lzExt) return this.invokeUserFun(lzExt, pos, named, lambda, scope, thisVal);
          }
        } else if (isTagged(thisVal, 'obj')) {
          const o = thisVal as KObjVal;
          const oExt = this.ir.extFunctions[o.typeName]?.[name];
          if (oExt) return this.invokeUserFun(oExt, pos, named, lambda, scope, o);
        } else if (isTagged(thisVal, 'enum')) {
          const e = thisVal as KEnumVal;
          const eExt = this.ir.extFunctions[e.enumName]?.[name];
          if (eExt) return this.invokeUserFun(eExt, pos, named, lambda, scope, e);
        }
      }

      // 4. Official Jetpack Compose Stdlib Composables & Constructors!
      const std = this.tryInvokeComposeStdlib(name, pos, named, lambda, scope);
      if (std.handled) return std.value;

      // 5. Compiled User `@Composable` function (file-scoped first to prevent cross-file private collisions!)
      const srcFile = this.currentSourceFile;
      const comp = (srcFile ? this.ir.scopedComposables?.[srcFile]?.[name] : undefined) ?? this.ir.composables[name];
      if (comp) return this.invokeUserFun(comp, pos, named, lambda, scope);

      // 6. Compiled User helper `fun` (file-scoped first)
      const userFn = (srcFile ? this.ir.scopedFunctions?.[srcFile]?.[name] : undefined) ?? this.ir.functions[name];
      if (userFn) return this.invokeUserFun(userFn, pos, named, lambda, scope);

      // 7. Compiled `data class` or standard `class` constructor
      const dc = this.ir.dataClasses[name];
      if (dc) return this.instantiateDataClass(dc, pos, named, scope);
      const clsObj = this.ir.objects[name];
      if (clsObj) {
        const fields: Record<string, unknown> = {};
        const inst: KObjVal = { __k: 'obj', typeName: name, fields };
        const initScope = new Scope(scope, inst);
        for (const [pk, pdef] of Object.entries(clsObj.props)) {
          if (pdef.init) {
            fields[pk] = this.evalExpr(pdef.init, initScope);
          }
        }
        return inst;
      }

      // 8. Universal Dynamic Compose Component Reflector:
      //    Automatically renders & animates ANY future Material You / AndroidX / 3rd-party
      //    `@Composable` by reflecting standard Compose parameter contracts (`modifier`, `shape`,
      //    `containerColor`/`color`, `contentColor`, `onClick`, `interactionSource`, slot lambdas)
      //    with ZERO hardcoded component lists!
      if (/^[A-Z]/.test(name)) {
        const slotLambdas: KClosureVal[] = [];
        for (const slotKey of ['leadingIcon', 'icon', 'headlineContent', 'title', 'text', 'label', 'supportingContent', 'subtitle', 'trailingIcon', 'trailingContent', 'content']) {
          if (isTagged(named[slotKey], 'closure')) slotLambdas.push(named[slotKey] as KClosureVal);
        }
        if (lambda) slotLambdas.push(lambda);
        const modArg = isTagged(named.modifier, 'modifier')
          ? (named.modifier as KModifierVal)
          : pos.find((a) => isTagged(a, 'modifier')) as KModifierVal | undefined;
        const onClickArg = isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : undefined;
        const interactionArg = isTagged(named.interactionSource, 'proxy') ? (named.interactionSource as KProxyVal) : undefined;
        const shapeArg = isTagged(named.shape, 'shape') ? (named.shape as KShapeVal) : undefined;
        const colorsObj = isTagged(named.colors, 'obj') ? (named.colors as KObjVal).fields : undefined;
        const bgArg = named.containerColor ?? named.color ?? colorsObj?.containerColor;
        const ccArg = named.contentColor ?? colorsObj?.contentColor;

        if (modArg || onClickArg || interactionArg || shapeArg || bgArg !== undefined) {
          const base = promotePaddingToMargin(modArg ?? emptyModifier());
          const bg = bgArg !== undefined ? colorVal(bgArg, this.colorScheme.surfaceContainer.rgba) : base.background;
          const node = makeNode(slotLambdas.length > 1 ? 'row' : 'box', {
            ...base,
            background: bg,
            bgShape: shapeArg ?? base.bgShape,
            clipShape: shapeArg ?? base.clipShape,
            onClick: onClickArg ?? base.onClick,
            interactionSource: interactionArg ?? base.interactionSource,
          });
          if (slotLambdas.length > 1) {
            node.arrangement = { __k: 'arrangement', kind: 'spacedBy', spaceDp: 8 };
            node.vAlign = 'center';
          }
          this.emitNode(node);
          const pushedCC = ccArg !== undefined;
          if (pushedCC) this.contentColorStack.push(colorVal(ccArg, this.colorScheme.onSurface.rgba));
          this.containerStack.push(node);
          for (const sl of slotLambdas) this.invokeClosure(sl, []);
          this.containerStack.pop();
          if (pushedCC) this.contentColorStack.pop();
          return null;
        }
        if (slotLambdas.length > 0) {
          for (const sl of slotLambdas) this.invokeClosure(sl, []);
          return null;
        }
      }

      return null;
    }

    // 4. Indirect closure call
    const fnVal = this.evalExpr(callee, scope);
    if (isTagged(fnVal, 'closure')) {
      const { pos } = this.evalArgs(rawArgs, scope);
      return this.invokeClosure(fnVal as KClosureVal, pos);
    }
    return null;
  }

  public invokeClosure(closure: KClosureVal, args: unknown[], receiver?: unknown): unknown {
    const s = new Scope(closure.env, receiver);
    if (closure.params.length === 0 && args.length > 0) {
      s.define('it', args[0]);
    } else {
      let boundArgs = args;
      if (args.length < closure.params.length) {
        const expanded: unknown[] = [];
        for (const a of args) {
          if (isTagged(a, 'pair')) {
            const pr = a as KPairVal;
            expanded.push(pr.first, pr.second);
          } else if (isTagged(a, 'obj')) {
            const vals = Object.values((a as KObjVal).fields);
            if (vals.length > 0) expanded.push(...vals);
            else expanded.push(a);
          } else {
            expanded.push(a);
          }
        }
        boundArgs = expanded;
      }
      for (let i = 0; i < closure.params.length; i++) {
        s.define(closure.params[i], boundArgs[i]);
      }
    }
    return this.execFunBody(closure.body, s);
  }

  private bindParams(
    params: readonly KParamDef[],
    pos: unknown[],
    named: Record<string, unknown>,
    lambda: KClosureVal | undefined,
    callScope: Scope,
    targetScope: Scope,
  ): void {
    for (let i = 0; i < params.length; i++) {
      const param = params[i];
      if (param.name in named) {
        targetScope.define(param.name, named[param.name]);
      } else if (i < pos.length) {
        targetScope.define(param.name, pos[i]);
      } else if (i === params.length - 1 && lambda) {
        targetScope.define(param.name, lambda);
      } else if (param.defaultExpr) {
        targetScope.define(param.name, this.evalExpr(param.defaultExpr, targetScope));
      } else if (param.name === 'modifier') {
        targetScope.define(param.name, emptyModifier());
      } else if (param.name === 'appSettings' || param.name === 'settings') {
        targetScope.define(param.name, { __k: 'proxy', kind: 'AppSettingsProxy', data: {} } satisfies KProxyVal);
      } else if (param.name === 'prefs') {
        targetScope.define(param.name, { __k: 'proxy', kind: 'AppSettingsProxy', data: {} } satisfies KProxyVal);
      } else {
        targetScope.define(param.name, null);
      }
    }
    void callScope;
  }

  public invokeUserFun(
    fn: KFunDef,
    pos: unknown[],
    named: Record<string, unknown>,
    lambda: KClosureVal | undefined,
    callScope: Scope,
    receiver?: unknown,
  ): unknown {
    if (this.callDepth > 28) return null;
    this.callDepth++;
    if (fn.composable && !this.executedComposables.includes(fn.name)) {
      this.executedComposables.push(fn.name);
    }
    this.pushSlotFrame(fn.name);
    if (fn.sourceFile) this.sourceFileStack.push(fn.sourceFile);
    const fnScope = new Scope(this.createGlobalScope(), receiver);
    this.bindParams(fn.params, pos, named, lambda, callScope, fnScope);
    let res: unknown = undefined;
    try {
      res = this.execFunBody(fn.body, fnScope);
    } finally {
      if (fn.sourceFile) this.sourceFileStack.pop();
      this.popSlotFrame();
      this.callDepth--;
    }
    return res;
  }

  public instantiateDataClass(
    dc: KDataClassDef,
    pos: unknown[],
    named: Record<string, unknown>,
    scope: Scope,
  ): KObjVal {
    const fields: Record<string, unknown> = {};
    for (let i = 0; i < dc.params.length; i++) {
      const p = dc.params[i];
      if (p.name in named) fields[p.name] = named[p.name];
      else if (i < pos.length) fields[p.name] = pos[i];
      else if (p.defaultExpr) fields[p.name] = this.evalExpr(p.defaultExpr, scope);
      else fields[p.name] = null;
    }
    return { __k: 'obj', typeName: dc.name, fields };
  }

  // -------------------------------------------------------------------------
  // Method Dispatch (Modifiers, Collections, Strings, Colors, DrawScope, Android OS)
  // -------------------------------------------------------------------------

  public invokeCallable(fn: unknown, args: unknown[]): unknown {
    if (isTagged(fn, 'closure')) return this.invokeClosure(fn as KClosureVal, args);
    if (isTagged(fn, 'nativeFn')) return (fn as KNativeFn).fn(args, {});
    return null;
  }


  private invokeMethod(
    receiver: unknown,
    method: string,
    pos: unknown[],
    named: Record<string, unknown>,
    lambda: KClosureVal | undefined,
    scope: Scope,
  ): unknown {
    return invokeMethodImpl(this, receiver, method, pos, named, lambda, scope);
  }

  public applyModifierMethod(
    mod: KModifierVal,
    method: string,
    pos: unknown[],
    named: Record<string, unknown>,
    lambda?: KClosureVal,
  ): KModifierVal {
    return applyModifierMethodImpl(this, mod, method, pos, named, lambda);
  }

  private tryInvokeComposeStdlib(
    name: string,
    pos: unknown[],
    named: Record<string, unknown>,
    lambda: KClosureVal | undefined,
    scope: Scope,
  ): { handled: boolean; value: unknown } {
    return tryInvokeComposeStdlibImpl(this, name, pos, named, lambda, scope);
  }

  public invokeLazyScopeMethod(
    pr: KProxyVal,
    method: string,
    pos: unknown[],
    named: Record<string, unknown>,
    lambda?: KClosureVal,
  ): null {
    return invokeLazyScopeMethodImpl(this, pr, method, pos, named, lambda);
  }

  public invokeDrawScopeMethod(
    pr: KProxyVal,
    method: string,
    pos: unknown[],
    named: Record<string, unknown>,
    lambda?: KClosureVal,
  ): null {
    return invokeDrawScopeMethodImpl(this, pr, method, pos, named, lambda);
  }

  public measureTree(rc: ComposeRenderContext, root: VNode): number {
    return measureComposeTree(this, rc, root);
  }

  public paintCachedTree(
    rc: ComposeRenderContext,
    root: VNode,
    scrollY: number,
    maxScroll: number,
  ): void {
    this.hitCounter = 0;
    this.stepBudget = 36000;
    this.inDrawPhase = true;
    try {
      paintMeasuredTree(this, rc, root, scrollY, maxScroll);
    } finally {
      this.inDrawPhase = false;
    }
  }

  public measureAndPaint(
    rc: ComposeRenderContext,
    root: VNode,
    scrollY: number,
  ): number {
    this.hitCounter = 0;
    return measureAndPaintTree(this, rc, root, scrollY);
  }

  public getLiveSlots(): readonly LiveSlotEntry[] {
    const out: LiveSlotEntry[] = [];
    for (const [k, slot] of this.mem.slots) {
      const val = slot.value;
      let formatted = '';
      if (Array.isArray(val)) {
        formatted = `[${val.map((x) => strVal(x)).join(', ')}]`;
      } else if (isTagged(val, 'state')) {
        formatted = strVal((val as KStateSlot).value);
      } else if (isTagged(val, 'animatable')) {
        formatted = strVal((val as KAnimatableVal).value);
      } else {
        formatted = strVal(val);
      }
      if (!formatted && typeof val !== 'boolean' && typeof val !== 'number') continue;
      const shortKey = k.split('/').slice(-2).join('/');
      out.push({ key: shortKey, value: formatted || String(val) });
      if (out.length >= 10) break;
    }
    return out;
  }
}

/**
 * Public Entrypoint: Executes ANY compiled `UniversalComposeAppIR` with native WebAssembly
 * SIMD128/SIMD64x2 acceleration and 120 FPS Jetpack Compose Recomposition-Skip Caching.
 */
export function executeUniversalComposeApp(
  rc: ComposeRenderContext,
  appIR: UniversalComposeAppIR,
  screenId: string,
  scrollY: number,
  palette: M3Palette,
  vectors: Readonly<Record<string, CompiledVectorDrawable>>,
  cb?: SandboxCallbacks,
  onNavigateActivity?: (className: string) => void,
  dtSec = 1 / 60,
): ComposeVMResult {
  const memoryKey = `${appIR.appId}:${screenId}`;
  const mem = getAppMemory(memoryKey);
  const wasm = getAppWasmRuntime(appIR);

  // Advance native WebAssembly animation engine (springs, tweens, infinite transitions)
  const clampedDt = Math.max(0.001, Math.min(0.05, dtSec));
  mem.timeSec += clampedDt;
  wasm.stepAnimations(clampedDt);
  const activeAnimCount = wasm.getActiveAnimationCount();
  const finiteAnimCount = wasm.getFiniteActiveAnimationCount();

  const paletteKey = `${palette.mode}:${palette.primary[0].toFixed(3)},${palette.primary[1].toFixed(3)},${palette.primary[2].toFixed(3)}`;
  const surfaceKey = `${memoryKey}|${mem.stateEpoch}|${paletteKey}|${rc.widthDp}x${rc.heightDp}|${scrollY.toFixed(2)}`;

  const wrapHitRc = (outHits: CachedHitEntry[]): ComposeRenderContext => ({
    ...rc,
    registerHit: (id, xDp, yDp, wDp, hDp, action, onDrag, onPressChange) => {
      const wrappedAction = () => {
        mem.stateEpoch++;
        action();
      };
      const wrappedDrag = onDrag
        ? (clientX: number) => {
            mem.stateEpoch++;
            onDrag(clientX);
          }
        : undefined;
      const wrappedPress = onPressChange
        ? (pressed: boolean) => {
            mem.stateEpoch++;
            onPressChange(pressed);
          }
        : undefined;
      outHits.push({ id, xDp, yDp, wDp, hDp, action: wrappedAction, onDrag: wrappedDrag, onPressChange: wrappedPress });
      rc.registerHit(id, xDp, yDp, wDp, hDp, wrappedAction, wrappedDrag, wrappedPress);
    },
  });

  // --- JETPACK COMPOSE SNAPSHOT RECOMPOSITION-SKIP CACHE (120 FPS FAST PATHS) ---
  const cached = mem.frameCache as CachedComposeFrame | undefined;
  const needsCompForAnims = cached
    ? cached.hadActiveFiniteAnimInComp || (cached.readFiniteAnimInComposition && finiteAnimCount > 0)
    : false;
  const treeValid =
    Boolean(cached) &&
    cached!.stateEpoch === mem.stateEpoch &&
    cached!.screenId === screenId &&
    cached!.paletteKey === paletteKey &&
    cached!.widthDp === rc.widthDp &&
    cached!.heightDp === rc.heightDp &&
    !needsCompForAnims;

  if (treeValid && cached) {
    // Fast Path 0: Pixel-identical static frame (0ms AST, 0ms Measure, 0ms Paint, 0 GPU uploads!)
    if (
      rc.allowPixelReuse === true &&
      activeAnimCount === 0 &&
      lastRenderedCtx === rc.ctx &&
      lastRenderedSurfaceKey === surfaceKey &&
      Math.abs(cached.lastScrollY - scrollY) < 0.01
    ) {
      for (const h of cached.hits) {
        rc.registerHit(h.id, h.xDp, h.yDp, h.wDp, h.hDp, h.action, h.onDrag, h.onPressChange);
      }
      return {
        maxScrollY: cached.maxScrollY,
        rootComposable: cached.rootComposable,
        executedComposables: cached.vm.executedComposables,
        activeScreenId: cached.activeScreenId,
        liveSlots: cached.vm.getLiveSlots(),
        wasmInfo: wasm.info,
        activeAnimCount,
        reusedCachedTree: true,
        reusedPixelFrame: true,
      };
    }

    // Fast Path 1: 120 FPS Scroll / Ambient Canvas Animation Frame
    // Skips 100% of Kotlin AST execution & Pass-1 Measure -> ONLY runs SIMD128-culled Pass-2 Paint!
    const nextHits: CachedHitEntry[] = [];
    const paintRc = wrapHitRc(nextHits);
    cached.vm.paintCachedTree(paintRc, cached.root, scrollY, cached.maxScrollY);
    cached.lastScrollY = scrollY;
    cached.hits = nextHits;
    lastRenderedCtx = rc.ctx;
    lastRenderedSurfaceKey = surfaceKey;

    return {
      maxScrollY: cached.maxScrollY,
      rootComposable: cached.rootComposable,
      executedComposables: cached.vm.executedComposables,
      activeScreenId: cached.activeScreenId,
      liveSlots: cached.vm.getLiveSlots(),
      wasmInfo: wasm.info,
      activeAnimCount,
      reusedCachedTree: true,
      reusedPixelFrame: false,
    };
  }

  // Full Recomposition + Pass-1 Measure + Pass-2 SIMD128 Paint
  const vm = new UniversalComposeVM({
    ir: appIR,
    palette,
    vectors,
    memoryKey,
    wasm,
    cb,
    onNavigateActivity,
  });

  const { root, rootComposable, activeScreenId } = vm.executeScreen(screenId);
  const routeChanged =
    mem.lastRouteKey !== undefined &&
    vm.activeRouteKey !== undefined &&
    mem.lastRouteKey !== vm.activeRouteKey;
  if (vm.activeRouteKey !== undefined) {
    mem.lastRouteKey = vm.activeRouteKey;
  }
  if (routeChanged) {
    mem.focusedInput = undefined;
  }
  const effectiveScrollY = routeChanged ? 0 : scrollY;

  const capturedHits: CachedHitEntry[] = [];
  const captureRc = wrapHitRc(capturedHits);
  const maxScrollY = vm.measureTree(captureRc, root);
  vm.paintCachedTree(captureRc, root, effectiveScrollY, maxScrollY);

  const postCompFiniteAnims = wasm.getFiniteActiveAnimationCount();
  mem.frameCache = {
    stateEpoch: mem.stateEpoch,
    screenId,
    paletteKey,
    widthDp: rc.widthDp,
    heightDp: rc.heightDp,
    root,
    rootComposable,
    activeScreenId,
    vm,
    maxScrollY,
    readFiniteAnimInComposition: vm.readFiniteAnimInComposition,
    hadActiveFiniteAnimInComp: vm.readFiniteAnimInComposition && postCompFiniteAnims > 0,
    lastScrollY: effectiveScrollY,
    hits: capturedHits,
  } satisfies CachedComposeFrame;
  lastRenderedCtx = rc.ctx;
  lastRenderedSurfaceKey = `${memoryKey}|${mem.stateEpoch}|${paletteKey}|${rc.widthDp}x${rc.heightDp}|${effectiveScrollY.toFixed(2)}`;

  return {
    maxScrollY,
    rootComposable,
    executedComposables: vm.executedComposables,
    activeScreenId,
    liveSlots: vm.getLiveSlots(),
    wasmInfo: wasm.info,
    activeAnimCount: wasm.getActiveAnimationCount(),
    reusedCachedTree: false,
    reusedPixelFrame: false,
    routeChanged,
  };
}

/**
 * Dispatches real keyboard input into the currently focused Compose TextField /
 * OutlinedTextField / BasicTextField, invoking its compiled Kotlin `onValueChange`
 * lambda and triggering reactive recomposition.
 */
export function dispatchComposeKeyDown(
  appId: string,
  screenId: string,
  key: string,
  _shiftKey: boolean,
): boolean {
  const mem = appMemories.get(`${appId}:${screenId}`);
  const input = mem?.focusedInput;
  if (!mem || !input) return false;

  if (key === 'Escape') {
    mem.focusedInput = undefined;
    mem.stateEpoch++;
    return true;
  }
  if (key === 'Backspace') {
    if (input.value.length > 0) {
      const next = input.value.slice(0, -1);
      input.value = next;
      input.onValueChange(next);
      mem.stateEpoch++;
    }
    return true;
  }
  if (key === 'Enter') {
    mem.stateEpoch++;
    return true;
  }
  if (key.length === 1) {
    const next = input.value + key;
    input.value = next;
    input.onValueChange(next);
    mem.stateEpoch++;
    return true;
  }
  return false;
}
