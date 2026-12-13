/**
 * Cross-browser compatibility detection & safe runtime strategy selection.
 *
 * Specifically protects against known GPU-process / OffscreenCanvas Worker crashes
 * observed in Opera / Opera GX (ANGLE Vulkan/D3D11 worker sandbox) and Brave
 * (Shields Fingerprinting/Farbling on OffscreenCanvas 2D/WebGL2 inside Dedicated Workers).
 */

export interface BrowserCompatInput {
  readonly userAgent: string;
  readonly isBraveApi?: boolean;
  readonly hasWorker: boolean;
  readonly hasOffscreenCanvas: boolean;
  readonly hasTransferControl: boolean;
  readonly forceMain?: boolean;
  readonly forceWorker?: boolean;
}

export interface BrowserCompatDecision {
  readonly browserFamily: 'brave' | 'opera' | 'safari' | 'firefox' | 'chromium' | 'other';
  readonly useRenderWorker: boolean;
  readonly reason: string;
  readonly maxDpr: number;
  readonly allowWebGpuProbe: boolean;
}

export function detectBrowserFamily(
  userAgent: string,
  isBraveApi = false,
): BrowserCompatDecision['browserFamily'] {
  if (isBraveApi || /\bBrave\b/i.test(userAgent)) {
    return 'brave';
  }
  if (/\bOPR\/|\bOpera\b|\bOPX\/|\bOperaGX\b/i.test(userAgent)) {
    return 'opera';
  }
  if (/Firefox\/|FxiOS\//i.test(userAgent)) {
    return 'firefox';
  }
  if (/Safari\//i.test(userAgent) && !/Chrome\/|Chromium\/|CriOS\/|Edg\//i.test(userAgent)) {
    return 'safari';
  }
  if (/Chrome\/|Chromium\/|Edg\//i.test(userAgent)) {
    return 'chromium';
  }
  return 'other';
}

/**
 * Pure decision function for choosing between Dedicated OffscreenCanvas Worker vs
 * rock-solid main-thread WebGL2 rendering.
 */
export function resolveBrowserCompat(input: BrowserCompatInput): BrowserCompatDecision {
  const family = detectBrowserFamily(input.userAgent, Boolean(input.isBraveApi));
  const workerCapable =
    input.hasWorker && input.hasOffscreenCanvas && input.hasTransferControl;

  // Never eagerly spin up a concurrent WebGPU Dawn device alongside WebGL2 on startup
  // (known GPU-process reset trigger on Opera, Brave, and hybrid dual-GPU drivers).
  const allowWebGpuProbe = false;
  const maxDpr = family === 'opera' || family === 'brave' ? 1.75 : 2.0;

  if (input.forceMain) {
    return {
      browserFamily: family,
      useRenderWorker: false,
      reason: 'forced-main',
      maxDpr,
      allowWebGpuProbe,
    };
  }

  if (!workerCapable) {
    return {
      browserFamily: family,
      useRenderWorker: false,
      reason: 'offscreen-unavailable',
      maxDpr,
      allowWebGpuProbe,
    };
  }

  if (input.forceWorker) {
    return {
      browserFamily: family,
      useRenderWorker: true,
      reason: 'forced-worker',
      maxDpr,
      allowWebGpuProbe,
    };
  }

  // Mobile browsers (Android Chrome, iOS Safari, mobile WebViews) avoid double ESM worker
  // module waterfalls and OffscreenCanvas WebGL2 transfer stalls by running on main thread.
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobi/i.test(input.userAgent);
  if (isMobileUa) {
    return {
      browserFamily: family,
      useRenderWorker: false,
      reason: 'mobile-main-thread-stability',
      maxDpr,
      allowWebGpuProbe,
    };
  }

  // Brave Shields Farbling & Opera/Opera GX OffscreenCanvas Worker GPU sandbox are
  // prone to tab/GPU-process crashes when transferring WebGL2 + 2D OffscreenCanvas into a Worker.
  // Safari/Firefox also have inconsistent OffscreenCanvas WebGL2 + FontFace worker support.
  if (family === 'brave' || family === 'opera' || family === 'safari' || family === 'firefox') {
    return {
      browserFamily: family,
      useRenderWorker: false,
      reason: `${family}-main-thread-stability`,
      maxDpr,
      allowWebGpuProbe,
    };
  }

  return {
    browserFamily: family,
    useRenderWorker: true,
    reason: 'chromium-worker',
    maxDpr,
    allowWebGpuProbe,
  };
}

/**
 * Clamps requested WebGL2 texture dimension safely against hardware MAX_TEXTURE_SIZE.
 */
export function clampTextureDimension(requested: number, maxTexSize: number): number {
  const safeMax = Number.isFinite(maxTexSize) && maxTexSize >= 512 ? Math.floor(maxTexSize) : 2048;
  return Math.max(1, Math.min(Math.floor(requested), safeMax));
}
