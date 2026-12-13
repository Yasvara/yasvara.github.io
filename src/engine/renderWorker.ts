import { YasvaraApp } from '../app/YasvaraApp';
import type { SandboxAppId } from '../app/sandboxState';
import {
  hydrateComposeVMStorage,
  setComposeVMStorageListener,
} from '../compose/ComposeIRRuntime';
import type { PageTab } from '../data/content';
import type { FeatureCategoryFilter } from '../data/featureSearch';
import type { KacaArchetype } from './kacaEngine';
import { SeedId, ThemeMode } from './m3Color';
import type {
  WallpaperEngineId,
  WallpaperInspectorTab,
  WallpaperOverlayMode,
  WallpaperPaletteId,
} from './wallpaperEngine';

export type MainToWorkerMsg =
  | {
      type: 'init';
      canvas: OffscreenCanvas;
      viewportW: number;
      viewportH: number;
      dpr: number;
      reducedMotion: boolean;
      autostart: boolean;
      baseUrl: string;
      initialTab?: PageTab;
      initialSeed?: SeedId;
      initialMode?: ThemeMode;
      initialGlass?: KacaArchetype;
      initialPrefs?: Record<string, Record<string, unknown>>;
      initialWallpaper?: string;
    }
  | { type: 'resize'; viewportW: number; viewportH: number; dpr: number }
  | { type: 'visibility'; hidden: boolean }
  | { type: 'reducedMotion'; reduced: boolean }
  | { type: 'wheel'; deltaY: number }
  | { type: 'pointerdown'; pointerId: number; x: number; y: number; pointerType: string }
  | { type: 'pointermove'; pointerId: number; x: number; y: number; pointerType?: string; ts?: number }
  | { type: 'pointerup'; pointerId: number; x: number; y: number; ts?: number }
  | { type: 'pointercancel'; pointerId: number; ts?: number }
  | { type: 'pointerleave' }
  | { type: 'keydown'; key: string; shiftKey: boolean }
  | { type: 'scrollTo'; y: number; immediate: boolean }
  | { type: 'scrollToAct'; actIndex: number; immediate: boolean }
  | { type: 'setTab'; tab: PageTab; notifyHost?: boolean }
  | { type: 'setPhoneYaw'; yaw: number; immediate?: boolean }
  | { type: 'setFeatureSearch'; query: string; category?: FeatureCategoryFilter }
  | { type: 'setSeed'; seed: SeedId }
  | { type: 'setMode'; mode: ThemeMode }
  | { type: 'setGlass'; archetype: KacaArchetype | string }
  | { type: 'setGlassMenu'; open: boolean }
  | { type: 'openBento'; index: number }
  | { type: 'closeModal' }
  | { type: 'openSandbox'; app?: SandboxAppId }
  | { type: 'closeSandbox' }
  | { type: 'setWallpaperEngine'; engine: WallpaperEngineId }
  | { type: 'setWallpaperVariant'; variant: number }
  | { type: 'setWallpaperPalette'; paletteId: WallpaperPaletteId }
  | { type: 'setWallpaperInspectorTab'; tab: WallpaperInspectorTab }
  | { type: 'setWallpaperOverlay'; mode: WallpaperOverlayMode }
  | { type: 'randomizeWallpaper' }
  | { type: 'setWallpaperSize'; width: number; height: number }
  | { type: 'applyWallpaperToSite' }
  | { type: 'resetSiteWallpaper' }
  | { type: 'downloadWallpaperPng' }
  | { type: 'dispose' };

export type WorkerToMainMsg =
  | { type: 'cursor'; cursor: string }
  | { type: 'openUrl'; url: string }
  | { type: 'copyText'; text: string }
  | { type: 'themeColor'; rgb: string }
  | { type: 'persistTheme'; seed: SeedId; mode: ThemeMode; glass: KacaArchetype }
  | { type: 'routeChange'; tab: PageTab }
  | { type: 'startupStage'; stage: 'kernel' | 'webgl' | 'shaders' | 'fonts' | 'ready' }
  | { type: 'state'; dataset: Record<string, string>; state: Record<string, unknown> }
  | { type: 'persistPrefs'; appId: string; entries: Record<string, unknown> }
  | { type: 'persistWallpaper'; serialized: string }
  | { type: 'downloadPng'; filename: string; width: number; height: number; buffer: ArrayBuffer }
  | { type: 'error'; message: string };

let app: YasvaraApp | null = null;
let lastStatePostMs = 0;
let lastDatasetSig = '';

function post(msg: WorkerToMainMsg, transfer?: Transferable[]): void {
  const scope = self as unknown as {
    postMessage: (m: WorkerToMainMsg, t?: Transferable[]) => void;
  };
  if (transfer && transfer.length > 0) {
    scope.postMessage(msg, transfer);
  } else {
    scope.postMessage(msg);
  }
}

self.onmessage = (e: MessageEvent<MainToWorkerMsg>) => {
  const msg = e.data;
  try {
    switch (msg.type) {
      case 'init': {
        if (msg.initialPrefs) {
          hydrateComposeVMStorage(msg.initialPrefs);
        }
        setComposeVMStorageListener((appId, entries) => {
          post({ type: 'persistPrefs', appId, entries });
        });
        app = new YasvaraApp({
          canvas: msg.canvas,
          viewportW: msg.viewportW,
          viewportH: msg.viewportH,
          dpr: msg.dpr,
          reducedMotion: msg.reducedMotion,
          autostart: msg.autostart,
          baseUrl: msg.baseUrl,
          initialTab: msg.initialTab,
          initialSeed: msg.initialSeed,
          initialMode: msg.initialMode,
          initialGlass: msg.initialGlass,
          initialWallpaper: msg.initialWallpaper,
          thread: 'worker',
          onStartupStage: (stage) => post({ type: 'startupStage', stage }),
          onCursor: (cursor) => post({ type: 'cursor', cursor }),
          onOpenUrl: (url) => post({ type: 'openUrl', url }),
          onCopyText: (text) => post({ type: 'copyText', text }),
          onThemeColor: (rgb) => post({ type: 'themeColor', rgb }),
          onPersistTheme: (seed, mode, glass) => post({ type: 'persistTheme', seed, mode, glass }),
          onRouteChange: (tab) => post({ type: 'routeChange', tab }),
          onPersistWallpaper: (serialized) => post({ type: 'persistWallpaper', serialized }),
          onDownloadPng: (filename, width, height, pixels) => {
            const copy = pixels.byteOffset === 0 && pixels.byteLength === pixels.buffer.byteLength
              ? pixels
              : new Uint8Array(pixels);
            const buf = copy.buffer as ArrayBuffer;
            post({ type: 'downloadPng', filename, width, height, buffer: buf }, [buf]);
          },
          onStateSync: (dataset, state) => {
            const now = performance.now();
            const sig = `${dataset.ready}|${dataset.tab}|${dataset.archChapter}|${dataset.privacyChapter}|${dataset.glass}|${dataset.glassMenu}|${dataset.searchFocused}|${dataset.searchQuery}|${dataset.wallpaperInput}|${dataset.wallpaperEngine}|${dataset.wallpaperVariant}|${dataset.wallpaperPalette}|${dataset.wallpaperInspectorTab}|${dataset.wallpaperOverlay}|${dataset.wallpaperSeed}|${dataset.wallpaperApplied}|${dataset.seed}|${dataset.mode}|${dataset.act}|${dataset.scroll}|${dataset.modal}|${dataset.sandbox}|${dataset.sandboxRoute}|${dataset.toast}|${dataset.telemetry}|${dataset.webgpu}|${dataset.drawCalls}`;
            if (sig !== lastDatasetSig || now - lastStatePostMs > 180) {
              lastDatasetSig = sig;
              lastStatePostMs = now;
              post({ type: 'state', dataset, state });
            }
          },
        });
        break;
      }
      case 'resize':
        app?.setViewport(msg.viewportW, msg.viewportH, msg.dpr);
        break;
      case 'visibility':
        app?.setHidden(msg.hidden);
        break;
      case 'reducedMotion':
        app?.setReducedMotion(msg.reduced);
        break;
      case 'wheel':
        app?.onWheel(msg.deltaY);
        break;
      case 'pointerdown':
        app?.onPointerDown(msg.pointerId, msg.x, msg.y, msg.pointerType);
        break;
      case 'pointermove':
        app?.onPointerMove(msg.pointerId, msg.x, msg.y, msg.pointerType, msg.ts);
        break;
      case 'pointerup':
        app?.onPointerUp(msg.pointerId, msg.x, msg.y, msg.ts);
        break;
      case 'pointercancel':
        app?.onPointerCancel(msg.pointerId, msg.ts);
        break;
      case 'pointerleave':
        app?.onPointerLeave();
        break;
      case 'keydown':
        app?.onKeyDown(msg.key, msg.shiftKey);
        break;
      case 'scrollTo':
        app?.scrollTo(msg.y, msg.immediate);
        break;
      case 'scrollToAct':
        app?.scrollToAct(msg.actIndex, msg.immediate);
        break;
      case 'setTab':
        app?.setTab(msg.tab, msg.notifyHost ?? false);
        break;
      case 'setPhoneYaw':
        app?.setPhoneYaw(msg.yaw, msg.immediate ?? false);
        break;
      case 'setFeatureSearch':
        app?.setFeatureSearch(msg.query, msg.category);
        break;
      case 'setSeed':
        app?.setSeed(msg.seed);
        break;
      case 'setMode':
        app?.setMode(msg.mode);
        break;
      case 'setGlass':
        app?.setGlass(msg.archetype);
        break;
      case 'setGlassMenu':
        app?.setGlassMenu(msg.open);
        break;
      case 'openBento':
        app?.openBento(msg.index);
        break;
      case 'closeModal':
        app?.closeModal();
        break;
      case 'openSandbox':
        app?.openSandbox(msg.app);
        break;
      case 'closeSandbox':
        app?.closeSandbox();
        break;
      case 'setWallpaperEngine':
        app?.setWallpaperEngine(msg.engine);
        break;
      case 'setWallpaperVariant':
        app?.setWallpaperVariant(msg.variant);
        break;
      case 'setWallpaperPalette':
        app?.setWallpaperPalette(msg.paletteId);
        break;
      case 'setWallpaperInspectorTab':
        app?.setWallpaperInspectorTab(msg.tab);
        break;
      case 'setWallpaperOverlay':
        app?.setWallpaperOverlay(msg.mode);
        break;
      case 'randomizeWallpaper':
        app?.randomizeWallpaper();
        break;
      case 'setWallpaperSize':
        app?.setWallpaperSize(msg.width, msg.height);
        break;
      case 'applyWallpaperToSite':
        app?.applyWallpaperToSite();
        break;
      case 'resetSiteWallpaper':
        app?.resetSiteWallpaper();
        break;
      case 'downloadWallpaperPng':
        app?.downloadWallpaperPng();
        break;
      case 'dispose':
        app?.dispose();
        app = null;
        break;
    }
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
