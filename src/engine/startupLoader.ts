/**
 * Real milestone & network-resource driven startup loading controller.
 *
 * Tracks genuine browser resource arrivals (PerformanceResourceTiming) plus
 * engine initialization milestones (bundle -> worker -> physics kernel ->
 * WebGL2 context -> shader compilation -> typography -> first real painted frame),
 * and drives frame-smooth visual interpolation so the progress bar and status
 * label glide dynamically all the way to 100% before revealing the live app.
 */

export type StartupMilestone =
  | 'boot'
  | 'worker'
  | 'kernel'
  | 'webgl'
  | 'shaders'
  | 'fonts'
  | 'ready'
  | 'error';

export interface StartupMilestoneInfo {
  readonly stage: StartupMilestone;
  readonly percent: number;
  readonly label: string;
}

export interface VisualLoaderState {
  readonly stage: StartupMilestone;
  readonly percent: number;
  readonly exactPercent: number;
  readonly label: string;
  readonly shouldDismiss: boolean;
}

const MILESTONE_ORDER: Record<StartupMilestone, number> = {
  boot: 0,
  worker: 1,
  kernel: 2,
  webgl: 3,
  shaders: 4,
  fonts: 5,
  ready: 6,
  error: 7,
};

export const MILESTONE_SPECS: Record<StartupMilestone, StartupMilestoneInfo> = {
  boot: { stage: 'boot', percent: 8, label: 'Loading web bundle…' },
  worker: { stage: 'worker', percent: 24, label: 'Starting render engine…' },
  kernel: { stage: 'kernel', percent: 42, label: 'Initializing physics kernel…' },
  webgl: { stage: 'webgl', percent: 58, label: 'Acquiring WebGL2 surface…' },
  shaders: { stage: 'shaders', percent: 76, label: 'Compiling glass shaders…' },
  fonts: { stage: 'fonts', percent: 90, label: 'Loading typography…' },
  ready: { stage: 'ready', percent: 100, label: 'Ready' },
  error: { stage: 'error', percent: 100, label: 'WebGL2 unavailable' },
};

const NEXT_STAGE_CAP: Record<StartupMilestone, number> = {
  boot: 22,
  worker: 39,
  kernel: 55,
  webgl: 73,
  shaders: 88,
  fonts: 97,
  ready: 100,
  error: 100,
};

const COMPLETION_HOLD_SEC = 0.12;
const READY_SWEEP_DURATION_SEC = 0.34;

export function resolveVisualStageForPercent(percent: number): StartupMilestone {
  if (percent >= 100) return 'ready';
  if (percent >= MILESTONE_SPECS.fonts.percent) return 'fonts';
  if (percent >= MILESTONE_SPECS.shaders.percent) return 'shaders';
  if (percent >= MILESTONE_SPECS.webgl.percent) return 'webgl';
  if (percent >= MILESTONE_SPECS.kernel.percent) return 'kernel';
  if (percent >= MILESTONE_SPECS.worker.percent) return 'worker';
  return 'boot';
}

export class StartupProgressTracker {
  private current: StartupMilestone = 'boot';
  private currentPercent: number = MILESTONE_SPECS.boot.percent;
  private visualPercent: number = MILESTONE_SPECS.boot.percent;
  private readySweepRate = 0;
  private completionHoldElapsed = 0;
  private errorMessage: string | null = null;
  private customLabel: string | null = null;
  private observedResources = 0;

  public get stage(): StartupMilestone {
    return this.current;
  }

  public get percent(): number {
    return Math.round(this.currentPercent);
  }

  public get displayedPercent(): number {
    return Math.round(this.visualPercent);
  }

  public get label(): string {
    return this.errorMessage ?? this.customLabel ?? MILESTONE_SPECS[this.current].label;
  }

  public get isDone(): boolean {
    return this.current === 'ready';
  }

  public get observedResourceCount(): number {
    return this.observedResources;
  }

  /**
   * Monotonically advances to a real startup milestone (never regresses).
   */
  public advance(next: StartupMilestone, customLabel?: string): StartupMilestoneInfo {
    if (next === 'error') {
      this.current = 'error';
      this.currentPercent = 100;
      this.visualPercent = 100;
      this.errorMessage = customLabel ?? MILESTONE_SPECS.error.label;
      return { stage: 'error', percent: 100, label: this.errorMessage };
    }
    if (this.current === 'ready' || this.current === 'error') {
      return { stage: this.current, percent: this.percent, label: this.label };
    }
    if (MILESTONE_ORDER[next] > MILESTONE_ORDER[this.current]) {
      this.current = next;
      this.customLabel = customLabel ?? null;
      this.currentPercent = Math.max(this.currentPercent, MILESTONE_SPECS[next].percent);
      if (next === 'ready') {
        const remaining = Math.max(0, 100 - this.visualPercent);
        this.readySweepRate = Math.max(140, remaining / READY_SWEEP_DURATION_SEC);
      }
    }
    return {
      stage: this.current,
      percent: this.percent,
      label: customLabel ?? MILESTONE_SPECS[this.current].label,
    };
  }

  /**
   * Records a real completed network resource (PerformanceResourceTiming entry)
   * and smoothly advances progress within the current stage's headroom without
   * ever crossing the next real milestone gate prematurely.
   */
  public recordResourceLoaded(count = 1): number {
    if (this.current === 'ready' || this.current === 'error' || count <= 0) {
      return this.percent;
    }
    this.observedResources += count;
    const cap = NEXT_STAGE_CAP[this.current];
    const remaining = Math.max(0, cap - this.currentPercent);
    const step = Math.min(remaining, Math.max(1.2, remaining * 0.28));
    this.currentPercent = Math.min(cap, this.currentPercent + step);
    return this.percent;
  }

  /**
   * Synchronizes with any higher real progress already observed by the inline
   * pre-module resource observer in `index.html`.
   */
  public absorbInitialPercent(initialPct: number): void {
    if (this.current === 'ready' || this.current === 'error') return;
    const cap = Math.max(NEXT_STAGE_CAP[this.current], 34);
    const clamped = Math.max(0, Math.min(cap, initialPct));
    if (clamped > this.currentPercent) {
      this.currentPercent = clamped;
    }
    if (clamped > this.visualPercent) {
      this.visualPercent = clamped;
    }
  }

  /**
   * Advances visual progress smoothly for one animation frame (`dtSec`),
   * gently creeping within the active stage's headroom while waiting on I/O,
   * and sweeping dynamically through intermediate milestones up to 100% once
   * `ready` is reached before signaling dismissal.
   */
  public stepVisual(dtSec: number, reducedMotion = false): VisualLoaderState {
    const dt = Math.max(0, Math.min(0.1, Number.isFinite(dtSec) ? dtSec : 0));

    if (this.current === 'error') {
      this.visualPercent = 100;
      return {
        stage: 'error',
        percent: 100,
        exactPercent: 100,
        label: this.label,
        shouldDismiss: false,
      };
    }

    if (this.current === 'ready') {
      if (reducedMotion) {
        this.visualPercent = 100;
        return {
          stage: 'ready',
          percent: 100,
          exactPercent: 100,
          label: MILESTONE_SPECS.ready.label,
          shouldDismiss: true,
        };
      }

      if (this.visualPercent < 100) {
        const rate = this.readySweepRate > 0 ? this.readySweepRate : 220;
        this.visualPercent = Math.min(100, this.visualPercent + rate * dt);
      } else {
        this.completionHoldElapsed += dt;
      }

      const pct = Math.min(100, Math.round(this.visualPercent));
      const visStage = resolveVisualStageForPercent(pct);
      return {
        stage: visStage,
        percent: pct,
        exactPercent: this.visualPercent,
        label: MILESTONE_SPECS[visStage].label,
        shouldDismiss: this.visualPercent >= 100 && this.completionHoldElapsed >= COMPLETION_HOLD_SEC,
      };
    }

    // Active loading phase: gently approach current stage's headroom ceiling so
    // the progress indicator stays visibly alive while downloading worker/assets
    // without ever crossing the next real milestone prematurely.
    const cap = NEXT_STAGE_CAP[this.current];
    if (this.currentPercent < cap && dt > 0) {
      const headroom = cap - this.currentPercent;
      const creep = headroom * (1 - Math.exp(-dt * 1.15));
      this.currentPercent = Math.min(cap, this.currentPercent + creep);
    }

    if (reducedMotion) {
      this.visualPercent = this.currentPercent;
    } else if (dt > 0) {
      const gap = Math.max(0, this.currentPercent - this.visualPercent);
      const delta = gap * (1 - Math.exp(-dt * 10.5));
      this.visualPercent = Math.min(this.currentPercent, this.visualPercent + Math.max(delta, gap > 0.05 ? dt * 18 : gap));
    }

    const pct = Math.min(cap, Math.round(this.visualPercent));
    const visStage = resolveVisualStageForPercent(pct);
    const activeStage =
      MILESTONE_ORDER[visStage] <= MILESTONE_ORDER[this.current] ? visStage : this.current;
    return {
      stage: activeStage,
      percent: pct,
      exactPercent: this.visualPercent,
      label:
        activeStage === this.current && this.customLabel
          ? this.customLabel
          : MILESTONE_SPECS[activeStage].label,
      shouldDismiss: false,
    };
  }
}

export interface StartupOverlayHandle {
  advance: (stage: StartupMilestone, customLabel?: string) => void;
  fail: (message: string) => void;
  dispose: () => void;
}

interface InlineBootBridge {
  pct?: number;
  disconnect?: () => void;
}

/**
 * Binds the pure StartupProgressTracker + real browser PerformanceResourceTiming
 * observer to the M3 Expressive + Kaca Glass `#yasvara-loader` DOM overlay.
 */
export function attachStartupOverlay(doc: Document): StartupOverlayHandle {
  const tracker = new StartupProgressTracker();
  const win = doc.defaultView as (Window & { __YV_BOOT__?: InlineBootBridge }) | null;
  if (win?.__YV_BOOT__) {
    if (typeof win.__YV_BOOT__.pct === 'number') {
      tracker.absorbInitialPercent(win.__YV_BOOT__.pct);
    }
    win.__YV_BOOT__.disconnect?.();
  }

  const root = doc.getElementById('yasvara-loader');
  const barEl = doc.getElementById('yasvara-loader-bar');
  const pctEl = doc.getElementById('yasvara-loader-pct');
  const text = doc.getElementById('yasvara-loader-status');
  const stepEls = doc.querySelectorAll<HTMLElement>('#yasvara-loader-steps .yv-step');
  const reducedMotion =
    typeof win?.matchMedia === 'function' &&
    win.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let rafId: number | null = null;
  let lastFrameMs: number | null = null;
  let removeTimer: number | null = null;
  let dismissed = false;
  let disposed = false;
  let perfObserver: PerformanceObserver | null = null;

  if (barEl) {
    // RAF drives exact frame-accurate progress; disable CSS clip-path lag so bar & % stay locked in sync
    barEl.style.transition = 'none';
  }

  const stageToStepIndex = (stage: StartupMilestone): number => {
    switch (stage) {
      case 'boot':
      case 'worker':
        return 0;
      case 'kernel':
        return 1;
      case 'webgl':
        return 2;
      case 'shaders':
      case 'fonts':
        return 3;
      case 'ready':
      case 'error':
        return 4;
    }
  };

  const applyVisualState = (state: VisualLoaderState): void => {
    if (!root || disposed) return;
    const frac = Math.max(0.06, Math.min(1, state.exactPercent / 100));
    root.style.setProperty('--yv-progress', frac.toFixed(4));
    if (pctEl) {
      pctEl.textContent = `${state.percent}%`;
    }
    if (text) {
      text.textContent = state.label;
    }
    root.dataset.stage = state.stage;
    if (stepEls.length > 0) {
      const activeIdx = stageToStepIndex(state.stage);
      const isDone = state.stage === 'ready';
      for (let i = 0; i < stepEls.length; i++) {
        stepEls[i].dataset.s = isDone ? 'done' : i < activeIdx ? 'done' : i === activeIdx ? 'active' : 'idle';
      }
    }

    if (state.shouldDismiss && !dismissed) {
      dismissed = true;
      perfObserver?.disconnect();
      perfObserver = null;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      root.dataset.done = '1';
      root.setAttribute('aria-hidden', 'true');
      removeTimer = window.setTimeout(() => {
        root.remove();
      }, 420);
    }
  };

  const tick = (nowMs: number): void => {
    rafId = null;
    if (disposed || dismissed || !root) return;
    const dtSec = lastFrameMs === null ? 1 / 60 : Math.max(0, (nowMs - lastFrameMs) / 1000);
    lastFrameMs = nowMs;
    const state = tracker.stepVisual(dtSec, reducedMotion);
    applyVisualState(state);
    if (!dismissed && tracker.stage !== 'error') {
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const ensureLoop = (): void => {
    if (disposed || dismissed || rafId !== null || !root) return;
    lastFrameMs = null;
    rafId = window.requestAnimationFrame(tick);
  };

  // Observe real browser network resources (worker chunks, fonts, media) as they finish downloading
  try {
    if (typeof PerformanceObserver !== 'undefined') {
      perfObserver = new PerformanceObserver((list) => {
        if (disposed || tracker.isDone) return;
        const n = list.getEntries().length;
        if (n > 0) {
          tracker.recordResourceLoaded(n);
        }
      });
      perfObserver.observe({ type: 'resource', buffered: false });
    }
  } catch {
    // Ignore unsupported PerformanceObserver options
  }

  // Track real font-face readiness when web fonts settle
  try {
    if (doc.fonts?.ready) {
      void doc.fonts.ready.then(() => {
        if (!disposed && !tracker.isDone) {
          tracker.recordResourceLoaded(2);
        }
      });
    }
  } catch {
    // Ignore FontFaceSet restrictions
  }

  applyVisualState(tracker.stepVisual(0, reducedMotion));
  ensureLoop();

  const advance = (stage: StartupMilestone, customLabel?: string): void => {
    if (disposed || dismissed) return;
    tracker.advance(stage, customLabel);
    if (stage === 'ready') {
      perfObserver?.disconnect();
      perfObserver = null;
      if (reducedMotion) {
        applyVisualState(tracker.stepVisual(0, true));
        return;
      }
    }
    applyVisualState(tracker.stepVisual(0, reducedMotion));
    ensureLoop();
  };

  const fail = (message: string): void => {
    if (disposed) return;
    perfObserver?.disconnect();
    perfObserver = null;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    tracker.advance('error', message);
    applyVisualState(tracker.stepVisual(0, true));
    if (root) {
      root.dataset.error = '1';
    }
  };

  return {
    advance,
    fail,
    dispose: () => {
      disposed = true;
      perfObserver?.disconnect();
      perfObserver = null;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (removeTimer !== null) {
        window.clearTimeout(removeTimer);
        removeTimer = null;
      }
    },
  };
}
