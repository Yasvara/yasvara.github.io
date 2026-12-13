import { KacaArchetype, KacaShaderPath } from './kacaEngine';

export const HERO_DOODLE_MORPH_COUNT = 4;

export interface HeroDoodleGlassConfig {
  /** 0 = Stock matte M3E, 1 = Frost, 2 = Optical Liquid Glass */
  readonly shaderPath: KacaShaderPath;
  /** Overall glass intensity 0..1 */
  readonly glassMix: number;
  /** Refraction displacement scale in CSS pixels for sculptural ornaments */
  readonly refractionPx: number;
  /** Chromatic prism dispersion intensity on curved bevels */
  readonly dispersion: number;
  /** Specular Fresnel rim & catchlight brightness */
  readonly rimIntensity: number;
  /** Blur vs sharp backdrop blend (0 = sharp quartz, 1 = frosted blur) */
  readonly frostBlurMix: number;
  /** Tinted optical veil strength */
  readonly tintStrength: number;
}

export function resolveHeroDoodleGlassConfig(
  archetype: KacaArchetype,
  isDark: boolean,
): HeroDoodleGlassConfig {
  if (archetype <= KacaArchetype.StockAosp) {
    return {
      shaderPath: KacaShaderPath.Stock,
      glassMix: 0,
      refractionPx: 0,
      dispersion: 0,
      rimIntensity: 0,
      frostBlurMix: 0,
      tintStrength: 1,
    };
  }

  if (archetype === KacaArchetype.FrostedHaze || archetype === KacaArchetype.HyperFrost) {
    const isHyper = archetype === KacaArchetype.HyperFrost;
    return {
      shaderPath: KacaShaderPath.Frost,
      glassMix: 1,
      refractionPx: isHyper ? 7.5 : 6.0,
      dispersion: isHyper ? 0.05 : 0.03,
      rimIntensity: isHyper ? 0.72 : 0.58,
      frostBlurMix: 1.0,
      tintStrength: isDark ? 0.42 : 0.48,
    };
  }

  switch (archetype) {
    case KacaArchetype.LiquidClear:
      return {
        shaderPath: KacaShaderPath.LiquidGlass,
        glassMix: 1,
        refractionPx: 21.0,
        dispersion: 0.16,
        rimIntensity: 1.05,
        frostBlurMix: 0.05,
        tintStrength: isDark ? 0.22 : 0.24,
      };
    case KacaArchetype.PrismaticCrown:
      return {
        shaderPath: KacaShaderPath.LiquidGlass,
        glassMix: 1,
        refractionPx: 22.0,
        dispersion: 0.38,
        rimIntensity: 1.08,
        frostBlurMix: 0.08,
        tintStrength: isDark ? 0.26 : 0.28,
      };
    case KacaArchetype.FluentAcrylic:
      return {
        shaderPath: KacaShaderPath.LiquidGlass,
        glassMix: 1,
        refractionPx: 11.5,
        dispersion: 0.07,
        rimIntensity: 0.78,
        frostBlurMix: 0.72,
        tintStrength: isDark ? 0.44 : 0.48,
      };
    case KacaArchetype.LiquidRegular:
    default:
      return {
        shaderPath: KacaShaderPath.LiquidGlass,
        glassMix: 1,
        refractionPx: 18.0,
        dispersion: 0.18,
        rimIntensity: 0.96,
        frostBlurMix: 0.16,
        tintStrength: isDark ? 0.28 : 0.32,
      };
  }
}

export interface HeroDoodleState {
  morphIndex: number;
  pulseAge: number;
  pulseOriginX: number; // normalized 0..1 within doodle canvas
  pulseOriginY: number; // normalized 0..1 within doodle canvas
  spinAngle: number;
  wavePhase: number;
  cursorNormX: number; // -1..1 relative to title center
  cursorNormY: number; // -1..1 relative to title center
}

export interface HeroDoodleBounds {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly wordmarkLeftNorm: number;
  readonly wordmarkRightNorm: number;
  readonly wordmarkMidYNorm: number;
  readonly wordmarkBottomNorm: number;
}

export function createHeroDoodleState(): HeroDoodleState {
  return {
    morphIndex: 0,
    pulseAge: 5.0,
    pulseOriginX: 0.5,
    pulseOriginY: 0.5,
    spinAngle: 0,
    wavePhase: 0,
    cursorNormX: 0,
    cursorNormY: 0,
  };
}

/**
 * Cycles through the 4 signature Material 3 Expressive sculptural shape states
 * (0 = 8-Lobe Scallop Cookie, 1 = 4-Petal Clover, 2 = 12-Lobe Sunny Burst, 3 = Soft Arch Gem)
 * and fires an expanding shockwave pulse at the normalized click origin.
 */
export function triggerHeroDoodleMorph(
  state: HeroDoodleState,
  normX: number,
  normY: number,
): HeroDoodleState {
  return {
    ...state,
    morphIndex: (state.morphIndex + 1) % HERO_DOODLE_MORPH_COUNT,
    pulseAge: 0,
    pulseOriginX: Math.max(0.05, Math.min(0.95, normX)),
    pulseOriginY: Math.max(0.05, Math.min(0.95, normY)),
  };
}

/**
 * Advances continuous M3 Expressive doodle orbital spin, Android-style travelling wave phase,
 * click shockwave decay, and damped cursor-magnetism.
 */
export function stepHeroDoodleState(
  state: HeroDoodleState,
  dtSec: number,
  hoverAmount: number,
  targetCursorNormX: number,
  targetCursorNormY: number,
  reducedMotion: boolean,
): boolean {
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  if (reducedMotion) {
    const moved = state.pulseAge < 2.0 || Math.abs(state.cursorNormX) > 0.01 || Math.abs(state.cursorNormY) > 0.01;
    state.pulseAge = 5.0;
    state.cursorNormX = 0;
    state.cursorNormY = 0;
    return moved;
  }

  const h = Math.max(0, Math.min(1, hoverAmount));
  const pulseBoost = state.pulseAge < 1.2 ? (1.2 - state.pulseAge) * 2.2 : 0;

  state.spinAngle = (state.spinAngle + dt * (0.28 + h * 0.65 + pulseBoost * 1.1)) % (Math.PI * 200);
  state.wavePhase = (state.wavePhase + dt * (1.85 + h * 2.6 + pulseBoost * 3.0)) % (Math.PI * 200);

  if (state.pulseAge < 2.2) {
    state.pulseAge += dt;
  }

  const cx = Math.max(-1, Math.min(1, targetCursorNormX));
  const cy = Math.max(-1, Math.min(1, targetCursorNormY));
  const damp = 1 - Math.exp(-dt * 11.0);
  state.cursorNormX += (cx - state.cursorNormX) * damp;
  state.cursorNormY += (cy - state.cursorNormY) * damp;

  return true;
}

/**
 * Computes the padded WebGL2 quad rect and normalized wordmark anchors so the M3 Expressive
 * doodle accents frame `Yasvara AOSP` accurately at Desktop (68px), Tablet (52px), and Mobile (40px)
 * without clipping or colliding with the subtitle below.
 */
export function computeHeroDoodleBounds(
  headX: number,
  headY: number,
  fontSize: number,
  wordmarkWidth: number,
  subY: number,
): HeroDoodleBounds {
  // Generous unclipped bleed in all 4 directions so click shockwaves & burst particles expand freely
  // across the Hero without ever clipping against the quad edges!
  const padLeft = Math.round(fontSize * 2.4);
  const padRight = Math.round(fontSize * 2.8);
  const padTop = Math.round(fontSize * 2.4);
  const padBottom = Math.round(fontSize * 2.6);

  const x = headX - padLeft;
  const y = headY - padTop;
  const w = Math.max(320, Math.round(wordmarkWidth + padLeft + padRight));
  const wordmarkBottomPx = Math.min(headY + Math.round(fontSize * 0.96), subY - Math.round(fontSize * 0.14)) - y;
  const h = Math.max(240, Math.round(padTop + fontSize + padBottom));

  return {
    x,
    y,
    w,
    h,
    wordmarkLeftNorm: padLeft / w,
    wordmarkRightNorm: (padLeft + wordmarkWidth) / w,
    wordmarkMidYNorm: (padTop + fontSize * 0.48) / h,
    wordmarkBottomNorm: wordmarkBottomPx / h,
  };
}
