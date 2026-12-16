import type { CompiledComposeBundle, UniversalComposeAppIR } from '../compose/composeIR';
import { ContrastLevel, MonetStyle, SeedId, ThemeMode } from '../engine/m3Color';

/**
 * 100% Universal Sandbox App ID — any compiled Android Compose app ID present in `bundle.apps`.
 */
export type SandboxAppId = string;

/**
 * Lightweight empty placeholder used until the compressed `.bin` Compose IR bundle
 * is streamed and decompressed on the fly when the user opens Sandbox.
 */
export const EMPTY_COMPOSE_BUNDLE: CompiledComposeBundle = {
  schemaVersion: 3,
  compiledAt: '',
  engine: 'lazy-gzip',
  ktFilesScanned: 0,
  totalComposables: 0,
  totalAstNodes: 0,
  totalStrings: 0,
  totalVectors: 0,
  apps: [],
  vectors: {},
};

export interface SandboxState {
  open: boolean;
  bundle: CompiledComposeBundle;
  activeAppId: SandboxAppId;
  activeScreenId: string;
  scrollY: number;
  seed: SeedId;
  mode: ThemeMode;
  style: MonetStyle;
  vividness: number;
  contrast: ContrastLevel;
  pureBlack: boolean;
}

export function createDefaultSandboxState(
  bundle: CompiledComposeBundle = EMPTY_COMPOSE_BUNDLE,
): SandboxState {
  const firstApp = bundle.apps[0];
  return {
    open: false,
    bundle,
    activeAppId: firstApp?.appId ?? '',
    activeScreenId: firstApp?.entryScreenId ?? firstApp?.screens[0]?.id ?? '',
    scrollY: 0,
    seed: 'rimba',
    mode: 'light',
    style: 'expressive',
    vividness: 1.0,
    contrast: 'standard',
    pureBlack: false,
  };
}

export function getActiveApp(state: SandboxState): UniversalComposeAppIR | undefined {
  return (
    state.bundle.apps.find((a) => a.appId === state.activeAppId) ??
    state.bundle.apps[0]
  );
}

export function selectSandboxApp(state: SandboxState, appId: SandboxAppId): void {
  const target =
    state.bundle.apps.find((a) => a.appId === appId) ??
    state.bundle.apps[0];
  if (!target) {
    // Remember requested app so applyCompiledBundle opens it as soon as decompression finishes
    state.activeAppId = appId;
    state.activeScreenId = '';
    state.scrollY = 0;
    return;
  }
  state.activeAppId = target.appId;
  state.activeScreenId = target.entryScreenId || target.screens[0]?.id || '';
  state.scrollY = 0;
}

export function selectSandboxScreen(state: SandboxState, screenId: string): void {
  state.activeScreenId = screenId;
  state.scrollY = 0;
}

export function applyCompiledBundle(state: SandboxState, bundle: CompiledComposeBundle): void {
  if (!bundle || !Array.isArray(bundle.apps) || bundle.apps.length === 0) return;
  state.bundle = bundle;
  const active = state.bundle.apps.find((a) => a.appId === state.activeAppId) ?? state.bundle.apps[0];
  state.activeAppId = active.appId;
  const hasScreen = active.screens.some((s) => s.id === state.activeScreenId);
  if (!hasScreen) {
    state.activeScreenId = active.entryScreenId || active.screens[0]?.id || '';
    state.scrollY = 0;
  }
}
