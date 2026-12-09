/**
 * Shared Host Contract for Modular Compose & Kotlin VM Subsystems
 * ---------------------------------------------------------------
 * Decouples `ComposeIRRuntime.ts` from `composeDrawScope.ts`,
 * `composeModifiers.ts`, `composeWidgets.ts`, `kotlinMethodDispatch.ts`,
 * and `composeLayoutEngine.ts` with full strict TypeScript typing.
 */

import type { SandboxCallbacks } from '../app/SandboxOverlay';
import type { M3Palette, RGBA } from '../engine/m3Color';
import type {
  CompiledVectorDrawable,
  KDataClassDef,
  KFunDef,
  KStmt,
  UniversalComposeAppIR,
} from './composeIR';
import type { KotlinWasmRuntime } from './kotlinWasmCompiler';
import type {
  KClosureVal,
  KColorVal,
  KModifierVal,
  KObjVal,
  KProxyVal,
  KStateSlot,
  Scope,
  VNode,
} from './runtimeTypes';

export interface CachedHitEntry {
  readonly id: string;
  readonly xDp: number;
  readonly yDp: number;
  readonly wDp: number;
  readonly hDp: number;
  readonly action: () => void;
  readonly onDrag?: (clientX: number) => void;
  readonly onPressChange?: (pressed: boolean) => void;
}

export interface FocusedTextInputState {
  readonly id: string;
  value: string;
  onValueChange: (next: string) => void;
}

export interface AppRuntimeMemory {
  readonly slots: Map<string, KStateSlot>;
  readonly effectsRan: Set<string>;
  readonly effectKeys: Map<string, string>;
  readonly settings: Map<string, unknown>;
  readonly hostInstances: Map<string, KObjVal>;
  timeSec: number;
  stateEpoch: number;
  frameCache?: unknown;
  focusedInput?: FocusedTextInputState;
  lastRouteKey?: string;
}

export interface ComposeLayoutHost {
  readonly palette: M3Palette;
  readonly vectors: Readonly<Record<string, CompiledVectorDrawable>>;
  readonly colorScheme: Record<string, KColorVal>;
  readonly wasm: KotlinWasmRuntime;
  readonly cb?: SandboxCallbacks;
  nextHitId(): string;
  markStateMutated(): void;
  invokeClosure(closure: KClosureVal, args: unknown[], receiver?: unknown): unknown;
}

export interface ComposeVMHost extends ComposeLayoutHost {
  readonly ir: UniversalComposeAppIR;
  readonly mem: AppRuntimeMemory;
  readonly onNavigateActivity?: (className: string) => void;
  readonly containerStack: VNode[];
  readonly contentColorStack: RGBA[];
  readonly currentSourceFile?: string;
  activeRouteKey?: string;
  stepBudget: number;

  nextSlotKey(tag: string): string;
  pushSlotFrame(label: string): void;
  popSlotFrame(): void;
  noteFiniteAnimReadInComposition(): void;
  currentParent(): VNode;
  emitNode(node: VNode): void;
  execStmts(stmts: readonly KStmt[], scope: Scope): unknown;
  kotlinEquals(a: unknown, b: unknown): boolean;
  invokeCallable(fn: unknown, args: unknown[]): unknown;
  invokeUserFun(
    fn: KFunDef,
    pos: unknown[],
    named: Record<string, unknown>,
    lambda: KClosureVal | undefined,
    callScope: Scope,
    receiver?: unknown,
  ): unknown;
  instantiateDataClass(
    dc: KDataClassDef,
    pos: unknown[],
    named: Record<string, unknown>,
    scope: Scope,
  ): KObjVal;
  applyModifierMethod(
    mod: KModifierVal,
    method: string,
    pos: unknown[],
    named: Record<string, unknown>,
    lambda?: KClosureVal,
  ): KModifierVal;
  invokeLazyScopeMethod(
    pr: KProxyVal,
    method: string,
    pos: unknown[],
    named: Record<string, unknown>,
    lambda?: KClosureVal,
  ): null;
  invokeDrawScopeMethod(
    pr: KProxyVal,
    method: string,
    pos: unknown[],
    named: Record<string, unknown>,
    lambda?: KClosureVal,
  ): null;
}
