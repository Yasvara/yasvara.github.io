import { M3Palette } from '../engine/m3Color';
import {
  buildWallpaperFilename,
  deriveWallpaperShaderParams,
  getStyleModule,
  resolveWallpaperPalette,
  WallpaperConfig,
} from '../engine/wallpaperEngine';
import { WallpaperProgramCache } from './gl/programCache';

export interface LoopExportOptions {
  readonly config: WallpaperConfig;
  readonly width: number;
  readonly height: number;
  readonly sitePalette: M3Palette;
  readonly fps?: number;
  readonly onProgress?: (ratio01: number) => void;
}

/**
 * Exports a mathematically seamless WebM live wallpaper loop on the main thread.
 * Renders exact phases i / totalFrames (0 .. N-1) so the final frame connects back
 * to frame 0 with zero jump, stutter, or cut.
 */
export async function exportSeamlessWallpaperLoopWebm(
  opts: LoopExportOptions,
): Promise<{ filename: string; width: number; height: number; frames: number } | null> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    return null;
  }

  const maxEdge = 1080;
  const aspect = Math.max(0.25, Math.min(4.0, opts.width / Math.max(1, opts.height)));
  let w = opts.width;
  let h = opts.height;
  if (w > maxEdge || h > maxEdge) {
    if (w >= h) {
      w = maxEdge;
      h = Math.round(maxEdge / aspect);
    } else {
      h = maxEdge;
      w = Math.round(maxEdge * aspect);
    }
  }
  // Ensure even dimensions for VP8/VP9 video encoders
  w = Math.max(256, Math.round(w / 2) * 2);
  h = Math.max(256, Math.round(h / 2) * 2);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const mimeCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
  if (!mimeType) return null;

  const fps = opts.fps ?? 30;
  const durationSec = opts.config.loopDuration ?? 6;
  const totalFrames = Math.max(30, Math.round(durationSec * fps));
  const frameIntervalMs = 1000 / fps;

  const programCache = new WallpaperProgramCache(gl, 2);
  const vao = gl.createVertexArray();
  if (!vao) {
    programCache.dispose();
    return null;
  }

  try {
    const loopCfg: WallpaperConfig = { ...opts.config, motionMode: 'loop' };
    const style = getStyleModule(loopCfg.engine, loopCfg.variant);
    const entry = programCache.getOrCompile(style);
    const locs = entry.locs;
    const params = deriveWallpaperShaderParams(loopCfg);
    params.extra[3] = 1;
    const palette = resolveWallpaperPalette(loopCfg.paletteId, opts.sitePalette, loopCfg.toneOverride);

    const stream = canvas.captureStream(fps);
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6_500_000,
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      recorder.onerror = () => reject(new Error('Loop recording failed'));
    });

    gl.disable(gl.BLEND);
    gl.viewport(0, 0, w, h);
    gl.useProgram(entry.program);
    gl.bindVertexArray(vao);
    gl.uniform2f(locs.uResolution, w, h);
    gl.uniform2f(locs.uParallax, 0, 0);
    gl.uniform1f(locs.uIsDark, palette.mode === 'dark' ? 1.0 : 0.0);
    gl.uniform1f(locs.uQuality, 1.0);
    gl.uniform4fv(locs.uSeedA, params.seedA);
    gl.uniform4fv(locs.uSeedB, params.seedB);
    gl.uniform4fv(locs.uSeedC, params.seedC);
    gl.uniform4fv(locs.uControls, params.controls);
    gl.uniform4fv(locs.uExtra, params.extra);
    gl.uniform4fv(locs.uSurface, palette.surface);
    gl.uniform4fv(locs.uSurfaceLow, palette.surfaceContainerLow);
    gl.uniform4fv(locs.uSurfaceCont, palette.surfaceContainer);
    gl.uniform4fv(locs.uPrimary, palette.primary);
    gl.uniform4fv(locs.uPrimaryCont, palette.primaryContainer);
    gl.uniform4fv(locs.uSecondaryCont, palette.secondaryContainer);
    gl.uniform4fv(locs.uTertiary, palette.tertiary);
    gl.uniform4fv(locs.uTertiaryCont, palette.tertiaryContainer);
    gl.uniform4fv(locs.uOutlineVar, palette.outlineVariant);

    recorder.start();

    for (let i = 0; i < totalFrames; i++) {
      const phase01 = i / totalFrames;
      const angleRad = phase01 * Math.PI * 2;
      gl.uniform1f(locs.uTime, phase01 * durationSec);
      gl.uniform4f(locs.uLoop, phase01, angleRad, Math.cos(angleRad), Math.sin(angleRad));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.finish();
      opts.onProgress?.((i + 1) / totalFrames);
      await new Promise((r) => window.setTimeout(r, frameIntervalMs * 0.65));
    }

    recorder.stop();
    const blob = await donePromise;
    const filename = buildWallpaperFilename(loopCfg, w, h, 'webm');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    return { filename, width: w, height: h, frames: totalFrames };
  } finally {
    gl.bindVertexArray(null);
    gl.deleteVertexArray(vao);
    programCache.dispose();
  }
}
