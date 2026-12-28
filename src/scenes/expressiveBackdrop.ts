import { createProgram, FULLSCREEN_QUAD_VS } from '../engine/glUtils';
import { getSeedMotifIndex } from '../engine/kacaEngine';
import { M3Palette } from '../engine/m3Color';
import { getYasvaraWasmKernel } from '../engine/wasmKernel';

/**
 * Dual-Architecture Dynamic Backdrop Renderer (WebGL2):
 *
 * 1. **Kaca Glass Modes (`uGlassMix -> 1.0`)**: Physically-based 3D Raymarched Sculptural Blown-Glass
 *    suspended in a virtual HDR photography studio with:
 *    - Continuous 3D folded thin-wall blown-glass sheets (smooth rounded lips, real 3D overhangs)
 *    - 3-wavelength RGB Snell refraction + back-wall exit dispersion + internal TIR reflection streaks
 *    - Dark-field obsidian glass photography in Dark Mode & Bright-field Leica blown-quartz glass
 *      photography in Light Mode (crisp studio softbox strips + mineral negative-fill contours)
 *    - Dynamic cinematic formation animation (`uCraftProgress` 0..1): glass ribbons physically
 *      unfurl out of depth with a sweeping caustic light-bar & focal hardening on load / switch!
 *
 * 2. **Stock AOSP Solid Mode (`uGlassMix -> 0.0`)**: Full original 4-motif Material 3 Expressive
 *    Nusantara wallpaper (Rimba botanical contours & 8-petal forms, Batu architectural monoliths &
 *    octagon prism, Senja solar eclipse & orbital rings, Samudra sweeping swells & 4 acoustic waves),
 *    complete with smooth diagonal optical crystallization sweep when toggling Solid <-> Liquid Glass!
 */
const EXPRESSIVE_BACKDROP_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform float uScrollY;
uniform vec2 uParallax;       // smoothed WallpaperParallax offset in [-1, 1]
uniform float uTabIndex;      // 0=home, 1=features, 2=devices, 3=team
uniform float uSeedIndex;     // 0=rimba, 1=batu, 2=senja, 3=samudra
uniform float uIsDark;
uniform float uGlassMix;      // smooth spring 0.0 = Stock AOSP M3, 1.0 = 3D Raymarched Blown Glass
uniform float uCraftProgress; // 0.0 -> 1.0 choreographed dynamic background formation animation
uniform vec4 uCraftCurve;     // WASM SIMD128 f32x4 solved (unfold, widthGrow, foldGrow, zRise)
uniform float uTwistIn;       // WASM SIMD128 solved twistIn
uniform vec4 uSurface;
uniform vec4 uSurfaceLowest;
uniform vec4 uSurfaceLow;
uniform vec4 uSurfaceCont;
uniform vec4 uPrimary;
uniform vec4 uPrimaryCont;
uniform vec4 uSecondaryCont;
uniform vec4 uTertiary;
uniform vec4 uTertiaryCont;
uniform vec4 uOutlineVar;

out vec4 fragColor;

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// ============================================================================
// PART 1: ORIGINAL FULL-DETAIL STOCK AOSP MATERIAL 3 EXPRESSIVE WALLPAPERS
// ============================================================================

float sdOrganicBlob(vec2 p, vec2 stretch, float baseR, float amp1, float amp2, float phase, float t) {
  vec2 q = p / stretch;
  float a = atan(q.y, q.x);
  float r = baseR
    + amp1 * sin(2.0 * a + phase + t * 0.68)
    + amp2 * cos(3.0 * a - phase * 1.3 - t * 0.52)
    + (amp2 * 0.42) * sin(5.0 * a + t * 0.36);
  return (length(q) - r) * min(stretch.x, stretch.y);
}

float sdBotanical(vec2 p, float r, float lobes, float amp, float phase) {
  float a = atan(p.y, p.x) + phase;
  return length(p) - (r + amp * cos(lobes * a));
}

float sdRoundedBox2D(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float sdOctagon2D(vec2 p, float r) {
  const vec3 k = vec3(-0.9238795325, 0.3826834323, 0.4142135623);
  p = abs(p);
  p -= 2.0 * min(dot(vec2( k.x, k.y), p), 0.0) * vec2( k.x, k.y);
  p -= 2.0 * min(dot(vec2(-k.x, k.y), p), 0.0) * vec2(-k.x, k.y);
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

vec3 renderStockRimba(
  vec2 p, float aspect, float t, float scrollP, float tabPhase,
  vec2 parFar, vec2 parMid, vec2 parNear, float darkScale, float bloom
) {
  vec3 col = uSurface.rgb;
  float bScale = mix(0.76, 1.0, bloom);
  float bSlide = (1.0 - bloom) * 0.14;

  vec2 farA = vec2(-aspect * 0.24, -0.22) - parFar + vec2(0.05 * sin(t * 0.45 + tabPhase), 0.04 * cos(t * 0.38));
  vec2 farB = vec2( aspect * 0.26,  0.24) + parFar * 0.9 + vec2(-0.04 * cos(t * 0.42), 0.05 * sin(t * 0.34 + tabPhase));
  col = mix(col, uTertiaryCont.rgb, exp(-dot(p - farA, p - farA) * 2.6) * (uIsDark > 0.5 ? 0.26 : 0.34) * bloom);
  col = mix(col, uPrimaryCont.rgb,  exp(-dot(p - farB, p - farB) * 2.4) * (uIsDark > 0.5 ? 0.28 : 0.36) * bloom);

  vec2 trCenter = vec2(aspect * 0.50 + bSlide, -0.18 - bSlide * 0.5)
                + vec2(0.036 * cos(t * 0.42 + tabPhase), 0.042 * sin(t * 0.36) - 0.095 * sin(scrollP * 0.92))
                - parMid * 0.72;
  float dTR = sdOrganicBlob(rot2(-0.18 + 0.06 * sin(t * 0.32)) * (p - trCenter), vec2(0.86, 1.38), 0.40 * bScale, 0.058, 0.040, 0.8 + tabPhase, t);
  float aaTR = max(fwidth(dTR), 0.0022);
  col = mix(col, uIsDark > 0.5 ? uSurfaceCont.rgb : uSurfaceLowest.rgb, (1.0 - smoothstep(-aaTR, aaTR, dTR)) * (uIsDark > 0.5 ? 0.76 : 0.92) * bloom);
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aaTR, aaTR, abs(dTR + 0.028) - 0.0014)) * (uIsDark > 0.5 ? 0.28 : 0.34) * bloom);

  vec2 tlCenter = vec2(-aspect * 0.44 - bSlide, -0.42 - bSlide * 0.6)
                + vec2(0.034 * sin(t * 0.46 + tabPhase), 0.030 * cos(t * 0.38))
                - parMid;
  float dTLOuter = sdOrganicBlob(rot2(0.32 + 0.09 * sin(t * 0.38 + tabPhase)) * (p - tlCenter), vec2(1.26, 1.00), 0.36 * bScale, 0.050, 0.034, 0.4 + tabPhase, t);
  float aaTL = max(fwidth(dTLOuter), 0.0022);
  col = mix(col, uTertiaryCont.rgb, (1.0 - smoothstep(-aaTL, aaTL, dTLOuter)) * (uIsDark > 0.5 ? 0.46 : 0.86) * bloom);
  float dTLInner = sdBotanical(p - (tlCenter + vec2(-0.06, -0.04) - parNear * 0.25), 0.27 * bScale, 8.0, 0.024, t * 0.28 + scrollP * 0.45 + tabPhase);
  col = mix(col, mix(uTertiary.rgb, uPrimaryCont.rgb, 0.58), (1.0 - smoothstep(-aaTL, aaTL, dTLInner)) * (uIsDark > 0.5 ? 0.34 : 0.46) * bloom);
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aaTL, aaTL, abs(dTLOuter - 0.042) - 0.0013)) * (uIsDark > 0.5 ? 0.28 : 0.36) * bloom);

  vec2 blCenter = vec2(-aspect * 0.45 - bSlide, 0.44 + bSlide * 0.6)
                + vec2(0.032 * cos(t * 0.40), -0.034 * sin(t * 0.46 + tabPhase) + sin(scrollP) * 0.09)
                + parMid * 0.88;
  float dBL = sdOrganicBlob(rot2(-0.42 + 0.08 * cos(t * 0.34)) * (p - blCenter), vec2(1.10, 1.22), 0.34 * bScale, 0.048, 0.032, 2.1 + tabPhase, t * 0.92);
  float aaBL = max(fwidth(dBL), 0.0022);
  col = mix(col, uSecondaryCont.rgb, (1.0 - smoothstep(-aaBL, aaBL, dBL)) * (uIsDark > 0.5 ? 0.48 : 0.90) * bloom);
  float dBLInner = sdOrganicBlob(rot2(0.25 - 0.09 * sin(t * 0.38)) * (p - (blCenter + vec2(-0.07, 0.06) + parNear * 0.2)), vec2(0.98, 1.08), 0.23 * bScale, 0.038, 0.024, 3.6, t * 1.12);
  col = mix(col, mix(uPrimaryCont.rgb, uSurfaceCont.rgb, 0.42), (1.0 - smoothstep(-aaBL, aaBL, dBLInner)) * (uIsDark > 0.5 ? 0.42 : 0.56) * bloom);

  vec2 brCenter = vec2(aspect * 0.41 + bSlide, 0.44 + bSlide * 0.6)
                + vec2(-0.034 * sin(t * 0.42 + tabPhase), 0.030 * cos(t * 0.36) - sin(scrollP * 0.85) * 0.08)
                + parMid * 0.96;
  float dBROuter = sdOrganicBlob(rot2(0.46 + 0.07 * sin(t * 0.35 + tabPhase)) * (p - brCenter), vec2(1.22, 1.08), 0.38 * bScale, 0.054, 0.036, 4.2 + tabPhase, t * 0.95);
  float aaBR = max(fwidth(dBROuter), 0.0022);
  col = mix(col, uPrimaryCont.rgb, (1.0 - smoothstep(-aaBR, aaBR, dBROuter)) * (uIsDark > 0.5 ? 0.46 : 0.88) * bloom);
  float dBRPetal = sdBotanical(p - (brCenter + vec2(-0.13, 0.07) + parNear * 0.28), 0.23 * bScale, 6.0, 0.028, -t * 0.32 + tabPhase);
  col = mix(col, mix(uPrimary.rgb, uPrimaryCont.rgb, 0.65), (1.0 - smoothstep(-aaBR, aaBR, dBRPetal)) * (uIsDark > 0.5 ? 0.34 : 0.42) * bloom);
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aaBR, aaBR, abs(dBROuter - 0.036) - 0.0013)) * (uIsDark > 0.5 ? 0.28 : 0.36) * bloom);

  vec2 orb1Pos = vec2(-aspect * 0.14, 0.16)
               + vec2(0.06 * sin(t * 0.52 + tabPhase), 0.05 * cos(t * 0.44) + 0.12 * cos(scrollP * 0.85) + 0.04)
               - parNear * 0.85;
  float dOrb1 = sdBotanical(p - orb1Pos, 0.155 * bScale, 4.0, 0.019, t * 0.4 + tabPhase);
  float aaO1 = max(fwidth(dOrb1), 0.0020);
  col = mix(col, mix(uPrimaryCont.rgb, uPrimary.rgb, 0.34), (1.0 - smoothstep(-aaO1, aaO1, dOrb1)) * (uIsDark > 0.5 ? 0.38 : 0.48) * bloom);
  col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-aaO1, aaO1, abs(dOrb1) - 0.0014)) * (uIsDark > 0.5 ? 0.45 : 0.34) * bloom);

  vec2 orb2Pos = vec2(aspect * 0.16, -0.22)
               + vec2(-0.055 * cos(t * 0.48), 0.048 * sin(t * 0.41 + tabPhase) + sin(scrollP * 1.1) * 0.09)
               + parNear * 0.78;
  float dOrb2 = sdOrganicBlob(rot2(t * 0.25) * (p - orb2Pos), vec2(1.15, 0.92), 0.13 * bScale, 0.018, 0.012, 1.4, t);
  float aaO2 = max(fwidth(dOrb2), 0.0020);
  col = mix(col, mix(uTertiaryCont.rgb, uTertiary.rgb, 0.32), (1.0 - smoothstep(-aaO2, aaO2, dOrb2)) * (uIsDark > 0.5 ? 0.36 : 0.44) * bloom);
  col = mix(col, uTertiary.rgb, (1.0 - smoothstep(-aaO2, aaO2, abs(dOrb2) - 0.0014)) * (uIsDark > 0.5 ? 0.42 : 0.30) * bloom);

  vec2 pRib = p + parNear * 0.45;
  float sweepY1 = -0.04 + 0.09 * sin(pRib.x * 1.85 + t * 0.52 + tabPhase) + 0.035 * cos(pRib.x * 3.3 - scrollP * 1.3);
  float sweepY2 =  0.16 + 0.07 * cos(pRib.x * 1.55 - t * 0.42 + tabPhase * 0.7) + 0.025 * sin(pRib.x * 2.8 + scrollP * 0.9);
  float ribFade = smoothstep(aspect * 0.58, aspect * 0.10, abs(p.x)) * bloom;
  col = mix(col, mix(uOutlineVar.rgb, uTertiary.rgb, 0.35), (1.0 - smoothstep(-0.002, 0.002, abs(pRib.y - sweepY1) - 0.0015)) * ribFade * 0.36 * darkScale);
  col = mix(col, mix(uPrimary.rgb, uOutlineVar.rgb, 0.35), (1.0 - smoothstep(-0.002, 0.002, abs(pRib.y - sweepY2) - 0.0013)) * ribFade * 0.32 * darkScale);

  return col;
}

vec3 renderStockBatu(
  vec2 p, float aspect, float t, float scrollP, float tabPhase,
  vec2 parFar, vec2 parMid, vec2 parNear, float darkScale, float bloom
) {
  vec3 col = uSurface.rgb;
  float isD = uIsDark;
  float bScale = mix(0.80, 1.0, bloom);
  float bSlide = (1.0 - bloom) * 0.12;

  vec2 pf = rot2(-0.26) * (p - parFar * 1.1);
  float band1 = smoothstep(-0.003, 0.003, pf.y + 0.24 - 0.05 * sin(scrollP * 0.7 + tabPhase));
  col = mix(col, isD > 0.5 ? uSurfaceLow.rgb : uSurfaceLowest.rgb, (1.0 - band1) * 0.85 * bloom);
  float band2 = smoothstep(-0.003, 0.003, pf.y - 0.28 + 0.04 * cos(scrollP * 0.65));
  col = mix(col, uSecondaryCont.rgb, band2 * (isD > 0.5 ? 0.38 : 0.62) * bloom);

  vec2 s1Pos = vec2(-aspect * 0.38 - bSlide, -0.30) - parMid * 0.92 + vec2(0.024 * sin(t * 0.36 + tabPhase), 0.032 * cos(t * 0.32) + 0.05 * sin(scrollP * 0.8));
  float dS1 = sdRoundedBox2D(rot2(-0.34 + 0.03 * sin(t * 0.28)) * (p - s1Pos), vec2(0.42, 0.28) * bScale, 0.048);
  float aa1 = max(fwidth(dS1), 0.0018);
  col = mix(col, uTertiaryCont.rgb, (1.0 - smoothstep(-aa1, aa1, dS1)) * (isD > 0.5 ? 0.46 : 0.84) * bloom);
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aa1, aa1, abs(dS1 - 0.034) - 0.0014)) * (isD > 0.5 ? 0.34 : 0.42) * bloom);

  vec2 s2Pos = vec2(aspect * 0.42 + bSlide, 0.06) + parMid * 0.78 + vec2(-0.02 * cos(t * 0.30), -0.07 * sin(scrollP * 0.85 + tabPhase * 0.4));
  float dS2 = sdRoundedBox2D(rot2(0.22 - 0.025 * cos(t * 0.25)) * (p - s2Pos), vec2(0.32, 0.62) * bScale, 0.054);
  float aa2 = max(fwidth(dS2), 0.0018);
  col = mix(col, uPrimaryCont.rgb, (1.0 - smoothstep(-aa2, aa2, dS2)) * (isD > 0.5 ? 0.44 : 0.80) * bloom);
  float dS2In = sdRoundedBox2D(rot2(0.22) * (p - (s2Pos + vec2(-0.11, 0.14) + parNear * 0.22)), vec2(0.20, 0.36) * bScale, 0.036);
  col = mix(col, mix(uPrimary.rgb, uPrimaryCont.rgb, 0.66), (1.0 - smoothstep(-aa2, aa2, dS2In)) * (isD > 0.5 ? 0.38 : 0.48) * bloom);
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aa2, aa2, abs(dS2 + 0.026) - 0.0014)) * (isD > 0.5 ? 0.30 : 0.38) * bloom);

  vec2 s3Pos = vec2(-aspect * 0.36 - bSlide, 0.44) + parMid * 0.86 + vec2(0.026 * cos(t * 0.34), 0.06 * cos(scrollP * 0.75) - 0.04);
  float dS3 = sdRoundedBox2D(rot2(0.30) * (p - s3Pos), vec2(0.38, 0.22) * bScale, 0.042);
  float aa3 = max(fwidth(dS3), 0.0018);
  col = mix(col, uSecondaryCont.rgb, (1.0 - smoothstep(-aa3, aa3, dS3)) * (isD > 0.5 ? 0.52 : 0.88) * bloom);
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aa3, aa3, abs(dS3 - 0.028) - 0.0013)) * (isD > 0.5 ? 0.28 : 0.36) * bloom);

  vec2 pOct = vec2(-aspect * 0.12, 0.18) - parNear * 0.88 + vec2(0.045 * sin(t * 0.42 + tabPhase), 0.09 * cos(scrollP * 0.82) + 0.03);
  float dOct = sdOctagon2D(rot2(0.39 + t * 0.14 + scrollP * 0.3) * (p - pOct), 0.145 * bScale);
  float aaO = max(fwidth(dOct), 0.0018);
  col = mix(col, mix(uPrimaryCont.rgb, uPrimary.rgb, 0.36), (1.0 - smoothstep(-aaO, aaO, dOct)) * (isD > 0.5 ? 0.42 : 0.52) * bloom);
  col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-aaO, aaO, abs(dOct) - 0.0016)) * (isD > 0.5 ? 0.52 : 0.40) * bloom);

  vec2 pTile = vec2(aspect * 0.14, -0.24) + parNear * 0.80 + vec2(-0.04 * cos(t * 0.38), 0.07 * sin(scrollP * 0.95));
  float dTile = sdRoundedBox2D(rot2(-0.42 - t * 0.10) * (p - pTile), vec2(0.115, 0.088) * bScale, 0.022);
  float aaT = max(fwidth(dTile), 0.0018);
  col = mix(col, mix(uTertiaryCont.rgb, uTertiary.rgb, 0.34), (1.0 - smoothstep(-aaT, aaT, dTile)) * (isD > 0.5 ? 0.40 : 0.48) * bloom);
  col = mix(col, uTertiary.rgb, (1.0 - smoothstep(-aaT, aaT, abs(dTile) - 0.0015)) * (isD > 0.5 ? 0.48 : 0.36) * bloom);

  vec2 pDraft = rot2(-0.26) * (p + parNear * 0.42);
  float fadeX = smoothstep(aspect * 0.62, aspect * 0.08, abs(p.x)) * bloom;
  col = mix(col, mix(uOutlineVar.rgb, uPrimary.rgb, 0.35), (1.0 - smoothstep(-0.0018, 0.0018, abs(pDraft.y + 0.06 - 0.03 * sin(scrollP * 0.9)) - 0.0013)) * fadeX * 0.42 * darkScale);
  col = mix(col, mix(uOutlineVar.rgb, uTertiary.rgb, 0.35), (1.0 - smoothstep(-0.0018, 0.0018, abs(pDraft.y - 0.14 + 0.03 * cos(scrollP * 0.8)) - 0.0012)) * fadeX * 0.36 * darkScale);

  return col;
}

vec3 renderStockSenja(
  vec2 p, float aspect, float t, float scrollP, float tabPhase,
  vec2 parFar, vec2 parMid, vec2 parNear, float darkScale, float bloom
) {
  vec3 col = uSurface.rgb;
  float isD = uIsDark;
  float bScale = mix(0.76, 1.0, bloom);

  vec2 sunCenter = vec2(aspect * 0.24, -0.14) - parMid * 0.65
                 + vec2(0.035 * sin(t * 0.34 + tabPhase), 0.03 * cos(t * 0.28) - 0.08 * sin(scrollP * 0.85));
  float sunD = length(p - sunCenter);
  col = mix(col, uPrimaryCont.rgb, exp(-sunD * sunD * 2.1) * (isD > 0.5 ? 0.30 : 0.42) * bloom);

  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float ringR = (0.28 + fi * 0.17 + 0.014 * sin(t * 0.45 + fi * 1.4 + scrollP)) * bScale;
    float dRing = abs(sunD - ringR) - (i == 0 ? 0.0018 : 0.0013);
    float aaR = max(fwidth(sunD), 0.0018);
    vec3 rCol = (i == 1) ? mix(uPrimary.rgb, uOutlineVar.rgb, 0.45) : uOutlineVar.rgb;
    col = mix(col, rCol, (1.0 - smoothstep(-aaR, aaR, dRing)) * (0.38 - fi * 0.06) * darkScale * bloom);
  }

  float dSun = sunD - 0.205 * bScale;
  float aaSun = max(fwidth(dSun), 0.0018);
  col = mix(col, uPrimaryCont.rgb, (1.0 - smoothstep(-aaSun, aaSun, dSun)) * (isD > 0.5 ? 0.58 : 0.90) * bloom);
  vec2 moonOff = vec2(-0.085, -0.055) + parNear * 0.26;
  float dInnerSun = length(p - (sunCenter + moonOff)) - 0.145 * bScale;
  col = mix(col, mix(uPrimary.rgb, uPrimaryCont.rgb, 0.58), (1.0 - smoothstep(-aaSun, aaSun, max(dSun, -dInnerSun))) * (isD > 0.5 ? 0.42 : 0.50) * bloom);

  vec2 domeC = vec2(-aspect * 0.42, -0.34) - parFar * 1.2 + vec2(0.03 * cos(t * 0.32), 0.025 * sin(t * 0.38));
  float dDome = length((p - domeC) / vec2(1.25, 0.95)) - 0.36 * bScale;
  float aaD = max(fwidth(dDome), 0.0020);
  col = mix(col, uTertiaryCont.rgb, (1.0 - smoothstep(-aaD, aaD, dDome)) * (isD > 0.5 ? 0.40 : 0.76) * bloom);

  vec2 pH1 = p + parMid * 0.82;
  float ridge1Y = 0.25 + (1.0 - bloom) * 0.18 + 0.075 * sin(pH1.x * 1.65 + 0.55 + tabPhase * 0.6 + t * 0.18) + 0.035 * cos(pH1.x * 3.1 - scrollP * 0.75);
  float dR1 = ridge1Y - pH1.y;
  float aaR1 = max(fwidth(dR1), 0.0020);
  col = mix(col, uSecondaryCont.rgb, (1.0 - smoothstep(-aaR1, aaR1, dR1)) * (isD > 0.5 ? 0.50 : 0.86) * bloom);
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aaR1, aaR1, abs(dR1) - 0.0014)) * (isD > 0.5 ? 0.30 : 0.36) * bloom);

  vec2 pH2 = p + parNear * 0.65;
  float ridge2Y = 0.38 + (1.0 - bloom) * 0.22 + 0.065 * cos(pH2.x * 2.15 - 0.8 + tabPhase * 0.4 - t * 0.22) + 0.028 * sin(pH2.x * 3.8 + scrollP * 0.95);
  float dR2 = ridge2Y - pH2.y;
  float aaR2 = max(fwidth(dR2), 0.0020);
  col = mix(col, isD > 0.5 ? uSurfaceCont.rgb : uPrimaryCont.rgb, (1.0 - smoothstep(-aaR2, aaR2, dR2)) * (isD > 0.5 ? 0.62 : 0.78) * bloom);

  vec2 lensPos = vec2(-aspect * 0.15, 0.10) - parNear * 0.86 + vec2(0.05 * sin(t * 0.44 + tabPhase), 0.08 * cos(scrollP * 0.88));
  float dLens = length(p - lensPos) - 0.135 * bScale;
  float aaL = max(fwidth(dLens), 0.0018);
  col = mix(col, mix(uTertiaryCont.rgb, uTertiary.rgb, 0.34), (1.0 - smoothstep(-aaL, aaL, dLens)) * (isD > 0.5 ? 0.38 : 0.48) * bloom);
  col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-aaL, aaL, abs(length(p - lensPos) - 0.165 * bScale) - 0.0015)) * (isD > 0.5 ? 0.48 : 0.38) * bloom);

  return col;
}

vec3 renderStockSamudra(
  vec2 p, float aspect, float t, float scrollP, float tabPhase,
  vec2 parFar, vec2 parMid, vec2 parNear, float darkScale, float bloom
) {
  vec3 col = uSurface.rgb;
  float isD = uIsDark;
  float bScale = mix(0.76, 1.0, bloom);

  vec2 curA = vec2(-aspect * 0.28, -0.26) - parFar;
  vec2 curB = vec2( aspect * 0.30,  0.26) + parFar;
  col = mix(col, uPrimaryCont.rgb,  exp(-dot(p - curA, p - curA) * 2.2) * (isD > 0.5 ? 0.28 : 0.38) * bloom);
  col = mix(col, uTertiaryCont.rgb, exp(-dot(p - curB, p - curB) * 2.3) * (isD > 0.5 ? 0.26 : 0.36) * bloom);

  vec2 pd = rot2(-0.24) * p;
  vec2 w1 = pd - parMid * 0.85;
  float swell1Center = -0.34 + 0.085 * sin(w1.x * 2.2 + t * 0.52 + tabPhase) + 0.032 * cos(w1.x * 4.1 - scrollP * 0.9);
  float dW1 = abs(w1.y - swell1Center) - (0.16 + 0.035 * sin(w1.x * 1.8 - t * 0.35)) * bScale;
  float aaW1 = max(fwidth(dW1), 0.0020);
  col = mix(col, uTertiaryCont.rgb, (1.0 - smoothstep(-aaW1, aaW1, dW1)) * (isD > 0.5 ? 0.44 : 0.82) * bloom);

  vec2 w2 = pd + parMid * 0.72;
  float swell2Center = 0.04 + 0.095 * cos(w2.x * 1.9 - t * 0.44 + tabPhase * 0.7) + 0.038 * sin(w2.x * 3.6 + scrollP * 0.85);
  float dW2 = abs(w2.y - swell2Center) - (0.145 + 0.030 * cos(w2.x * 2.1 + t * 0.38)) * bScale;
  float aaW2 = max(fwidth(dW2), 0.0020);
  col = mix(col, isD > 0.5 ? uSurfaceCont.rgb : uSurfaceLowest.rgb, (1.0 - smoothstep(-aaW2, aaW2, dW2)) * (isD > 0.5 ? 0.72 : 0.90) * bloom);
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aaW2, aaW2, abs(dW2) - 0.0014)) * (isD > 0.5 ? 0.28 : 0.34) * bloom);

  vec2 w3 = pd + parNear * 0.52;
  float swell3Center = 0.40 + (1.0 - bloom) * 0.16 + 0.080 * sin(w3.x * 2.35 + 1.4 - t * 0.48 + tabPhase) + 0.028 * cos(w3.x * 4.4 - scrollP * 1.05);
  float dW3 = swell3Center - w3.y;
  float aaW3 = max(fwidth(dW3), 0.0020);
  col = mix(col, uPrimaryCont.rgb, (1.0 - smoothstep(-aaW3, aaW3, dW3)) * (isD > 0.5 ? 0.48 : 0.84) * bloom);
  col = mix(col, mix(uPrimary.rgb, uPrimaryCont.rgb, 0.62), (1.0 - smoothstep(-aaW3, aaW3, dW3 - 0.12)) * (isD > 0.5 ? 0.34 : 0.40) * bloom);

  vec2 pWave = pd + parNear * 0.44;
  float edgeFade = smoothstep(aspect * 0.65, aspect * 0.12, abs(p.x)) * bloom;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float wy = (-0.18 + fi * 0.135)
             + 0.068 * sin(pWave.x * (2.1 + fi * 0.32) + t * (0.48 - fi * 0.05) + fi * 0.9 + tabPhase)
             + 0.024 * cos(pWave.x * 4.2 - scrollP * 1.1 + fi * 1.5);
    float dLine = abs(pWave.y - wy) - 0.0014;
    float aaL = max(fwidth(pWave.y - wy), 0.0018);
    vec3 lCol = (i == 1 || i == 2) ? mix(uPrimary.rgb, uOutlineVar.rgb, 0.35) : mix(uTertiary.rgb, uOutlineVar.rgb, 0.45);
    col = mix(col, lCol, (1.0 - smoothstep(-aaL, aaL, dLine)) * edgeFade * 0.38 * darkScale);
  }

  vec2 drop1 = vec2(-aspect * 0.16, 0.14) - parNear * 0.85 + vec2(0.055 * sin(t * 0.46 + tabPhase), 0.08 * cos(scrollP * 0.85));
  float dDrop1 = sdRoundedBox2D(rot2(-0.24) * (p - drop1), vec2(0.18, 0.072) * bScale, 0.072 * bScale);
  float aaD1 = max(fwidth(dDrop1), 0.0018);
  col = mix(col, mix(uPrimaryCont.rgb, uPrimary.rgb, 0.36), (1.0 - smoothstep(-aaD1, aaD1, dDrop1)) * (isD > 0.5 ? 0.42 : 0.50) * bloom);
  col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-aaD1, aaD1, abs(dDrop1) - 0.0015)) * (isD > 0.5 ? 0.50 : 0.38) * bloom);

  vec2 drop2 = vec2(aspect * 0.18, -0.22) + parNear * 0.78 + vec2(-0.045 * cos(t * 0.42), 0.07 * sin(scrollP * 0.92 + tabPhase));
  float dDrop2 = sdRoundedBox2D(rot2(-0.24) * (p - drop2), vec2(0.15, 0.062) * bScale, 0.062 * bScale);
  float aaD2 = max(fwidth(dDrop2), 0.0018);
  col = mix(col, mix(uTertiaryCont.rgb, uTertiary.rgb, 0.34), (1.0 - smoothstep(-aaD2, aaD2, dDrop2)) * (isD > 0.5 ? 0.38 : 0.46) * bloom);
  col = mix(col, uTertiary.rgb, (1.0 - smoothstep(-aaD2, aaD2, abs(dDrop2) - 0.0015)) * (isD > 0.5 ? 0.46 : 0.34) * bloom);

  return col;
}

vec3 renderStockExpressive(
  vec2 uvTopDown, float aspect, float t, float scrollP, float tabPhase,
  vec2 parFar, vec2 parMid, vec2 parNear, float bloom
) {
  float darkScale = uIsDark > 0.5 ? 0.58 : 1.0;
  if (uSeedIndex < 0.5) {
    return renderStockRimba(uvTopDown, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, darkScale, bloom);
  } else if (uSeedIndex < 1.5) {
    return renderStockBatu(uvTopDown, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, darkScale, bloom);
  } else if (uSeedIndex < 2.5) {
    return renderStockSenja(uvTopDown, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, darkScale, bloom);
  }
  return renderStockSamudra(uvTopDown, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, darkScale, bloom);
}

// ============================================================================
// PART 2: PHYSICALLY-BASED 3D RAYMARCHED SCULPTURAL BLOWN-GLASS STUDIO
// ============================================================================

// True 3D folded thin-wall blown-glass ribbon with smooth rolled glass lip & sculptural S-overhangs
float sdFoldedGlassRibbon(
  vec3 p,
  float freqX,
  float freqY,
  float foldAmp,
  float waveAmp,
  float phase,
  float halfWidth,
  float wallHalfThick
) {
  float spineY = waveAmp * sin(p.x * (freqX * 0.62) + phase * 0.7)
               + (waveAmp * 0.36) * cos(p.x * (freqX * 1.18) - phase * 0.45);
  float localY = p.y - spineY;

  float zFold = foldAmp * sin(p.x * freqX + localY * freqY + phase)
              + (foldAmp * 0.54) * cos(localY * (freqY * 1.35) - p.x * (freqX * 0.72) - phase * 0.65)
              + (foldAmp * 0.24) * sin((p.x + localY) * 2.15 + phase * 1.2);

  float widthTaper = halfWidth * (0.86 + 0.22 * cos(p.x * 0.85 - phase * 0.5));
  float dSheet = abs(p.z - zFold) - wallHalfThick;
  float dBand  = abs(localY) - widthTaper;
  vec2 d2 = vec2(dSheet, dBand);
  float edgeRound = wallHalfThick * 0.90;
  return (length(max(d2, 0.0)) + min(max(d2.x, d2.y), 0.0) - edgeRound) * 0.62;
}

// Per-fragment hoisted 3D sculptural glass constants (computed ONCE before the 24-step raymarch loop,
// eliminating ~200 redundant sin/cos/rot2 calls per pixel!)
struct GlassFrameParams {
  float widthGrow;
  float foldGrow;
  float zRise;
  float scrollYShift;
  float phase1;
  float phase2;
  float tAnim;
  mat2 r1a;
  mat2 r1b;
  mat2 r2a;
  mat2 r2b;
};

GlassFrameParams buildGlassFrameParams(float t, float scrollP, float tabPhase, float craftOverride) {
  GlassFrameParams fp;
  float widthGrow = uCraftCurve.y;
  float foldGrow  = uCraftCurve.z;
  float zRise     = uCraftCurve.w;
  float twistIn   = uTwistIn;
  if (craftOverride < 0.999 && abs(craftOverride - uCraftProgress) > 0.002) {
    float cInv = 1.0 - craftOverride;
    float unfold = 1.0 - cInv * cInv * cInv;
    widthGrow = mix(0.14, 1.0, smoothstep(0.0, 0.82, unfold));
    foldGrow  = mix(0.28, 1.0, smoothstep(0.08, 0.95, unfold));
    zRise     = (1.0 - unfold) * 0.65;
    twistIn   = (1.0 - unfold) * 0.52;
  }
  fp.widthGrow = widthGrow;
  fp.foldGrow = foldGrow;
  fp.zRise = zRise;
  fp.scrollYShift = sin(scrollP * 0.85) * 0.22;
  fp.tAnim = 0.06 * sin(t * 0.3);

  float seed = uSeedIndex;
  if (seed < 0.5) {
    fp.r1a = rot2(-0.40 + twistIn + 0.05 * sin(t * 0.35));
    fp.r1b = rot2( 0.28 - twistIn * 0.6 + 0.06 * cos(t * 0.28));
    fp.r2a = rot2( 0.36 - twistIn * 0.8 - 0.04 * cos(t * 0.31));
    fp.r2b = rot2( 0.30 + 0.05 * sin(t * 0.25));
    fp.phase1 = t * 0.42 + tabPhase + scrollP * 0.75 + twistIn * 1.4;
    fp.phase2 = -t * 0.36 + tabPhase * 0.8 - scrollP * 0.85 + 1.9 - twistIn;
  } else if (seed < 1.5) {
    fp.r1a = rot2(-0.28 + twistIn * 0.7);
    fp.r1b = mat2(1.0);
    fp.r2a = rot2( 0.54 - twistIn * 0.6);
    fp.r2b = mat2(1.0);
    fp.phase1 = t * 0.30 + tabPhase + scrollP * 0.6;
    fp.phase2 = -t * 0.28 + 2.1 - scrollP * 0.7;
  } else if (seed < 2.5) {
    fp.r1a = rot2(-0.56 + twistIn * 0.65 + 0.05 * sin(t * 0.32));
    fp.r1b = rot2( 0.36 - twistIn * 0.45 + 0.06 * cos(t * 0.26));
    fp.r2a = rot2( 0.24 - twistIn * 0.45 - 0.04 * cos(t * 0.28));
    fp.r2b = rot2( 0.34 + 0.04 * sin(t * 0.24));
    fp.phase1 = t * 0.36 + tabPhase + scrollP * 0.65 + 0.8;
    fp.phase2 = -t * 0.32 + scrollP * 0.78 + 2.2;
  } else {
    fp.r1a = rot2(-0.32 + twistIn * 0.7 + 0.04 * sin(t * 0.36));
    fp.r1b = rot2( 0.24 + 0.05 * cos(t * 0.30));
    fp.r2a = rot2(-0.18 - twistIn * 0.5);
    fp.r2b = rot2( 0.30);
    fp.phase1 = t * 0.48 + tabPhase + scrollP * 0.9 + twistIn;
    fp.phase2 = -t * 0.42 + 2.4 - scrollP * 0.8;
  }
  return fp;
}

// 3D Sculptural Blown-Glass Scene SDF using hoisted per-frame constants
float mapGlass(vec3 p, GlassFrameParams fp) {
  float seed = uSeedIndex;
  vec3 q = p;
  q.z += fp.zRise;
  q.y += fp.scrollYShift;

  if (seed < 0.5) {
    // SEED 0 (RIMBA): Twin interlocking monumental blown-glass S-fold drapes framing calm studio space
    vec3 q1 = q - vec3(0.40, 0.28, -0.04);
    q1.xy = fp.r1a * q1.xy;
    q1.xz = fp.r1b * q1.xz;
    float d1 = sdFoldedGlassRibbon(q1, 1.36, 1.18, 0.48 * fp.foldGrow, 0.35, fp.phase1, 0.58 * fp.widthGrow, 0.050);

    vec3 q2 = q - vec3(-0.34, -0.44, -0.34);
    q2.xy = fp.r2a * q2.xy;
    q2.yz = fp.r2b * q2.yz;
    float d2 = sdFoldedGlassRibbon(q2, 1.50, 1.28, 0.44 * fp.foldGrow, 0.32, fp.phase2, 0.54 * fp.widthGrow, 0.048);

    return smin(d1, d2, 0.22);
  } else if (seed < 1.5) {
    // SEED 1 (BATU): Twisted architectural monolith glass fins & cantilevered crystal planes
    vec3 q1 = q - vec3(0.54, 0.05, -0.08);
    q1.xy = fp.r1a * q1.xy;
    q1.xz = rot2(0.42 + 0.22 * q1.y + fp.tAnim) * q1.xz;
    float d1 = sdFoldedGlassRibbon(q1, 0.95, 0.85, 0.30 * fp.foldGrow, 0.16, fp.phase1, 0.62 * fp.widthGrow, 0.058);

    vec3 q2 = q - vec3(-0.56, -0.22, -0.34);
    q2.xy = fp.r2a * q2.xy;
    q2.xz = rot2(-0.36 - 0.18 * q2.y) * q2.xz;
    float d2 = sdFoldedGlassRibbon(q2, 1.08, 0.90, 0.28 * fp.foldGrow, 0.18, fp.phase2, 0.52 * fp.widthGrow, 0.054);

    return smin(d1, d2, 0.16);
  } else if (seed < 2.5) {
    // SEED 2 (SENJA): Pinch-free sculptural swept blown-glass sunset arch & lower horizon drape
    vec3 qt = q - vec3(0.38, 0.24, -0.10);
    qt.xy = fp.r1a * qt.xy;
    qt.xz = fp.r1b * qt.xz;
    float dArch = sdFoldedGlassRibbon(qt, 1.18, 1.05, 0.46 * fp.foldGrow, 0.42, fp.phase1, 0.58 * fp.widthGrow, 0.052);

    vec3 qh = q - vec3(-0.32, -0.46, -0.32);
    qh.xy = fp.r2a * qh.xy;
    qh.yz = fp.r2b * qh.yz;
    float dHor = sdFoldedGlassRibbon(qh, 1.32, 1.14, 0.40 * fp.foldGrow, 0.28, fp.phase2, 0.54 * fp.widthGrow, 0.048);

    return smin(dArch, dHor, 0.24);
  } else {
    // SEED 3 (SAMUDRA): Dramatic double-wave fluid obsidian/quartz liquid-glass swells
    vec3 q1 = q - vec3(0.18, 0.18, -0.06);
    q1.xy = fp.r1a * q1.xy;
    q1.xz = fp.r1b * q1.xz;
    float d1 = sdFoldedGlassRibbon(q1, 1.55, 1.38, 0.48 * fp.foldGrow, 0.36, fp.phase1, 0.56 * fp.widthGrow, 0.046);

    vec3 q2 = q - vec3(-0.24, -0.36, -0.36);
    q2.xy = fp.r2a * q2.xy;
    q2.yz = fp.r2b * q2.yz;
    float d2 = sdFoldedGlassRibbon(q2, 1.65, 1.42, 0.44 * fp.foldGrow, 0.34, fp.phase2, 0.58 * fp.widthGrow, 0.046);

    return smin(d1, d2, 0.24);
  }
}

vec3 calcGlassNormal(vec3 p, GlassFrameParams fp) {
  const float h = 0.0024;
  const vec2 k = vec2(1.0, -1.0);
  return normalize(
    k.xyy * mapGlass(p + k.xyy * h, fp) +
    k.yyx * mapGlass(p + k.yyx * h, fp) +
    k.yxy * mapGlass(p + k.yxy * h, fp) +
    k.xxx * mapGlass(p + k.xxx * h, fp)
  );
}

// High-Contrast 3D HDR Photo Studio Softbox Rig (Dark-Field Obsidian & Bright-Field Leica Quartz)
vec3 sampleHdrStudio(vec3 dir, float isDark, float lightSweep) {
  vec3 d = normalize(dir);
  float phi = atan(d.z, d.x);
  float elev = d.y;

  // Dynamic studio softbox rotation sweep during background formation animation
  float sweepAngle = (1.0 - lightSweep) * 1.4;
  vec3 dRot = vec3(rot2(sweepAngle) * d.xz, d.y).xzy;

  vec3 sb1Dir = normalize(vec3(-0.55,  0.66,  0.51));
  vec3 sb2Dir = normalize(vec3( 0.72,  0.34,  0.60));
  vec3 sb3Dir = normalize(vec3(-0.22, -0.78,  0.58));

  float sb1 = smoothstep(0.74, 0.92, dot(dRot, sb1Dir));
  float sb2 = smoothstep(0.78, 0.94, dot(dRot, sb2Dir));
  float sb3 = smoothstep(0.82, 0.96, dot(dRot, sb3Dir));

  // Sharp curved architectural light-strip tubes reflected across curved glass walls
  float tube1 = exp(-pow(abs(elev - 0.34 * sin(phi * 1.4 + 0.6 + sweepAngle)) * 10.5, 2.0));
  float tube2 = exp(-pow(abs(elev + 0.42 * cos(phi * 1.1 - 0.9 - sweepAngle * 0.7)) * 12.5, 2.0));
  float fineBar = smoothstep(0.84, 0.985, 0.5 + 0.5 * sin(phi * 3.2 + elev * 5.6 + sweepAngle));

  vec3 warmCard = vec3(1.00, 0.80, 0.58);
  vec3 coolCard = mix(vec3(0.76, 0.92, 1.00), uPrimary.rgb * 0.55 + vec3(0.45), 0.28);

  if (isDark > 0.5) {
    // Dark-field smoked obsidian glass photography: deep nocturnal shadows with jewel-crisp silver rims
    // calibrated so white/light typography remains effortlessly readable (>= 7:1) anywhere over the scene
    vec3 room = mix(vec3(0.006, 0.009, 0.011), uSurface.rgb * 0.26, 0.44);
    vec3 col = room;
    col += mix(vec3(0.72, 0.84, 0.94), coolCard, 0.46) * (tube1 * 0.42 + fineBar * 0.22);
    col += mix(vec3(0.78, 0.86, 0.94), warmCard, 0.30) * (tube2 * 0.30);
    col += mix(vec3(1.12, 1.22, 1.36), uPrimary.rgb * 1.18, 0.16) * sb1;
    col += mix(vec3(0.86, 0.98, 1.14), uPrimary.rgb * 1.15, 0.34) * sb2;
    col += warmCard * sb3 * 0.54;
    return col;
  }

  // Bright-field Leica studio photography (clear blown quartz glass over sunlit alabaster cyclorama):
  // Crisp cool-mineral negative-fill studio flags carve razor-clear refractive contours on white!
  vec3 cyclorama = mix(uSurface.rgb, vec3(0.99, 0.995, 1.0), 0.46);
  float negFlag1 = exp(-pow(abs(elev + 0.14 * sin(phi * 1.6 - 0.4 + sweepAngle)) * 6.0, 2.0));
  float negFlag2 = smoothstep(0.64, 0.94, dot(dRot, normalize(vec3(0.62, -0.45, -0.64))));
  vec3 mineralFlag = mix(uPrimaryCont.rgb * 0.64, mix(uOutlineVar.rgb, uPrimary.rgb, 0.42) * 0.52, 0.54);

  vec3 col = cyclorama;
  col = mix(col, mineralFlag, clamp(negFlag1 * 0.52 + negFlag2 * 0.40, 0.0, 0.68));
  col = mix(col, mix(uTertiaryCont.rgb, uPrimaryCont.rgb, 0.5), fineBar * 0.26);
  col += vec3(1.85) * sb1 + vec3(1.35) * sb2 + vec3(0.68) * (tube1 * 0.75 + sb3 * 0.55);
  return col;
}

vec3 sampleCalmStudioWall(vec2 uv, float aspect, vec2 parFar, float minDistToGlass, float isDark) {
  vec3 base = isDark > 0.5
    ? mix(uSurface.rgb * 0.66, vec3(0.018, 0.024, 0.022), 0.48)
    : uSurface.rgb;

  vec2 farA = vec2(-aspect * 0.38,  0.30) - parFar;
  vec2 farB = vec2( aspect * 0.38, -0.30) + parFar;
  base = mix(base, uTertiaryCont.rgb, exp(-dot(uv - farA, uv - farA) * 2.4) * (isDark > 0.5 ? 0.11 : 0.19));
  base = mix(base, uPrimaryCont.rgb,  exp(-dot(uv - farB, uv - farB) * 2.2) * (isDark > 0.5 ? 0.13 : 0.21));

  float nearGlass = exp(-minDistToGlass * (isDark > 0.5 ? 5.5 : 7.5));
  float causticHalo = exp(-pow((minDistToGlass - 0.13) / 0.10, 2.0));
  if (isDark > 0.5) {
    base *= 1.0 - nearGlass * 0.36;
    base += mix(uPrimary.rgb, vec3(0.76, 0.90, 1.0), 0.55) * causticHalo * 0.065;
  } else {
    vec3 shadowCol = mix(uOutlineVar.rgb, uPrimaryCont.rgb, 0.35) * 0.70;
    base = mix(base, shadowCol, nearGlass * 0.095);
    base = mix(base, vec3(1.0), causticHalo * 0.28);
  }
  return base;
}

vec3 renderRaymarchedGlass(
  vec2 uv, float aspect, float t, float scrollP, float tabPhase,
  vec2 parFar, float isD, float craft
) {
  // Telephoto ~65mm product-photography lens with smooth WallpaperParallax camera shift
  vec3 ro = vec3(uParallax.x * 0.24, -uParallax.y * 0.18, 3.55);
  vec3 rd = normalize(vec3(uv.x, uv.y, -1.78));

  // Analytical depth-slab bounds (skips empty air before/after the 3D sculpture -> 2x faster!)
  float invNegZ = 1.0 / max(-rd.z, 0.2);
  float dist = max(1.85, (ro.z - 0.95) * invNegZ);
  float maxDist = min(5.15, (ro.z + 1.25) * invNegZ);

  GlassFrameParams fp = buildGlassFrameParams(t, scrollP, tabPhase, craft);

  float minClose = 10.0;
  bool hit = false;
  vec3 hitPos = ro;

  for (int i = 0; i < 24; i++) {
    vec3 p = ro + rd * dist;
    float d = mapGlass(p, fp);
    minClose = min(minClose, max(d, 0.0));
    if (d < 0.0028) {
      hitPos = p + rd * d * 0.5;
      hit = true;
      break;
    }
    // Safe adaptive over-relaxation speeds empty-space traversal while staying exact near surfaces
    dist += d > 0.035 ? d * 1.12 : d;
    if (dist > maxDist) break;
  }

  vec3 wallCol = sampleCalmStudioWall(uv, aspect, parFar, minClose, isD);
  if (!hit) {
    return wallCol;
  }

  vec3 N = calcGlassNormal(hitPos, fp);
  if (dot(N, rd) > 0.0) N = -N;

  float ndotv = clamp(dot(-rd, N), 0.0, 1.0);
  float grazing = 1.0 - ndotv;
  // Real optical crown/borosilicate Schlick Fresnel soaring cleanly at curved S-fold silhouettes
  float fresnel = 0.045 + 0.955 * pow(grazing, 3.25);

  // 1. Primary Outer Reflection of the 3D HDR Studio Softboxes
  vec3 R_out = reflect(rd, N);
  vec3 reflCol = sampleHdrStudio(R_out, isD, craft);

  // 2. True 3-Wavelength RGB Snell Refraction + Back-Wall Exit Dispersion
  vec3 refrR = refract(rd, N, 1.0 / 1.44);
  vec3 refrG = refract(rd, N, 1.0 / 1.52);
  vec3 refrB = refract(rd, N, 1.0 / 1.61);
  if (dot(refrR, refrR) < 0.001) refrR = R_out;
  if (dot(refrG, refrG) < 0.001) refrG = R_out;
  if (dot(refrB, refrB) < 0.001) refrB = R_out;

  float wallStep = mix(0.11, 0.24, grazing);
  vec3 pBack = hitPos + refrG * wallStep;
  vec3 N_back = calcGlassNormal(pBack, fp);
  if (dot(N_back, refrG) < 0.0) N_back = -N_back;

  vec3 exitR = refract(refrR, -N_back, 1.44);
  vec3 exitG = refract(refrG, -N_back, 1.52);
  vec3 exitB = refract(refrB, -N_back, 1.61);
  float tirMask = 0.0;
  if (dot(exitG, exitG) < 0.001) {
    tirMask = 1.0;
    exitG = reflect(refrG, -N_back);
  }
  if (dot(exitR, exitR) < 0.001) exitR = reflect(refrR, -N_back);
  if (dot(exitB, exitB) < 0.001) exitB = reflect(refrB, -N_back);

  // Chromatically dispersed internal transmission + internal back-wall liquid reflection (zero extra march loop!)
  vec3 transHdr = vec3(
    sampleHdrStudio(exitR, isD, craft).r,
    sampleHdrStudio(exitG, isD, craft).g,
    sampleHdrStudio(exitB, isD, craft).b
  );
  vec3 internalBounce = sampleHdrStudio(reflect(refrG, -N_back), isD, craft);

  vec2 refrWallUv = uv + (exitG.xy - rd.xy) * 0.44;
  vec3 behindWall = sampleCalmStudioWall(refrWallUv, aspect, parFar, 0.35, isD);
  float wallSeeThrough = (1.0 - tirMask) * pow(ndotv, 1.40) * (isD > 0.5 ? 0.46 : 0.62);
  vec3 interiorCol = mix(transHdr, behindWall, wallSeeThrough);
  // Blend internal back-wall TIR reflection streaks inside curved bends (signature swirling liquid-glass depth!)
  interiorCol = mix(interiorCol, internalBounce, (0.24 + 0.42 * grazing) * (isD > 0.5 ? 0.68 : 0.36));

  float opticalDepth = 0.18 + 0.96 * pow(grazing, 1.42) + 0.38 * tirMask;
  if (isD > 0.5) {
    vec3 absCoeff = mix(vec3(0.68, 0.62, 0.60), (vec3(1.0) - uPrimary.rgb) * 0.72, 0.34);
    interiorCol *= exp(-opticalDepth * absCoeff);
  } else {
    vec3 absCoeff = mix(vec3(0.08, 0.06, 0.05), (vec3(1.0) - mix(uPrimaryCont.rgb, uTertiaryCont.rgb, 0.4)) * 0.85, 0.55);
    interiorCol *= exp(-opticalDepth * absCoeff);
  }

  // Sweeping luminous molten-glass caustic bar traveling across the sculpture during formation (craft 0 -> 1)
  float waveActive = sin(clamp(craft, 0.0, 1.0) * 3.14159265);
  float sweepCoord = (uv.x * 0.65 - uv.y * 0.35) - mix(-1.25, 1.25, craft);
  float craftBeam = exp(-pow(sweepCoord / 0.22, 2.0)) * waveActive;

  vec3 keyLight = normalize(vec3(-0.52, 0.64, 0.56));
  vec3 H = normalize(keyLight - rd);
  float specPin = pow(max(dot(N, H), 0.0), isD > 0.5 ? 128.0 : 88.0);

  vec3 col = mix(interiorCol, reflCol, clamp(fresnel * (isD > 0.5 ? 0.88 : 0.88), 0.0, 0.94));
  col += vec3(0.94, 0.97, 1.0) * specPin * (isD > 0.5 ? 0.34 : 0.84);
  col += mix(vec3(0.85, 0.94, 1.0), uPrimary.rgb + vec3(0.45), 0.35) * craftBeam * (isD > 0.5 ? 0.28 : 0.34) * (0.35 + 0.65 * fresnel);

  if (isD > 0.5) {
    // Smoked obsidian filmic tone-mapping: preserves rich 3D sculptural folds & chromatic refraction
    // while keeping broad specular glare calm under ~0.24 luma so typography sits effortlessly above it
    col = (col / (vec3(1.0) + col * 1.85)) * 0.44;
    col = mix(uSurface.rgb * 0.22, col, 0.90);
  } else {
    col = col / (vec3(1.0) + max(col - vec3(0.88), vec3(0.0)) * 0.72);
    col = mix(col, wallCol, 0.12);
  }

  float farSoft = smoothstep(3.9, 5.15, dist);
  col = mix(col, wallCol, farSoft * (isD > 0.5 ? 0.38 : 0.42));

  // Analytical sub-pixel silhouette anti-aliasing (eliminates stair-stepping along curved 3D glass rims)
  float silAA = smoothstep(0.0, 0.11, ndotv);
  col = mix(wallCol, col, 0.28 + 0.72 * silAA);

  // Subtle top/editorial smoked scrim & gentle radial vignette in Dark Mode so hero headlines & cards stay crisp
  if (isD > 0.5) {
    float topCalm = smoothstep(0.08, 0.50, uv.y);
    float centerRead = smoothstep(0.95, 0.18, length(uv * vec2(0.75, 1.15)));
    col = mix(col, wallCol * 0.82, clamp(topCalm * 0.36 + centerRead * 0.14, 0.0, 0.46));
    float vig = smoothstep(1.38, 0.38, length(uv * vec2(0.76, 1.05)));
    col *= mix(0.78, 1.0, vig);
  }
  return col;
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  float aspect = res.x / res.y;
  vec2 uv3D = (vUv - 0.5) * vec2(aspect, 1.0);
  vec2 uvTop = vec2(uv3D.x, -uv3D.y);

  vec2 parFar  = uParallax * vec2(0.024 * aspect, 0.024);
  vec2 parMid  = uParallax * vec2(0.056 * aspect, 0.052);
  vec2 parNear = uParallax * vec2(0.098 * aspect, 0.088);

  float scrollP = uScrollY * 0.00042;
  float t = uTime * 0.35;
  float tabPhase = uTabIndex * 1.25;
  float glassMix = clamp(uGlassMix, 0.0, 1.0);
  float craft = clamp(uCraftProgress, 0.0, 1.0);
  float craftEase = 1.0 - pow(1.0 - craft, 3.0);

  vec3 col;
  if (glassMix <= 0.005) {
    col = renderStockExpressive(uvTop, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, craftEase);
  } else if (glassMix >= 0.995) {
    col = renderRaymarchedGlass(uv3D, aspect, t, scrollP, tabPhase, parFar, uIsDark, craft);
  } else {
    // Split-side diagonal crystallization sweep: evaluates only the needed side outside the thin blend seam!
    float diag = (vUv.x * 0.72 + (1.0 - vUv.y) * 0.28);
    float edge = mix(-0.18, 1.18, glassMix);
    float sweep = 1.0 - smoothstep(edge - 0.14, edge + 0.14, diag);
    if (sweep <= 0.005) {
      col = renderStockExpressive(uvTop, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, 1.0);
    } else if (sweep >= 0.995) {
      col = renderRaymarchedGlass(uv3D, aspect, t, scrollP, tabPhase, parFar, uIsDark, mix(0.35, 1.0, glassMix));
    } else {
      vec3 stockCol = renderStockExpressive(uvTop, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, 1.0);
      vec3 glassCol = renderRaymarchedGlass(uv3D, aspect, t, scrollP, tabPhase, parFar, uIsDark, mix(0.35, 1.0, glassMix));
      col = mix(stockCol, glassCol, sweep);
    }
    float causticFront = exp(-pow((diag - edge) / 0.070, 2.0)) * sin(glassMix * 3.14159265);
    vec3 frontGlow = uIsDark > 0.5 ? mix(vec3(0.75, 0.92, 1.0), uPrimary.rgb, 0.35) : vec3(1.0);
    col += frontGlow * causticFront * (uIsDark > 0.5 ? 0.30 : 0.40);
  }

  float dither = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  fragColor = vec4(clamp(col + vec3(dither), 0.0, 1.0), 1.0);
}
`;

export class ExpressiveBackdropRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly loc: Record<string, WebGLUniformLocation | null>;
  private scaleFbo: WebGLFramebuffer | null = null;
  private scaleTex: WebGLTexture | null = null;
  private scaleW = 0;
  private scaleH = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, FULLSCREEN_QUAD_VS, EXPRESSIVE_BACKDROP_FS, 'expressive-backdrop');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create ExpressiveBackdrop VAO');
    this.vao = vao;

    this.loc = {
      uResolution: gl.getUniformLocation(this.program, 'uResolution'),
      uTime: gl.getUniformLocation(this.program, 'uTime'),
      uScrollY: gl.getUniformLocation(this.program, 'uScrollY'),
      uParallax: gl.getUniformLocation(this.program, 'uParallax'),
      uTabIndex: gl.getUniformLocation(this.program, 'uTabIndex'),
      uSeedIndex: gl.getUniformLocation(this.program, 'uSeedIndex'),
      uIsDark: gl.getUniformLocation(this.program, 'uIsDark'),
      uGlassMix: gl.getUniformLocation(this.program, 'uGlassMix'),
      uCraftProgress: gl.getUniformLocation(this.program, 'uCraftProgress'),
      uCraftCurve: gl.getUniformLocation(this.program, 'uCraftCurve'),
      uTwistIn: gl.getUniformLocation(this.program, 'uTwistIn'),
      uSurface: gl.getUniformLocation(this.program, 'uSurface'),
      uSurfaceLowest: gl.getUniformLocation(this.program, 'uSurfaceLowest'),
      uSurfaceLow: gl.getUniformLocation(this.program, 'uSurfaceLow'),
      uSurfaceCont: gl.getUniformLocation(this.program, 'uSurfaceCont'),
      uPrimary: gl.getUniformLocation(this.program, 'uPrimary'),
      uPrimaryCont: gl.getUniformLocation(this.program, 'uPrimaryCont'),
      uSecondaryCont: gl.getUniformLocation(this.program, 'uSecondaryCont'),
      uTertiary: gl.getUniformLocation(this.program, 'uTertiary'),
      uTertiaryCont: gl.getUniformLocation(this.program, 'uTertiaryCont'),
      uOutlineVar: gl.getUniformLocation(this.program, 'uOutlineVar'),
    };
  }

  private ensureScaleTarget(w: number, h: number): boolean {
    if (this.scaleFbo && this.scaleTex && this.scaleW === w && this.scaleH === h) {
      return true;
    }
    const gl = this.gl;
    if (!this.scaleFbo) this.scaleFbo = gl.createFramebuffer();
    if (!this.scaleTex) this.scaleTex = gl.createTexture();
    if (!this.scaleFbo || !this.scaleTex) return false;

    gl.bindTexture(gl.TEXTURE_2D, this.scaleTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scaleFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.scaleTex, 0);
    this.scaleW = w;
    this.scaleH = h;
    return true;
  }

  public render(
    viewportW: number,
    viewportH: number,
    timeSec: number,
    scrollY: number,
    parallaxX: number,
    parallaxY: number,
    tabIndex: number,
    palette: M3Palette,
    glassMix = 1.0,
    craftProgress = 1.0,
    isSoftwareGl = false,
  ): number {
    const gl = this.gl;
    const useAdaptiveScale = glassMix > 0.005;
    let prevFbo: WebGLFramebuffer | null = null;
    let prevVp: Int32Array | null = null;
    let usingFbo = false;

    if (useAdaptiveScale) {
      prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
      prevVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
      const scale = isSoftwareGl ? 0.50 : 0.80;
      const rw = Math.max(64, Math.round(prevVp[2] * scale));
      const rh = Math.max(64, Math.round(prevVp[3] * scale));
      if (this.ensureScaleTarget(rw, rh)) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.scaleFbo);
        gl.viewport(0, 0, rw, rh);
        usingFbo = true;
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
      }
    }

    const kernel = getYasvaraWasmKernel();
    kernel.solveKacaCraftSimd128(craftProgress, glassMix);
    const ku = kernel.kacaUniformMemF32;

    gl.disable(gl.BLEND);
    gl.useProgram(this.program);
    gl.uniform2f(this.loc.uResolution, viewportW, viewportH);
    gl.uniform1f(this.loc.uTime, timeSec);
    gl.uniform1f(this.loc.uScrollY, scrollY);
    gl.uniform2f(this.loc.uParallax, parallaxX, parallaxY);
    gl.uniform1f(this.loc.uTabIndex, tabIndex);
    gl.uniform1f(this.loc.uSeedIndex, getSeedMotifIndex(palette.seed));
    gl.uniform1f(this.loc.uIsDark, palette.mode === 'dark' ? 1.0 : 0.0);
    gl.uniform1f(this.loc.uGlassMix, glassMix);
    gl.uniform1f(this.loc.uCraftProgress, craftProgress);
    gl.uniform4f(this.loc.uCraftCurve, ku[0], ku[1], ku[2], ku[3]);
    gl.uniform1f(this.loc.uTwistIn, ku[4]);
    gl.uniform4fv(this.loc.uSurface, palette.surface);
    gl.uniform4fv(this.loc.uSurfaceLowest, palette.surfaceContainerLowest);
    gl.uniform4fv(this.loc.uSurfaceLow, palette.surfaceContainerLow);
    gl.uniform4fv(this.loc.uSurfaceCont, palette.surfaceContainer);
    gl.uniform4fv(this.loc.uPrimary, palette.primary);
    gl.uniform4fv(this.loc.uPrimaryCont, palette.primaryContainer);
    gl.uniform4fv(this.loc.uSecondaryCont, palette.secondaryContainer);
    gl.uniform4fv(this.loc.uTertiary, palette.tertiary);
    gl.uniform4fv(this.loc.uTertiaryCont, palette.tertiaryContainer);
    gl.uniform4fv(this.loc.uOutlineVar, palette.outlineVariant);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);

    if (usingFbo && prevVp) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.scaleFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, prevFbo);
      gl.blitFramebuffer(
        0,
        0,
        this.scaleW,
        this.scaleH,
        prevVp[0],
        prevVp[1],
        prevVp[0] + prevVp[2],
        prevVp[1] + prevVp[3],
        gl.COLOR_BUFFER_BIT,
        gl.LINEAR,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
      gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
    }

    gl.enable(gl.BLEND);
    return 1;
  }

  public dispose(): void {
    if (this.scaleFbo) this.gl.deleteFramebuffer(this.scaleFbo);
    if (this.scaleTex) this.gl.deleteTexture(this.scaleTex);
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}

