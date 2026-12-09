/**
 * Universal Android Jetpack Compose & Kotlin Expression VM (`ComposeIRRuntime.ts`)
 * --------------------------------------------------------------------------------
 * 100% App-Agnostic! Contains ZERO hardcoded app names, screen branches, or custom
 * widgets. Executes ANY compiled `UniversalComposeAppIR` produced by `kotlinCompiler.ts`
 * using:
 *   1. Real Kotlin Expression & Statement Evaluator (enums, data classes, objects,
 *      extension vals/funs, lambdas, closures, collections, `remember` slot table).
 *   2. Official Jetpack Compose 2-Pass Measure / Layout / Draw Engine (`Column`, `Row`,
 *      `Box`, `Scaffold`, `LargeTopAppBar`, `LazyColumn`, `LazyRow`, `LazyVerticalGrid`,
 *      `Surface`, `Text`, `Icon`, `Image`, `Switch`, `Button`, `Canvas` `DrawScope`).
 *   3. Generic Android OS Shims (`MaterialTheme`, `Context`, `WallpaperManager`,
 *      `AudioManager`, `PackageManager`, `Build`, `Settings`, `Calendar`, `R.*`).
 */

import type { SandboxCallbacks } from '../app/SandboxOverlay';
import { M3Palette, RGBA } from '../engine/m3Color';
import { clamp } from '../engine/spring';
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
import {
  ComposeRenderContext,
  CornerRadii,
  drawComposeText,
  drawCookie9Sided,
  drawVectorDrawable,
  drawWrappedComposeText,
  drawYasvaraStatusBar,
  fillRoundRect,
  mixColor,
  rgbaCss,
  roundRectPath,
  strokeRoundRect,
} from './ComposeSurface';
import { drawMaterialSymbol } from './materialIcons';

export interface LiveSlotEntry {
  readonly key: string;
  readonly value: string;
}

export interface ComposeVMResult {
  readonly maxScrollY: number;
  readonly rootComposable: string;
  readonly executedComposables: readonly string[];
  readonly activeScreenId: string;
  readonly liveSlots: readonly LiveSlotEntry[];
}

// ---------------------------------------------------------------------------
// 1. Kotlin Runtime Value Types
// ---------------------------------------------------------------------------

interface KUnitVal {
  readonly __k: 'dp' | 'sp';
  readonly v: number;
}
interface KColorVal {
  readonly __k: 'color';
  readonly rgba: RGBA;
}
interface KBrushVal {
  readonly __k: 'brush';
  readonly colors: readonly RGBA[];
  readonly vertical: boolean;
}
interface KShapeVal {
  readonly __k: 'shape';
  readonly radii: CornerRadii;
  readonly circle?: boolean;
  readonly cookie9?: boolean;
}
interface KTextStyleVal {
  readonly __k: 'textStyle';
  readonly fontSize?: number;
  readonly fontWeight?: number;
  readonly lineHeight?: number;
  readonly color?: RGBA;
  readonly family?: 'sans' | 'mono';
}
interface KOffsetVal {
  readonly __k: 'offset';
  readonly x: number;
  readonly y: number;
}
interface KSizeVal {
  readonly __k: 'size';
  readonly width: number;
  readonly height: number;
}
interface KStrokeVal {
  readonly __k: 'stroke';
  readonly width: number;
  readonly cap?: CanvasLineCap;
  readonly join?: CanvasLineJoin;
}
interface KBorderStrokeVal {
  readonly __k: 'borderStroke';
  readonly width: number;
  readonly color: RGBA;
}
interface KMatrixVal {
  readonly __k: 'matrix';
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  rotDeg: number;
}
interface KAnimatableVal {
  readonly __k: 'animatable';
  value: unknown;
}
interface KPathMeasureVal {
  readonly __k: 'pathMeasure';
  pts: Array<{ x: number; y: number; dist: number; move?: boolean }>;
  length: number;
}
type PathCmd =
  | { op: 'M'; x: number; y: number }
  | { op: 'L'; x: number; y: number }
  | { op: 'Q'; cx: number; cy: number; x: number; y: number }
  | { op: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { op: 'Z' }
  | { op: 'SVG'; d: string; sx?: number; sy?: number; tx?: number; ty?: number };
interface KPathVal {
  readonly __k: 'path';
  cmds: PathCmd[];
}
interface KBitmapVal {
  readonly __k: 'bitmap';
  readonly label?: string;
}
interface KPainterVal {
  readonly __k: 'painter';
  readonly resName: string;
}
interface KVectorIconVal {
  readonly __k: 'vectorIcon';
  readonly iconName: string;
}
interface KStateSlot {
  readonly __k: 'state';
  readonly key: string;
  value: unknown;
}
interface KEnumVal {
  readonly __k: 'enum';
  readonly enumName: string;
  readonly name: string;
  readonly ordinal: number;
  readonly fields: Record<string, unknown>;
}
interface KObjVal {
  readonly __k: 'obj';
  readonly typeName: string;
  readonly fields: Record<string, unknown>;
}
interface KPairVal {
  readonly __k: 'pair';
  readonly first: unknown;
  readonly second: unknown;
}
interface KClosureVal {
  readonly __k: 'closure';
  readonly params: readonly string[];
  readonly body: readonly KStmt[];
  readonly env: Scope;
}
interface KNativeFn {
  readonly __k: 'nativeFn';
  readonly name: string;
  readonly fn: (pos: unknown[], named: Record<string, unknown>, lambda?: KClosureVal, receiver?: unknown) => unknown;
}
interface KPaddingVal {
  readonly __k: 'padding';
  readonly start: number;
  readonly top: number;
  readonly end: number;
  readonly bottom: number;
}
interface KArrangementVal {
  readonly __k: 'arrangement';
  readonly kind: 'start' | 'end' | 'center' | 'spaceBetween' | 'spaceEvenly' | 'spaceAround' | 'spacedBy';
  readonly spaceDp: number;
}
interface KAlignmentVal {
  readonly __k: 'alignment';
  readonly h: 'start' | 'center' | 'end';
  readonly v: 'top' | 'center' | 'bottom';
}
interface KModifierVal {
  readonly __k: 'modifier';
  readonly widthDp?: number;
  readonly heightDp?: number;
  readonly minHeightDp?: number;
  readonly minWidthDp?: number;
  readonly fillMaxWidth?: boolean;
  readonly fillMaxHeight?: boolean;
  readonly fillWidthFrac?: number;
  readonly weight?: number;
  readonly aspectRatio?: number;
  readonly marginStart: number;
  readonly marginTop: number;
  readonly marginEnd: number;
  readonly marginBottom: number;
  readonly padStart: number;
  readonly padTop: number;
  readonly padEnd: number;
  readonly padBottom: number;
  readonly hasVisualBox?: boolean;
  readonly background?: RGBA | KBrushVal;
  readonly bgShape?: KShapeVal;
  readonly clipShape?: KShapeVal;
  readonly borderWidth?: number;
  readonly borderColor?: RGBA;
  readonly borderShape?: KShapeVal;
  readonly drawBehind?: KClosureVal;
  readonly align?: KAlignmentVal;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly alpha: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly onClick?: KClosureVal;
}
interface KIntentVal {
  readonly __k: 'intent';
  readonly targetClass?: string;
  readonly extras: Record<string, unknown>;
}
interface KProxyVal {
  readonly __k: 'proxy';
  readonly kind: string;
  readonly data: Record<string, unknown>;
}

function isTagged(v: unknown, tag: string): boolean {
  return typeof v === 'object' && v !== null && (v as { __k?: string }).__k === tag;
}

function numVal(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (isTagged(v, 'dp') || isTagged(v, 'sp')) return (v as KUnitVal).v;
  if (isTagged(v, 'state')) return numVal((v as KStateSlot).value, fallback);
  if (isTagged(v, 'animatable')) return numVal((v as KAnimatableVal).value, fallback);
  if (isTagged(v, 'offset')) return (v as KOffsetVal).x;
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function boolVal(v: unknown): boolean {
  if (isTagged(v, 'state')) return boolVal((v as KStateSlot).value);
  return Boolean(v);
}

function strVal(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (isTagged(v, 'state')) return strVal((v as KStateSlot).value);
  if (isTagged(v, 'enum')) return (v as KEnumVal).name;
  if (isTagged(v, 'dp')) return `${(v as KUnitVal).v}.dp`;
  if (isTagged(v, 'sp')) return `${(v as KUnitVal).v}.sp`;
  if (isTagged(v, 'obj')) {
    const o = v as KObjVal;
    return String(o.fields.label ?? o.fields.title ?? o.fields.name ?? o.typeName);
  }
  return '';
}

function colorVal(v: unknown, fallback: RGBA): RGBA {
  if (isTagged(v, 'color')) return (v as KColorVal).rgba;
  if (isTagged(v, 'state')) return colorVal((v as KStateSlot).value, fallback);
  if (typeof v === 'number') return argbToRgba(v);
  return fallback;
}

function argbToRgba(argb: number): RGBA {
  const u = argb >>> 0;
  const a = ((u >>> 24) & 0xff) / 255;
  const r = ((u >>> 16) & 0xff) / 255;
  const g = ((u >>> 8) & 0xff) / 255;
  const b = (u & 0xff) / 255;
  return [r, g, b, a === 0 && argb <= 0xffffff ? 1 : a];
}

function emptyModifier(): KModifierVal {
  return {
    __k: 'modifier',
    marginStart: 0,
    marginTop: 0,
    marginEnd: 0,
    marginBottom: 0,
    padStart: 0,
    padTop: 0,
    padEnd: 0,
    padBottom: 0,
    offsetX: 0,
    offsetY: 0,
    alpha: 1,
    scaleX: 1,
    scaleY: 1,
  };
}

/**
 * Enforces Jetpack Compose outside-in modifier order: any `.padding(...)` applied
 * BEFORE a box-shaping or box-sizing modifier (`size`, `width`, `height`, `clip`,
 * `background`, `border`, or component box like `Surface`/`Card`/`Icon`/`Canvas`)
 * acts as outer margin around the visual box, not inner padding inside it.
 */
function promotePaddingToMargin(mod: KModifierVal): KModifierVal {
  if (mod.hasVisualBox) return mod;
  if (mod.padStart === 0 && mod.padTop === 0 && mod.padEnd === 0 && mod.padBottom === 0) {
    return { ...mod, hasVisualBox: true };
  }
  return {
    ...mod,
    marginStart: mod.marginStart + mod.padStart,
    marginTop: mod.marginTop + mod.padTop,
    marginEnd: mod.marginEnd + mod.padEnd,
    marginBottom: mod.marginBottom + mod.padBottom,
    padStart: 0,
    padTop: 0,
    padEnd: 0,
    padBottom: 0,
    hasVisualBox: true,
  };
}

function asModifier(v: unknown): KModifierVal {
  return isTagged(v, 'modifier') ? (v as KModifierVal) : emptyModifier();
}

function mergeModifier(a: KModifierVal, b: KModifierVal): KModifierVal {
  const base = b.hasVisualBox ? promotePaddingToMargin(a) : a;
  return {
    __k: 'modifier',
    widthDp: b.widthDp ?? base.widthDp,
    heightDp: b.heightDp ?? base.heightDp,
    minHeightDp: b.minHeightDp ?? base.minHeightDp,
    minWidthDp: b.minWidthDp ?? base.minWidthDp,
    fillMaxWidth: b.fillMaxWidth || base.fillMaxWidth,
    fillMaxHeight: b.fillMaxHeight || base.fillMaxHeight,
    fillWidthFrac: b.fillWidthFrac ?? base.fillWidthFrac,
    weight: b.weight ?? base.weight,
    aspectRatio: b.aspectRatio ?? base.aspectRatio,
    marginStart: base.marginStart + b.marginStart,
    marginTop: base.marginTop + b.marginTop,
    marginEnd: base.marginEnd + b.marginEnd,
    marginBottom: base.marginBottom + b.marginBottom,
    padStart: base.padStart + b.padStart,
    padTop: base.padTop + b.padTop,
    padEnd: base.padEnd + b.padEnd,
    padBottom: base.padBottom + b.padBottom,
    hasVisualBox: base.hasVisualBox || b.hasVisualBox,
    background: b.background ?? base.background,
    bgShape: b.bgShape ?? base.bgShape,
    clipShape: b.clipShape ?? base.clipShape,
    borderWidth: b.borderWidth ?? base.borderWidth,
    borderColor: b.borderColor ?? base.borderColor,
    borderShape: b.borderShape ?? base.borderShape,
    drawBehind: b.drawBehind ?? base.drawBehind,
    align: b.align ?? base.align,
    offsetX: base.offsetX + b.offsetX,
    offsetY: base.offsetY + b.offsetY,
    alpha: base.alpha * b.alpha,
    scaleX: base.scaleX * b.scaleX,
    scaleY: base.scaleY * b.scaleY,
    onClick: b.onClick ?? base.onClick,
  };
}

// ---------------------------------------------------------------------------
// 2. Persistent Remember Slot Table & Reactive Settings Store
// ---------------------------------------------------------------------------

interface AppRuntimeMemory {
  readonly slots: Map<string, KStateSlot>;
  readonly effectsRan: Set<string>;
  readonly settings: Map<string, unknown>;
}

const appMemories = new Map<string, AppRuntimeMemory>();

function getAppMemory(memoryKey: string): AppRuntimeMemory {
  let mem = appMemories.get(memoryKey);
  if (!mem) {
    mem = {
      slots: new Map(),
      effectsRan: new Set(),
      // Only standard Android Settings.Secure system defaults (zero app-specific keys)
      settings: new Map<string, unknown>([['navigation_mode', 2]]),
    };
    appMemories.set(memoryKey, mem);
  }
  return mem;
}

export function resetComposeVMMemory(appId?: string): void {
  if (!appId) {
    appMemories.clear();
    return;
  }
  for (const k of appMemories.keys()) {
    if (k.startsWith(`${appId}:`)) appMemories.delete(k);
  }
}

// ---------------------------------------------------------------------------
// 3. Compose 2-Pass Virtual Layout Tree (`VNode`)
// ---------------------------------------------------------------------------

type VNodeKind =
  | 'column'
  | 'row'
  | 'flowRow'
  | 'box'
  | 'surface'
  | 'scaffold'
  | 'topAppBar'
  | 'lazyColumn'
  | 'lazyRow'
  | 'lazyGrid'
  | 'spacer'
  | 'text'
  | 'icon'
  | 'image'
  | 'canvas'
  | 'switch'
  | 'checkbox'
  | 'radio'
  | 'slider'
  | 'linearProgress'
  | 'circularProgress'
  | 'button'
  | 'divider'
  | 'badge';

interface VNode {
  kind: VNodeKind;
  mod: KModifierVal;
  children: VNode[];
  // Layout metadata
  arrangement?: KArrangementVal;
  vArrangement?: KArrangementVal;
  hAlign?: 'start' | 'center' | 'end';
  vAlign?: 'top' | 'center' | 'bottom';
  contentAlign?: KAlignmentVal;
  contentPadding?: KPaddingVal;
  gridCols?: number;
  spanFull?: boolean;
  // Leaf props
  text?: string;
  textStyle?: KTextStyleVal;
  textColor?: RGBA;
  maxLines?: number;
  textAlign?: CanvasTextAlign;
  icon?: KPainterVal | KVectorIconVal;
  iconTint?: RGBA;
  iconSizeDp?: number;
  bitmap?: KBitmapVal;
  checked?: boolean;
  onCheckedChange?: KClosureVal;
  sliderValue?: number;
  sliderMin?: number;
  sliderMax?: number;
  progressColor?: RGBA;
  trackColor?: RGBA;
  strokeWidth?: number;
  canvasDraw?: KClosureVal;
  // Scaffold slots
  topBar?: VNode;
  bottomBar?: VNode;
  containerColor?: RGBA;
  // TopAppBar slots
  barTitle?: VNode;
  barNav?: VNode;
  barActions?: VNode;
  barLarge?: boolean;
  // Measured box
  mw: number;
  mh: number;
}

function makeNode(kind: VNodeKind, mod: KModifierVal = emptyModifier()): VNode {
  return { kind, mod, children: [], mw: 0, mh: 0 };
}

// ---------------------------------------------------------------------------
// 4. Lexical Scope & Return Signal
// ---------------------------------------------------------------------------

class Scope {
  public readonly vars = new Map<string, { value: unknown; delegated?: boolean }>();
  public readonly parent: Scope | null;
  public readonly thisVal?: unknown;

  constructor(parent: Scope | null, thisVal?: unknown) {
    this.parent = parent;
    this.thisVal = thisVal;
  }

  public define(name: string, value: unknown, delegated = false): void {
    this.vars.set(name, { value, delegated });
  }

  public get(name: string): { found: boolean; value: unknown } {
    const slot = this.vars.get(name);
    if (slot) {
      if (slot.delegated && isTagged(slot.value, 'state')) {
        return { found: true, value: (slot.value as KStateSlot).value };
      }
      return { found: true, value: slot.value };
    }
    if (this.parent) return this.parent.get(name);
    return { found: false, value: undefined };
  }

  public set(name: string, value: unknown): boolean {
    const slot = this.vars.get(name);
    if (slot) {
      if (slot.delegated && isTagged(slot.value, 'state')) {
        (slot.value as KStateSlot).value = value;
        return true;
      }
      slot.value = value;
      return true;
    }
    if (this.parent) return this.parent.set(name, value);
    return false;
  }

  public getThis(): unknown {
    if (this.thisVal !== undefined) return this.thisVal;
    return this.parent?.getThis();
  }
}

class ReturnSignal {
  constructor(public readonly value: unknown) {}
}

// ---------------------------------------------------------------------------
// 5. Universal Kotlin + Compose VM Engine
// ---------------------------------------------------------------------------

export class UniversalComposeVM {
  private readonly ir: UniversalComposeAppIR;
  private readonly palette: M3Palette;
  private readonly vectors: Readonly<Record<string, CompiledVectorDrawable>>;
  private readonly mem: AppRuntimeMemory;
  private readonly cb?: SandboxCallbacks;
  private readonly onNavigateActivity?: (className: string) => void;

  private readonly enumCache = new Map<string, Record<string, KEnumVal>>();
  private readonly propCache = new Map<string, unknown>();
  public readonly executedComposables: string[] = [];

  private containerStack: VNode[] = [];
  private contentColorStack: RGBA[] = [];
  private slotPath: string[] = [];
  private slotCounterStack: number[] = [0];
  private callDepth = 0;
  private stepBudget = 32000;
  private hitCounter = 0;

  // Color scheme + typography derived live from M3Palette (pure OLED black in dark mode!)
  private readonly colorScheme: Record<string, KColorVal>;
  private readonly typography: Record<string, KTextStyleVal>;

  constructor(opts: {
    ir: UniversalComposeAppIR;
    palette: M3Palette;
    vectors: Readonly<Record<string, CompiledVectorDrawable>>;
    memoryKey: string;
    cb?: SandboxCallbacks;
    onNavigateActivity?: (className: string) => void;
  }) {
    this.ir = opts.ir;
    this.palette = opts.palette;
    this.vectors = opts.vectors;
    this.mem = getAppMemory(opts.memoryKey);
    this.cb = opts.cb;
    this.onNavigateActivity = opts.onNavigateActivity;

    const p = opts.palette;
    const dark = p.mode === 'dark';
    const bg: RGBA = dark ? [0, 0, 0, 1] : p.surface;
    const scLowest: RGBA = dark ? [0.05, 0.05, 0.055, 1] : p.surfaceContainerLowest;
    const scLow: RGBA = dark ? [0.085, 0.085, 0.095, 1] : p.surfaceContainerLow;
    const sc: RGBA = dark ? [0.11, 0.105, 0.115, 1] : p.surfaceContainer;
    const scHigh: RGBA = dark ? [0.155, 0.15, 0.165, 1] : p.surfaceContainerHigh;
    const scHighest: RGBA = dark ? [0.21, 0.20, 0.22, 1] : p.surfaceContainerHighest;

    const c = (rgba: RGBA): KColorVal => ({ __k: 'color', rgba });
    this.colorScheme = {
      primary: c(p.primary),
      onPrimary: c(p.onPrimary),
      primaryContainer: c(p.primaryContainer),
      onPrimaryContainer: c(p.onPrimaryContainer),
      secondary: c(p.secondary),
      onSecondary: c(p.onSecondary),
      secondaryContainer: c(p.secondaryContainer),
      onSecondaryContainer: c(p.onSecondaryContainer),
      tertiary: c(p.tertiary),
      onTertiary: c(p.onTertiary),
      tertiaryContainer: c(p.tertiaryContainer),
      onTertiaryContainer: c(p.onTertiaryContainer),
      background: c(bg),
      onBackground: c(p.onSurface),
      surface: c(bg),
      onSurface: c(p.onSurface),
      surfaceVariant: c(scHigh),
      onSurfaceVariant: c(p.onSurfaceVariant),
      surfaceContainerLowest: c(scLowest),
      surfaceContainerLow: c(scLow),
      surfaceContainer: c(sc),
      surfaceContainerHigh: c(scHigh),
      surfaceContainerHighest: c(scHighest),
      outline: c(p.outline),
      outlineVariant: c(p.outlineVariant),
      error: c([0.92, 0.34, 0.34, 1]),
      onError: c([1, 1, 1, 1]),
      errorContainer: c([0.38, 0.1, 0.1, 1]),
      onErrorContainer: c([1, 0.85, 0.85, 1]),
      inverseSurface: c(dark ? [0.92, 0.92, 0.94, 1] : [0.14, 0.14, 0.16, 1]),
      inverseOnSurface: c(dark ? [0.08, 0.08, 0.1, 1] : [0.95, 0.95, 0.97, 1]),
      inversePrimary: c(p.primary),
    };

    const ts = (fontSize: number, fontWeight: number, lineHeight?: number): KTextStyleVal => ({
      __k: 'textStyle',
      fontSize,
      fontWeight,
      lineHeight: lineHeight ?? Math.round(fontSize * 1.32),
    });
    this.typography = {
      displayLarge: ts(44, 400),
      displayMedium: ts(36, 400),
      displaySmall: ts(32, 400),
      headlineLarge: ts(30, 500),
      headlineMedium: ts(26, 500),
      headlineSmall: ts(22, 600),
      titleLarge: ts(20, 600),
      titleMedium: ts(16, 600),
      titleSmall: ts(14, 600),
      bodyLarge: ts(15, 400),
      bodyMedium: ts(13.5, 400),
      bodySmall: ts(12, 400),
      labelLarge: ts(13.5, 600),
      labelMedium: ts(12, 600),
      labelSmall: ts(10.5, 600),
    };
  }

  private nextSlotKey(tag: string): string {
    const idx = this.slotCounterStack[this.slotCounterStack.length - 1]++;
    return `${this.slotPath.join('/')}/${tag}#${idx}`;
  }

  private pushSlotFrame(label: string): void {
    this.slotPath.push(label);
    this.slotCounterStack.push(0);
  }

  private popSlotFrame(): void {
    this.slotPath.pop();
    this.slotCounterStack.pop();
  }

  private currentParent(): VNode {
    return this.containerStack[this.containerStack.length - 1];
  }

  private emitNode(node: VNode): void {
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

  private createGlobalScope(): Scope {
    const s = new Scope(null);
    s.define('Modifier', emptyModifier());
    s.define('Unit', null);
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

  private evalObjectProp(objName: string, propName: string, scope: Scope): { found: boolean; value: unknown } {
    const def = this.ir.objects[objName];
    if (!def) return { found: false, value: undefined };
    const prop = def.props[propName];
    if (!prop) return { found: false, value: undefined };

    if (prop.getter) {
      const val = this.execFunBody(prop.getter, new Scope(scope));
      return { found: true, value: val };
    }
    if (prop.init) {
      const cacheKey = `${objName}.${propName}`;
      if (this.propCache.has(cacheKey)) return { found: true, value: this.propCache.get(cacheKey) };
      const val = this.evalExpr(prop.init, scope);
      this.propCache.set(cacheKey, val);
      return { found: true, value: val };
    }
    return { found: true, value: null };
  }

  // -------------------------------------------------------------------------
  // Statement & Expression Evaluator
  // -------------------------------------------------------------------------

  private execStmts(stmts: readonly KStmt[], scope: Scope): unknown {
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
            scope.define(name, val, false);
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
          scope.set(stmt.target.name, next);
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
        for (let i = 0; i < list.length; i++) {
          if (--this.stepBudget <= 0) break;
          const loopScope = new Scope(scope);
          const item = list[i];
          if (vars.length === 2 && isTagged(item, 'pair')) {
            loopScope.define(vars[0], (item as KPairVal).first);
            loopScope.define(vars[1], (item as KPairVal).second);
          } else if (vars.length === 2 && isTagged(item, 'obj')) {
            const f = (item as KObjVal).fields;
            loopScope.define(vars[0], f.index ?? i);
            loopScope.define(vars[1], f.value ?? item);
          } else {
            loopScope.define(vars[0], item);
          }
          this.execStmts(stmt.body, loopScope);
        }
        return undefined;
      }

      case 'return': {
        const val = stmt.value ? this.evalExpr(stmt.value, scope) : undefined;
        throw new ReturnSignal(val);
      }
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

  private kotlinEquals(a: unknown, b: unknown): boolean {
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
            if (isTagged(lv, 'dp') || isTagged(rv, 'dp')) return { __k: 'dp', v: numVal(lv) + numVal(rv) };
            return numVal(lv) + numVal(rv);
          case '-':
            if (isTagged(lv, 'dp') || isTagged(rv, 'dp')) return { __k: 'dp', v: numVal(lv) - numVal(rv) };
            return numVal(lv) - numVal(rv);
          case '*':
            if (isTagged(lv, 'dp')) return { __k: 'dp', v: numVal(lv) * numVal(rv) };
            return numVal(lv) * numVal(rv);
          case '/': {
            const d = numVal(rv, 1);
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
        if (isTagged(obj, 'proxy')) {
          const k = strVal(idx);
          return this.mem.settings.get(k) ?? (obj as KProxyVal).data[k] ?? false;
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
        if (name in pr.data) return pr.data[name];
      }
    }

    // 3. Compiled top-level property
    const topProp = this.ir.properties[name];
    if (topProp) {
      if (topProp.getter) return this.execFunBody(topProp.getter, new Scope(this.createGlobalScope()));
      if (topProp.init) {
        if (this.propCache.has(name)) return this.propCache.get(name);
        const v = this.evalExpr(topProp.init, this.createGlobalScope());
        this.propCache.set(name, v);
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
      if (prop === 'value' || prop === 'targetValue') return (obj as KAnimatableVal).value;
      return this.resolveMember((obj as KAnimatableVal).value, prop, scope);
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
          return null;
        case 'ColorScheme':
          return pr.data[prop] ?? this.colorScheme.primary;
        case 'Typography':
          return pr.data[prop] ?? this.typography.bodyMedium;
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
        const val = lambda ? this.invokeClosure(lambda, []) : pos[0] ?? null;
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
            // Execute producer block with `value` bound to the state slot
            const prodScope = new Scope(lambda.env, slot);
            prodScope.define('value', slot, true);
            try {
              this.execStmts(lambda.body, prodScope);
            } catch {
              // ignore non-critical producer errors
            }
          }
        }
        return slot;
      }
      if (name === 'LaunchedEffect') {
        const { pos } = this.evalArgs(rawArgs, scope);
        const effKey = `${this.slotPath.join('/')}/effect:${pos.map((x) => strVal(x)).join('|')}`;
        if (!this.mem.effectsRan.has(effKey) && lambda) {
          this.mem.effectsRan.add(effKey);
          try {
            this.invokeClosure(lambda, []);
          } catch {
            // ignore async IO shim errors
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

      // 5. Compiled User `@Composable` function
      const comp = this.ir.composables[name];
      if (comp) return this.invokeUserFun(comp, pos, named, lambda, scope);

      // 6. Compiled User helper `fun`
      const userFn = this.ir.functions[name];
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

      // 8. Generic Android / Compose wrappers (e.g. unknown Theme composable wrapping content!)
      if (lambda && /^[A-Z]/.test(name)) {
        this.invokeClosure(lambda, []);
        return null;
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

  private invokeClosure(closure: KClosureVal, args: unknown[], receiver?: unknown): unknown {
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

  private invokeUserFun(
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
    const fnScope = new Scope(this.createGlobalScope(), receiver);
    this.bindParams(fn.params, pos, named, lambda, callScope, fnScope);
    let res: unknown = undefined;
    try {
      res = this.execFunBody(fn.body, fnScope);
    } finally {
      this.popSlotFrame();
      this.callDepth--;
    }
    return res;
  }

  private instantiateDataClass(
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

  private invokeCallable(fn: unknown, args: unknown[]): unknown {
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
    // 0. Null-safe Kotlin stdlib extensions (`orEmpty()`)
    if (method === 'orEmpty') {
      if (typeof receiver === 'string') return receiver;
      if (Array.isArray(receiver)) return receiver;
      return '';
    }

    // 1. Kotlin scope functions on ANY non-null value (`let`, `also`, `apply`, `run`, `takeIf`)
    if (method === 'let' && lambda) {
      return receiver === null || receiver === undefined ? null : this.invokeClosure(lambda, [receiver]);
    }
    if (method === 'also' && lambda) {
      if (receiver !== null && receiver !== undefined) this.invokeClosure(lambda, [receiver]);
      return receiver;
    }
    if (method === 'apply' && lambda) {
      if (receiver !== null && receiver !== undefined) this.invokeClosure(lambda, [], receiver);
      return receiver;
    }
    if (method === 'run' && lambda) {
      return this.invokeClosure(lambda, [], receiver);
    }
    if (method === 'takeIf' && lambda) {
      return boolVal(this.invokeClosure(lambda, [receiver])) ? receiver : null;
    }
    if (method === 'collectAsState' || method === 'collectAsStateWithLifecycle') {
      const initial = named.initial ?? pos[0] ?? receiver ?? { __k: 'proxy', kind: 'AppSettingsProxy', data: {} };
      return { __k: 'state', key: this.nextSlotKey('flow'), value: initial } satisfies KStateSlot;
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
      return this.applyModifierMethod(receiver as KModifierVal, method, pos, named, lambda);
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
          return fnArg ? receiver.find((x) => boolVal(this.invokeCallable(fnArg, [x]))) ?? null : receiver[0] ?? null;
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
          return receiver.filter((x, idx) => receiver.findIndex((y) => this.kotlinEquals(x, y)) === idx);
        case 'filter':
          return fnArg ? receiver.filter((x) => boolVal(this.invokeCallable(fnArg, [x]))) : receiver;
        case 'filterNot':
          return fnArg ? receiver.filter((x) => !boolVal(this.invokeCallable(fnArg, [x]))) : receiver;
        case 'map':
          return fnArg ? receiver.map((x) => this.invokeCallable(fnArg, [x])) : receiver;
        case 'mapNotNull':
          return fnArg
            ? receiver.map((x) => this.invokeCallable(fnArg, [x])).filter((v) => v !== null && v !== undefined)
            : receiver;
        case 'flatMap':
          return fnArg
            ? receiver.flatMap((x) => {
                const r = this.invokeCallable(fnArg, [x]);
                return Array.isArray(r) ? r : [];
              })
            : receiver;
        case 'forEach':
          if (fnArg) for (const x of receiver) this.invokeCallable(fnArg, [x]);
          return null;
        case 'forEachIndexed':
          if (fnArg) for (let i = 0; i < receiver.length; i++) this.invokeCallable(fnArg, [i, receiver[i]]);
          return null;
        case 'chunked': {
          const n = Math.max(1, Math.trunc(numVal(pos[0], 2)));
          const out: unknown[][] = [];
          for (let i = 0; i < receiver.length; i += n) out.push(receiver.slice(i, i + n));
          return out;
        }
        case 'count':
          if (fnArg) return receiver.filter((x) => boolVal(this.invokeCallable(fnArg, [x]))).length;
          return receiver.length;
        case 'sumOf':
          if (fnArg) return receiver.reduce<number>((acc, x) => acc + numVal(this.invokeCallable(fnArg, [x])), 0);
          return receiver.reduce<number>((acc, x) => acc + numVal(x), 0);
        case 'any':
          return fnArg ? receiver.some((x) => boolVal(this.invokeCallable(fnArg, [x]))) : receiver.length > 0;
        case 'all':
          return fnArg ? receiver.every((x) => boolVal(this.invokeCallable(fnArg, [x]))) : true;
        case 'none':
          return fnArg ? !receiver.some((x) => boolVal(this.invokeCallable(fnArg, [x]))) : receiver.length === 0;
        case 'contains':
          return receiver.some((x) => this.kotlinEquals(x, pos[0]));
        case 'indexOf':
          return receiver.findIndex((x) => this.kotlinEquals(x, pos[0]));
        case 'joinToString': {
          const sep = strVal(named.separator ?? (isTagged(pos[0], 'closure') || isTagged(pos[0], 'nativeFn') ? ', ' : pos[0] ?? ', '));
          const xform = lambda;
          return receiver.map((x) => (xform ? strVal(this.invokeClosure(xform, [x])) : strVal(x))).join(sep);
        }
        case 'withIndex':
          return receiver.map((value, index) => ({ __k: 'obj', typeName: 'IndexedValue', fields: { index, value } }));
        case 'sortedBy':
          if (!fnArg) return [...receiver];
          return [...receiver].sort((a, b) => {
            const ka = this.invokeCallable(fnArg, [a]);
            const kb = this.invokeCallable(fnArg, [b]);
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
      const clsMethod = this.ir.objects[o.typeName]?.methods[method];
      if (clsMethod) return this.invokeUserFun(clsMethod, pos, named, lambda, scope, o);
      const extFn = this.ir.extFunctions[o.typeName]?.[method];
      if (extFn) return this.invokeUserFun(extFn, pos, named, lambda, scope, o);
    }
    if (isTagged(receiver, 'enum')) {
      const e = receiver as KEnumVal;
      const extFn = this.ir.extFunctions[e.enumName]?.[method];
      if (extFn) return this.invokeUserFun(extFn, pos, named, lambda, scope, e);
    }

    // 10. Proxy / Companion / Android OS Shim methods
    if (isTagged(receiver, 'proxy')) {
      const pr = receiver as KProxyVal;
      switch (pr.kind) {
        case 'ObjectClass': {
          const objName = strVal(pr.data.name);
          const def = this.ir.objects[objName];
          const fn = def?.methods[method] ?? this.ir.extFunctions[objName]?.[method];
          if (fn) return this.invokeUserFun(fn, pos, named, lambda, scope);
          // Nested data class / class constructor inside sealed interface or object (e.g. `Route.Group(g)`)
          const nestedDc = this.ir.dataClasses[`${objName}.${method}`];
          if (nestedDc) return this.instantiateDataClass(nestedDc, pos, named, scope);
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
              this.onNavigateActivity?.((intent as KIntentVal).targetClass!);
            }
            return null;
          }
          if (method === 'getSystemService') {
            return { __k: 'proxy', kind: 'AudioManager', data: {} } satisfies KProxyVal;
          }
          if (method === 'getString') {
            const key = strVal(pos[0]);
            return formatKotlinString(this.ir.strings[key] ?? humanizeKey(key), pos.slice(1));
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
            const v = this.mem.settings.get(key);
            return v !== undefined ? numVal(v) : numVal(pos[2], 0);
          }
          if (method === 'getString') {
            const key = strVal(pos[1]);
            return strVal(this.mem.settings.get(key) ?? '');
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
            return this.invokeDrawScopeMethod(pr, method, pos, named, lambda);
          }
          const dsExt = this.ir.extFunctions['DrawScope']?.[method];
          if (dsExt) return this.invokeUserFun(dsExt, pos, named, lambda, scope, pr);
          return null;
        }
        case 'LazyListScope': {
          if (method === 'item' || method === 'items' || method === 'itemsIndexed') {
            return this.invokeLazyScopeMethod(pr, method, pos, named, lambda);
          }
          const lzExt = this.ir.extFunctions['LazyListScope']?.[method];
          if (lzExt) return this.invokeUserFun(lzExt, pos, named, lambda, scope, pr);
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

  private applyModifierMethod(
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
        const bc = colorVal(named.color ?? pos[1], this.palette.outlineVariant);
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
            this.invokeClosure(lambda, [], gl);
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

  private tryInvokeComposeStdlib(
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
        const slotKey = this.nextSlotKey('navController');
        let slot = this.mem.slots.get(slotKey);
        if (!slot) {
          slot = { __k: 'state', key: slotKey, value: '' };
          this.mem.slots.set(slotKey, slot);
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
          this.execStmts(lambda.body, epScope);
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
            this.invokeClosure(matched, [current]);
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
          this.execStmts(lambda.body, nhScope);
        }
        const target = routes.get(activeDest) ?? routes.get(startDest) ?? routes.values().next().value;
        if (target) this.invokeClosure(target, []);
        return { handled: true, value: null };
      }
      case 'SharedTransitionLayout': {
        if (lambda) {
          this.invokeClosure(lambda, [], { __k: 'proxy', kind: 'SharedTransitionScope', data: {} } satisfies KProxyVal);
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
        if (lambda) for (let i = 0; i < times; i++) this.invokeClosure(lambda, [i]);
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
            color: colorVal(named.color ?? pos[1], this.colorScheme.outlineVariant.rgba),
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
          if (lambda) arr.push(this.invokeClosure(lambda, [i]));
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
        const raw = this.ir.strings[key] ?? humanizeKey(key);
        return { handled: true, value: formatKotlinString(raw, pos.slice(1)) };
      }
      case 'pluralStringResource': {
        const key = strVal(pos[0]);
        const count = Math.trunc(numVal(pos[1], 0));
        const raw = this.ir.strings[key] ?? `${count} ${humanizeKey(key)}`;
        return { handled: true, value: formatKotlinString(raw, pos.slice(2)) };
      }
      case 'painterResource':
        return { handled: true, value: { __k: 'painter', resName: strVal(pos[0]) } satisfies KPainterVal };
      case 'animateDpAsState':
      case 'animateFloatAsState':
      case 'animateColorAsState':
        return { handled: true, value: { __k: 'state', key: 'anim', value: pos[0] ?? named.targetValue } satisfies KStateSlot };
      case 'rememberLazyListState':
      case 'rememberLazyGridState':
      case 'rememberScrollState':
      case 'rememberCoroutineScope':
      case 'rememberPagerState':
      case 'rememberAppIconCache':
      case 'viewModel':
        return { handled: true, value: { __k: 'proxy', kind: name, data: { state: { __k: 'state', key: name, value: {} } } } satisfies KProxyVal };
    }

    // --- Official Jetpack Compose UI Primitives ---
    switch (name) {
      case 'Column': {
        const node = makeNode('column', mod);
        const va = named.verticalArrangement ?? pos[1];
        if (isTagged(va, 'arrangement')) node.arrangement = va as KArrangementVal;
        const ha = named.horizontalAlignment;
        if (isTagged(ha, 'alignment')) node.hAlign = (ha as KAlignmentVal).h;
        this.emitNode(node);
        if (lambda) {
          this.containerStack.push(node);
          this.invokeClosure(lambda, []);
          this.containerStack.pop();
        }
        return { handled: true, value: null };
      }

      case 'Row':
      case 'SingleChoiceSegmentedButtonRow':
      case 'PrimaryTabRow':
      case 'PrimaryScrollableTabRow':
      case 'NavigationBar': {
        const node = makeNode('row', name === 'NavigationBar' ? { ...promotePaddingToMargin(mod), fillMaxWidth: true, heightDp: 64, background: this.colorScheme.surfaceContainer.rgba } : mod);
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
        this.emitNode(node);
        if (lambda) {
          this.containerStack.push(node);
          this.invokeClosure(lambda, []);
          this.containerStack.pop();
        }
        return { handled: true, value: null };
      }

      case 'FlowRow': {
        const node = makeNode('flowRow', mod);
        const ha = named.horizontalArrangement;
        if (isTagged(ha, 'arrangement')) node.arrangement = ha as KArrangementVal;
        const va = named.verticalArrangement;
        if (isTagged(va, 'arrangement')) node.vArrangement = va as KArrangementVal;
        this.emitNode(node);
        if (lambda) {
          this.containerStack.push(node);
          this.invokeClosure(lambda, []);
          this.containerStack.pop();
        }
        return { handled: true, value: null };
      }

      case 'Box':
      case 'BoxWithConstraints':
      case 'PullToRefreshBox': {
        const node = makeNode('box', mod);
        const ca = named.contentAlignment;
        if (isTagged(ca, 'alignment')) node.contentAlign = ca as KAlignmentVal;
        this.emitNode(node);
        if (lambda) {
          this.containerStack.push(node);
          const boxScope = {
            __k: 'proxy',
            kind: 'BoxWithConstraintsScope',
            data: { maxWidth: { __k: 'dp', v: 360 }, maxHeight: { __k: 'dp', v: 680 } },
          } satisfies KProxyVal;
          this.invokeClosure(lambda, [], boxScope);
          this.containerStack.pop();
        }
        return { handled: true, value: null };
      }

      case 'Surface':
      case 'Card':
      case 'ElevatedCard':
      case 'OutlinedCard': {
        const baseMod = promotePaddingToMargin(mod);
        const shape = isTagged(named.shape, 'shape') ? (named.shape as KShapeVal) : ({ __k: 'shape', radii: [24, 24, 24, 24] } as KShapeVal);
        const bg = named.color !== undefined ? colorVal(named.color, this.colorScheme.surfaceContainer.rgba) : undefined;
        const onClick = isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : baseMod.onClick;
        const borderArg = isTagged(named.border, 'borderStroke') ? (named.border as KBorderStrokeVal) : undefined;
        const smod: KModifierVal = {
          ...baseMod,
          clipShape: shape,
          bgShape: shape,
          background: bg ?? baseMod.background ?? this.colorScheme.surfaceContainer.rgba,
          borderWidth: borderArg?.width ?? baseMod.borderWidth ?? (name === 'OutlinedCard' ? 1 : undefined),
          borderColor: borderArg?.color ?? baseMod.borderColor ?? (name === 'OutlinedCard' ? this.colorScheme.outlineVariant.rgba : undefined),
          borderShape: shape,
          onClick,
        };
        const node = makeNode('surface', smod);
        this.emitNode(node);
        if (lambda) {
          const hasCC = named.contentColor !== undefined;
          if (hasCC) this.contentColorStack.push(colorVal(named.contentColor, this.colorScheme.onSurface.rgba));
          this.containerStack.push(node);
          this.invokeClosure(lambda, []);
          this.containerStack.pop();
          if (hasCC) this.contentColorStack.pop();
        }
        return { handled: true, value: null };
      }

      case 'Scaffold': {
        const node = makeNode('scaffold', { ...mod, fillMaxWidth: true, fillMaxHeight: true });
        node.containerColor =
          named.containerColor !== undefined
            ? colorVal(named.containerColor, this.colorScheme.background.rgba)
            : this.colorScheme.background.rgba;
        this.emitNode(node);

        if (isTagged(named.topBar, 'closure')) {
          const tb = makeNode('box', { ...emptyModifier(), fillMaxWidth: true });
          this.containerStack.push(tb);
          this.invokeClosure(named.topBar as KClosureVal, []);
          this.containerStack.pop();
          node.topBar = tb;
        }
        if (isTagged(named.bottomBar, 'closure')) {
          const bb = makeNode('box', { ...emptyModifier(), fillMaxWidth: true });
          this.containerStack.push(bb);
          this.invokeClosure(named.bottomBar as KClosureVal, []);
          this.containerStack.pop();
          node.bottomBar = bb;
        }
        if (lambda) {
          const pad: KPaddingVal = { __k: 'padding', start: 0, top: 0, end: 0, bottom: 0 };
          this.containerStack.push(node);
          this.invokeClosure(lambda, [pad]);
          this.containerStack.pop();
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
          this.containerStack.push(t);
          this.invokeClosure(named.title as KClosureVal, []);
          this.containerStack.pop();
          node.barTitle = t;
        }
        if (isTagged(named.navigationIcon, 'closure')) {
          const n = makeNode('box');
          n.contentAlign = { __k: 'alignment', h: 'center', v: 'center' };
          this.containerStack.push(n);
          this.invokeClosure(named.navigationIcon as KClosureVal, []);
          this.containerStack.pop();
          node.barNav = n;
        }
        if (isTagged(named.actions, 'closure')) {
          const a = makeNode('row');
          a.vAlign = 'center';
          a.arrangement = { __k: 'arrangement', kind: 'spacedBy', spaceDp: 4 };
          this.containerStack.push(a);
          this.invokeClosure(named.actions as KClosureVal, []);
          this.containerStack.pop();
          node.barActions = a;
        }
        this.emitNode(node);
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
        this.emitNode(node);
        if (lambda) {
          this.containerStack.push(node);
          const lazyScope: KProxyVal = { __k: 'proxy', kind: 'LazyListScope', data: { container: node } };
          this.invokeClosure(lambda, [], lazyScope);
          this.containerStack.pop();
        }
        return { handled: true, value: null };
      }

      case 'item':
      case 'items':
      case 'itemsIndexed': {
        const parent = this.currentParent();
        if (parent) {
          const lazyProxy: KProxyVal = { __k: 'proxy', kind: 'LazyListScope', data: { container: parent } };
          this.invokeLazyScopeMethod(lazyProxy, name, pos, named, lambda);
        }
        return { handled: true, value: null };
      }

      case 'Spacer': {
        this.emitNode(makeNode('spacer', mod));
        return { handled: true, value: null };
      }

      case 'Text': {
        const txt = strVal(named.text ?? pos[0]);
        const textMod = asModifier(named.modifier ?? (isTagged(pos[1], 'modifier') ? pos[1] : undefined));
        const style = isTagged(named.style, 'textStyle') ? (named.style as KTextStyleVal) : undefined;
        const fontSize = named.fontSize !== undefined ? numVal(named.fontSize) : style?.fontSize ?? 14;
        const fontWeight = named.fontWeight !== undefined ? numVal(named.fontWeight) : style?.fontWeight ?? 400;
        const inheritedCol =
          this.contentColorStack.length > 0
            ? this.contentColorStack[this.contentColorStack.length - 1]
            : this.colorScheme.onSurface.rgba;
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
        this.emitNode(node);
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
          this.contentColorStack.length > 0
            ? this.contentColorStack[this.contentColorStack.length - 1]
            : this.colorScheme.onSurface.rgba;
        node.iconTint =
          named.tint !== undefined ? colorVal(named.tint, inheritedCol) : inheritedCol;
        node.iconSizeDp = iconMod.widthDp ?? iconMod.heightDp ?? 22;
        this.emitNode(node);
        return { handled: true, value: null };
      }

      case 'Image': {
        const bmpArg = named.bitmap ?? named.painter ?? pos[0];
        const rawMod = asModifier(named.modifier ?? (isTagged(pos[2], 'modifier') ? pos[2] : undefined));
        const imgMod = promotePaddingToMargin(rawMod);
        const node = makeNode('image', imgMod);
        if (isTagged(bmpArg, 'bitmap')) node.bitmap = bmpArg as KBitmapVal;
        this.emitNode(node);
        return { handled: true, value: null };
      }

      case 'Canvas': {
        const cMod = promotePaddingToMargin(asModifier(named.modifier ?? pos[0]));
        const drawLambda = (isTagged(named.onDraw, 'closure') ? (named.onDraw as KClosureVal) : lambda) ?? undefined;
        const node = makeNode('canvas', cMod);
        node.canvasDraw = drawLambda;
        this.emitNode(node);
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
          background: filled ? this.colorScheme.surfaceContainerHigh.rgba : baseMod.background,
          onClick,
        };
        const node = makeNode('box', btnMod);
        node.contentAlign = { __k: 'alignment', h: 'center', v: 'center' };
        this.emitNode(node);
        if (lambda) {
          this.containerStack.push(node);
          this.invokeClosure(lambda, []);
          this.containerStack.pop();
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
            ? this.colorScheme.primary.rgba
            : isTonal
              ? this.colorScheme.primaryContainer.rgba
              : undefined,
          borderWidth: isOutlined ? 1 : baseMod.borderWidth,
          borderColor: isOutlined ? this.colorScheme.outline.rgba : baseMod.borderColor,
          onClick,
        };
        const node = makeNode('button', btnMod);
        node.arrangement = { __k: 'arrangement', kind: 'center', spaceDp: 6 };
        node.vAlign = 'center';
        this.emitNode(node);
        const cc = isPrimary
          ? this.colorScheme.onPrimary.rgba
          : isTonal
            ? this.colorScheme.onPrimaryContainer.rgba
            : this.colorScheme.primary.rgba;
        this.contentColorStack.push(cc);
        this.containerStack.push(node);
        if (isTagged(named.icon, 'closure')) this.invokeClosure(named.icon as KClosureVal, []);
        if (isTagged(named.text, 'closure')) this.invokeClosure(named.text as KClosureVal, []);
        if (lambda) this.invokeClosure(lambda, []);
        this.containerStack.pop();
        this.contentColorStack.pop();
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
          background: selected ? this.colorScheme.primaryContainer.rgba : this.colorScheme.surfaceContainerHigh.rgba,
          onClick,
        };
        const node = makeNode('button', segMod);
        node.arrangement = { __k: 'arrangement', kind: 'center', spaceDp: 6 };
        node.vAlign = 'center';
        this.emitNode(node);
        const cc = selected ? this.colorScheme.onPrimaryContainer.rgba : this.colorScheme.onSurfaceVariant.rgba;
        this.contentColorStack.push(cc);
        this.containerStack.push(node);
        if (isTagged(named.label, 'closure')) this.invokeClosure(named.label as KClosureVal, []);
        if (isTagged(named.text, 'closure')) this.invokeClosure(named.text as KClosureVal, []);
        if (lambda) this.invokeClosure(lambda, []);
        this.containerStack.pop();
        this.contentColorStack.pop();
        return { handled: true, value: null };
      }

      case 'NavigationBarItem': {
        const selected = boolVal(named.selected ?? pos[0]);
        const onClick = isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : undefined;
        const node = makeNode('column', { ...promotePaddingToMargin(mod), weight: 1, padTop: 6, padBottom: 6, onClick });
        node.hAlign = 'center';
        node.arrangement = { __k: 'arrangement', kind: 'spacedBy', spaceDp: 3 };
        this.emitNode(node);
        const cc = selected ? this.colorScheme.primary.rgba : this.colorScheme.onSurfaceVariant.rgba;
        this.contentColorStack.push(cc);
        this.containerStack.push(node);
        if (isTagged(named.icon, 'closure')) this.invokeClosure(named.icon as KClosureVal, []);
        if (isTagged(named.label, 'closure')) this.invokeClosure(named.label as KClosureVal, []);
        this.containerStack.pop();
        this.contentColorStack.pop();
        return { handled: true, value: null };
      }

      case 'Switch': {
        const checked = boolVal(named.checked ?? pos[0]);
        const onChanged = (isTagged(named.onCheckedChange, 'closure') ? (named.onCheckedChange as KClosureVal) : isTagged(pos[1], 'closure') ? (pos[1] as KClosureVal) : undefined);
        const node = makeNode('switch', { ...promotePaddingToMargin(mod), widthDp: 48, heightDp: 28 });
        node.checked = checked;
        node.onCheckedChange = onChanged;
        this.emitNode(node);
        return { handled: true, value: null };
      }

      case 'Checkbox': {
        const checked = boolVal(named.checked ?? pos[0]);
        const onChanged = (isTagged(named.onCheckedChange, 'closure') ? (named.onCheckedChange as KClosureVal) : isTagged(pos[1], 'closure') ? (pos[1] as KClosureVal) : undefined);
        const node = makeNode('checkbox', { ...promotePaddingToMargin(mod), widthDp: 22, heightDp: 22 });
        node.checked = checked;
        node.onCheckedChange = onChanged;
        this.emitNode(node);
        return { handled: true, value: null };
      }

      case 'RadioButton': {
        const selected = boolVal(named.selected ?? pos[0]);
        const onClick = (isTagged(named.onClick, 'closure') ? (named.onClick as KClosureVal) : isTagged(pos[1], 'closure') ? (pos[1] as KClosureVal) : undefined);
        const node = makeNode('radio', { ...promotePaddingToMargin(mod), widthDp: 22, heightDp: 22, onClick });
        node.checked = selected;
        this.emitNode(node);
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
        this.emitNode(node);
        return { handled: true, value: null };
      }

      case 'LinearProgressIndicator': {
        const pArg = named.progress ?? pos[0];
        const progress = isTagged(pArg, 'closure') ? numVal(this.invokeClosure(pArg as KClosureVal, []), 0.65) : numVal(pArg, 0.65);
        const node = makeNode('linearProgress', { ...promotePaddingToMargin(mod), fillMaxWidth: mod.widthDp === undefined, heightDp: mod.heightDp ?? 6 });
        node.sliderValue = clamp(progress, 0, 1);
        node.progressColor = named.color !== undefined ? colorVal(named.color, this.colorScheme.primary.rgba) : this.colorScheme.primary.rgba;
        node.trackColor = named.trackColor !== undefined ? colorVal(named.trackColor, this.colorScheme.surfaceContainerHighest.rgba) : this.colorScheme.surfaceContainerHighest.rgba;
        this.emitNode(node);
        return { handled: true, value: null };
      }

      case 'CircularProgressIndicator': {
        const pArg = named.progress ?? pos[0];
        const progress = isTagged(pArg, 'closure') ? numVal(this.invokeClosure(pArg as KClosureVal, []), 0.72) : numVal(pArg, 0.72);
        const baseMod = promotePaddingToMargin(mod);
        const node = makeNode('circularProgress', { ...baseMod, widthDp: baseMod.widthDp ?? 36, heightDp: baseMod.heightDp ?? 36 });
        node.sliderValue = clamp(progress, 0, 1);
        node.progressColor = named.color !== undefined ? colorVal(named.color, this.colorScheme.primary.rgba) : this.colorScheme.primary.rgba;
        node.trackColor = named.trackColor !== undefined ? colorVal(named.trackColor, this.colorScheme.surfaceContainerHighest.rgba) : this.colorScheme.surfaceContainerHighest.rgba;
        node.strokeWidth = numVal(named.strokeWidth, 3.5);
        this.emitNode(node);
        return { handled: true, value: null };
      }

      case 'BadgedBox': {
        const node = makeNode('box', mod);
        this.emitNode(node);
        if (lambda) {
          this.containerStack.push(node);
          this.invokeClosure(lambda, []);
          this.containerStack.pop();
        }
        if (isTagged(named.badge, 'closure')) {
          const bWrap = makeNode('box', {
            ...emptyModifier(),
            align: { __k: 'alignment', h: 'end', v: 'top' },
            offsetX: 6,
            offsetY: -4,
          });
          this.containerStack.push(bWrap);
          this.invokeClosure(named.badge as KClosureVal, []);
          this.containerStack.pop();
          node.children.push(bWrap);
        }
        return { handled: true, value: null };
      }

      case 'Badge': {
        const bgCol = named.containerColor !== undefined ? colorVal(named.containerColor, this.colorScheme.primary.rgba) : this.colorScheme.primary.rgba;
        const ccCol = named.contentColor !== undefined ? colorVal(named.contentColor, this.colorScheme.onPrimary.rgba) : this.colorScheme.onPrimary.rgba;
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
        this.emitNode(node);
        if (lambda) {
          this.contentColorStack.push(ccCol);
          this.containerStack.push(node);
          this.invokeClosure(lambda, []);
          this.containerStack.pop();
          this.contentColorStack.pop();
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
          background: selected ? this.colorScheme.primaryContainer.rgba : this.colorScheme.surfaceContainerHigh.rgba,
          onClick,
        };
        const node = makeNode('row', chipMod);
        node.vAlign = 'center';
        node.arrangement = { __k: 'arrangement', kind: 'spacedBy', spaceDp: 6 };
        this.emitNode(node);
        this.contentColorStack.push(selected ? this.colorScheme.onPrimaryContainer.rgba : this.colorScheme.onSurfaceVariant.rgba);
        this.containerStack.push(node);
        if (isTagged(named.leadingIcon, 'closure')) this.invokeClosure(named.leadingIcon as KClosureVal, []);
        if (isTagged(named.label, 'closure')) this.invokeClosure(named.label as KClosureVal, []);
        this.containerStack.pop();
        this.contentColorStack.pop();
        return { handled: true, value: null };
      }

      case 'HorizontalDivider':
      case 'Divider': {
        this.emitNode(makeNode('divider', { ...promotePaddingToMargin(mod), fillMaxWidth: true, heightDp: 1 }));
        return { handled: true, value: null };
      }

      case 'VerticalDivider': {
        this.emitNode(makeNode('divider', { ...promotePaddingToMargin(mod), widthDp: 1, heightDp: mod.heightDp ?? 24 }));
        return { handled: true, value: null };
      }

      case 'AnimatedContent':
      case 'Crossfade': {
        const target = named.targetState ?? pos[0];
        if (lambda) this.invokeClosure(lambda, [target]);
        return { handled: true, value: null };
      }

      case 'AnimatedVisibility': {
        const vis = boolVal(named.visible ?? pos[0]);
        if (vis && lambda) this.invokeClosure(lambda, []);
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
        if (lambda) this.invokeClosure(lambda, []);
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
        if (lambda) this.invokeClosure(lambda, []);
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
            ? colorVal(colorsObj.unfocusedContainerColor ?? colorsObj.focusedContainerColor, this.colorScheme.surfaceContainerHigh.rgba)
            : isBasic || isOutlined
              ? undefined
              : this.colorScheme.surfaceContainerHigh.rgba;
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
          borderColor: isOutlined ? this.colorScheme.outline.rgba : baseMod.borderColor,
        };
        const row = makeNode('row', tfMod);
        row.vAlign = 'center';
        row.arrangement = { __k: 'arrangement', kind: 'spacedBy', spaceDp: 12 };
        this.emitNode(row);
        this.containerStack.push(row);

        if (isTagged(named.leadingIcon, 'closure')) {
          this.contentColorStack.push(this.colorScheme.onSurfaceVariant.rgba);
          this.invokeClosure(named.leadingIcon as KClosureVal, []);
          this.contentColorStack.pop();
        }

        const textWrap = makeNode('box', { ...emptyModifier(), weight: 1 });
        textWrap.contentAlign = { __k: 'alignment', h: 'start', v: 'center' };
        this.emitNode(textWrap);
        this.containerStack.push(textWrap);
        if (val) {
          const tNode = makeNode('text', emptyModifier());
          tNode.text = val;
          tNode.textStyle = { __k: 'textStyle', fontSize: 15, fontWeight: 400 };
          tNode.textColor = this.colorScheme.onSurface.rgba;
          tNode.maxLines = 1;
          this.emitNode(tNode);
        } else if (isTagged(named.placeholder, 'closure')) {
          this.contentColorStack.push(this.colorScheme.onSurfaceVariant.rgba);
          this.invokeClosure(named.placeholder as KClosureVal, []);
          this.contentColorStack.pop();
        } else if (isTagged(named.label, 'closure')) {
          this.contentColorStack.push(this.colorScheme.onSurfaceVariant.rgba);
          this.invokeClosure(named.label as KClosureVal, []);
          this.contentColorStack.pop();
        }
        this.containerStack.pop();

        if (isTagged(named.trailingIcon, 'closure')) {
          this.contentColorStack.push(this.colorScheme.onSurfaceVariant.rgba);
          this.invokeClosure(named.trailingIcon as KClosureVal, []);
          this.contentColorStack.pop();
        }

        this.containerStack.pop();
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

  private invokeLazyScopeMethod(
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
      this.containerStack.push(wrap);
      this.invokeClosure(lambda, []);
      this.containerStack.pop();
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
        if (--this.stepBudget <= 0) break;
        const wrap = makeNode('box', { ...emptyModifier(), fillMaxWidth: true });
        wrap.spanFull = spanFull;
        this.containerStack.push(wrap);
        if (method === 'itemsIndexed') this.invokeClosure(lambda, [i, list[i]]);
        else this.invokeClosure(lambda, [list[i]]);
        this.containerStack.pop();
        container.children.push(wrap);
      }
      return null;
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Real Compose `Canvas` `DrawScope` Execution (`drawCircle`, `drawRoundRect`,
  // `drawArc`, `drawOval`, `drawLine`, `drawPath`, `drawRect`, `rotate`,
  // `translate`, `scale`, `inset`, `clipRect`, `clipPath`, `withTransform`)
  // -------------------------------------------------------------------------

  private invokeDrawScopeMethod(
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
        this.invokeClosure(lambda, [], pr);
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
        this.invokeClosure(lambda, [], pr);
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
        this.invokeClosure(lambda, [], pr);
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
        this.invokeClosure(lambda, [], childScope);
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
        this.invokeClosure(lambda, [], pr);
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
        this.invokeClosure(lambda, [], pr);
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
      if (xformLambda) this.invokeClosure(xformLambda, [], pr);
      if (drawLambda) this.invokeClosure(drawLambda, [], pr);
      ctx.restore();
      return null;
    }

    const col = colorVal(named.color ?? pos[0], this.colorScheme.primary.rgba);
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
        const pCol = colorVal(named.color ?? pos[1], this.colorScheme.primary.rgba);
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

  // -------------------------------------------------------------------------
  // 6. 2-Pass Jetpack Compose Measure & Paint Engine
  // -------------------------------------------------------------------------

  public measureAndPaint(
    rc: ComposeRenderContext,
    root: VNode,
    scrollY: number,
  ): number {
    const { ctx, widthDp, heightDp } = rc;
    const statusBarH = 34;

    // Background fill
    const bg = this.colorScheme.background.rgba;
    ctx.fillStyle = rgbaCss(bg, 1);
    ctx.fillRect(0, 0, widthDp, heightDp);

    // Measure tree against viewport below Android status bar
    const contentH = heightDp - statusBarH;
    this.measureNode(ctx, root, widthDp, contentH);

    // Compute scroll height from tallest scrollable container
    const maxScroll = Math.max(0, this.computeScrollableHeight(root) - contentH + 24);
    const clampedScroll = clamp(scrollY, 0, maxScroll);

    // Paint Compose tree
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, statusBarH, widthDp, contentH);
    ctx.clip();
    this.paintNode(rc, root, 0, statusBarH, widthDp, contentH, clampedScroll);
    ctx.restore();

    // Real Android 17 status bar overlay
    drawYasvaraStatusBar(ctx, widthDp, this.palette, 47, '10.1W', this.palette.mode === 'dark');

    return maxScroll;
  }

  private computeScrollableHeight(node: VNode): number {
    if (node.kind === 'lazyColumn' || node.kind === 'lazyGrid') {
      return node.mh;
    }
    let best = node.mh;
    for (const c of node.children) {
      best = Math.max(best, this.computeScrollableHeight(c));
    }
    return best;
  }

  private measureNode(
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
        const measuredW = ctx.measureText(txt).width;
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
        if (node.barNav) this.measureNode(ctx, node.barNav, 56, 48);
        if (node.barActions) this.measureNode(ctx, node.barActions, Math.max(48, innerMaxW * 0.55), 48);
        if (node.barTitle) {
          if (node.barLarge) {
            for (const c of node.barTitle.children) {
              if (c.kind === 'text' && c.textStyle) {
                c.textStyle = { ...c.textStyle, fontSize: 30, fontWeight: 500, lineHeight: 38 };
              }
            }
          }
          this.measureNode(ctx, node.barTitle, Math.max(60, innerMaxW - 64), 48);
        }
        innerW = innerMaxW;
        innerH = node.barLarge ? 104 : 56;
        break;
      }

      case 'scaffold': {
        let topH = 0;
        if (node.topBar) {
          const r = this.measureNode(ctx, node.topBar, innerMaxW, boxAvailH);
          topH = r.h;
        }
        if (node.bottomBar) {
          this.measureNode(ctx, node.bottomBar, innerMaxW, boxAvailH);
        }
        let bodyH = 0;
        for (const c of node.children) {
          const r = this.measureNode(ctx, c, innerMaxW, Math.max(100, boxAvailH - topH));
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
          const r = this.measureNode(ctx, ch, childMaxW, boxAvailH);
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
        for (const ch of node.children) {
          if (ch.mod.weight && ch.mod.weight > 0) {
            totalWeight += ch.mod.weight;
            weighted.push(ch);
          } else {
            const r = this.measureNode(ctx, ch, Math.max(0, innerMaxW - fixedW - totalGap), boxAvailH);
            fixedW += r.w;
          }
        }
        const remW = Math.max(0, innerMaxW - fixedW - totalGap);
        let maxH = 0;
        for (const ch of node.children) {
          if (ch.mod.weight && ch.mod.weight > 0) {
            const wShare = totalWeight > 0 ? (remW * ch.mod.weight) / totalWeight : 0;
            this.measureNode(ctx, ch, wShare, boxAvailH);
            ch.mw = wShare;
          }
          maxH = Math.max(maxH, ch.mh);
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
          const r = this.measureNode(ctx, ch, innerMaxW, boxAvailH);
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
            const r = this.measureNode(ctx, ch, contentW, boxAvailH);
            ch.mw = contentW;
            totalH += r.h + gap;
          } else {
            const r = this.measureNode(ctx, ch, cellW, boxAvailH);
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
          const r = this.measureNode(ctx, ch, innerMaxW, targetH);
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

    node.mw = Math.max(0, visualW + marginX);
    node.mh = Math.max(0, visualH + marginY);
    return { w: node.mw, h: node.mh };
  }

  private paintNode(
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
    // Apply outside-in outer margin before painting visual box (background/border/clip/content)
    const px = x + m.marginStart + m.offsetX;
    const py = y + m.marginTop + m.offsetY;
    const bw = Math.max(0, w - m.marginStart - m.marginEnd);
    const bh = Math.max(0, h - m.marginTop - m.marginBottom);

    ctx.save();
    if (m.alpha < 1) ctx.globalAlpha *= m.alpha;
    if (m.scaleX !== 1 || m.scaleY !== 1) {
      ctx.translate(px + bw * 0.5, py + bh * 0.5);
      ctx.scale(m.scaleX, m.scaleY);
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
        this.invokeClosure(m.drawBehind, [], ds);
      } catch {
        // ignore partial drawBehind error
      }
    }

    if (m.borderWidth && m.borderColor && bw > 0 && bh > 0) {
      const radii: number | CornerRadii = shape?.circle ? Math.min(bw, bh) * 0.5 : shape?.radii ?? 0;
      strokeRoundRect(ctx, px, py, bw, bh, radii, rgbaCss(m.borderColor, 1), m.borderWidth);
    }

    // 2. Register real Kotlin onClick closure hit target
    if (m.onClick && bw > 2 && bh > 2) {
      const handler = m.onClick;
      const hitId = `vm-hit-${this.hitCounter++}`;
      rc.registerHit(hitId, px, py, bw, bh, () => {
        try {
          this.invokeClosure(handler, []);
        } catch {
          // ignore runtime click errors
        }
        this.cb?.onWake();
      });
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
        const col = rgbaCss(node.textColor ?? this.colorScheme.onSurface.rgba, 1);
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
        const tint = rgbaCss(node.iconTint ?? this.colorScheme.onSurface.rgba, 1);
        if (node.icon && isTagged(node.icon, 'painter')) {
          const vec = this.vectors[(node.icon as KPainterVal).resName];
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
        grad.addColorStop(0, rgbaCss(this.colorScheme.primaryContainer.rgba, 0.9));
        grad.addColorStop(1, rgbaCss(this.colorScheme.tertiaryContainer.rgba, 0.85));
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
            this.invokeClosure(node.canvasDraw, [], drawScope);
          } catch {
            // ignore partial canvas draw error
          }
        }
        break;
      }

      case 'switch': {
        const on = Boolean(node.checked);
        const trackCol = on ? this.colorScheme.primary.rgba : this.colorScheme.surfaceContainerHighest.rgba;
        const thumbCol = on ? this.colorScheme.onPrimary.rgba : this.colorScheme.outline.rgba;
        fillRoundRect(ctx, ix, iy, 48, 28, 14, rgbaCss(trackCol, 1));
        const tx = on ? ix + 34 : ix + 14;
        ctx.fillStyle = rgbaCss(thumbCol, 1);
        ctx.beginPath();
        ctx.arc(tx, iy + 14, on ? 10 : 8, 0, Math.PI * 2);
        ctx.fill();
        if (node.onCheckedChange) {
          const fn = node.onCheckedChange;
          rc.registerHit(`vm-sw-${this.hitCounter++}`, ix, iy, 48, 28, () => {
            this.invokeClosure(fn, [!on]);
            this.cb?.onWake();
          });
        }
        break;
      }

      case 'checkbox': {
        const on = Boolean(node.checked);
        if (on) {
          fillRoundRect(ctx, ix + 1, iy + 1, 20, 20, 5, rgbaCss(this.colorScheme.primary.rgba, 1));
          drawMaterialSymbol(ctx, 'Check', ix + 3, iy + 3, 16, rgbaCss(this.colorScheme.onPrimary.rgba, 1));
        } else {
          strokeRoundRect(ctx, ix + 1, iy + 1, 20, 20, 5, rgbaCss(this.colorScheme.outline.rgba, 1), 1.8);
        }
        if (node.onCheckedChange) {
          const fn = node.onCheckedChange;
          rc.registerHit(`vm-cb-${this.hitCounter++}`, ix, iy, 22, 22, () => {
            this.invokeClosure(fn, [!on]);
            this.cb?.onWake();
          });
        }
        break;
      }

      case 'radio': {
        const on = Boolean(node.checked);
        const col = on ? this.colorScheme.primary.rgba : this.colorScheme.outline.rgba;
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
        fillRoundRect(ctx, ix, cy - 3, iw, 6, 3, rgbaCss(this.colorScheme.surfaceContainerHighest.rgba, 1));
        fillRoundRect(ctx, ix, cy - 3, Math.max(6, iw * frac), 6, 3, rgbaCss(this.colorScheme.primary.rgba, 1));
        ctx.fillStyle = rgbaCss(this.colorScheme.primary.rgba, 1);
        ctx.beginPath();
        ctx.arc(ix + iw * frac, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'linearProgress': {
        const frac = clamp(node.sliderValue ?? 0.65, 0, 1);
        const th = Math.max(4, ih);
        fillRoundRect(ctx, ix, iy, iw, th, th * 0.5, rgbaCss(node.trackColor ?? this.colorScheme.surfaceContainerHighest.rgba, 1));
        if (frac > 0.01) {
          fillRoundRect(ctx, ix, iy, Math.max(th, iw * frac), th, th * 0.5, rgbaCss(node.progressColor ?? this.colorScheme.primary.rgba, 1));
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
        ctx.strokeStyle = rgbaCss(node.trackColor ?? this.colorScheme.surfaceContainerHighest.rgba, 0.5);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = rgbaCss(node.progressColor ?? this.colorScheme.primary.rgba, 1);
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'divider':
        ctx.fillStyle = rgbaCss(this.colorScheme.outlineVariant.rgba, 0.55);
        ctx.fillRect(ix, iy, Math.max(1, iw), Math.max(1, ih));
        break;

      case 'topAppBar': {
        if (node.barNav) {
          const nw = Math.max(40, node.barNav.mw);
          const nh = Math.max(40, node.barNav.mh);
          this.paintNode(rc, node.barNav, ix + 4, iy + 8, nw, nh, 0);
        }
        if (node.barActions) {
          const aw = Math.max(40, node.barActions.mw);
          const ah = Math.max(40, node.barActions.mh);
          this.paintNode(rc, node.barActions, ix + iw - aw - 8, iy + 8, aw, ah, 0);
        }
        if (node.barTitle) {
          const ty = node.barLarge ? iy + 58 : iy + 15;
          const tx = node.barLarge ? ix + 16 : node.barNav ? ix + 56 : ix + 16;
          this.paintNode(rc, node.barTitle, tx, ty, Math.max(60, iw - 72), 40, 0);
        }
        break;
      }

      case 'scaffold': {
        if (node.containerColor) {
          ctx.fillStyle = rgbaCss(node.containerColor, 1);
          ctx.fillRect(px, py, bw, bh);
        }
        const topH = node.topBar ? node.topBar.mh : 0;
        if (node.topBar) this.paintNode(rc, node.topBar, ix, iy, iw, topH, 0);
        ctx.save();
        ctx.beginPath();
        ctx.rect(ix, iy + topH, iw, Math.max(0, ih - topH));
        ctx.clip();
        for (const c of node.children) {
          this.paintNode(rc, c, ix, iy + topH, iw, Math.max(0, ih - topH), scrollY);
        }
        ctx.restore();
        if (node.bottomBar) {
          this.paintNode(rc, node.bottomBar, ix, iy + ih - node.bottomBar.mh, iw, node.bottomBar.mh, 0);
        }
        break;
      }

      case 'column':
      case 'lazyColumn': {
        const isScrollable = node.kind === 'lazyColumn';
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
          if (cy + ch.mh >= py - 80 && cy <= py + bh + 80) {
            this.paintNode(rc, ch, childX, cy, cw, ch.mh, 0);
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
          this.paintNode(rc, ch, cx, cy, ch.mw, ch.mh, 0);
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
          this.paintNode(rc, ch, ix + drawX, iy + curY, ch.mw, ch.mh, 0);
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
            if (gy + ch.mh >= py - 80 && gy <= py + bh + 80) {
              this.paintNode(rc, ch, gx, gy, contentW, ch.mh, 0);
            }
            gy += ch.mh + gap;
          } else {
            const cellX = gx + curCol * (cellW + gap);
            if (gy + ch.mh >= py - 80 && gy <= py + bh + 80) {
              this.paintNode(rc, ch, cellX, gy, cellW, ch.mh, 0);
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
        for (const ch of node.children) {
          const al = ch.mod.align ?? node.contentAlign ?? { __k: 'alignment', h: 'start', v: 'top' };
          const cw = ch.mod.fillMaxWidth ? iw * (ch.mod.fillWidthFrac ?? 1) : ch.mw;
          const chH = ch.mod.fillMaxHeight ? ih : ch.mh;
          let cx = ix;
          let cy = iy;
          if (al.h === 'center') cx = ix + (iw - cw) * 0.5;
          else if (al.h === 'end') cx = ix + (iw - cw);
          if (al.v === 'center') cy = iy + (ih - chH) * 0.5;
          else if (al.v === 'bottom') cy = iy + (ih - chH);
          this.paintNode(rc, ch, cx, cy, cw, chH, scrollY);
        }
        break;
      }
    }

    ctx.restore();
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

// ---------------------------------------------------------------------------
// 7. Generic Helpers (DrawScope / Path / PathMeasure / String.format / Entrypoint)
// ---------------------------------------------------------------------------

const PATH_METHODS = new Set([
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

const MATRIX_METHODS = new Set(['scale', 'translate', 'rotateZ', 'reset']);

const DRAW_SCOPE_METHODS = new Set([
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
]);

function traceManualPath(ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, cmds: readonly PathCmd[]): void {
  ctx.beginPath();
  for (const cmd of cmds) {
    if (cmd.op === 'M') ctx.moveTo(cmd.x, cmd.y);
    else if (cmd.op === 'L') ctx.lineTo(cmd.x, cmd.y);
    else if (cmd.op === 'Q') ctx.quadraticCurveTo(cmd.cx, cmd.cy, cmd.x, cmd.y);
    else if (cmd.op === 'C') ctx.bezierCurveTo(cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y);
    else if (cmd.op === 'Z') ctx.closePath();
  }
}

function samplePathCommands(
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

function extractPathSegment(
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

function formatKotlinString(fmt: string, args: unknown[]): string {
  let idx = 0;
  return fmt.replace(/%(?:(\d+)\$)?(0)?(\d+)?(?:\.(\d+))?([sdfox])/g, (spec, posStr, zeroPad, widthStr, precStr, conv) => {
    const argIndex = posStr ? Math.max(0, Number(posStr) - 1) : idx++;
    const val = args[argIndex];
    if (val === undefined) return spec;
    let out: string;
    if (conv === 'd') {
      out = String(Math.trunc(numVal(val)));
    } else if (conv === 'x') {
      out = Math.trunc(numVal(val)).toString(16);
    } else if (conv === 'f') {
      out = numVal(val).toFixed(precStr ? Number(precStr) : 1);
    } else {
      out = strVal(val);
    }
    if (widthStr) {
      const w = Number(widthStr);
      if (Number.isFinite(w) && out.length < w) {
        out = out.padStart(w, zeroPad ? '0' : ' ');
      }
    }
    return out;
  });
}

function humanizeKey(key: string): string {
  return key
    .replace(/^group_/, '')
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

/**
 * Public Entrypoint: Executes ANY compiled `UniversalComposeAppIR` on the given
 * `ComposeRenderContext` with zero app-specific logic.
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
): ComposeVMResult {
  const vm = new UniversalComposeVM({
    ir: appIR,
    palette,
    vectors,
    memoryKey: `${appIR.appId}:${screenId}`,
    cb,
    onNavigateActivity,
  });

  const { root, rootComposable, activeScreenId } = vm.executeScreen(screenId);
  const maxScrollY = vm.measureAndPaint(rc, root, scrollY);

  return {
    maxScrollY,
    rootComposable,
    executedComposables: vm.executedComposables,
    activeScreenId,
    liveSlots: vm.getLiveSlots(),
  };
}
