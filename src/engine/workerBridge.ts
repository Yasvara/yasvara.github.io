import { YasvaraApp } from '../app/YasvaraApp';
import type { SandboxAppId } from '../app/sandboxState';
import { getNavItemByTab, PageTab, parseTabFromPathname } from '../data/content';
import type { FeatureCategoryFilter } from '../data/featureSearch';
import type { KacaArchetype } from './kacaEngine';
import { SeedId, ThemeMode } from './m3Color';
import type { MainToWorkerMsg, WorkerToMainMsg } from './renderWorker';
import type {
  WallpaperEngineId,
  WallpaperInspectorTab,
  WallpaperOverlayMode,
  WallpaperPaletteId,
} from './wallpaperEngine';

declare global {
  interface Window {
    __YASVARA__?: {
      scrollTo: (y: number, immediate?: boolean) => void;
      scrollToAct: (actIndex: number, immediate?: boolean) => void;
      setTab: (tab: PageTab) => void;
      setPhoneYaw: (yaw: number, immediate?: boolean) => void;
      setFeatureSearch: (query: string, category?: FeatureCategoryFilter) => void;
      setSeed: (seed: SeedId) => void;
      setMode: (mode: ThemeMode) => void;
      setGlass: (archetype: KacaArchetype | string) => void;
      setGlassMenu: (open: boolean) => void;
      openBento: (index: number) => void;
      closeModal: () => void;
      openSandbox: (app?: SandboxAppId) => void;
      closeSandbox: () => void;
      setWallpaperEngine: (engine: WallpaperEngineId) => void;
      setWallpaperVariant: (variant: number) => void;
      setWallpaperPalette: (paletteId: WallpaperPaletteId) => void;
      setWallpaperInspectorTab: (tab: WallpaperInspectorTab) => void;
      setWallpaperOverlay: (mode: WallpaperOverlayMode) => void;
      randomizeWallpaper: () => void;
      setWallpaperSize: (width: number, height: number) => void;
      applyWallpaperToSite: () => void;
      resetSiteWallpaper: () => void;
      downloadWallpaperPng: () => void;
      getState: () => Record<string, unknown>;
    };
  }
}

export interface BootedYasvara {
  readonly thread: 'worker' | 'main';
  readonly dispose: () => void;
}

const SCROLL_KEYS = new Set([
  'ArrowDown',
  'ArrowUp',
  'PageDown',
  'PageUp',
  'Home',
  'End',
  ' ',
  'Escape',
]);

const PREFS_STORAGE_PREFIX = 'yasvara_vm_prefs_v1:';
const WALLPAPER_STORAGE_KEY = 'yasvara_applied_wallpaper_v1';

function readPersistedWallpaper(): string {
  try {
    return window.localStorage.getItem(WALLPAPER_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function savePersistedWallpaper(serialized: string): void {
  try {
    if (serialized) {
      window.localStorage.setItem(WALLPAPER_STORAGE_KEY, serialized);
    } else {
      window.localStorage.removeItem(WALLPAPER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
}

function triggerPngDownload(filename: string, width: number, height: number, pixels: Uint8Array): void {
  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) return;
  const clamped = new Uint8ClampedArray(pixels.length);
  clamped.set(pixels);
  const imgData = new ImageData(clamped, width, height);
  ctx.putImageData(imgData, 0, 0);
  outCanvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
}

function readAllPersistedVmPrefs(): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(PREFS_STORAGE_PREFIX)) continue;
      const appId = k.slice(PREFS_STORAGE_PREFIX.length);
      const raw = window.localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        out[appId] = parsed;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return out;
}

function savePersistedVmPrefs(appId: string, entries: Record<string, unknown>): void {
  try {
    window.localStorage.setItem(`${PREFS_STORAGE_PREFIX}${appId}`, JSON.stringify(entries));
  } catch {
    // Ignore storage write errors
  }
}

function applyThemeColor(rgb: string): void {
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', rgb);
}

function applyDataset(canvas: HTMLCanvasElement, dataset: Record<string, string>): void {
  for (const [k, v] of Object.entries(dataset)) {
    if (canvas.dataset[k] !== v) {
      canvas.dataset[k] = v;
    }
  }
}

function openExternalUrl(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.click();
}

function copyToClipboard(text: string): void {
  if (navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(text).catch(() => {});
  }
}

function applyRouteMeta(tab: PageTab, pushHistory: boolean): void {
  const nav = getNavItemByTab(tab);
  document.title = nav.title;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', nav.description);
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.setAttribute('href', `https://yasvara.github.io${nav.path}`);
  if (pushHistory) {
    try {
      const current = parseTabFromPathname(window.location.pathname);
      if (current !== tab) {
        const search = window.location.search || '';
        window.history.pushState({ tab }, '', `${nav.path}${search}`);
      }
    } catch {
      // Ignore History API restrictions in sandboxed iframes
    }
  }
}

/**
 * Boots Yasvara AOSP inside a Dedicated OffscreenCanvas Render Worker so WebGL2,
 * glyph atlas rasterization, and WAT SIMD physics take 0 ms on the main thread.
 * Automatically falls back to main-thread execution if OffscreenCanvas or Workers
 * are unavailable (or if ?thread=main is explicitly requested).
 */
export function bootYasvara(canvas: HTMLCanvasElement): BootedYasvara {
  const params = new URLSearchParams(window.location.search);
  const forceMain = params.get('thread') === 'main';
  const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reducedMotion = Boolean(mq?.matches);
  const autostart = params.get('autostart') === '1' || reducedMotion;
  const initialTab = parseTabFromPathname(window.location.pathname);
  applyRouteMeta(initialTab, false);
  // Always resolve public assets (/assets/..., /data/...) from root even on /devices/ or /team/
  const viteBase = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const baseUrl = new URL(viteBase, window.location.origin).href;

  const supportsWorker =
    !forceMain &&
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof canvas.transferControlToOffscreen === 'function';

  let worker: Worker | null = null;
  let mainApp: YasvaraApp | null = null;
  let mirroredState: Record<string, unknown> = { thread: supportsWorker ? 'worker' : 'main' };

  const dispatch = (msg: MainToWorkerMsg): void => {
    if (worker) {
      worker.postMessage(msg);
      return;
    }
    if (!mainApp) return;
    switch (msg.type) {
      case 'resize':
        mainApp.setViewport(msg.viewportW, msg.viewportH, msg.dpr);
        break;
      case 'visibility':
        mainApp.setHidden(msg.hidden);
        break;
      case 'reducedMotion':
        mainApp.setReducedMotion(msg.reduced);
        break;
      case 'wheel':
        mainApp.onWheel(msg.deltaY);
        break;
      case 'pointerdown':
        mainApp.onPointerDown(msg.pointerId, msg.x, msg.y, msg.pointerType);
        break;
      case 'pointermove':
        mainApp.onPointerMove(msg.pointerId, msg.x, msg.y, msg.pointerType);
        break;
      case 'pointerup':
        mainApp.onPointerUp(msg.pointerId, msg.x, msg.y);
        break;
      case 'pointerleave':
        mainApp.onPointerLeave();
        break;
      case 'keydown':
        mainApp.onKeyDown(msg.key, msg.shiftKey);
        break;
      case 'scrollTo':
        mainApp.scrollTo(msg.y, msg.immediate);
        break;
      case 'scrollToAct':
        mainApp.scrollToAct(msg.actIndex, msg.immediate);
        break;
      case 'setTab':
        mainApp.setTab(msg.tab, msg.notifyHost ?? false);
        break;
      case 'setPhoneYaw':
        mainApp.setPhoneYaw(msg.yaw, msg.immediate ?? false);
        break;
      case 'setFeatureSearch':
        mainApp.setFeatureSearch(msg.query, msg.category);
        break;
      case 'setSeed':
        mainApp.setSeed(msg.seed);
        break;
      case 'setMode':
        mainApp.setMode(msg.mode);
        break;
      case 'setGlass':
        mainApp.setGlass(msg.archetype);
        break;
      case 'setGlassMenu':
        mainApp.setGlassMenu(msg.open);
        break;
      case 'openBento':
        mainApp.openBento(msg.index);
        break;
      case 'closeModal':
        mainApp.closeModal();
        break;
      case 'openSandbox':
        mainApp.openSandbox(msg.app);
        break;
      case 'closeSandbox':
        mainApp.closeSandbox();
        break;
      case 'setWallpaperEngine':
        mainApp.setWallpaperEngine(msg.engine);
        break;
      case 'setWallpaperVariant':
        mainApp.setWallpaperVariant(msg.variant);
        break;
      case 'setWallpaperPalette':
        mainApp.setWallpaperPalette(msg.paletteId);
        break;
      case 'setWallpaperInspectorTab':
        mainApp.setWallpaperInspectorTab(msg.tab);
        break;
      case 'setWallpaperOverlay':
        mainApp.setWallpaperOverlay(msg.mode);
        break;
      case 'randomizeWallpaper':
        mainApp.randomizeWallpaper();
        break;
      case 'setWallpaperSize':
        mainApp.setWallpaperSize(msg.width, msg.height);
        break;
      case 'applyWallpaperToSite':
        mainApp.applyWallpaperToSite();
        break;
      case 'resetSiteWallpaper':
        mainApp.resetSiteWallpaper();
        break;
      case 'downloadWallpaperPng':
        mainApp.downloadWallpaperPng();
        break;
      case 'dispose':
        mainApp.dispose();
        break;
    }
  };

  // Declare fine-mouse cursor state BEFORE worker/mainApp callbacks to prevent TDZ ReferenceError
  let fineMouseActive = Boolean(window.matchMedia?.('(pointer: fine)')?.matches);
  let pointerInsideCanvas = false;
  let lastSemanticCursor = 'default';
  let cachedRect = canvas.getBoundingClientRect();

  const refreshCachedRect = (): void => {
    cachedRect = canvas.getBoundingClientRect();
  };

  const syncCanvasCursor = (): void => {
    canvas.style.cursor = fineMouseActive && pointerInsideCanvas ? 'none' : lastSemanticCursor;
  };

  if (supportsWorker) {
    try {
      const offscreen = canvas.transferControlToOffscreen();
      worker = new Worker(new URL('./renderWorker.ts', import.meta.url), { type: 'module' });
      worker.onerror = (err) => {
        console.error('[Yasvara Worker Error]', err.message || err);
      };
      worker.onmessage = (e: MessageEvent<WorkerToMainMsg>) => {
        const msg = e.data;
        switch (msg.type) {
          case 'cursor':
            lastSemanticCursor = msg.cursor;
            syncCanvasCursor();
            break;
          case 'openUrl':
            openExternalUrl(msg.url);
            break;
          case 'copyText':
            copyToClipboard(msg.text);
            break;
          case 'themeColor':
            applyThemeColor(msg.rgb);
            break;
          case 'routeChange':
            applyRouteMeta(msg.tab, true);
            break;
          case 'state':
            mirroredState = msg.state;
            applyDataset(canvas, msg.dataset);
            break;
          case 'persistPrefs':
            savePersistedVmPrefs(msg.appId, msg.entries);
            break;
          case 'persistWallpaper':
            savePersistedWallpaper(msg.serialized);
            break;
          case 'downloadPng':
            triggerPngDownload(msg.filename, msg.width, msg.height, new Uint8Array(msg.buffer));
            break;
          case 'error':
            console.error('[Yasvara Worker]', msg.message);
            break;
        }
      };
      worker.postMessage(
        {
          type: 'init',
          canvas: offscreen,
          viewportW: window.innerWidth,
          viewportH: window.innerHeight,
          dpr: window.devicePixelRatio || 1,
          reducedMotion,
          autostart,
          baseUrl,
          initialTab,
          initialPrefs: readAllPersistedVmPrefs(),
          initialWallpaper: readPersistedWallpaper(),
        } satisfies MainToWorkerMsg,
        [offscreen],
      );
    } catch {
      worker?.terminate();
      worker = null;
    }
  }

  if (!worker) {
    mainApp = new YasvaraApp({
      canvas,
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      reducedMotion,
      autostart,
      baseUrl,
      initialTab,
      initialWallpaper: readPersistedWallpaper(),
      thread: 'main',
      onCursor: (cursor) => {
        lastSemanticCursor = cursor;
        syncCanvasCursor();
      },
      onOpenUrl: openExternalUrl,
      onCopyText: copyToClipboard,
      onThemeColor: applyThemeColor,
      onRouteChange: (tab) => applyRouteMeta(tab, true),
      onPersistWallpaper: savePersistedWallpaper,
      onDownloadPng: triggerPngDownload,
      onStateSync: (dataset, state) => {
        mirroredState = state;
        applyDataset(canvas, dataset);
      },
    });
  }

  // ---- Thin Main-Thread Input Forwarders (Zero Physics/Render Cost) ----
  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1;
    dispatch({ type: 'wheel', deltaY: e.deltaY * scale });
  };

  const onPointerDown = (e: PointerEvent): void => {
    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      // Pointer may be synthetic or already inactive on mobile WebViews
    }
    fineMouseActive = e.pointerType === 'mouse';
    pointerInsideCanvas = fineMouseActive;
    syncCanvasCursor();
    dispatch({
      type: 'pointerdown',
      pointerId: e.pointerId,
      x: e.clientX - cachedRect.left,
      y: e.clientY - cachedRect.top,
      pointerType: e.pointerType,
    });
  };

  const dispatchPointerSample = (e: PointerEvent): void => {
    const isMouse = e.pointerType === 'mouse' || e.pointerType === '';
    if (isMouse) {
      fineMouseActive = true;
    } else {
      fineMouseActive = false;
    }
    const localX = e.clientX - cachedRect.left;
    const localY = e.clientY - cachedRect.top;
    const inside =
      localX >= 0 &&
      localY >= 0 &&
      localX <= cachedRect.width &&
      localY <= cachedRect.height;
    if (inside !== pointerInsideCanvas) {
      pointerInsideCanvas = inside;
      syncCanvasCursor();
    }
    dispatch({
      type: 'pointermove',
      pointerId: e.pointerId,
      x: localX,
      y: localY,
      pointerType: e.pointerType || 'mouse',
    });
  };

  const onPointerMove = (e: PointerEvent): void => {
    // Use latest coalesced sub-frame hardware sample when available for 0ms latency
    const coalesced = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    const latest = coalesced && coalesced.length > 0 ? coalesced[coalesced.length - 1] : e;
    dispatchPointerSample(latest);
  };

  const onPointerUp = (e: PointerEvent): void => {
    dispatch({
      type: 'pointerup',
      pointerId: e.pointerId,
      x: e.clientX - cachedRect.left,
      y: e.clientY - cachedRect.top,
    });
  };

  const onPointerLeave = (): void => {
    pointerInsideCanvas = false;
    syncCanvasCursor();
    dispatch({ type: 'pointerleave' });
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const typingInput =
      canvas.dataset.searchFocused === '1' || canvas.dataset.wallpaperInput === '1';
    if (typingInput) {
      if (e.key === 'Backspace' || e.key === ' ' || e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
      }
      dispatch({ type: 'keydown', key: e.key, shiftKey: e.shiftKey });
      return;
    }
    if (SCROLL_KEYS.has(e.key) || (e.key === 'Backspace' && canvas.dataset.sandbox === 'open')) {
      e.preventDefault();
    }
    dispatch({ type: 'keydown', key: e.key, shiftKey: e.shiftKey });
  };

  const onResize = (): void => {
    refreshCachedRect();
    dispatch({
      type: 'resize',
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
    });
  };

  const onVisibility = (): void => {
    dispatch({ type: 'visibility', hidden: document.hidden });
  };

  const onPopState = (): void => {
    const nextTab = parseTabFromPathname(window.location.pathname);
    applyRouteMeta(nextTab, false);
    dispatch({ type: 'setTab', tab: nextTab, notifyHost: false });
  };

  const hasRawPointer = 'onpointerrawupdate' in window;
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  if (hasRawPointer) {
    window.addEventListener('pointerrawupdate' as keyof WindowEventMap, onPointerMove as EventListener, {
      passive: true,
    });
  }
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onResize);
  window.addEventListener('scroll', refreshCachedRect, { passive: true });
  window.addEventListener('popstate', onPopState);
  document.addEventListener('visibilitychange', onVisibility);

  window.__YASVARA__ = {
    scrollTo: (y: number, immediate = true) => dispatch({ type: 'scrollTo', y, immediate }),
    scrollToAct: (actIndex: number, immediate = true) =>
      dispatch({ type: 'scrollToAct', actIndex, immediate }),
    setTab: (tab: PageTab) => {
      applyRouteMeta(tab, true);
      dispatch({ type: 'setTab', tab, notifyHost: false });
    },
    setPhoneYaw: (yaw: number, immediate = false) =>
      dispatch({ type: 'setPhoneYaw', yaw, immediate }),
    setFeatureSearch: (query: string, category?: FeatureCategoryFilter) =>
      dispatch({ type: 'setFeatureSearch', query, category }),
    setSeed: (seed: SeedId) => dispatch({ type: 'setSeed', seed }),
    setMode: (mode: ThemeMode) => dispatch({ type: 'setMode', mode }),
    setGlass: (archetype: KacaArchetype | string) => dispatch({ type: 'setGlass', archetype }),
    setGlassMenu: (open: boolean) => dispatch({ type: 'setGlassMenu', open }),
    openBento: (index: number) => dispatch({ type: 'openBento', index }),
    closeModal: () => dispatch({ type: 'closeModal' }),
    openSandbox: (app?: SandboxAppId) => dispatch({ type: 'openSandbox', app }),
    closeSandbox: () => dispatch({ type: 'closeSandbox' }),
    setWallpaperEngine: (engine: WallpaperEngineId) =>
      dispatch({ type: 'setWallpaperEngine', engine }),
    setWallpaperVariant: (variant: number) =>
      dispatch({ type: 'setWallpaperVariant', variant }),
    setWallpaperPalette: (paletteId: WallpaperPaletteId) =>
      dispatch({ type: 'setWallpaperPalette', paletteId }),
    setWallpaperInspectorTab: (tab: WallpaperInspectorTab) =>
      dispatch({ type: 'setWallpaperInspectorTab', tab }),
    setWallpaperOverlay: (mode: WallpaperOverlayMode) =>
      dispatch({ type: 'setWallpaperOverlay', mode }),
    randomizeWallpaper: () => dispatch({ type: 'randomizeWallpaper' }),
    setWallpaperSize: (width: number, height: number) =>
      dispatch({ type: 'setWallpaperSize', width, height }),
    applyWallpaperToSite: () => dispatch({ type: 'applyWallpaperToSite' }),
    resetSiteWallpaper: () => dispatch({ type: 'resetSiteWallpaper' }),
    downloadWallpaperPng: () => dispatch({ type: 'downloadWallpaperPng' }),
    getState: () => (mainApp ? mainApp.getState() : mirroredState),
  };

  return {
    thread: worker ? 'worker' : 'main',
    dispose: () => {
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      if (hasRawPointer) {
        window.removeEventListener('pointerrawupdate' as keyof WindowEventMap, onPointerMove as EventListener);
      }
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', refreshCachedRect);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.style.cursor = 'default';
      dispatch({ type: 'dispose' });
      worker?.terminate();
    },
  };
}
