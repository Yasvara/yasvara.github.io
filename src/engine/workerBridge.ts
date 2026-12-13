import { YasvaraApp } from '../app/YasvaraApp';
import type { SandboxAppId } from '../app/sandboxState';
import { getNavItemByTab, PageTab, parseTabFromPathname } from '../data/content';
import type { FeatureCategoryFilter } from '../data/featureSearch';
import { resolveBrowserCompat } from './browserCompat';
import type { KacaArchetype } from './kacaEngine';
import { SeedId, ThemeMode } from './m3Color';
import type { MainToWorkerMsg, WorkerToMainMsg } from './renderWorker';
import { attachStartupOverlay } from './startupLoader';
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
 * Replaces a neutered `<canvas>` (after `transferControlToOffscreen()`) with a clean clone
 * so main-thread WebGL2 fallback can always obtain a fresh context safely.
 */
function replaceNeuteredCanvas(oldCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const fresh = oldCanvas.cloneNode(true) as HTMLCanvasElement;
  oldCanvas.parentNode?.replaceChild(fresh, oldCanvas);
  return fresh;
}

/**
 * Boots Yasvara AOSP with cross-browser stability guards (Opera, Opera GX, Brave, Safari,
 * Firefox, Chrome/Edge), real milestone startup progress, and automatic Worker -> Main fallback.
 */
export function bootYasvara(initialCanvas: HTMLCanvasElement): BootedYasvara {
  let activeCanvas = initialCanvas;
  const loader = attachStartupOverlay(document);
  const params = new URLSearchParams(window.location.search);
  const forceMain = params.get('thread') === 'main';
  const forceWorker = params.get('thread') === 'worker';
  const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reducedMotion = Boolean(mq?.matches);
  const autostart = params.get('autostart') === '1' || reducedMotion;
  const initialTab = parseTabFromPathname(window.location.pathname);
  applyRouteMeta(initialTab, false);

  const viteBase = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const baseUrl = new URL(viteBase, window.location.origin).href;

  const isBraveApi = Boolean(
    (navigator as unknown as { brave?: { isBrave?: () => Promise<boolean> } }).brave,
  );
  const compat = resolveBrowserCompat({
    userAgent: navigator.userAgent || '',
    isBraveApi,
    hasWorker: typeof Worker !== 'undefined',
    hasOffscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    hasTransferControl: typeof activeCanvas.transferControlToOffscreen === 'function',
    forceMain,
    forceWorker,
  });

  const effectiveDpr = Math.min(window.devicePixelRatio || 1, compat.maxDpr);

  let worker: Worker | null = null;
  let mainApp: YasvaraApp | null = null;
  let mirroredState: Record<string, unknown> = {
    thread: compat.useRenderWorker ? 'worker' : 'main',
    browserFamily: compat.browserFamily,
  };
  let workerReady = false;
  let workerWatchdog: number | null = null;
  let transferredToOffscreen = false;
  let disposed = false;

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
        mainApp.onPointerMove(msg.pointerId, msg.x, msg.y, msg.pointerType, msg.ts);
        break;
      case 'pointerup':
        mainApp.onPointerUp(msg.pointerId, msg.x, msg.y, msg.ts);
        break;
      case 'pointercancel':
        mainApp.onPointerCancel(msg.pointerId, msg.ts);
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

  let fineMouseActive = Boolean(window.matchMedia?.('(pointer: fine)')?.matches);
  let pointerInsideCanvas = false;
  let lastSemanticCursor = 'default';
  let cachedRect = activeCanvas.getBoundingClientRect();

  const refreshCachedRect = (): void => {
    cachedRect = activeCanvas.getBoundingClientRect();
  };

  const syncCanvasCursor = (): void => {
    activeCanvas.style.cursor = fineMouseActive && pointerInsideCanvas ? 'none' : lastSemanticCursor;
  };

  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1;
    dispatch({ type: 'wheel', deltaY: e.deltaY * scale });
  };

  const onPointerDown = (e: PointerEvent): void => {
    try {
      activeCanvas.setPointerCapture?.(e.pointerId);
    } catch {
      // Synthetic or inactive pointer on mobile WebViews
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

  // Coalesce high-frequency mouse moves to 1 dispatch per frame so Opera/Brave never flood queues
  let pendingMove: MainToWorkerMsg | null = null;
  let moveRafId: number | null = null;

  const flushPendingMove = (): void => {
    moveRafId = null;
    if (pendingMove) {
      const msg = pendingMove;
      pendingMove = null;
      dispatch(msg);
    }
  };

  const onPointerMove = (e: PointerEvent): void => {
    const isMouse = e.pointerType === 'mouse' || e.pointerType === '';
    fineMouseActive = isMouse;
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
    const msg: MainToWorkerMsg = {
      type: 'pointermove',
      pointerId: e.pointerId,
      x: localX,
      y: localY,
      pointerType: e.pointerType || 'mouse',
      ts: e.timeStamp || performance.now(),
    };
    if (!isMouse) {
      // Touch drags dispatch immediately for crisp 1:1 finger tracking
      dispatch(msg);
      return;
    }
    pendingMove = msg;
    if (moveRafId === null) {
      moveRafId = window.requestAnimationFrame(flushPendingMove);
    }
  };

  const onTouchMovePrevent = (e: TouchEvent): void => {
    if (e.cancelable) {
      e.preventDefault();
    }
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (pendingMove) {
      if (moveRafId !== null) {
        window.cancelAnimationFrame(moveRafId);
        moveRafId = null;
      }
      flushPendingMove();
    }
    dispatch({
      type: 'pointerup',
      pointerId: e.pointerId,
      x: e.clientX - cachedRect.left,
      y: e.clientY - cachedRect.top,
      ts: e.timeStamp || performance.now(),
    });
  };

  const onPointerCancel = (e: PointerEvent): void => {
    dispatch({
      type: 'pointercancel',
      pointerId: e.pointerId,
      ts: e.timeStamp || performance.now(),
    });
  };

  const onPointerLeave = (): void => {
    pointerInsideCanvas = false;
    syncCanvasCursor();
    dispatch({ type: 'pointerleave' });
  };

  const attachCanvasListeners = (el: HTMLCanvasElement): void => {
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchmove', onTouchMovePrevent, { passive: false });
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointerleave', onPointerLeave);
  };

  const detachCanvasListeners = (el: HTMLCanvasElement): void => {
    el.removeEventListener('wheel', onWheel);
    el.removeEventListener('touchmove', onTouchMovePrevent);
    el.removeEventListener('pointerdown', onPointerDown);
    el.removeEventListener('pointerleave', onPointerLeave);
  };

  const bootMainThread = (needsCanvasReplacement: boolean): void => {
    if (disposed || mainApp) return;
    if (workerWatchdog !== null) {
      window.clearTimeout(workerWatchdog);
      workerWatchdog = null;
    }
    if (worker) {
      worker.terminate();
      worker = null;
    }
    if (needsCanvasReplacement) {
      detachCanvasListeners(activeCanvas);
      activeCanvas = replaceNeuteredCanvas(activeCanvas);
      attachCanvasListeners(activeCanvas);
      refreshCachedRect();
    }
    try {
      mainApp = new YasvaraApp({
        canvas: activeCanvas,
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
        dpr: Math.min(window.devicePixelRatio || 1, compat.maxDpr),
        reducedMotion,
        autostart,
        baseUrl,
        initialTab,
        initialWallpaper: readPersistedWallpaper(),
        thread: 'main',
        onStartupStage: (stage) => loader.advance(stage),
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
          applyDataset(activeCanvas, dataset);
          if (dataset.ready === 'true') {
            loader.advance('ready');
          }
        },
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'WebGL2 is unavailable. Enable hardware acceleration and reload.';
      loader.fail(message);
    }
  };

  attachCanvasListeners(activeCanvas);

  if (compat.useRenderWorker) {
    try {
      const offscreen = activeCanvas.transferControlToOffscreen();
      transferredToOffscreen = true;
      worker = new Worker(new URL('./renderWorker.ts', import.meta.url), { type: 'module' });
      const recoverFromWorkerFailure = (): void => {
        if (!workerReady && !mainApp && !disposed) {
          bootMainThread(true);
        }
      };
      worker.onerror = () => recoverFromWorkerFailure();
      worker.onmessageerror = () => recoverFromWorkerFailure();
      worker.onmessage = (e: MessageEvent<WorkerToMainMsg>) => {
        const msg = e.data;
        switch (msg.type) {
          case 'startupStage':
            loader.advance(msg.stage);
            if (msg.stage === 'ready') {
              workerReady = true;
              if (workerWatchdog !== null) {
                window.clearTimeout(workerWatchdog);
                workerWatchdog = null;
              }
            }
            break;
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
            applyDataset(activeCanvas, msg.dataset);
            if (msg.dataset.ready === 'true') {
              workerReady = true;
              loader.advance('ready');
              if (workerWatchdog !== null) {
                window.clearTimeout(workerWatchdog);
                workerWatchdog = null;
              }
            }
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
            recoverFromWorkerFailure();
            break;
        }
      };
      workerWatchdog = window.setTimeout(() => {
        if (!workerReady && !mainApp && !disposed) {
          bootMainThread(true);
        }
      }, 6500);
      worker.postMessage(
        {
          type: 'init',
          canvas: offscreen,
          viewportW: window.innerWidth,
          viewportH: window.innerHeight,
          dpr: effectiveDpr,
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
      bootMainThread(transferredToOffscreen);
    }
  } else {
    bootMainThread(false);
  }

  const onKeyDown = (e: KeyboardEvent): void => {
    const typingInput =
      activeCanvas.dataset.searchFocused === '1' || activeCanvas.dataset.wallpaperInput === '1';
    if (typingInput) {
      if (e.key === 'Backspace' || e.key === ' ' || e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
      }
      dispatch({ type: 'keydown', key: e.key, shiftKey: e.shiftKey });
      return;
    }
    if (SCROLL_KEYS.has(e.key) || (e.key === 'Backspace' && activeCanvas.dataset.sandbox === 'open')) {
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
      dpr: Math.min(window.devicePixelRatio || 1, compat.maxDpr),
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

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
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
      disposed = true;
      loader.dispose();
      if (workerWatchdog !== null) {
        window.clearTimeout(workerWatchdog);
        workerWatchdog = null;
      }
      if (moveRafId !== null) {
        window.cancelAnimationFrame(moveRafId);
        moveRafId = null;
      }
      detachCanvasListeners(activeCanvas);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', refreshCachedRect);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('visibilitychange', onVisibility);
      activeCanvas.style.cursor = 'default';
      dispatch({ type: 'dispose' });
      worker?.terminate();
    },
  };
}
