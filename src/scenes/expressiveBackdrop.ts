import { createProgram, FULLSCREEN_QUAD_VS } from '../engine/glUtils';
import { getSeedMotifIndex } from '../engine/kacaEngine';
import { M3Palette } from '../engine/m3Color';

/**
 * Dynamic Multi-Motif 3-Plane WallpaperParallax Material 3 Expressive Backdrop (WebGL2).
 * Each Nusantara seed drives a genuinely distinct procedural wallpaper architecture
 * (not just a recolor!) paired seamlessly with the 3D phone lockscreen & radial wave transition:
 * - Seed 0 (Rimba): Botanical Contour — organic corner blobs, floral cores & twin contour ribbons
 * - Seed 1 (Batu): Architectural Monolith — angled chamfered slabs, mineral strata & faceted prism
 * - Seed 2 (Senja): Solar Horizon — eclipse solar disc, concentric orbital arcs & layered twilight ridges
 * - Seed 3 (Samudra): Fluid Wavefronts — sweeping acoustic swells, harmonic interference contours & current lenses
 * Zero dark neon glow, zero muddy noise, zero generic mesh-blur AI slop.
 */
const EXPRESSIVE_BACKDROP_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform float uScrollY;
uniform vec2 uParallax;     // smoothed WallpaperParallax offset in [-1, 1]
uniform float uTabIndex;    // 0=home, 1=features, 2=devices, 3=team
uniform float uSeedIndex;   // 0=rimba, 1=batu, 2=senja, 3=samudra
uniform float uIsDark;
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

// Smooth organic fluid pebble / Material You corner blob (multi-harmonic polar SDF)
float sdOrganicBlob(vec2 p, vec2 stretch, float baseR, float amp1, float amp2, float phase, float t) {
  vec2 q = p / stretch;
  float a = atan(q.y, q.x);
  float r = baseR
    + amp1 * sin(2.0 * a + phase + t * 0.68)
    + amp2 * cos(3.0 * a - phase * 1.3 - t * 0.52)
    + (amp2 * 0.42) * sin(5.0 * a + t * 0.36);
  return (length(q) - r) * min(stretch.x, stretch.y);
}

// Smooth N-lobe Material 3 Expressive botanical accent form
float sdBotanical(vec2 p, float r, float lobes, float amp, float phase) {
  float a = atan(p.y, p.x) + phase;
  return length(p) - (r + amp * cos(lobes * a));
}

// Crisp architectural rounded monolith slab SDF
float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Chamfered octagon mineral prism SDF (Batu near-plane refractor)
float sdOctagon(vec2 p, float r) {
  const vec3 k = vec3(-0.9238795325, 0.3826834323, 0.4142135623);
  p = abs(p);
  p -= 2.0 * min(dot(vec2( k.x, k.y), p), 0.0) * vec2( k.x, k.y);
  p -= 2.0 * min(dot(vec2(-k.x, k.y), p), 0.0) * vec2(-k.x, k.y);
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

// ---- MOTIF 0: RIMBA (Botanical Contour — Organic Forest) ----
vec3 renderRimbaMotif(
  vec2 p, float aspect, float t, float scrollP, float tabPhase,
  vec2 parFar, vec2 parMid, vec2 parNear, float darkScale
) {
  vec3 col = uSurface.rgb;

  vec2 farA = vec2(-aspect * 0.24, -0.22) - parFar + vec2(0.05 * sin(t * 0.45 + tabPhase), 0.04 * cos(t * 0.38));
  vec2 farB = vec2( aspect * 0.26,  0.24) + parFar * 0.9 + vec2(-0.04 * cos(t * 0.42), 0.05 * sin(t * 0.34 + tabPhase));
  col = mix(col, uTertiaryCont.rgb, exp(-dot(p - farA, p - farA) * 2.6) * (uIsDark > 0.5 ? 0.26 : 0.34));
  col = mix(col, uPrimaryCont.rgb,  exp(-dot(p - farB, p - farB) * 2.4) * (uIsDark > 0.5 ? 0.28 : 0.36));

  // Top-right sculptural sweep
  vec2 trCenter = vec2(aspect * 0.50, -0.18)
                + vec2(0.036 * cos(t * 0.42 + tabPhase), 0.042 * sin(t * 0.36) - 0.095 * sin(scrollP * 0.92))
                - parMid * 0.72;
  float dTR = sdOrganicBlob(rot2(-0.18 + 0.06 * sin(t * 0.32)) * (p - trCenter), vec2(0.86, 1.38), 0.40, 0.058, 0.040, 0.8 + tabPhase, t);
  float aaTR = max(fwidth(dTR), 0.0022);
  col = mix(col, uIsDark > 0.5 ? uSurfaceCont.rgb : uSurfaceLowest.rgb, (1.0 - smoothstep(-aaTR, aaTR, dTR)) * (uIsDark > 0.5 ? 0.76 : 0.92));
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aaTR, aaTR, abs(dTR + 0.028) - 0.0014)) * (uIsDark > 0.5 ? 0.28 : 0.34));

  // Top-left tertiary botanical corner
  vec2 tlCenter = vec2(-aspect * 0.44, -0.42)
                + vec2(0.034 * sin(t * 0.46 + tabPhase), 0.030 * cos(t * 0.38))
                - parMid;
  float dTLOuter = sdOrganicBlob(rot2(0.32 + 0.09 * sin(t * 0.38 + tabPhase)) * (p - tlCenter), vec2(1.26, 1.00), 0.36, 0.050, 0.034, 0.4 + tabPhase, t);
  float aaTL = max(fwidth(dTLOuter), 0.0022);
  col = mix(col, uTertiaryCont.rgb, (1.0 - smoothstep(-aaTL, aaTL, dTLOuter)) * (uIsDark > 0.5 ? 0.46 : 0.86));
  float dTLInner = sdBotanical(p - (tlCenter + vec2(-0.06, -0.04) - parNear * 0.25), 0.27, 8.0, 0.024, t * 0.28 + scrollP * 0.45 + tabPhase);
  col = mix(col, mix(uTertiary.rgb, uPrimaryCont.rgb, 0.58), (1.0 - smoothstep(-aaTL, aaTL, dTLInner)) * (uIsDark > 0.5 ? 0.34 : 0.46));
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aaTL, aaTL, abs(dTLOuter - 0.042) - 0.0013)) * (uIsDark > 0.5 ? 0.28 : 0.36));

  // Bottom-left organic secondary contour
  vec2 blCenter = vec2(-aspect * 0.45, 0.44)
                + vec2(0.032 * cos(t * 0.40), -0.034 * sin(t * 0.46 + tabPhase) + sin(scrollP) * 0.09)
                + parMid * 0.88;
  float dBL = sdOrganicBlob(rot2(-0.42 + 0.08 * cos(t * 0.34)) * (p - blCenter), vec2(1.10, 1.22), 0.34, 0.048, 0.032, 2.1 + tabPhase, t * 0.92);
  float aaBL = max(fwidth(dBL), 0.0022);
  col = mix(col, uSecondaryCont.rgb, (1.0 - smoothstep(-aaBL, aaBL, dBL)) * (uIsDark > 0.5 ? 0.48 : 0.90));
  float dBLInner = sdOrganicBlob(rot2(0.25 - 0.09 * sin(t * 0.38)) * (p - (blCenter + vec2(-0.07, 0.06) + parNear * 0.2)), vec2(0.98, 1.08), 0.23, 0.038, 0.024, 3.6, t * 1.12);
  col = mix(col, mix(uPrimaryCont.rgb, uSurfaceCont.rgb, 0.42), (1.0 - smoothstep(-aaBL, aaBL, dBLInner)) * (uIsDark > 0.5 ? 0.42 : 0.56));

  // Bottom-right vibrant primary container blob + petal
  vec2 brCenter = vec2(aspect * 0.41, 0.44)
                + vec2(-0.034 * sin(t * 0.42 + tabPhase), 0.030 * cos(t * 0.36) - sin(scrollP * 0.85) * 0.08)
                + parMid * 0.96;
  float dBROuter = sdOrganicBlob(rot2(0.46 + 0.07 * sin(t * 0.35 + tabPhase)) * (p - brCenter), vec2(1.22, 1.08), 0.38, 0.054, 0.036, 4.2 + tabPhase, t * 0.95);
  float aaBR = max(fwidth(dBROuter), 0.0022);
  col = mix(col, uPrimaryCont.rgb, (1.0 - smoothstep(-aaBR, aaBR, dBROuter)) * (uIsDark > 0.5 ? 0.46 : 0.88));
  float dBRPetal = sdBotanical(p - (brCenter + vec2(-0.13, 0.07) + parNear * 0.28), 0.23, 6.0, 0.028, -t * 0.32 + tabPhase);
  col = mix(col, mix(uPrimary.rgb, uPrimaryCont.rgb, 0.65), (1.0 - smoothstep(-aaBR, aaBR, dBRPetal)) * (uIsDark > 0.5 ? 0.34 : 0.42));
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aaBR, aaBR, abs(dBROuter - 0.036) - 0.0013)) * (uIsDark > 0.5 ? 0.28 : 0.36));

  // Near-plane refractor pebbles & twin architectural ribbons
  vec2 orb1Pos = vec2(-aspect * 0.14, 0.16)
               + vec2(0.06 * sin(t * 0.52 + tabPhase), 0.05 * cos(t * 0.44) + 0.12 * cos(scrollP * 0.85) + 0.04)
               - parNear * 0.85;
  float dOrb1 = sdBotanical(p - orb1Pos, 0.155, 4.0, 0.019, t * 0.4 + tabPhase);
  float aaO1 = max(fwidth(dOrb1), 0.0020);
  col = mix(col, mix(uPrimaryCont.rgb, uPrimary.rgb, 0.34), (1.0 - smoothstep(-aaO1, aaO1, dOrb1)) * (uIsDark > 0.5 ? 0.38 : 0.48));
  col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-aaO1, aaO1, abs(dOrb1) - 0.0014)) * (uIsDark > 0.5 ? 0.45 : 0.34));

  vec2 orb2Pos = vec2(aspect * 0.16, -0.22)
               + vec2(-0.055 * cos(t * 0.48), 0.048 * sin(t * 0.41 + tabPhase) + sin(scrollP * 1.1) * 0.09)
               + parNear * 0.78;
  float dOrb2 = sdOrganicBlob(rot2(t * 0.25) * (p - orb2Pos), vec2(1.15, 0.92), 0.13, 0.018, 0.012, 1.4, t);
  float aaO2 = max(fwidth(dOrb2), 0.0020);
  col = mix(col, mix(uTertiaryCont.rgb, uTertiary.rgb, 0.32), (1.0 - smoothstep(-aaO2, aaO2, dOrb2)) * (uIsDark > 0.5 ? 0.36 : 0.44));
  col = mix(col, uTertiary.rgb, (1.0 - smoothstep(-aaO2, aaO2, abs(dOrb2) - 0.0014)) * (uIsDark > 0.5 ? 0.42 : 0.30));

  vec2 pRib = p + parNear * 0.45;
  float sweepY1 = -0.04 + 0.09 * sin(pRib.x * 1.85 + t * 0.52 + tabPhase) + 0.035 * cos(pRib.x * 3.3 - scrollP * 1.3);
  float sweepY2 =  0.16 + 0.07 * cos(pRib.x * 1.55 - t * 0.42 + tabPhase * 0.7) + 0.025 * sin(pRib.x * 2.8 + scrollP * 0.9);
  float ribFade = smoothstep(aspect * 0.58, aspect * 0.10, abs(p.x));
  col = mix(col, mix(uOutlineVar.rgb, uTertiary.rgb, 0.35), (1.0 - smoothstep(-0.002, 0.002, abs(pRib.y - sweepY1) - 0.0015)) * ribFade * 0.36 * darkScale);
  col = mix(col, mix(uPrimary.rgb, uOutlineVar.rgb, 0.35), (1.0 - smoothstep(-0.002, 0.002, abs(pRib.y - sweepY2) - 0.0013)) * ribFade * 0.32 * darkScale);

  return col;
}

// ---- MOTIF 1: BATU (Architectural Monolith — Faceted Mineral Strata) ----
vec3 renderBatuMotif(
  vec2 p, float aspect, float t, float scrollP, float tabPhase,
  vec2 parFar, vec2 parMid, vec2 parNear, float darkScale
) {
  vec3 col = uSurface.rgb;
  float isD = uIsDark;

  // Far architectural diagonal strata plane (clean mineral split)
  vec2 pf = rot2(-0.26) * (p - parFar * 1.1);
  float band1 = smoothstep(-0.003, 0.003, pf.y + 0.24 - 0.05 * sin(scrollP * 0.7 + tabPhase));
  col = mix(col, isD > 0.5 ? uSurfaceLow.rgb : uSurfaceLowest.rgb, (1.0 - band1) * 0.85);

  float band2 = smoothstep(-0.003, 0.003, pf.y - 0.28 + 0.04 * cos(scrollP * 0.65));
  col = mix(col, uSecondaryCont.rgb, band2 * (isD > 0.5 ? 0.38 : 0.62));

  // Mid-plane monolith slab 1: Top-left angled terracotta/mineral slab
  vec2 s1Pos = vec2(-aspect * 0.38, -0.30) - parMid * 0.92 + vec2(0.024 * sin(t * 0.36 + tabPhase), 0.032 * cos(t * 0.32) + 0.05 * sin(scrollP * 0.8));
  float dS1 = sdRoundedBox(rot2(-0.34 + 0.03 * sin(t * 0.28)) * (p - s1Pos), vec2(0.42, 0.28), 0.048);
  float aa1 = max(fwidth(dS1), 0.0018);
  col = mix(col, uTertiaryCont.rgb, (1.0 - smoothstep(-aa1, aa1, dS1)) * (isD > 0.5 ? 0.46 : 0.84));
  // Architectural drafting offset hairline
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aa1, aa1, abs(dS1 - 0.034) - 0.0014)) * (isD > 0.5 ? 0.34 : 0.42));

  // Mid-plane monolith slab 2: Right tall architectural monolith framing hero/cards
  vec2 s2Pos = vec2(aspect * 0.42, 0.06) + parMid * 0.78 + vec2(-0.02 * cos(t * 0.30), -0.07 * sin(scrollP * 0.85 + tabPhase * 0.4));
  float dS2 = sdRoundedBox(rot2(0.22 - 0.025 * cos(t * 0.25)) * (p - s2Pos), vec2(0.32, 0.62), 0.054);
  float aa2 = max(fwidth(dS2), 0.0018);
  col = mix(col, uPrimaryCont.rgb, (1.0 - smoothstep(-aa2, aa2, dS2)) * (isD > 0.5 ? 0.44 : 0.80));
  // Inner stepped terrace facet
  float dS2In = sdRoundedBox(rot2(0.22) * (p - (s2Pos + vec2(-0.11, 0.14) + parNear * 0.22)), vec2(0.20, 0.36), 0.036);
  col = mix(col, mix(uPrimary.rgb, uPrimaryCont.rgb, 0.66), (1.0 - smoothstep(-aa2, aa2, dS2In)) * (isD > 0.5 ? 0.38 : 0.48));
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aa2, aa2, abs(dS2 + 0.026) - 0.0014)) * (isD > 0.5 ? 0.30 : 0.38));

  // Mid-plane monolith slab 3: Bottom-left cantilevered mineral block
  vec2 s3Pos = vec2(-aspect * 0.36, 0.44) + parMid * 0.86 + vec2(0.026 * cos(t * 0.34), 0.06 * cos(scrollP * 0.75) - 0.04);
  float dS3 = sdRoundedBox(rot2(0.30) * (p - s3Pos), vec2(0.38, 0.22), 0.042);
  float aa3 = max(fwidth(dS3), 0.0018);
  col = mix(col, uSecondaryCont.rgb, (1.0 - smoothstep(-aa3, aa3, dS3)) * (isD > 0.5 ? 0.52 : 0.88));
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aa3, aa3, abs(dS3 - 0.028) - 0.0013)) * (isD > 0.5 ? 0.28 : 0.36));

  // Near-plane (1.75x parallax): Faceted octagonal mineral prism & floating chamfered tile for razor-sharp Kaca refraction!
  vec2 pOct = vec2(-aspect * 0.12, 0.18) - parNear * 0.88 + vec2(0.045 * sin(t * 0.42 + tabPhase), 0.09 * cos(scrollP * 0.82) + 0.03);
  float dOct = sdOctagon(rot2(0.39 + t * 0.14 + scrollP * 0.3) * (p - pOct), 0.145);
  float aaO = max(fwidth(dOct), 0.0018);
  col = mix(col, mix(uPrimaryCont.rgb, uPrimary.rgb, 0.36), (1.0 - smoothstep(-aaO, aaO, dOct)) * (isD > 0.5 ? 0.42 : 0.52));
  col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-aaO, aaO, abs(dOct) - 0.0016)) * (isD > 0.5 ? 0.52 : 0.40));

  vec2 pTile = vec2(aspect * 0.14, -0.24) + parNear * 0.80 + vec2(-0.04 * cos(t * 0.38), 0.07 * sin(scrollP * 0.95));
  float dTile = sdRoundedBox(rot2(-0.42 - t * 0.10) * (p - pTile), vec2(0.115, 0.088), 0.022);
  float aaT = max(fwidth(dTile), 0.0018);
  col = mix(col, mix(uTertiaryCont.rgb, uTertiary.rgb, 0.34), (1.0 - smoothstep(-aaT, aaT, dTile)) * (isD > 0.5 ? 0.40 : 0.48));
  col = mix(col, uTertiary.rgb, (1.0 - smoothstep(-aaT, aaT, abs(dTile) - 0.0015)) * (isD > 0.5 ? 0.48 : 0.36));

  // Twin parallel architectural drafting diagonal lines
  vec2 pDraft = rot2(-0.26) * (p + parNear * 0.42);
  float dLine1 = abs(pDraft.y + 0.06 - 0.03 * sin(scrollP * 0.9)) - 0.0013;
  float dLine2 = abs(pDraft.y - 0.14 + 0.03 * cos(scrollP * 0.8)) - 0.0012;
  float fadeX = smoothstep(aspect * 0.62, aspect * 0.08, abs(p.x));
  col = mix(col, mix(uOutlineVar.rgb, uPrimary.rgb, 0.35), (1.0 - smoothstep(-0.0018, 0.0018, dLine1)) * fadeX * 0.42 * darkScale);
  col = mix(col, mix(uOutlineVar.rgb, uTertiary.rgb, 0.35), (1.0 - smoothstep(-0.0018, 0.0018, dLine2)) * fadeX * 0.36 * darkScale);

  return col;
}

// ---- MOTIF 2: SENJA (Solar Horizon — Concentric Optical Arcs & Twilight Ridges) ----
vec3 renderSenjaMotif(
  vec2 p, float aspect, float t, float scrollP, float tabPhase,
  vec2 parFar, vec2 parMid, vec2 parNear, float darkScale
) {
  vec3 col = uSurface.rgb;
  float isD = uIsDark;

  // Warm atmospheric solar zenith wash (clean, flat-calibrated, zero muddy glow)
  vec2 sunCenter = vec2(aspect * 0.24, -0.14) - parMid * 0.65
                 + vec2(0.035 * sin(t * 0.34 + tabPhase), 0.03 * cos(t * 0.28) - 0.08 * sin(scrollP * 0.85));
  float sunD = length(p - sunCenter);
  col = mix(col, uPrimaryCont.rgb, exp(-sunD * sunD * 2.1) * (isD > 0.5 ? 0.30 : 0.42));

  // Far-plane concentric celestial solar rings (architectural optical compass)
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float ringR = 0.28 + fi * 0.17 + 0.014 * sin(t * 0.45 + fi * 1.4 + scrollP);
    float dRing = abs(sunD - ringR) - (i == 0 ? 0.0018 : 0.0013);
    float aaR = max(fwidth(sunD), 0.0018);
    float mRing = 1.0 - smoothstep(-aaR, aaR, dRing);
    vec3 rCol = (i == 1) ? mix(uPrimary.rgb, uOutlineVar.rgb, 0.45) : uOutlineVar.rgb;
    col = mix(col, rCol, mRing * (0.38 - fi * 0.06) * darkScale);
  }

  // Sculptural Solar Disc + subtle eclipse crescent cut
  float dSun = sunD - 0.205;
  float aaSun = max(fwidth(dSun), 0.0018);
  col = mix(col, uPrimaryCont.rgb, (1.0 - smoothstep(-aaSun, aaSun, dSun)) * (isD > 0.5 ? 0.58 : 0.90));
  vec2 moonOff = vec2(-0.085, -0.055) + parNear * 0.26;
  float dInnerSun = length(p - (sunCenter + moonOff)) - 0.145;
  float crescent = max(dSun, -dInnerSun);
  col = mix(col, mix(uPrimary.rgb, uPrimaryCont.rgb, 0.58), (1.0 - smoothstep(-aaSun, aaSun, crescent)) * (isD > 0.5 ? 0.42 : 0.50));

  // Upper-left soft architectural twilight dome
  vec2 domeC = vec2(-aspect * 0.42, -0.34) - parFar * 1.2 + vec2(0.03 * cos(t * 0.32), 0.025 * sin(t * 0.38));
  float dDome = length((p - domeC) / vec2(1.25, 0.95)) - 0.36;
  float aaD = max(fwidth(dDome), 0.0020);
  col = mix(col, uTertiaryCont.rgb, (1.0 - smoothstep(-aaD, aaD, dDome)) * (isD > 0.5 ? 0.40 : 0.76));

  // Sweeping layered horizon ridges at bottom (Mid plane + Near plane depth parallax!)
  vec2 pH1 = p + parMid * 0.82;
  float ridge1Y = 0.25 + 0.075 * sin(pH1.x * 1.65 + 0.55 + tabPhase * 0.6 + t * 0.18)
                       + 0.035 * cos(pH1.x * 3.1 - scrollP * 0.75);
  float dR1 = ridge1Y - pH1.y; // < 0 below ridge
  float aaR1 = max(fwidth(dR1), 0.0020);
  col = mix(col, uSecondaryCont.rgb, (1.0 - smoothstep(-aaR1, aaR1, dR1)) * (isD > 0.5 ? 0.50 : 0.86));
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aaR1, aaR1, abs(dR1) - 0.0014)) * (isD > 0.5 ? 0.30 : 0.36));

  vec2 pH2 = p + parNear * 0.65;
  float ridge2Y = 0.38 + 0.065 * cos(pH2.x * 2.15 - 0.8 + tabPhase * 0.4 - t * 0.22)
                       + 0.028 * sin(pH2.x * 3.8 + scrollP * 0.95);
  float dR2 = ridge2Y - pH2.y;
  float aaR2 = max(fwidth(dR2), 0.0020);
  col = mix(col, isD > 0.5 ? uSurfaceCont.rgb : uPrimaryCont.rgb, (1.0 - smoothstep(-aaR2, aaR2, dR2)) * (isD > 0.5 ? 0.62 : 0.78));

  // Near-plane floating optical horizon ring & warm lens pebble (refracted cleanly behind cards)
  vec2 lensPos = vec2(-aspect * 0.15, 0.10) - parNear * 0.86 + vec2(0.05 * sin(t * 0.44 + tabPhase), 0.08 * cos(scrollP * 0.88));
  float dLens = length(p - lensPos) - 0.135;
  float aaL = max(fwidth(dLens), 0.0018);
  col = mix(col, mix(uTertiaryCont.rgb, uTertiary.rgb, 0.34), (1.0 - smoothstep(-aaL, aaL, dLens)) * (isD > 0.5 ? 0.38 : 0.48));
  float dLensRing = abs(length(p - lensPos) - 0.165) - 0.0015;
  col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-aaL, aaL, dLensRing)) * (isD > 0.5 ? 0.48 : 0.38));

  return col;
}

// ---- MOTIF 3: SAMUDRA (Fluid Wavefronts — Acoustic Caustic Ribbons) ----
vec3 renderSamudraMotif(
  vec2 p, float aspect, float t, float scrollP, float tabPhase,
  vec2 parFar, vec2 parMid, vec2 parNear, float darkScale
) {
  vec3 col = uSurface.rgb;
  float isD = uIsDark;

  // Deep diagonal coastal current atmosphere
  vec2 curA = vec2(-aspect * 0.28, -0.26) - parFar;
  vec2 curB = vec2( aspect * 0.30,  0.26) + parFar;
  col = mix(col, uPrimaryCont.rgb,  exp(-dot(p - curA, p - curA) * 2.2) * (isD > 0.5 ? 0.28 : 0.38));
  col = mix(col, uTertiaryCont.rgb, exp(-dot(p - curB, p - curB) * 2.3) * (isD > 0.5 ? 0.26 : 0.36));

  // Diagonal coordinate frame for sweeping acoustic/fluid swells
  vec2 pd = rot2(-0.24) * p;

  // Swell 1 (Upper flowing fluid ribbon — Mid plane)
  vec2 w1 = pd - parMid * 0.85;
  float swell1Center = -0.34 + 0.085 * sin(w1.x * 2.2 + t * 0.52 + tabPhase) + 0.032 * cos(w1.x * 4.1 - scrollP * 0.9);
  float dW1 = abs(w1.y - swell1Center) - (0.16 + 0.035 * sin(w1.x * 1.8 - t * 0.35));
  float aaW1 = max(fwidth(dW1), 0.0020);
  col = mix(col, uTertiaryCont.rgb, (1.0 - smoothstep(-aaW1, aaW1, dW1)) * (isD > 0.5 ? 0.44 : 0.82));

  // Swell 2 (Central sweeping ocean crest — Mid plane)
  vec2 w2 = pd + parMid * 0.72;
  float swell2Center = 0.04 + 0.095 * cos(w2.x * 1.9 - t * 0.44 + tabPhase * 0.7) + 0.038 * sin(w2.x * 3.6 + scrollP * 0.85);
  float dW2 = abs(w2.y - swell2Center) - (0.145 + 0.030 * cos(w2.x * 2.1 + t * 0.38));
  float aaW2 = max(fwidth(dW2), 0.0020);
  col = mix(col, isD > 0.5 ? uSurfaceCont.rgb : uSurfaceLowest.rgb, (1.0 - smoothstep(-aaW2, aaW2, dW2)) * (isD > 0.5 ? 0.72 : 0.90));
  col = mix(col, uOutlineVar.rgb, (1.0 - smoothstep(-aaW2, aaW2, abs(dW2) - 0.0014)) * (isD > 0.5 ? 0.28 : 0.34));

  // Swell 3 (Lower rich primary current — Mid/Near plane)
  vec2 w3 = pd + parNear * 0.52;
  float swell3Center = 0.40 + 0.080 * sin(w3.x * 2.35 + 1.4 - t * 0.48 + tabPhase) + 0.028 * cos(w3.x * 4.4 - scrollP * 1.05);
  float dW3 = swell3Center - w3.y;
  float aaW3 = max(fwidth(dW3), 0.0020);
  col = mix(col, uPrimaryCont.rgb, (1.0 - smoothstep(-aaW3, aaW3, dW3)) * (isD > 0.5 ? 0.48 : 0.84));
  col = mix(col, mix(uPrimary.rgb, uPrimaryCont.rgb, 0.62), (1.0 - smoothstep(-aaW3, aaW3, dW3 - 0.12)) * (isD > 0.5 ? 0.34 : 0.40));

  // 4 Crisp Harmonic Acoustic Wavefront Contours (Nada DSP + framefx visual signature!)
  vec2 pWave = pd + parNear * 0.44;
  float edgeFade = smoothstep(aspect * 0.65, aspect * 0.12, abs(p.x));
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float baseLine = -0.18 + fi * 0.135;
    float wy = baseLine
             + 0.068 * sin(pWave.x * (2.1 + fi * 0.32) + t * (0.48 - fi * 0.05) + fi * 0.9 + tabPhase)
             + 0.024 * cos(pWave.x * 4.2 - scrollP * 1.1 + fi * 1.5);
    float dLine = abs(pWave.y - wy) - 0.0014;
    float aaL = max(fwidth(pWave.y - wy), 0.0018);
    vec3 lCol = (i == 1 || i == 2) ? mix(uPrimary.rgb, uOutlineVar.rgb, 0.35) : mix(uTertiary.rgb, uOutlineVar.rgb, 0.45);
    col = mix(col, lCol, (1.0 - smoothstep(-aaL, aaL, dLine)) * edgeFade * 0.38 * darkScale);
  }

  // Near-plane sleek elliptical current lenses (refract vividly behind Kaca glass!)
  vec2 drop1 = vec2(-aspect * 0.16, 0.14) - parNear * 0.85 + vec2(0.055 * sin(t * 0.46 + tabPhase), 0.08 * cos(scrollP * 0.85));
  float dDrop1 = sdRoundedBox(rot2(-0.24) * (p - drop1), vec2(0.18, 0.072), 0.072);
  float aaD1 = max(fwidth(dDrop1), 0.0018);
  col = mix(col, mix(uPrimaryCont.rgb, uPrimary.rgb, 0.36), (1.0 - smoothstep(-aaD1, aaD1, dDrop1)) * (isD > 0.5 ? 0.42 : 0.50));
  col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-aaD1, aaD1, abs(dDrop1) - 0.0015)) * (isD > 0.5 ? 0.50 : 0.38));

  vec2 drop2 = vec2(aspect * 0.18, -0.22) + parNear * 0.78 + vec2(-0.045 * cos(t * 0.42), 0.07 * sin(scrollP * 0.92 + tabPhase));
  float dDrop2 = sdRoundedBox(rot2(-0.24) * (p - drop2), vec2(0.15, 0.062), 0.062);
  float aaD2 = max(fwidth(dDrop2), 0.0018);
  col = mix(col, mix(uTertiaryCont.rgb, uTertiary.rgb, 0.34), (1.0 - smoothstep(-aaD2, aaD2, dDrop2)) * (isD > 0.5 ? 0.38 : 0.46));
  col = mix(col, uTertiary.rgb, (1.0 - smoothstep(-aaD2, aaD2, abs(dDrop2) - 0.0015)) * (isD > 0.5 ? 0.46 : 0.34));

  return col;
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  float aspect = res.x / res.y;
  // Top-down aspect-corrected coordinates centered at (0, 0): -Y is TOP, +Y is BOTTOM
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // 3-plane WallpaperParallax displacement (far / mid / near)
  vec2 parFar  = uParallax * vec2(0.024 * aspect, 0.024);
  vec2 parMid  = uParallax * vec2(0.056 * aspect, 0.052);
  vec2 parNear = uParallax * vec2(0.098 * aspect, 0.088);

  float scrollP = uScrollY * 0.00042;
  float t = uTime * 0.36;
  float tabPhase = uTabIndex * 1.25;
  float darkScale = uIsDark > 0.5 ? 0.58 : 1.0;

  vec3 col;
  if (uSeedIndex < 0.5) {
    col = renderRimbaMotif(p, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, darkScale);
  } else if (uSeedIndex < 1.5) {
    col = renderBatuMotif(p, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, darkScale);
  } else if (uSeedIndex < 2.5) {
    col = renderSenjaMotif(p, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, darkScale);
  } else {
    col = renderSamudraMotif(p, aspect, t, scrollP, tabPhase, parFar, parMid, parNear, darkScale);
  }

  fragColor = vec4(col, 1.0);
}
`;

export class ExpressiveBackdropRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly loc: Record<string, WebGLUniformLocation | null>;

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

  public render(
    viewportW: number,
    viewportH: number,
    timeSec: number,
    scrollY: number,
    parallaxX: number,
    parallaxY: number,
    tabIndex: number,
    palette: M3Palette,
  ): number {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.useProgram(this.program);
    gl.uniform2f(this.loc.uResolution, viewportW, viewportH);
    gl.uniform1f(this.loc.uTime, timeSec);
    gl.uniform1f(this.loc.uScrollY, scrollY);
    gl.uniform2f(this.loc.uParallax, parallaxX, parallaxY);
    gl.uniform1f(this.loc.uTabIndex, tabIndex);
    gl.uniform1f(this.loc.uSeedIndex, getSeedMotifIndex(palette.seed));
    gl.uniform1f(this.loc.uIsDark, palette.mode === 'dark' ? 1.0 : 0.0);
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
    gl.enable(gl.BLEND);
    return 1;
  }

  public dispose(): void {
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
