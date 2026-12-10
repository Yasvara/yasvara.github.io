/**
 * Universal Kotlin & Jetpack Compose Runtime Value Types & Helpers
 * ----------------------------------------------------------------
 */

import type { RGBA } from '../engine/m3Color';
import type { KStmt } from './composeIR';
import type { CornerRadii } from './ComposeSurface';
import type { CompiledKotlinWasmInfo } from './kotlinWasmCompiler';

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
  readonly wasmInfo?: CompiledKotlinWasmInfo;
  readonly activeAnimCount?: number;
  readonly reusedCachedTree?: boolean;
  readonly reusedPixelFrame?: boolean;
  readonly routeChanged?: boolean;
}

// ---------------------------------------------------------------------------
// 1. Kotlin Runtime Value Types
// ---------------------------------------------------------------------------

export interface KUnitVal {
  readonly __k: 'dp' | 'sp';
  readonly v: number;
}
export interface KColorVal {
  readonly __k: 'color';
  readonly rgba: RGBA;
}
export interface KBrushVal {
  readonly __k: 'brush';
  readonly colors: readonly RGBA[];
  readonly vertical: boolean;
}
export interface KShapeVal {
  readonly __k: 'shape';
  readonly radii: CornerRadii;
  readonly circle?: boolean;
  readonly cookie9?: boolean;
}
export interface KTextStyleVal {
  readonly __k: 'textStyle';
  readonly fontSize?: number;
  readonly fontWeight?: number;
  readonly lineHeight?: number;
  readonly color?: RGBA;
  readonly family?: 'sans' | 'mono';
}
export interface KOffsetVal {
  readonly __k: 'offset';
  readonly x: number;
  readonly y: number;
}
export interface KSizeVal {
  readonly __k: 'size';
  readonly width: number;
  readonly height: number;
}
export interface KStrokeVal {
  readonly __k: 'stroke';
  readonly width: number;
  readonly cap?: CanvasLineCap;
  readonly join?: CanvasLineJoin;
}
export interface KBorderStrokeVal {
  readonly __k: 'borderStroke';
  readonly width: number;
  readonly color: RGBA;
}
export interface KMatrixVal {
  readonly __k: 'matrix';
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  rotDeg: number;
}
export interface KAnimatableVal {
  readonly __k: 'animatable';
  value: unknown;
  targetValue?: unknown;
  wasmSlot?: number;
}
export interface KPathMeasureVal {
  readonly __k: 'pathMeasure';
  pts: Array<{ x: number; y: number; dist: number; move?: boolean }>;
  length: number;
}
export type PathCmd =
  | { op: 'M'; x: number; y: number }
  | { op: 'L'; x: number; y: number }
  | { op: 'Q'; cx: number; cy: number; x: number; y: number }
  | { op: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { op: 'Z' }
  | { op: 'SVG'; d: string; sx?: number; sy?: number; tx?: number; ty?: number };
export interface KPathVal {
  readonly __k: 'path';
  cmds: PathCmd[];
}
export interface KBitmapVal {
  readonly __k: 'bitmap';
  readonly label?: string;
}
export interface KPainterVal {
  readonly __k: 'painter';
  readonly resName: string;
}
export interface KVectorIconVal {
  readonly __k: 'vectorIcon';
  readonly iconName: string;
}
export interface KStateSlot {
  readonly __k: 'state';
  readonly key: string;
  value: unknown;
}
export interface KEnumVal {
  readonly __k: 'enum';
  readonly enumName: string;
  readonly name: string;
  readonly ordinal: number;
  readonly fields: Record<string, unknown>;
}
export interface KObjVal {
  readonly __k: 'obj';
  readonly typeName: string;
  readonly fields: Record<string, unknown>;
}
export interface KPairVal {
  readonly __k: 'pair';
  readonly first: unknown;
  readonly second: unknown;
}
export interface KClosureVal {
  readonly __k: 'closure';
  readonly params: readonly string[];
  readonly body: readonly KStmt[];
  readonly env: Scope;
}
export interface KNativeFn {
  readonly __k: 'nativeFn';
  readonly name: string;
  readonly fn: (pos: unknown[], named: Record<string, unknown>, lambda?: KClosureVal, receiver?: unknown) => unknown;
}
export type KCallableVal = KClosureVal | KNativeFn;
export interface KMapVal {
  readonly __k: 'map';
  entries: Array<[unknown, unknown]>;
}
export interface KPaddingVal {
  readonly __k: 'padding';
  readonly start: number;
  readonly top: number;
  readonly end: number;
  readonly bottom: number;
}
export interface KArrangementVal {
  readonly __k: 'arrangement';
  readonly kind: 'start' | 'end' | 'center' | 'spaceBetween' | 'spaceEvenly' | 'spaceAround' | 'spacedBy';
  readonly spaceDp: number;
}
export interface KAlignmentVal {
  readonly __k: 'alignment';
  readonly h: 'start' | 'center' | 'end';
  readonly v: 'top' | 'center' | 'bottom';
}
export interface KModifierVal {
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
  readonly graphicsLayerLambdas?: readonly KClosureVal[];
  readonly offsetLambda?: KClosureVal;
  readonly verticalScroll?: boolean;
  readonly align?: KAlignmentVal;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly alpha: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly onClick?: KClosureVal;
  readonly interactionSource?: KProxyVal;
}
export interface KIntentVal {
  readonly __k: 'intent';
  readonly targetClass?: string;
  readonly extras: Record<string, unknown>;
}
export interface KProxyVal {
  readonly __k: 'proxy';
  readonly kind: string;
  readonly data: Record<string, unknown>;
}

export function isTagged(v: unknown, tag: string): boolean {
  return typeof v === 'object' && v !== null && (v as { __k?: string }).__k === tag;
}

export function isCallable(v: unknown): v is KCallableVal {
  return isTagged(v, 'closure') || isTagged(v, 'nativeFn');
}

export function kotlinStructuralEquals(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (isTagged(a, 'state')) return kotlinStructuralEquals((a as KStateSlot).value, b);
  if (isTagged(b, 'state')) return kotlinStructuralEquals(a, (b as KStateSlot).value);
  if (a === null || a === undefined) return b === null || b === undefined;
  if (b === null || b === undefined) return false;
  if (typeof a !== 'object' || typeof b !== 'object') return false;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!kotlinStructuralEquals(a[i], b[i])) return false;
    }
    return true;
  }

  const ka = (a as { __k?: string }).__k;
  const kb = (b as { __k?: string }).__k;
  if (ka !== kb) return false;

  if (ka === 'dp' || ka === 'sp') {
    return (a as KUnitVal).v === (b as KUnitVal).v;
  }
  if (ka === 'enum') {
    const ea = a as KEnumVal;
    const eb = b as KEnumVal;
    return ea.enumName === eb.enumName && ea.name === eb.name;
  }
  if (ka === 'pair') {
    const pa = a as KPairVal;
    const pb = b as KPairVal;
    return kotlinStructuralEquals(pa.first, pb.first) && kotlinStructuralEquals(pa.second, pb.second);
  }
  if (ka === 'obj') {
    const oa = a as KObjVal;
    const ob = b as KObjVal;
    if (oa.typeName !== ob.typeName) return false;
    const keysA = Object.keys(oa.fields);
    const keysB = Object.keys(ob.fields);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!(k in ob.fields) || !kotlinStructuralEquals(oa.fields[k], ob.fields[k])) return false;
    }
    return true;
  }
  if (ka === 'map') {
    const ma = a as KMapVal;
    const mb = b as KMapVal;
    if (ma.entries.length !== mb.entries.length) return false;
    for (const [k, v] of ma.entries) {
      if (!kMapHas(mb, k) || !kotlinStructuralEquals(v, kMapGet(mb, k))) return false;
    }
    return true;
  }
  return false;
}

export function kMapGet(map: KMapVal, key: unknown): unknown {
  for (const [k, v] of map.entries) {
    if (kotlinStructuralEquals(k, key)) return v;
  }
  return undefined;
}

export function kMapHas(map: KMapVal, key: unknown): boolean {
  for (const [k] of map.entries) {
    if (kotlinStructuralEquals(k, key)) return true;
  }
  return false;
}

export function kMapSet(map: KMapVal, key: unknown, value: unknown): void {
  for (let i = 0; i < map.entries.length; i++) {
    if (kotlinStructuralEquals(map.entries[i][0], key)) {
      map.entries[i][1] = value;
      return;
    }
  }
  map.entries.push([key, value]);
}

export function kMapDelete(map: KMapVal, key: unknown): unknown {
  for (let i = 0; i < map.entries.length; i++) {
    if (kotlinStructuralEquals(map.entries[i][0], key)) {
      const removed = map.entries[i][1];
      map.entries.splice(i, 1);
      return removed;
    }
  }
  return null;
}

export function numVal(v: unknown, fallback = 0): number {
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

export function boolVal(v: unknown): boolean {
  if (isTagged(v, 'state')) return boolVal((v as KStateSlot).value);
  return Boolean(v);
}

export function strVal(v: unknown): string {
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

export function colorVal(v: unknown, fallback: RGBA): RGBA {
  if (isTagged(v, 'color')) return (v as KColorVal).rgba;
  if (isTagged(v, 'state')) return colorVal((v as KStateSlot).value, fallback);
  if (typeof v === 'number') return argbToRgba(v);
  return fallback;
}

export function argbToRgba(argb: number): RGBA {
  const u = argb >>> 0;
  const a = ((u >>> 24) & 0xff) / 255;
  const r = ((u >>> 16) & 0xff) / 255;
  const g = ((u >>> 8) & 0xff) / 255;
  const b = (u & 0xff) / 255;
  return [r, g, b, a === 0 && argb <= 0xffffff ? 1 : a];
}

export function emptyModifier(): KModifierVal {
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
export function promotePaddingToMargin(mod: KModifierVal): KModifierVal {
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

export function asModifier(v: unknown): KModifierVal {
  return isTagged(v, 'modifier') ? (v as KModifierVal) : emptyModifier();
}

export function mergeModifier(a: KModifierVal, b: KModifierVal): KModifierVal {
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
    graphicsLayerLambdas:
      base.graphicsLayerLambdas || b.graphicsLayerLambdas
        ? [...(base.graphicsLayerLambdas ?? []), ...(b.graphicsLayerLambdas ?? [])]
        : undefined,
    offsetLambda: b.offsetLambda ?? base.offsetLambda,
    verticalScroll: base.verticalScroll || b.verticalScroll,
    align: b.align ?? base.align,
    offsetX: base.offsetX + b.offsetX,
    offsetY: base.offsetY + b.offsetY,
    alpha: base.alpha * b.alpha,
    scaleX: base.scaleX * b.scaleX,
    scaleY: base.scaleY * b.scaleY,
    onClick: b.onClick ?? base.onClick,
    interactionSource: b.interactionSource ?? base.interactionSource,
  };
}

// ---------------------------------------------------------------------------

export type VNodeKind =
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

export interface VNode {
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
  scrollContentH?: number;
}

export function makeNode(kind: VNodeKind, mod: KModifierVal = emptyModifier()): VNode {
  return { kind, mod, children: [], mw: 0, mh: 0 };
}

// ---------------------------------------------------------------------------
// 4. Lexical Scope & Return Signal
// ---------------------------------------------------------------------------

export class Scope {
  public readonly vars = new Map<string, { value: unknown; delegated?: boolean; isInt?: boolean }>();
  public readonly parent: Scope | null;
  public readonly thisVal?: unknown;

  constructor(parent: Scope | null, thisVal?: unknown) {
    this.parent = parent;
    this.thisVal = thisVal;
  }

  public define(name: string, value: unknown, delegated = false, isInt = false): void {
    this.vars.set(name, { value, delegated, isInt });
  }

  public isIntVar(name: string): boolean {
    const slot = this.vars.get(name);
    if (slot) return Boolean(slot.isInt);
    if (this.parent) return this.parent.isIntVar(name);
    return false;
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

/**
 * Extracts a deterministic virtual-storage key from ANY compiled Kotlin
 * preference / setting descriptor object (`Pref<T>`, `SettingKey`, enum, or string).
 */
export function extractPrefKey(pref: unknown): string {
  if (typeof pref === 'string') return pref;
  if (isTagged(pref, 'obj')) {
    const f = (pref as KObjVal).fields;
    if (typeof f.key === 'string' && f.key.length > 0) return f.key;
    if (typeof f.name === 'string' && f.name.length > 0) return f.name;
    if (typeof f.id === 'string' && f.id.length > 0) return f.id;
    return `${(pref as KObjVal).typeName}:${JSON.stringify(Object.values(f).slice(0, 3))}`;
  }
  if (isTagged(pref, 'enum')) {
    return `${(pref as KEnumVal).enumName}.${(pref as KEnumVal).name}`;
  }
  return strVal(pref);
}

/**
 * Reads the compiled Kotlin `default` field from a preference descriptor object,
 * falling back safely to `false` when unspecified.
 */
export function extractPrefDefault(pref: unknown): unknown {
  if (isTagged(pref, 'obj')) {
    const f = (pref as KObjVal).fields;
    if ('default' in f) return f.default;
    if ('defaultValue' in f) return f.defaultValue;
  }
  return false;
}

export class ReturnSignal {
  constructor(public readonly value: unknown) {}
}

export class ContinueSignal {}

export class BreakSignal {}


export function formatKotlinString(fmt: string, args: unknown[]): string {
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

export function humanizeKey(key: string): string {
  return key
    .replace(/^group_/, '')
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

