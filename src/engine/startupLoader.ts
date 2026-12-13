/**
 * Real milestone-driven startup loading controller.
 *
 * Replaces any artificial boot timer / white flash with actual resource loading
 * progress tied directly to engine initialization, WebGL2 shader compilation,
 * typography loading, and first real WebGL2 frame presentation.
 */

export type StartupMilestone = 'boot' | 'kernel' | 'webgl' | 'fonts' | 'ready' | 'error';

export interface StartupMilestoneInfo {
  readonly stage: StartupMilestone;
  readonly percent: number;
  readonly label: string;
}

const MILESTONE_ORDER: Record<StartupMilestone, number> = {
  boot: 0,
  kernel: 1,
  webgl: 2,
  fonts: 3,
  ready: 4,
  error: 5,
};

export const MILESTONE_SPECS: Record<StartupMilestone, StartupMilestoneInfo> = {
  boot: { stage: 'boot', percent: 12, label: 'Loading engine…' },
  kernel: { stage: 'kernel', percent: 34, label: 'Initializing physics kernel…' },
  webgl: { stage: 'webgl', percent: 68, label: 'Compiling WebGL2 pipeline…' },
  fonts: { stage: 'fonts', percent: 88, label: 'Loading typography…' },
  ready: { stage: 'ready', percent: 100, label: 'Ready' },
  error: { stage: 'error', percent: 100, label: 'WebGL2 unavailable' },
};

export class StartupProgressTracker {
  private current: StartupMilestone = 'boot';
  private errorMessage: string | null = null;

  public get stage(): StartupMilestone {
    return this.current;
  }

  public get percent(): number {
    return MILESTONE_SPECS[this.current].percent;
  }

  public get label(): string {
    return this.errorMessage ?? MILESTONE_SPECS[this.current].label;
  }

  public get isDone(): boolean {
    return this.current === 'ready';
  }

  /**
   * Monotonically advances to a real startup milestone (never regresses).
   */
  public advance(next: StartupMilestone, customLabel?: string): StartupMilestoneInfo {
    if (next === 'error') {
      this.current = 'error';
      this.errorMessage = customLabel ?? MILESTONE_SPECS.error.label;
      return { stage: 'error', percent: 100, label: this.errorMessage };
    }
    if (this.current === 'ready' || this.current === 'error') {
      return { stage: this.current, percent: this.percent, label: this.label };
    }
    if (MILESTONE_ORDER[next] > MILESTONE_ORDER[this.current]) {
      this.current = next;
    }
    return {
      stage: this.current,
      percent: MILESTONE_SPECS[this.current].percent,
      label: customLabel ?? MILESTONE_SPECS[this.current].label,
    };
  }
}

export interface StartupOverlayHandle {
  advance: (stage: StartupMilestone, customLabel?: string) => void;
  fail: (message: string) => void;
  dispose: () => void;
}

/**
 * Binds the pure StartupProgressTracker to the real DOM `#yasvara-loader` overlay.
 */
export function attachStartupOverlay(doc: Document): StartupOverlayHandle {
  const tracker = new StartupProgressTracker();
  const root = doc.getElementById('yasvara-loader');
  const bar = doc.getElementById('yasvara-loader-bar');
  const text = doc.getElementById('yasvara-loader-status');
  let removeTimer: number | null = null;
  let disposed = false;

  const syncDom = (): void => {
    if (!root || disposed) return;
    const pct = tracker.percent;
    if (bar) {
      bar.style.transform = `scaleX(${(pct / 100).toFixed(3)})`;
    }
    if (text) {
      text.textContent = tracker.label;
    }
    root.dataset.stage = tracker.stage;
  };

  syncDom();

  const advance = (stage: StartupMilestone, customLabel?: string): void => {
    if (disposed) return;
    const prevDone = tracker.isDone;
    tracker.advance(stage, customLabel);
    syncDom();
    if (!prevDone && tracker.isDone && root) {
      root.dataset.done = '1';
      root.setAttribute('aria-hidden', 'true');
      removeTimer = window.setTimeout(() => {
        root.remove();
      }, 340);
    }
  };

  const fail = (message: string): void => {
    if (disposed) return;
    tracker.advance('error', message);
    syncDom();
    if (root) {
      root.dataset.error = '1';
    }
  };

  return {
    advance,
    fail,
    dispose: () => {
      disposed = true;
      if (removeTimer !== null) {
        window.clearTimeout(removeTimer);
        removeTimer = null;
      }
    },
  };
}
