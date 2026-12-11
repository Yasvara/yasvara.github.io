import { M3Palette, RGBA, SeedId } from './m3Color';

/**
 * Exact 1:1 mirror of `enum YasKacaArchetype` in:
 *   - `Yasvara/android_vendor_yasvara/theme-core/kaca/src/lib.rs`
 *   - `Yasvara/android_frameworks_base/.../yasvara/theme/YasKacaController.kt`
 */
export enum KacaArchetype {
  Off = 0,
  StockAosp = 1,
  FrostedHaze = 2,
  HyperFrost = 3,
  LiquidRegular = 4,
  LiquidClear = 5,
  FluentAcrylic = 6,
  PrismaticCrown = 7,
}

export enum KacaShaderPath {
  Stock = 0,
  Frost = 1,
  LiquidGlass = 2,
}

export interface KacaArchetypeSpec {
  readonly id: KacaArchetype;
  readonly key: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly detail: string;
  readonly path: KacaShaderPath;
  readonly blurRadiusPx: number;
}

export const KACA_ARCHETYPE_SPECS: readonly KacaArchetypeSpec[] = [
  {
    id: KacaArchetype.LiquidRegular,
    key: 'liquid_regular',
    label: 'Liquid Regular',
    shortLabel: 'Liquid',
    detail: 'n=4 squircle bevel · refractive rim',
    path: KacaShaderPath.LiquidGlass,
    blurRadiusPx: 24,
  },
  {
    id: KacaArchetype.LiquidClear,
    key: 'liquid_clear',
    label: 'Liquid Clear',
    shortLabel: 'Clear',
    detail: 'Optical crystal · high rim gloss',
    path: KacaShaderPath.LiquidGlass,
    blurRadiusPx: 14,
  },
  {
    id: KacaArchetype.PrismaticCrown,
    key: 'prismatic_crown',
    label: 'Prismatic Crown',
    shortLabel: 'Prismatic',
    detail: '3x3 CIE chromatic edge dispersion',
    path: KacaShaderPath.LiquidGlass,
    blurRadiusPx: 20,
  },
  {
    id: KacaArchetype.HyperFrost,
    key: 'hyperos_frost',
    label: 'HyperOS Frost',
    shortLabel: 'HyperFrost',
    detail: 'Perceptual LAB clamp · linear light',
    path: KacaShaderPath.Frost,
    blurRadiusPx: 38,
  },
  {
    id: KacaArchetype.FrostedHaze,
    key: 'frosted_haze',
    label: 'Frosted Haze',
    shortLabel: 'Haze',
    detail: 'BT.709 vibrancy · soft atmospheric blur',
    path: KacaShaderPath.Frost,
    blurRadiusPx: 44,
  },
  {
    id: KacaArchetype.FluentAcrylic,
    key: 'fluent_acrylic',
    label: 'Fluent Acrylic',
    shortLabel: 'Acrylic',
    detail: 'Dense tinted frost · subtle edge lens',
    path: KacaShaderPath.LiquidGlass,
    blurRadiusPx: 34,
  },
  {
    id: KacaArchetype.StockAosp,
    key: 'stock',
    label: 'Stock AOSP',
    shortLabel: 'Solid',
    detail: 'Matte Material 3 surface · 0 blur',
    path: KacaShaderPath.Stock,
    blurRadiusPx: 0,
  },
] as const;

export function getKacaArchetypeSpec(archetype: KacaArchetype): KacaArchetypeSpec {
  return KACA_ARCHETYPE_SPECS.find((s) => s.id === archetype) ?? KACA_ARCHETYPE_SPECS[0];
}

export function parseKacaArchetype(raw: string | number | null | undefined, fallback = KacaArchetype.LiquidRegular): KacaArchetype {
  if (typeof raw === 'number') {
    return raw >= KacaArchetype.Off && raw <= KacaArchetype.PrismaticCrown
      ? (raw as KacaArchetype)
      : fallback;
  }
  if (!raw) return fallback;
  switch (raw.trim().toLowerCase()) {
    case '0':
    case 'off':
    case 'none':
      return KacaArchetype.Off;
    case '1':
    case 'stock':
    case 'stock_aosp':
    case 'aosp':
    case 'solid':
      return KacaArchetype.StockAosp;
    case '2':
    case 'frosted':
    case 'frosted_haze':
    case 'haze':
      return KacaArchetype.FrostedHaze;
    case '3':
    case 'hyperos':
    case 'hyperos4':
    case 'hyper_frost':
    case 'hyperos_frost':
    case 'hyperfrost':
      return KacaArchetype.HyperFrost;
    case '4':
    case 'liquid':
    case 'liquid_regular':
    case 'liquid_glass':
    case 'liquid_glass_regular':
      return KacaArchetype.LiquidRegular;
    case '5':
    case 'clear':
    case 'liquid_clear':
    case 'liquid_glass_clear':
      return KacaArchetype.LiquidClear;
    case '6':
    case 'acrylic':
    case 'fluent_acrylic':
      return KacaArchetype.FluentAcrylic;
    case '7':
    case 'prismatic':
    case 'prismatic_crown':
    case 'liquid_prismatic':
    case 'liquid_glass_prismatic':
      return KacaArchetype.PrismaticCrown;
    default:
      return fallback;
  }
}

export interface KacaUniformParams {
  readonly archetype: KacaArchetype;
  readonly shaderPath: KacaShaderPath;
  readonly blurRadiusPx: number;
  readonly cornerExponent: number;
  readonly bevelRatio: number;
  readonly refractionPx: number;
  readonly falloffP: number;
  readonly endP: number;
  readonly invOneMinusEndP: number;
  readonly rimSharpMix: number;
  readonly dispersion: number;
  readonly saturation: number;
  readonly rimIntensity: number;
  readonly lumaFloor: number;
  readonly lumaCeiling: number;
  readonly labClampMix: number;
  readonly linearLightRgba: RGBA;
  readonly tintAlpha: number;
  readonly ditherLsb: number;
  readonly isDark: boolean;
}

/**
 * Exact Dual-Kawase R8 pyramid plan (ceil-halved L1..L4 matching `plan_pyramid` in lib.rs).
 */
export interface KacaPyramidPlan {
  readonly levelWidths: readonly [number, number, number, number];
  readonly levelHeights: readonly [number, number, number, number];
  readonly activeLevels: number;
  readonly downOffset: number;
  readonly upOffset: number;
  readonly blurMix: number;
}

export function planKacaPyramid(srcW: number, srcH: number, blurRadiusPx: number): KacaPyramidPlan {
  const w0 = Math.max(1, Math.round(srcW));
  const h0 = Math.max(1, Math.round(srcH));
  const lw: [number, number, number, number] = [1, 1, 1, 1];
  const lh: [number, number, number, number] = [1, 1, 1, 1];
  let cw = w0;
  let ch = h0;
  for (let i = 0; i < 4; i++) {
    cw = Math.max(1, (cw + 1) >> 1);
    ch = Math.max(1, (ch + 1) >> 1);
    lw[i] = cw;
    lh[i] = ch;
  }
  const r = Math.max(0, blurRadiusPx);
  const activeLevels = r <= 1 ? 0 : r <= 16 ? 2 : r <= 30 ? 3 : 4;
  const downOffset = r <= 16 ? 1.05 : r <= 30 ? 1.35 : 1.75;
  const upOffset = r <= 16 ? 1.1 : r <= 30 ? 1.55 : 2.15;
  const blurMix = r <= 0 ? 0 : Math.min(1, r / 18);
  return {
    levelWidths: lw,
    levelHeights: lh,
    activeLevels,
    downOffset,
    upOffset,
    blurMix,
  };
}

const DITHER_AMPLITUDE_LSB = 0.65 / 255.0;

/**
 * Solves Kaca optical uniforms for the active archetype & Material You palette,
 * calibrated directly from `Yasvara/android_vendor_yasvara/theme-core/kaca/src/lib.rs`
 * (`solve_region`) with WCAG-safe light/dark luminance calibration.
 */
export function solveKacaUniforms(archetype: KacaArchetype, palette: M3Palette): KacaUniformParams {
  const isDark = palette.mode === 'dark';

  if (archetype <= KacaArchetype.StockAosp) {
    return {
      archetype,
      shaderPath: KacaShaderPath.Stock,
      blurRadiusPx: 0,
      cornerExponent: 2.0,
      bevelRatio: 0.0,
      refractionPx: 0.0,
      falloffP: 2.0,
      endP: 0.04,
      invOneMinusEndP: 1.0 / 0.96,
      rimSharpMix: 0.0,
      dispersion: 0.0,
      saturation: 1.0,
      rimIntensity: 0.0,
      lumaFloor: 0.0,
      lumaCeiling: 1.0,
      labClampMix: 0.0,
      linearLightRgba: [0, 0, 0, 0],
      tintAlpha: 1.0,
      ditherLsb: 0.0,
      isDark,
    };
  }

  if (archetype === KacaArchetype.FrostedHaze || archetype === KacaArchetype.HyperFrost) {
    const isHyper = archetype === KacaArchetype.HyperFrost;
    return {
      archetype,
      shaderPath: KacaShaderPath.Frost,
      blurRadiusPx: isHyper ? 38 : 44,
      cornerExponent: 2.0,
      bevelRatio: 0.0,
      refractionPx: 0.0,
      falloffP: 2.0,
      endP: 0.04,
      invOneMinusEndP: 1.0 / 0.96,
      rimSharpMix: 0.0,
      dispersion: 0.0,
      saturation: isHyper ? 1.24 : 1.42,
      rimIntensity: isHyper ? 0.36 : 0.24,
      lumaFloor: isHyper ? (isDark ? 0.071 : 0.72) : isDark ? 0.0 : 0.78,
      lumaCeiling: isHyper ? (isDark ? 0.588 : 0.97) : isDark ? 0.28 : 0.98,
      labClampMix: isHyper ? 1.0 : 0.0,
      linearLightRgba: isHyper
        ? isDark
          ? [0.49, 0.49, 0.49, 0.42]
          : [0.56, 0.57, 0.56, 0.28]
        : [0, 0, 0, 0],
      tintAlpha: isHyper ? (isDark ? 0.34 : 0.46) : isDark ? 0.32 : 0.48,
      ditherLsb: DITHER_AMPLITUDE_LSB,
      isDark,
    };
  }

  // Refractive Superellipse Liquid Glass archetypes (exact lib.rs R8 Pareto-optimal table)
  let cornerExponent = 4.0;
  let bevelRatio = 0.22;
  let refractionPx = 22.0;
  let falloffP = 2.2;
  let rimSharpMix = 0.42;
  let dispersion = 0.048;
  let saturation = 1.45;
  let rimIntensity = 0.78;
  let lumaCeiling = isDark ? 0.30 : 0.97;
  let tintAlpha = isDark ? 0.24 : 0.34;
  let blurRadiusPx = 24;

  switch (archetype) {
    case KacaArchetype.LiquidRegular:
      cornerExponent = 4.0;
      bevelRatio = 0.28;
      refractionPx = 48.0;
      falloffP = 2.0;
      rimSharpMix = 0.64;
      dispersion = 0.16;
      saturation = 1.24;
      rimIntensity = 0.92;
      lumaCeiling = isDark ? 0.36 : 0.98;
      tintAlpha = isDark ? 0.18 : 0.14;
      blurRadiusPx = 12;
      break;
    case KacaArchetype.LiquidClear:
      cornerExponent = 4.0;
      bevelRatio = 0.32;
      refractionPx = 56.0;
      falloffP = 2.2;
      rimSharpMix = 0.94;
      dispersion = 0.20;
      saturation = 1.18;
      rimIntensity = 0.98;
      lumaCeiling = isDark ? 0.44 : 0.99;
      tintAlpha = isDark ? 0.08 : 0.05;
      blurRadiusPx = 4;
      break;
    case KacaArchetype.FluentAcrylic:
      cornerExponent = 2.8;
      bevelRatio = 0.18;
      refractionPx = 22.0;
      falloffP = 1.8;
      rimSharpMix = 0.24;
      dispersion = 0.08;
      saturation = 1.42;
      rimIntensity = 0.62;
      lumaCeiling = isDark ? 0.26 : 0.96;
      tintAlpha = isDark ? 0.30 : 0.36;
      blurRadiusPx = 28;
      break;
    case KacaArchetype.PrismaticCrown:
      cornerExponent = 4.0;
      bevelRatio = 0.34;
      refractionPx = 62.0;
      falloffP = 2.0;
      rimSharpMix = 0.86;
      dispersion = 0.42;
      saturation = 1.38;
      rimIntensity = 0.98;
      lumaCeiling = isDark ? 0.38 : 0.98;
      tintAlpha = isDark ? 0.11 : 0.08;
      blurRadiusPx = 8;
      break;
  }

  const endP = Math.pow(5.0, -falloffP);
  const invOneMinusEndP = 1.0 / Math.max(0.001, 1.0 - endP);

  return {
    archetype,
    shaderPath: KacaShaderPath.LiquidGlass,
    blurRadiusPx,
    cornerExponent,
    bevelRatio,
    refractionPx,
    falloffP,
    endP,
    invOneMinusEndP,
    rimSharpMix,
    dispersion,
    saturation,
    rimIntensity,
    lumaFloor: isDark ? 0.04 : 0.72,
    lumaCeiling,
    labClampMix: 0.0,
    linearLightRgba: [0, 0, 0, 0],
    tintAlpha,
    ditherLsb: DITHER_AMPLITUDE_LSB,
    isDark,
  };
}

/**
 * Maps each Nusantara Material You seed to its distinct architectural wallpaper motif:
 * 0 = Rimba (Botanical Contour), 1 = Batu (Architectural Monolith Strata),
 * 2 = Senja (Solar Horizon Arcs), 3 = Sagara (Fluid Acoustic Wavefronts).
 */
export function getSeedMotifIndex(seed: SeedId): number {
  switch (seed) {
    case 'batu':
      return 1;
    case 'senja':
      return 2;
    case 'sagara':
      return 3;
    case 'rimba':
    default:
      return 0;
  }
}

/**
 * Pure WallpaperParallax + Physical Specular Pointer solver mirroring `WallpaperParallax.kt`:
 * smooths normalized tilt/pointer input (-1..1) and cursor pixel position for physical glass specular tracking.
 */
export interface ParallaxState {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  pointerPxX: number;
  pointerPxY: number;
  targetPointerPxX: number;
  targetPointerPxY: number;
  pointerAlpha: number;
  targetPointerAlpha: number;
}

export function createParallaxState(): ParallaxState {
  return {
    x: 0,
    y: 0,
    targetX: 0,
    targetY: 0,
    pointerPxX: 0,
    pointerPxY: 0,
    targetPointerPxX: 0,
    targetPointerPxY: 0,
    pointerAlpha: 0,
    targetPointerAlpha: 0,
  };
}

export function stepParallaxState(
  state: ParallaxState,
  dtSec: number,
  reducedMotion: boolean,
): boolean {
  if (reducedMotion) {
    const moved =
      Math.abs(state.x) > 0.0005 ||
      Math.abs(state.y) > 0.0005 ||
      Math.abs(state.pointerAlpha) > 0.001;
    state.x = 0;
    state.y = 0;
    state.pointerAlpha = 0;
    return moved;
  }
  const dt = Math.min(0.05, Math.max(0.001, dtSec));
  // Equivalent to SMOOTHING = 0.25 at 60Hz, frame-rate independent
  const alpha = 1 - Math.exp(-dt * 12.0);
  const specAlpha = 1 - Math.exp(-dt * 18.0);
  const fadeAlpha = 1 - Math.exp(-dt * 9.0);

  const nx = state.x + (state.targetX - state.x) * alpha;
  const ny = state.y + (state.targetY - state.y) * alpha;
  const npx = state.pointerPxX + (state.targetPointerPxX - state.pointerPxX) * specAlpha;
  const npy = state.pointerPxY + (state.targetPointerPxY - state.pointerPxY) * specAlpha;
  const npa = state.pointerAlpha + (state.targetPointerAlpha - state.pointerAlpha) * fadeAlpha;

  const moving =
    Math.abs(nx - state.x) > 0.0004 ||
    Math.abs(ny - state.y) > 0.0004 ||
    Math.abs(npx - state.pointerPxX) > 0.25 ||
    Math.abs(npy - state.pointerPxY) > 0.25 ||
    Math.abs(npa - state.pointerAlpha) > 0.002;

  state.x = Math.max(-1, Math.min(1, nx));
  state.y = Math.max(-1, Math.min(1, ny));
  state.pointerPxX = npx;
  state.pointerPxY = npy;
  state.pointerAlpha = npa < 0.002 && state.targetPointerAlpha === 0 ? 0 : Math.max(0, Math.min(1, npa));
  return moving;
}

/**
 * Computes layered parallax offset in CSS pixels for depth layer `depth`:
 * negative depth = far background, 0 = focal plane, positive depth = foreground floating UI.
 */
export function computeLayerParallaxPx(
  px: number,
  py: number,
  depth: number,
  maxShiftPx = 18,
): { dx: number; dy: number } {
  return {
    dx: px * depth * maxShiftPx,
    dy: py * depth * maxShiftPx,
  };
}

/**
 * Pure staggered entrance reveal curve mirroring `Modifier.yasStaggeredReveal` in `YasGlassPrimitives.kt`.
 */
export function evaluateStaggerReveal(
  progress: number,
  rowIndex: number,
): { alpha: number; scale: number; translateY: number } {
  const raw = Math.max(0, Math.min(1, progress));
  const delay = Math.min(0.28, rowIndex * 0.055);
  const local = Math.max(0, Math.min(1, (raw - delay) / Math.max(0.22, 1 - delay)));
  const inv = 1 - local;
  const eased = 1 - inv * inv * inv;
  const shiftY = Math.min(28, 12 + rowIndex * 4);
  return {
    alpha: eased,
    scale: 0.94 + 0.06 * eased,
    translateY: (1 - eased) * shiftY,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure reference model matching the GPU per-glyph adaptive backdrop legibility shader in
 * `TextEngine` and `SdfBatchRenderer` (Apple Liquid Glass dynamic ink adaptation):
 * automatically lifts dark ink to crisp white/silver over dark scenes and deepens light ink
 * to charcoal over bright white scenes while preserving title/subtitle hierarchy & accent hues.
 */
export function computeAdaptiveInkColor(
  ink: RGBA,
  bgLuma: number,
  glassBaseLuma: number,
  glassTintMix: number,
): RGBA {
  const effY = bgLuma + (glassBaseLuma - bgLuma) * Math.max(0, Math.min(1, glassTintMix));
  const inkY = ink[0] * 0.2126 + ink[1] * 0.7152 + ink[2] * 0.0722;
  const chroma = Math.max(ink[0], ink[1], ink[2]) - Math.min(ink[0], ink[1], ink[2]);

  if (inkY < 0.52) {
    const darkBg = 1 - smoothstep(0.49, 0.53, effY);
    const t = Math.max(0, Math.min(1, inkY / 0.48));
    const targetLuma = 1.0 + (0.88 - 1.0) * t;
    const cMix = Math.max(0, Math.min(0.85, chroma * 2.4));
    const lr = targetLuma + (Math.min(1, ink[0] * 2.1 + 0.38) - targetLuma) * cMix;
    const lg = targetLuma + (Math.min(1, ink[1] * 2.1 + 0.38) - targetLuma) * cMix;
    const lb = targetLuma + (Math.min(1, ink[2] * 2.1 + 0.38) - targetLuma) * cMix;
    const liftedAlpha = Math.min(1, ink[3] + (1 - ink[3]) * 0.62 * darkBg);
    return [
      ink[0] + (lr - ink[0]) * darkBg,
      ink[1] + (lg - ink[1]) * darkBg,
      ink[2] + (lb - ink[2]) * darkBg,
      liftedAlpha,
    ];
  }

  const brightBg = smoothstep(0.52, 0.56, effY);
  const t = Math.max(0, Math.min(1, (inkY - 0.52) / 0.48));
  const targetLuma = 0.20 + (0.06 - 0.20) * t;
  const cMix = Math.max(0, Math.min(0.85, chroma * 2.4));
  const dr = targetLuma + (ink[0] * 0.34 - targetLuma) * cMix;
  const dg = targetLuma + (ink[1] * 0.34 - targetLuma) * cMix;
  const db = targetLuma + (ink[2] * 0.34 - targetLuma) * cMix;
  return [
    ink[0] + (dr - ink[0]) * brightBg,
    ink[1] + (dg - ink[1]) * brightBg,
    ink[2] + (db - ink[2]) * brightBg,
    ink[3],
  ];
}

