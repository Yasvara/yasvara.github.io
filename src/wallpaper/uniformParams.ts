import { deriveWallpaperGenome } from './genome';
import { engineToIndex, mulberry32, normalizeWallpaperSeed } from './seedCodec';
import {
  WallpaperConfig,
  WallpaperLoopDuration,
  WallpaperMotionMode,
  WallpaperUniformVectors,
} from './types';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampNum(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export interface SeamlessLoopState {
  /** Normalized loop phase in [0, 1). Strictly periodic: phase 0.0 === phase 1.0 */
  readonly phase01: number;
  /** Periodic angle in [0, 2*PI). */
  readonly angleRad: number;
  /** C-infinity smooth unit circle vector (cos(angle), sin(angle)). */
  readonly cosPhase: number;
  readonly sinPhase: number;
  /** 0.0 when static, 1.0 when live looping. */
  readonly motionFactor: number;
}

/**
 * Computes a strictly periodic loop phase for seamless live wallpaper animation.
 * Guarantees f(0) === f(duration) and smooth C-infinity derivatives across the loop seam.
 */
export function computeSeamlessLoopState(
  timeSec: number,
  durationSec: WallpaperLoopDuration = 6,
  motionMode: WallpaperMotionMode = 'static',
): SeamlessLoopState {
  if (motionMode === 'static') {
    return {
      phase01: 0,
      angleRad: 0,
      cosPhase: 1,
      sinPhase: 0,
      motionFactor: 0,
    };
  }
  const safeDur = durationSec > 0 ? durationSec : 6;
  const raw = (timeSec % safeDur) / safeDur;
  const phase01 = raw < 0 ? raw + 1 : raw;
  const angleRad = phase01 * Math.PI * 2;
  return {
    phase01,
    angleRad,
    cosPhase: Math.cos(angleRad),
    sinPhase: Math.sin(angleRad),
    motionFactor: 1,
  };
}

export function deriveWallpaperShaderParams(
  config: WallpaperConfig,
  defaultSeed?: number,
): WallpaperUniformVectors {
  const normSeed = normalizeWallpaperSeed(config.seed);
  const engIdx = engineToIndex(config.engine);
  const varIdx = Math.max(0, Math.min(9, Math.floor(config.variant ?? 0)));
  const rand = mulberry32(normSeed ^ ((engIdx + 1) * 0x9e3779b1) ^ ((varIdx + 1) * 0x85ebca6b));

  const rotA = (rand() - 0.5) * Math.PI * 1.4;
  const rotB = (rand() - 0.5) * Math.PI * 1.4;
  const freqA = 1.6 + rand() * 2.4;
  const freqB = 1.4 + rand() * 2.6;

  const offsetX = (rand() - 0.5) * 0.55;
  const offsetY = (rand() - 0.5) * 0.55;
  const phaseA = rand() * Math.PI * 2;
  const phaseB = rand() * Math.PI * 2;

  const asymmetry = 0.25 + rand() * 0.75;
  const motifMix = rand();
  const twistBias = (rand() - 0.5) * 1.6;
  const ridgeSharpness = 0.35 + rand() * 0.65;

  const genome = deriveWallpaperGenome(normSeed, engIdx, varIdx, defaultSeed);

  const angleRad = clamp01(config.angle ?? 0) * Math.PI * 2;
  const grainAmount = clamp01(config.grain ?? 0.16);
  const motionFlag = config.motionMode === 'loop' ? 1 : 0;

  return {
    engineIndex: engIdx,
    variantIndex: varIdx,
    seedA: new Float32Array([rotA, rotB, freqA, freqB]),
    seedB: new Float32Array([offsetX, offsetY, phaseA, phaseB]),
    seedC: new Float32Array([asymmetry, motifMix, twistBias, ridgeSharpness]),
    genomeA: genome.genomeA,
    genomeB: genome.genomeB,
    controls: new Float32Array([
      clamp01(config.complexity),
      clamp01(config.refraction),
      clamp01(config.scale),
      clampNum(config.colorShift, -1, 1),
    ]),
    extra: new Float32Array([angleRad, grainAmount, varIdx, motionFlag]),
  };
}
