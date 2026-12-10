import { YasvaraApp } from '../app/YasvaraApp';
import type { SandboxAppId } from '../app/sandboxState';
import { SeedId, ThemeMode } from './m3Color';
import type { MainToWorkerMsg, WorkerToMainMsg } from './renderWorker';

declare global {
  interface Window {
    __YASVARA__?: {
      scrollTo: (y: number, immediate?: boolean) => void;
      scrollToAct: (actIndex: number, immediate?: boolean) => void;
      setSeed: (seed: SeedId) => void;
      setMode: (mode: ThemeMode) => void;
      openBento: (index: number) => void;
      closeModal: () => void;
      openSandbox: (app?: SandboxAppId) => void;
      closeSandbox: () => void;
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

/**
 * Boots Yasvara OS inside a Dedicated OffscreenCanvas Render Worker so WebGL2,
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
  const baseUrl = new URL('./', window.location.href).href;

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
        mainApp.onPointerMove(msg.pointerId, msg.x, msg.y);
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
      case 'setSeed':
        mainApp.setSeed(msg.seed);
        break;
      case 'setMode':
        mainApp.setMode(msg.mode);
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
      case 'dispose':
        mainApp.dispose();
        break;
    }
  };

  if (supportsWorker) {
    try {
      const offscreen = canvas.transferControlToOffscreen();
      worker = new Worker(new URL('./renderWorker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<WorkerToMainMsg>) => {
        const msg = e.data;
        switch (msg.type) {
          case 'cursor':
            canvas.style.cursor = msg.cursor;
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
          case 'state':
            mirroredState = msg.state;
            applyDataset(canvas, msg.dataset);
            break;
          case 'persistPrefs':
            savePersistedVmPrefs(msg.appId, msg.entries);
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
          initialPrefs: readAllPersistedVmPrefs(),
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
      thread: 'main',
      onCursor: (cursor) => {
        canvas.style.cursor = cursor;
      },
      onOpenUrl: openExternalUrl,
      onCopyText: copyToClipboard,
      onThemeColor: applyThemeColor,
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
    const rect = canvas.getBoundingClientRect();
    dispatch({
      type: 'pointerdown',
      pointerId: e.pointerId,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      pointerType: e.pointerType,
    });
  };

  const onPointerMove = (e: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    dispatch({
      type: 'pointermove',
      pointerId: e.pointerId,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const onPointerUp = (e: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    dispatch({
      type: 'pointerup',
      pointerId: e.pointerId,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const onPointerLeave = (): void => {
    dispatch({ type: 'pointerleave' });
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (SCROLL_KEYS.has(e.key) || (e.key === 'Backspace' && canvas.dataset.sandbox === 'open')) {
      e.preventDefault();
    }
    dispatch({ type: 'keydown', key: e.key, shiftKey: e.shiftKey });
  };

  const onResize = (): void => {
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

  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);

  window.__YASVARA__ = {
    scrollTo: (y: number, immediate = true) => dispatch({ type: 'scrollTo', y, immediate }),
    scrollToAct: (actIndex: number, immediate = true) =>
      dispatch({ type: 'scrollToAct', actIndex, immediate }),
    setSeed: (seed: SeedId) => dispatch({ type: 'setSeed', seed }),
    setMode: (mode: ThemeMode) => dispatch({ type: 'setMode', mode }),
    openBento: (index: number) => dispatch({ type: 'openBento', index }),
    closeModal: () => dispatch({ type: 'closeModal' }),
    openSandbox: (app?: SandboxAppId) => dispatch({ type: 'openSandbox', app }),
    closeSandbox: () => dispatch({ type: 'closeSandbox' }),
    getState: () => (mainApp ? mainApp.getState() : mirroredState),
  };

  return {
    thread: worker ? 'worker' : 'main',
    dispose: () => {
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      dispatch({ type: 'dispose' });
      worker?.terminate();
    },
  };
}
