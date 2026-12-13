import { createProgram, FULLSCREEN_QUAD_VS, RECT_QUAD_VS } from '../engine/glUtils';
import { Rect } from '../engine/layout';
import { M3Palette } from '../engine/m3Color';
import {
  clampExportDimensions,
  deriveWallpaperShaderParams,
  resolveWallpaperPalette,
  WallpaperConfig,
} from '../engine/wallpaperEngine';

const GENERATIVE_WALLPAPER_CORE_GLSL = `
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uParallax;
uniform float uEngine;      // 0 = M3 Expressive, 1 = Paper & Geo, 2 = Blown Glass, 3 = Liquid Caustic
uniform float uIsDark;
uniform float uQuality;     // 0.0 = software-GL fast preview, 1.0 = full GPU / export quality
uniform vec4 uSeedA;        // (rotA, rotB, freqA, freqB)
uniform vec4 uSeedB;        // (offsetX, offsetY, phaseA, phaseB)
uniform vec4 uSeedC;        // (asymmetry, motifMix, twistBias, ridgeSharpness)
uniform vec4 uControls;     // (complexity, refraction, scale, colorShift)
uniform vec4 uExtra;        // (angleRad, grainAmount, variantFloat, reserved)
uniform vec4 uSurface;
uniform vec4 uSurfaceLow;
uniform vec4 uSurfaceCont;
uniform vec4 uPrimary;
uniform vec4 uPrimaryCont;
uniform vec4 uSecondaryCont;
uniform vec4 uTertiary;
uniform vec4 uTertiaryCont;
uniform vec4 uOutlineVar;

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / max(k, 0.0001), 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

vec3 shiftHue(vec3 col, float shiftTurns) {
  if (abs(shiftTurns) < 0.001) return col;
  float angle = shiftTurns * 3.14159265;
  const vec3 k = vec3(0.57735027);
  float cosA = cos(angle);
  float sinA = sin(angle);
  vec3 rotated = col * cosA + cross(k, col) * sinA + k * dot(k, col) * (1.0 - cosA);
  return clamp(rotated, 0.0, 1.0);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += amp * vnoise(p);
    p = m * p * 2.02 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return v;
}

float sdCircle(vec2 p, float r) {
  return length(p) - r;
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdScallop(vec2 p, float r, float petals, float amp) {
  float a = atan(p.y, p.x);
  return length(p) - (r + amp * cos(a * petals));
}

float sdSquircle(vec2 p, float r, float power) {
  vec2 ap = abs(p);
  return pow(pow(ap.x, power) + pow(ap.y, power), 1.0 / power) - r;
}

// ============================================================================
// ENGINE 0: M3 EXPRESSIVE (6 Android 17 Procedural Styles)
// ============================================================================
vec3 renderEngineExpressive(
  vec2 p, float t,
  vec3 surf, vec3 surfLow, vec3 surfCont,
  vec3 priCol, vec3 priCont, vec3 secCont,
  vec3 terCol, vec3 terCont, vec3 outVar, float isD
) {
  float v = uExtra.z;
  float comp = uControls.x;
  float depth = uControls.y;
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  vec2 off = vec2(uSeedB.x, uSeedB.y) * 0.42;
  vec3 inkCol = isD > 0.5 ? mix(priCol, vec3(0.95, 0.97, 0.98), 0.45) : mix(priCol * 0.28, vec3(0.06, 0.09, 0.14), 0.52);

  if (v < 0.5) {
    vec2 q = rot2(-0.56 + uSeedA.x * 0.28) * (p - off * 0.25);
    vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.45) : mix(surf, priCont, 0.22);

    float spacing = 0.29 - comp * 0.05;
    for (int i = -2; i <= 2; i++) {
      float fi = float(i);
      float laneY = fi * spacing + sin(uSeedB.z + fi * 1.3 + t * 0.25) * 0.04;
      float shiftX = sin(fi * 2.1 + uSeedB.w) * 0.28;
      float capW = 0.42 + 0.18 * fract(sin(fi * 17.3 + uSeedC.x * 9.0) * 43758.5);
      float capH = 0.115 + 0.025 * comp;
      vec2 cp = q - vec2(shiftX, laneY);
      float dCap = sdRoundBox(cp, vec2(capW, capH), capH);

      float dSh = sdRoundBox(cp - vec2(0.02, -0.032), vec2(capW, capH), capH);
      float mSh = 1.0 - smoothstep(-0.01, 0.075 + depth * 0.045, dSh);
      col = mix(col, col * (isD > 0.5 ? 0.55 : 0.84), mSh * 0.45 * depth);

      float toneSel = mod(fi + 5.0, 4.0);
      vec3 cFill = toneSel < 0.5
        ? priCol
        : toneSel < 1.5
          ? priCont
          : toneSel < 2.5
            ? (isD > 0.5 ? terCont : secCont)
            : (isD > 0.5 ? surfCont : mix(terCol, priCont, 0.42));
      float grad = smoothstep(-capW, capW, cp.x);
      cFill = mix(cFill, mix(cFill, isD > 0.5 ? vec3(1.0) : surf, 0.24), grad * 0.45);
      float mCap = 1.0 - smoothstep(-aa, aa, dCap);
      col = mix(col, cFill, mCap);

      if (abs(fi) < 1.5) {
        vec2 dotP = cp - vec2(capW - capH * 1.15, 0.0);
        float dDot = sdCircle(dotP, capH * 0.52);
        float mDot = 1.0 - smoothstep(-aa, aa, dDot);
        vec3 dotCol = toneSel < 0.5 ? (isD > 0.5 ? surf : priCont) : (isD > 0.5 ? priCol : inkCol);
        col = mix(col, dotCol, mDot * 0.92);
      }
    }

    vec2 sqP = rot2(0.32 + t * 0.08) * (p - vec2(0.26 + uSeedB.x * 0.14, 0.30 + uSeedB.y * 0.12));
    float dSq = sdSquircle(sqP, 0.16 + comp * 0.04, 3.6);
    float mSq = 1.0 - smoothstep(-aa, aa, dSq);
    col = mix(col, isD > 0.5 ? terCol : mix(terCol, priCol, 0.25), mSq * 0.94);

    return clamp(col, 0.0, 1.0);
  }

  if (v < 1.5) {
    vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.30);
    vec2 q = rot2(uSeedA.x * 0.22) * (p - off * 0.18);

    vec2 b1 = vec2(-0.32 + uSeedB.x * 0.18, 0.42 + uSeedB.y * 0.12);
    vec2 b2 = vec2(0.38 - uSeedB.y * 0.16, -0.05 + uSeedB.x * 0.14);
    vec2 b3 = vec2(-0.18 + uSeedB.y * 0.15, -0.46 - uSeedB.x * 0.10);
    float wobble = 0.055 * sin(q.y * 4.2 + uSeedB.z + t * 0.35) + 0.035 * cos(q.x * 3.6 - uSeedB.w);
    float dBlobA = smin(sdCircle(q - b1, 0.44 + comp * 0.08), sdCircle(q - b2, 0.48 + comp * 0.08), 0.28) + wobble;
    float dBlobB = sdCircle(q - b3, 0.46 + comp * 0.07) - wobble * 0.8;

    float mBlobA = 1.0 - smoothstep(-aa, aa, dBlobA);
    float mBlobB = 1.0 - smoothstep(-aa, aa, dBlobB);
    col = mix(col, isD > 0.5 ? priCont : mix(priCont, priCol, 0.48), mBlobA * 0.92);
    col = mix(col, isD > 0.5 ? mix(priCol, surfCont, 0.35) : mix(priCol, terCol, 0.22), mBlobB * 0.90);

    vec2 fp = rot2(-0.26 + uSeedA.y * 0.18) * (q - vec2(0.16, -0.22));
    float stemCurve = sin(fp.y * 2.4 + 0.4) * 0.09;
    float dStem = sdSegment(fp, vec2(stemCurve, -0.78), vec2(stemCurve * 0.3, 0.36)) - 0.011;
    float dFern = dStem;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float ly = -0.52 + fi * 0.15;
      float side = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
      float sx = sin(ly * 2.4 + 0.4) * 0.09;
      vec2 lp = rot2(side * (0.62 - fi * 0.04)) * (fp - vec2(sx + side * 0.13, ly + 0.05));
      float lLen = (0.145 - fi * 0.012) * (0.85 + comp * 0.25);
      float dLeaf = length(lp * vec2(0.75, 2.15)) - lLen;
      dFern = smin(dFern, dLeaf, 0.022);
    }
    vec2 tipP = fp - vec2(sin(0.36 * 2.4 + 0.4) * 0.09, 0.42);
    dFern = smin(dFern, length(tipP * vec2(1.9, 0.85)) - 0.11, 0.02);

    float mFern = 1.0 - smoothstep(-aa, aa, dFern);
    vec3 fernCol = isD > 0.5 ? mix(surf, vec3(0.02, 0.05, 0.10), 0.72) : inkCol;
    col = mix(col, fernCol, mFern * 0.95);

    vec2 sp = rot2(0.38 - uSeedA.x * 0.16) * (q - vec2(-0.16, 0.12));
    float dSprig = abs(sdSegment(sp, vec2(0.0, -0.45), vec2(0.06, 0.48))) - 0.0045;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float ly = -0.28 + fi * 0.15;
      float side = mod(fi, 2.0) < 0.5 ? -1.0 : 1.0;
      vec2 lp = rot2(side * 0.58) * (sp - vec2(side * 0.11 + 0.02, ly + 0.04));
      float dOutlineLeaf = abs(length(lp * vec2(0.82, 2.0)) - (0.095 - fi * 0.008)) - 0.0045;
      dSprig = min(dSprig, dOutlineLeaf);
    }
    float mSprig = 1.0 - smoothstep(-aa, aa, dSprig);
    vec3 lineCol = isD > 0.5 ? vec3(0.95, 0.98, 1.0) : vec3(0.98, 0.99, 1.0);
    col = mix(col, lineCol, mSprig * 0.92);

    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      vec2 dp = vec2(
        sin(fi * 2.4 + uSeedB.z) * 0.36,
        cos(fi * 1.9 + uSeedB.w) * 0.48
      );
      float dBerry = sdCircle(q - dp, 0.024 + 0.012 * fract(fi * 0.37));
      col = mix(col, lineCol, (1.0 - smoothstep(-aa, aa, dBerry)) * 0.85);
    }

    return clamp(col, 0.0, 1.0);
  }

  if (v < 2.5) {
    vec3 col = isD > 0.5 ? surf : mix(surf, surfLow, 0.42);
    vec2 q = p - off * 0.2;

    vec2 sc1 = rot2(uSeedA.x + t * 0.10) * (q - vec2(0.24, 0.28));
    float petals = 8.0 + floor(comp * 4.0);
    float dSc = sdScallop(sc1, 0.34 + comp * 0.05, petals, 0.048);
    float mSc = 1.0 - smoothstep(-aa, aa, dSc);
    float shSc = 1.0 - smoothstep(-0.02, 0.12, dSc - 0.02);
    col = mix(col, col * (isD > 0.5 ? 0.55 : 0.86), shSc * (1.0 - mSc) * 0.45 * depth);
    col = mix(col, isD > 0.5 ? priCont : priCont, mSc * 0.96);

    vec2 clP = rot2(-0.35 + uSeedA.y * 0.4 - t * 0.08) * (q - vec2(-0.24, -0.24));
    float dClover = sdScallop(clP, 0.32 + comp * 0.04, 4.0, 0.095);
    float mClover = 1.0 - smoothstep(-aa, aa, dClover);
    col = mix(col, isD > 0.5 ? priCol : mix(priCol, terCol, 0.28), mClover * 0.94);

    vec2 pillP = rot2(0.62 + uSeedB.z * 0.2) * (q - vec2(0.04, -0.02));
    float dPill = sdRoundBox(pillP, vec2(0.36, 0.12), 0.12);
    float mPill = 1.0 - smoothstep(-aa, aa, dPill);
    col = mix(col, isD > 0.5 ? terCont : secCont, mPill * 0.92);

    float dRing = abs(sdCircle(q - vec2(-0.22, 0.34), 0.15)) - 0.018;
    col = mix(col, isD > 0.5 ? terCol : inkCol, (1.0 - smoothstep(-aa, aa, dRing)) * 0.88);
    vec2 miniSq = rot2(0.45) * (q - vec2(0.28, -0.34));
    float dMini = sdSquircle(miniSq, 0.11, 3.2);
    col = mix(col, isD > 0.5 ? surfLow : terCol, (1.0 - smoothstep(-aa, aa, dMini)) * 0.92);

    return clamp(col, 0.0, 1.0);
  }

  if (v < 3.5) {
    vec3 col = isD > 0.5 ? mix(surf, vec3(0.04, 0.045, 0.055), 0.65) : mix(surf, vec3(0.95, 0.955, 0.96), 0.45);
    vec2 q = rot2(uSeedA.x * 0.35) * (p - off * 0.2);

    float dInk = 1e5;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float ang = fi * 1.2566 + uSeedB.z + t * (0.14 + 0.03 * fi);
      float radOrbit = 0.22 + 0.22 * fract(sin(fi * 19.1 + uSeedC.x * 7.0) * 43758.5);
      vec2 nc = vec2(cos(ang), sin(ang) * 1.25) * radOrbit;
      float nr = 0.19 + 0.07 * sin(fi * 2.3 + uSeedB.w) + comp * 0.045;
      dInk = smin(dInk, sdCircle(q - nc, nr), 0.22 + depth * 0.12);
    }

    vec2 qs = q - vec2(0.035, -0.045);
    float shField = 1e5;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float ang = fi * 1.2566 + uSeedB.z + t * (0.14 + 0.03 * fi);
      float radOrbit = 0.22 + 0.22 * fract(sin(fi * 19.1 + uSeedC.x * 7.0) * 43758.5);
      vec2 nc = vec2(cos(ang), sin(ang) * 1.25) * radOrbit;
      float nr = 0.19 + 0.07 * sin(fi * 2.3 + uSeedB.w) + comp * 0.045;
      shField = smin(shField, sdCircle(qs - nc, nr), 0.22 + depth * 0.12);
    }
    float mSh = 1.0 - smoothstep(-0.02, 0.11, shField);
    col = mix(col, col * (isD > 0.5 ? 0.35 : 0.80), mSh * 0.50 * depth);

    float mInk = 1.0 - smoothstep(-aa, aa, dInk);
    float innerContour = smoothstep(-0.18, -0.01, dInk);
    vec3 inkFill = isD > 0.5
      ? mix(priCont, priCol, 0.45 + 0.4 * innerContour)
      : mix(inkCol, priCol, 0.28 + 0.35 * innerContour);
    col = mix(col, inkFill, mInk);

    float ring1 = 1.0 - smoothstep(-aa, aa, abs(dInk - 0.075) - 0.0045);
    float ring2 = 1.0 - smoothstep(-aa, aa, abs(dInk - 0.155) - 0.003);
    vec3 ringCol = isD > 0.5 ? mix(priCol, vec3(0.95), 0.35) : mix(inkCol, priCol, 0.4);
    col = mix(col, ringCol, ring1 * 0.72 + ring2 * 0.38);

    float dHole = sdCircle(q - vec2(-0.08, 0.12), 0.068);
    col = mix(col, isD > 0.5 ? surf : vec3(0.98), (1.0 - smoothstep(-aa, aa, dHole)) * mInk * 0.92);

    return clamp(col, 0.0, 1.0);
  }

  if (v < 4.5) {
    vec3 col = isD > 0.5 ? surf : mix(surf, priCont, 0.18);
    vec2 q = rot2(uSeedA.x * 0.25) * p;
    vec2 pivot1 = vec2(-0.52 + uSeedB.x * 0.2, -0.45 + uSeedB.y * 0.2);
    vec2 pivot2 = vec2(0.54 - uSeedB.y * 0.2, 0.48 - uSeedB.x * 0.2);

    float r1 = length(q - pivot1);
    float a1 = atan(q.y - pivot1.y, q.x - pivot1.x);
    float bands = 4.0 + floor(comp * 4.0);
    float sweep1 = r1 * bands + sin(a1 * 2.0 + uSeedB.z + t * 0.22) * (0.28 + depth * 0.18);
    float idx1 = floor(sweep1);
    float f1 = fract(sweep1);
    float edge1 = smoothstep(0.0, max(aa * bands * 1.4, 0.015), f1);

    vec3 pal0 = isD > 0.5 ? surfLow : surf;
    vec3 pal1 = isD > 0.5 ? surfCont : priCont;
    vec3 pal2 = isD > 0.5 ? priCont : secCont;
    vec3 pal3 = isD > 0.5 ? priCol : mix(priCol, priCont, 0.38);
    vec3 pal4 = isD > 0.5 ? terCont : mix(terCol, priCont, 0.45);

    float mIdx = mod(idx1, 5.0);
    vec3 cBand = mIdx < 0.5 ? pal0 : mIdx < 1.5 ? pal1 : mIdx < 2.5 ? pal2 : mIdx < 3.5 ? pal3 : pal4;
    float pIdx = mod(idx1 - 1.0 + 5.0, 5.0);
    vec3 cPrev = pIdx < 0.5 ? pal0 : pIdx < 1.5 ? pal1 : pIdx < 2.5 ? pal2 : pIdx < 3.5 ? pal3 : pal4;
    col = mix(cPrev, cBand, edge1);

    float dArc2 = sdCircle(q - pivot2, 0.68 + comp * 0.12);
    float mArc2 = 1.0 - smoothstep(-aa, aa, dArc2);
    vec3 arcGrad = mix(
      isD > 0.5 ? terCol : mix(terCont, priCont, 0.45),
      isD > 0.5 ? priCont : priCol,
      clamp(length(q - pivot2) * 1.35, 0.0, 1.0)
    );
    col = mix(col, arcGrad, mArc2 * (0.52 + 0.34 * depth));

    vec2 ap = rot2(-0.55) * (q - vec2(0.18, 0.24));
    float dPill = sdRoundBox(ap, vec2(0.22, 0.08), 0.08);
    col = mix(col, isD > 0.5 ? vec3(0.94, 0.96, 0.98) : surf, (1.0 - smoothstep(-aa, aa, dPill)) * 0.90);

    return clamp(col, 0.0, 1.0);
  }

  {
    vec3 col = isD > 0.5 ? surf : mix(surf, surfLow, 0.35);
    vec2 q = rot2(uSeedA.x * 0.15) * (p - off * 0.25);

    vec2 sunC = vec2(0.16 + uSeedB.x * 0.16, 0.30 + uSeedB.y * 0.12);
    float dSun = sdCircle(q - sunC, 0.34 + comp * 0.06);
    float dEclipse = sdCircle(q - (sunC + vec2(-0.08, -0.06)), 0.31 + comp * 0.05);
    float mSun = 1.0 - smoothstep(-aa, aa, dSun);
    float mEc = 1.0 - smoothstep(-aa, aa, dEclipse);
    col = mix(col, isD > 0.5 ? terCol : mix(terCol, priCol, 0.25), mSun * 0.92);
    col = mix(col, isD > 0.5 ? surfLow : surf, mEc * 0.95);

    vec2 s1P = rot2(-0.12) * (q - vec2(-0.18, -0.14));
    float dSlab1 = sdRoundBox(s1P, vec2(0.24, 0.62), 0.055);
    float mSlab1 = 1.0 - smoothstep(-aa, aa, dSlab1);
    float sh1 = 1.0 - smoothstep(-0.02, 0.14, dSlab1 - 0.02);
    col = mix(col, col * (isD > 0.5 ? 0.52 : 0.82), sh1 * (1.0 - mSlab1) * 0.52 * depth);
    vec3 slab1Col = mix(
      isD > 0.5 ? priCont : priCol,
      isD > 0.5 ? surfCont : mix(priCol, inkCol, 0.35),
      smoothstep(-0.5, 0.5, s1P.y)
    );
    col = mix(col, slab1Col, mSlab1);

    vec2 s2P = rot2(0.22 + uSeedA.y * 0.18) * (q - vec2(0.16, -0.26));
    float dSlab2 = sdRoundBox(s2P, vec2(0.46, 0.16), 0.045);
    float mSlab2 = 1.0 - smoothstep(-aa, aa, dSlab2);
    float sh2 = 1.0 - smoothstep(-0.02, 0.12, dSlab2 - 0.018);
    col = mix(col, col * (isD > 0.5 ? 0.48 : 0.80), sh2 * (1.0 - mSlab2) * 0.50 * depth);
    vec3 slab2Col = isD > 0.5 ? mix(terCont, priCol, 0.45) : mix(priCont, terCont, 0.45);
    col = mix(col, slab2Col, mSlab2 * 0.96);

    float rim2 = (1.0 - smoothstep(0.0, 0.014, abs(dSlab2 + 0.006))) * smoothstep(-0.1, 0.15, s2P.y);
    col = mix(col, vec3(1.0), rim2 * (isD > 0.5 ? 0.28 : 0.50));

    return clamp(col, 0.0, 1.0);
  }
}

// ============================================================================
// ENGINE 1: PAPER & GEO (4 Layered Architectural Cut-Paper & Isoline Styles)
// ============================================================================
vec3 renderEnginePaper(
  vec2 p, float t,
  vec3 surf, vec3 surfLow, vec3 surfCont,
  vec3 priCol, vec3 priCont, vec3 secCont,
  vec3 terCol, vec3 outVar, float isD
) {
  float v = uExtra.z;
  float comp = uControls.x;
  float depth = uControls.y;
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);

  if (v < 0.5) {
    vec2 q = rot2(uSeedA.x * 0.22) * p;
    vec3 col = isD > 0.5 ? mix(surf, vec3(0.02, 0.04, 0.03), 0.45) : mix(surf, vec3(0.99, 0.995, 0.99), 0.35);
    float waveAmp = 0.08 + comp * 0.12;
    float waveFreq = 2.2 + comp * 1.9;
    float shadowSpread = 0.045 + depth * 0.085;

    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float frac = fi / 6.0;
      float baseX = -0.82 + frac * 1.62;
      float phase = uSeedB.z + fi * 0.88 + sin(t * 0.18 + fi) * 0.08;
      float edgeX = baseX
        + sin(q.y * waveFreq + phase) * waveAmp
        + cos(q.y * waveFreq * 1.85 - phase * 0.7) * waveAmp * 0.38;

      float dist = q.x - edgeX;
      float shadowMask = smoothstep(-shadowSpread, 0.0, dist) * (1.0 - smoothstep(-aa, aa, dist));
      float shadowAlpha = shadowMask * (0.28 + 0.34 * depth);
      col *= (1.0 - shadowAlpha * (isD > 0.5 ? 0.78 : 0.42));

      vec3 lightPaper = mix(surf, priCont, 0.25 + frac * 0.55);
      vec3 midPaper = mix(priCont, priCol, clamp((frac - 0.25) / 0.75, 0.0, 1.0));
      vec3 layerCol = isD > 0.5
        ? mix(surfLow, mix(priCont, priCol, 0.62), frac * 0.88 + 0.08)
        : mix(lightPaper, midPaper, smoothstep(0.15, 0.95, frac));
      layerCol *= 0.96 + 0.06 * smoothstep(0.0, 0.26, dist);

      float mLayer = smoothstep(-aa, aa, dist);
      float rim = exp(-pow(dist / max(aa * 2.2, 0.004), 2.0)) * mLayer;
      layerCol = mix(layerCol, vec3(1.0), rim * (isD > 0.5 ? 0.16 : 0.38));

      col = mix(col, layerCol, mLayer);
    }
    return clamp(col, 0.0, 1.0);
  }

  if (v < 1.5) {
    vec2 q = rot2(-0.32 + uSeedA.x * 0.25) * p;
    vec3 col = isD > 0.5 ? mix(surf, vec3(0.02, 0.03, 0.06), 0.5) : mix(surf, priCont, 0.38);

    float spineDist = abs(q.x - 0.08 * sin(q.y * 1.9 + uSeedB.z));
    vec3 spineCol = isD > 0.5 ? vec3(0.015, 0.022, 0.038) : mix(priCol * 0.24, vec3(0.04, 0.06, 0.11), 0.65);
    col = mix(col, spineCol, exp(-spineDist * (2.4 + depth * 1.6)) * (0.68 + 0.24 * depth));

    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float side = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
      float bandOff = side * (0.14 + fi * 0.11);
      float wave = sin(q.y * (1.7 + fi * 0.35 + comp * 0.9) + uSeedB.w + fi * 1.3 + t * 0.15) * (0.18 + comp * 0.12);
      float d = side * (q.x - (bandOff + wave));
      float ribbonMask = smoothstep(-aa, aa, d);
      float ribbonFade = exp(-max(d, 0.0) * (1.8 + depth * 1.4));

      vec3 ribCol = mix(
        isD > 0.5 ? priCol : priCont,
        isD > 0.5 ? terCol : priCol,
        fi / 4.0
      );
      float alpha = ribbonMask * (0.26 + 0.38 * ribbonFade) * (0.7 + 0.3 * depth);
      col = mix(col, ribCol, clamp(alpha, 0.0, 0.82));

      float edgeGlow = exp(-abs(d) * 75.0);
      col += mix(priCont, vec3(1.0), 0.5) * edgeGlow * (isD > 0.5 ? 0.16 : 0.22);
    }
    return clamp(col, 0.0, 1.0);
  }

  if (v < 2.5) {
    vec2 q = rot2(uSeedA.x * 0.16) * p;
    vec3 col = isD > 0.5 ? surf : mix(surf, surfLow, 0.32);

    float dPlane1 = dot(q - vec2(-0.12, -0.05), normalize(vec2(0.68, 0.73)));
    float mP1 = 1.0 - smoothstep(-aa, aa, dPlane1);
    float shP1 = (1.0 - smoothstep(0.0, 0.11 + depth * 0.07, dPlane1)) * smoothstep(-aa, aa, dPlane1);
    col *= 1.0 - shP1 * (isD > 0.5 ? 0.55 : 0.24);
    vec3 p1Col = isD > 0.5 ? surfCont : mix(priCont, secCont, 0.35);
    col = mix(col, p1Col, mP1);

    vec2 s2 = rot2(-0.48 + uSeedA.y * 0.18) * (q - vec2(0.32, 0.18));
    float dPlane2 = s2.x + 0.18;
    float mP2 = smoothstep(-aa, aa, dPlane2);
    float shP2 = (1.0 - smoothstep(-0.10 - depth * 0.06, 0.0, dPlane2)) * (1.0 - mP2);
    col *= 1.0 - shP2 * (isD > 0.5 ? 0.58 : 0.26);
    vec3 p2Col = isD > 0.5 ? mix(priCont, priCol, 0.42) : mix(priCol, terCol, 0.30);
    float stripePhase = fract(s2.y * (10.0 + comp * 10.0));
    float stripes = smoothstep(0.42, 0.46, stripePhase) * (1.0 - smoothstep(0.54, 0.58, stripePhase));
    vec3 p2Final = mix(p2Col, isD > 0.5 ? surfLow : surf, stripes * 0.22);
    col = mix(col, p2Final, mP2);

    float dPlane3 = dot(q - vec2(0.24, -0.34), normalize(vec2(-0.55, 0.83)));
    float mP3 = 1.0 - smoothstep(-aa, aa, dPlane3);
    col = mix(col, isD > 0.5 ? mix(terCol, surfLow, 0.55) : mix(priCol * 0.52, terCol * 0.62, 0.4), mP3 * 0.94);

    vec2 discC = vec2(-0.04 + uSeedB.x * 0.20, 0.10 + uSeedB.y * 0.16);
    float discR = 0.24 + comp * 0.06;
    float dDiscSh = sdCircle(q - (discC + vec2(0.045, -0.055)), discR);
    float mDiscSh = 1.0 - smoothstep(-0.02, 0.11 + depth * 0.07, dDiscSh);
    col *= 1.0 - mDiscSh * (isD > 0.5 ? 0.62 : 0.28);

    float dDisc = sdCircle(q - discC, discR);
    float mDisc = 1.0 - smoothstep(-aa, aa, dDisc);
    vec3 discGrad = mix(
      isD > 0.5 ? terCol : mix(terCol, vec3(0.98, 0.92, 0.86), 0.28),
      isD > 0.5 ? priCol : mix(priCol, terCol, 0.55),
      smoothstep(-discR, discR, q.y - discC.y)
    );
    col = mix(col, discGrad, mDisc);

    return clamp(col, 0.0, 1.0);
  }

  if (v < 3.5) {
    vec2 q = rot2(uSeedA.x * 0.28) * p;
    float freq = 1.35 + comp * 1.45;
    float hVal = fbm2(q * freq + vec2(uSeedB.x * 4.0, uSeedB.y * 4.0) + vec2(t * 0.02, 0.0));
    hVal += 0.22 * sin(q.x * 2.1 + q.y * 1.7 + uSeedB.z);

    float bands = 8.0 + floor(comp * 8.0);
    float scaled = hVal * bands;
    float bandIdx = floor(scaled);
    float bandF = fract(scaled);
    float terrace = clamp(bandIdx / bands, 0.0, 1.0);

    vec3 lowCol = isD > 0.5 ? surf : mix(surf, priCont, 0.18);
    vec3 highCol = isD > 0.5 ? mix(priCont, priCol, 0.55) : mix(priCont, priCol, 0.58);
    vec3 col = mix(lowCol, highCol, terrace);

    float fw = max(fwidth(scaled), 0.015);
    float distEdge = min(bandF, 1.0 - bandF);
    float isMajor = step(0.5, 1.0 - step(0.5, mod(bandIdx, 4.0)));
    float lineW = mix(0.032, 0.072, isMajor) * (0.8 + 0.4 * depth);
    float lineMask = 1.0 - smoothstep(lineW - fw, lineW + fw, distEdge);

    vec3 minorStroke = isD > 0.5 ? mix(outVar, priCol, 0.45) : mix(outVar, priCol, 0.40);
    vec3 majorStroke = isD > 0.5 ? mix(priCol, vec3(0.95), 0.35) : mix(priCol, vec3(0.08, 0.14, 0.10), 0.38);
    col = mix(col, mix(minorStroke, majorStroke, isMajor), lineMask * (0.42 + 0.46 * isMajor));

    return clamp(col, 0.0, 1.0);
  }

  if (v < 4.5) {
    // Origami Fold: Faceted geometric paper planes with crisp crease shadows & studio key light
    vec2 q = rot2(0.28 + uSeedA.x * 0.25) * p;
    float cellScale = 1.8 + comp * 1.9;
    vec2 g = q * cellScale + vec2(uSeedB.x * 2.5, uSeedB.y * 2.5);
    vec2 ig = floor(g);
    vec2 fg = fract(g);
    float diag = step(fg.x + 0.14 * sin(ig.y * 1.7 + uSeedB.z), fg.y);
    vec2 facetId = ig * 2.0 + vec2(diag, 1.0 - diag);
    float h1 = hash21(facetId + uSeedB.w);
    float h2 = hash21(facetId * 1.37 + vec2(4.2, 9.1));

    vec3 facetN = normalize(vec3(
      (h1 - 0.5) * (1.25 + depth * 0.85),
      (h2 - 0.5) * (1.25 + depth * 0.85),
      0.88
    ));
    vec3 lightDir = normalize(vec3(-0.48 + 0.18 * sin(t * 0.18), 0.62, 0.62));
    float diff = clamp(dot(facetN, lightDir) * 0.5 + 0.5, 0.0, 1.0);

    vec3 paperLo = isD > 0.5 ? surfLow : mix(surf, priCont, 0.22);
    vec3 paperMid = isD > 0.5 ? mix(priCont, surfCont, 0.38) : mix(priCont, secCont, 0.45);
    vec3 paperHi = isD > 0.5 ? mix(priCol, terCol, h2 * 0.45) : mix(priCol, terCol, h2 * 0.38);
    vec3 col = mix(paperLo, paperMid, smoothstep(0.12, 0.72, diff));
    col = mix(col, paperHi, smoothstep(0.60, 0.96, diff) * (isD > 0.5 ? 0.72 : 0.58));

    float dEdge = min(min(fg.x, 1.0 - fg.x), min(fg.y, 1.0 - fg.y));
    float dDiag = abs(fg.x + 0.14 * sin(ig.y * 1.7 + uSeedB.z) - fg.y) * 0.707;
    float crease = min(dEdge, dDiag);
    float creaseShadow = 1.0 - smoothstep(0.0, 0.045 + depth * 0.04, crease);
    float creaseHighlight = exp(-pow(crease / 0.016, 2.0)) * smoothstep(0.45, 0.9, diff);
    col *= 1.0 - creaseShadow * (isD > 0.5 ? 0.46 : 0.18);
    col = mix(col, vec3(1.0), creaseHighlight * (isD > 0.5 ? 0.22 : 0.46));
    return clamp(col, 0.0, 1.0);
  }

  {
    // Arch Pavilion: Nested architectural Material 3 arch cutouts & sunlit depth portals
    vec2 q = rot2(uSeedA.x * 0.10) * (p - vec2(uSeedB.x * 0.14, uSeedB.y * 0.10));
    vec3 col = isD > 0.5 ? mix(surf, vec3(0.02, 0.025, 0.03), 0.35) : mix(surf, surfLow, 0.35);

    // Warm sunlit core glow deep behind the innermost portal
    float sunGlow = exp(-dot(q - vec2(0.0, 0.14), q - vec2(0.0, 0.14)) * 2.2);
    col = mix(col, isD > 0.5 ? mix(terCol, priCol, 0.4) : mix(terCol, vec3(1.0, 0.96, 0.90), 0.42), sunGlow * (isD > 0.5 ? 0.78 : 0.65));

    float layers = 6.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float frac = fi / (layers - 1.0);
      float archW = 0.20 + frac * (0.58 + comp * 0.14);
      float archH = 0.32 + frac * 0.64;
      vec2 center = vec2(sin(uSeedB.z + fi * 0.52) * 0.055 * frac, -0.18 + frac * 0.14);
      vec2 ap = q - center;

      // Arch SDF: union of upper semicircle and lower box
      float dCircle = length(ap - vec2(0.0, archH * 0.28)) - archW;
      vec2 boxD = abs(ap - vec2(0.0, -archH * 0.24)) - vec2(archW, archH * 0.52);
      float dBox = length(max(boxD, 0.0)) + min(max(boxD.x, boxD.y), 0.0);
      float dPortal = min(dCircle, dBox);

      // Wall is outside the cutout portal (dPortal > 0)
      float mWall = smoothstep(-aa, aa, dPortal);
      float castSh = (1.0 - smoothstep(-0.08 - depth * 0.06, 0.0, dPortal)) * (1.0 - mWall);
      col *= 1.0 - castSh * (isD > 0.5 ? 0.58 : 0.24);

      vec3 wallTone = isD > 0.5
        ? mix(mix(priCol, terCol, 0.35), surfLow, frac * 0.82)
        : mix(mix(terCol, priCol, 0.45), mix(surf, priCont, 0.42), frac * 0.85);
      wallTone *= 0.94 + 0.08 * smoothstep(-0.6, 0.6, q.y);

      float rim = exp(-pow(max(dPortal, 0.0) / max(aa * 2.5, 0.005), 2.0)) * mWall;
      wallTone = mix(wallTone, vec3(1.0), rim * (isD > 0.5 ? 0.18 : 0.42));
      col = mix(col, wallTone, mWall);
    }
    return clamp(col, 0.0, 1.0);
  }
}

// ============================================================================
// ENGINE 2: BLOWN GLASS 3D (4 Raymarched & Optical Refraction Styles)
// ============================================================================
float mapGlassScene(vec3 p, float t, float variant) {
  float comp = uControls.x;
  float twist = (0.48 + comp * 1.15) * (1.0 + uSeedC.z * 0.4);
  vec3 q = p;
  q.xy = rot2(uSeedA.x * 0.5 + uExtra.x) * q.xy;
  q.yz = rot2(uSeedA.y * 0.38) * q.yz;

  if (variant > 0.5 && variant < 1.5) {
    vec3 c1 = q - vec3(uSeedB.x * 0.28, uSeedB.y * 0.22, 0.0);
    c1.xz = rot2(0.62 + t * 0.12) * c1.xz;
    c1.xy = rot2(0.44 + uSeedA.z * 0.28) * c1.xy;
    vec3 a1 = abs(c1);
    float crystalRib = sin(c1.x * 5.2 + c1.y * 3.8 + uSeedB.z) * 0.045;
    float dOct = (a1.x + a1.y + a1.z - (1.02 + comp * 0.20)) * 0.57735027 + crystalRib;
    vec3 c2 = q + vec3(0.42, -0.28, 0.18);
    c2.yz = rot2(-0.68 - t * 0.10) * c2.yz;
    c2.xy = rot2(0.32) * c2.xy;
    vec3 a2 = abs(c2) - vec3(0.28, 0.96, 0.28);
    float dBar = length(max(a2, 0.0)) + min(max(a2.x, max(a2.y, a2.z)), 0.0) - 0.075;
    vec3 c3 = q - vec3(0.44, 0.36, -0.14);
    c3.xz = rot2(-0.85 + uSeedA.w * 0.3) * c3.xz;
    vec3 a3 = abs(c3) - vec3(0.22, 0.62, 0.22);
    float dShard = length(max(a3, 0.0)) + min(max(a3.x, max(a3.y, a3.z)), 0.0) - 0.06;
    return smin(smin(dOct, dBar, 0.18), dShard, 0.20);
  }

  if (variant > 1.5 && variant < 2.5) {
    vec3 t1 = q;
    t1.xy = rot2(0.42 + t * 0.14) * t1.xy;
    t1.xz = rot2(0.65 + uSeedB.z * 0.2) * t1.xz;
    vec2 tor = vec2(length(t1.xz) - (0.74 + comp * 0.14), t1.y);
    float dTorus = length(tor) - (0.28 + uControls.y * 0.06);
    float dOrb = length(q - vec3(0.42 * sin(t * 0.25 + uSeedB.z), 0.26, 0.15)) - 0.36;
    return smin(dTorus, dOrb, 0.34);
  }

  if (variant > 4.5) {
    // Dew Spheres: 4 smooth-blended sculpted borosilicate liquid orbs
    vec3 s0 = vec3(uSeedB.x * 0.36, 0.24 + sin(t * 0.22 + uSeedB.z) * 0.08, 0.06);
    vec3 s1 = vec3(-0.46 + uSeedB.y * 0.22, -0.34 + cos(t * 0.20) * 0.07, -0.08);
    vec3 s2 = vec3(0.50 - uSeedB.y * 0.20, -0.18, 0.18);
    vec3 s3 = vec3(-0.18, 0.56, -0.14);
    float d0 = length(q - s0) - (0.56 + comp * 0.10);
    float d1 = length(q - s1) - (0.44 + comp * 0.08);
    float d2 = length(q - s2) - (0.36 + uControls.y * 0.06);
    float d3 = length(q - s3) - 0.30;
    float k = 0.26 + comp * 0.18;
    return smin(smin(smin(d0, d1, k), d2, k * 0.9), d3, k * 0.85);
  }

  float ang = q.y * twist + uSeedB.z + t * 0.18;
  vec3 r1 = q;
  r1.xz = rot2(ang) * r1.xz;
  r1.x -= sin(r1.y * uSeedA.z + uSeedB.w) * (0.26 + comp * 0.18);
  vec3 b1 = abs(r1) - vec3(0.30 + uSeedC.x * 0.16, 1.45, 0.11 + comp * 0.06);
  float dRibbon1 = length(max(b1, 0.0)) + min(max(b1.x, max(b1.y, b1.z)), 0.0) - 0.08;

  vec3 r2 = q - vec3(uSeedB.x * 0.65, uSeedB.y * 0.45, 0.18);
  r2.xy = rot2(0.85 + uSeedA.y * 0.4) * r2.xy;
  r2.yz = rot2(-r2.x * twist * 0.8 + uSeedB.w) * r2.yz;
  vec3 b2 = abs(r2) - vec3(0.24, 1.35, 0.10 + comp * 0.05);
  float dRibbon2 = length(max(b2, 0.0)) + min(max(b2.x, max(b2.y, b2.z)), 0.0) - 0.07;

  return smin(dRibbon1, dRibbon2, 0.28 + comp * 0.16);
}

vec3 calcGlassNormal(vec3 p, float t, float variant) {
  vec2 e = vec2(0.004, -0.004);
  return normalize(
    e.xyy * mapGlassScene(p + e.xyy, t, variant) +
    e.yyx * mapGlassScene(p + e.yyx, t, variant) +
    e.yxy * mapGlassScene(p + e.yxy, t, variant) +
    e.xxx * mapGlassScene(p + e.xxx, t, variant)
  );
}

vec3 glassEnv(vec3 dir, vec3 surf, vec3 priCol, vec3 priCont, vec3 terCol, vec3 terCont, float isD) {
  float gy = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  float gx = clamp(dir.x * 0.5 + 0.5, 0.0, 1.0);
  vec3 lightBottom = mix(priCont, surf, 0.42);
  vec3 lightTop = mix(terCont, vec3(0.95, 0.97, 0.99), 0.54);
  vec3 base = isD > 0.5
    ? mix(vec3(0.02, 0.03, 0.035), mix(surf, priCont * 0.55, 0.45), gy)
    : mix(lightBottom, lightTop, gy);
  float studioWave = 0.5 + 0.5 * sin(dir.x * 4.2 + dir.y * 2.8);
  vec3 band = mix(priCol, terCol, gx);
  vec3 deepInk = isD > 0.5 ? vec3(0.01, 0.02, 0.03) : mix(priCol * 0.42, surf * 0.65, 0.35);
  vec3 outCol = mix(base, band, isD > 0.5 ? 0.40 : (0.34 + 0.14 * studioWave));
  float trough = smoothstep(0.15, 0.85, abs(dir.y - 0.15 * dir.x));
  outCol = mix(outCol, deepInk, (1.0 - trough) * (isD > 0.5 ? 0.35 : 0.24));
  float softbox1 = pow(max(0.0, dot(dir, normalize(vec3(-0.52, 0.68, 0.52)))), 18.0);
  float softbox2 = pow(max(0.0, dot(dir, normalize(vec3(0.64, -0.35, 0.68)))), 11.0);
  outCol += mix(vec3(1.0), priCont, 0.35) * softbox1 * (isD > 0.5 ? 1.05 : 0.40);
  outCol += mix(terCont, vec3(1.0), 0.45) * softbox2 * (isD > 0.5 ? 0.56 : 0.26);
  return clamp(outCol, 0.0, 1.0);
}

vec3 renderEngineGlass(
  vec2 pNorm, float t, vec2 par,
  vec3 surf, vec3 priCol, vec3 priCont, vec3 terCol, vec3 terCont, vec3 outVar, float isD
) {
  float v = uExtra.z;
  float comp = uControls.x;
  float depth = uControls.y;

  if (v > 2.5 && v < 3.5) {
    float zoom = mix(1.38, 0.72, uControls.z);
    vec2 q = rot2(uExtra.x + uSeedA.x * 0.14) * (pNorm * zoom - par * 0.08);
    float flutes = 12.0 + floor(comp * 18.0);
    float fluteX = q.x * flutes + uSeedB.z;
    float ribPhase = fract(fluteX) * 2.0 - 1.0;
    float ribNormalX = sin(ribPhase * 1.5707);
    float ribNormalZ = sqrt(max(0.05, 1.0 - ribNormalX * ribNormalX));
    float disp = (0.045 + depth * 0.095) * ribNormalX;

    vec2 bgR = q + vec2(disp * 1.18, 0.02 * sin(q.y * 2.4));
    vec2 bgG = q + vec2(disp * 1.00, 0.0);
    vec2 bgB = q + vec2(disp * 0.82, -0.02 * sin(q.y * 2.4));

    vec3 envR = glassEnv(normalize(vec3(bgR.x * 0.9, bgR.y * 0.9 + 0.15 * sin(bgR.x * 2.1 + uSeedB.z), 0.7)), surf, priCol, priCont, terCol, terCont, isD);
    vec3 envG = glassEnv(normalize(vec3(bgG.x * 0.9, bgG.y * 0.9 + 0.15 * sin(bgG.x * 2.1 + uSeedB.z), 0.7)), surf, priCol, priCont, terCol, terCont, isD);
    vec3 envB = glassEnv(normalize(vec3(bgB.x * 0.9, bgB.y * 0.9 + 0.15 * sin(bgB.x * 2.1 + uSeedB.z), 0.7)), surf, priCol, priCont, terCol, terCont, isD);

    vec2 orbC = vec2(uSeedB.x * 0.4, uSeedB.y * 0.3 + sin(t * 0.25) * 0.05);
    float orbR = exp(-dot(bgR - orbC, bgR - orbC) * 2.4);
    float orbG = exp(-dot(bgG - orbC, bgG - orbC) * 2.4);
    float orbB = exp(-dot(bgB - orbC, bgB - orbC) * 2.4);

    vec3 col = vec3(envR.r, envG.g, envB.b);
    col = mix(col, mix(priCol, terCol, 0.42), clamp(vec3(orbR, orbG, orbB) * (isD > 0.5 ? 0.78 : 0.48), 0.0, 0.88));

    float spec = pow(max(0.0, dot(normalize(vec3(ribNormalX, 0.12, ribNormalZ)), normalize(vec3(-0.55, 0.35, 0.75)))), 18.0);
    float groove = smoothstep(0.72, 1.0, abs(ribPhase));
    col *= 1.0 - groove * (isD > 0.5 ? 0.26 : 0.10);
    col += mix(vec3(1.0), priCont, 0.3) * spec * (0.28 + 0.36 * depth);
    return clamp(col, 0.0, 1.0);
  }

  if (v > 3.5 && v < 4.5) {
    // Dichroic Lens: Concentric beveled optical Fresnel rings with vivid spectral dispersion
    float zoom = mix(1.36, 0.72, uControls.z);
    vec2 q = rot2(uExtra.x + uSeedA.x * 0.22) * (pNorm * zoom - par * 0.08);
    vec2 c1 = vec2(uSeedB.x * 0.24, uSeedB.y * 0.20);
    vec2 c2 = vec2(-c1.x * 0.85 + 0.26, -c1.y * 0.85 - 0.22);

    vec2 d1 = q - c1;
    vec2 d2 = q - c2;
    float r1 = length(d1);
    float r2 = length(d2);
    float rings = 5.5 + floor(comp * 6.0);
    float ph1 = fract(r1 * rings + uSeedB.z * 0.3) * 2.0 - 1.0;
    float ph2 = fract(r2 * (rings * 0.65) + uSeedB.w * 0.3) * 2.0 - 1.0;

    vec2 dir1 = d1 / max(r1, 0.001);
    vec2 dir2 = d2 / max(r2, 0.001);
    vec2 lensSlope = dir1 * sin(ph1 * 1.5707) * 0.72 + dir2 * sin(ph2 * 1.5707) * 0.42;
    vec3 N = normalize(vec3(lensSlope * (0.65 + depth * 0.7), 1.0));
    float disp = 0.07 + depth * 0.12;

    vec3 envR = glassEnv(normalize(vec3(q + lensSlope * disp * 1.25, 0.78)), surf, priCol, priCont, terCol, terCont, isD);
    vec3 envG = glassEnv(normalize(vec3(q + lensSlope * disp * 1.00, 0.78)), surf, priCol, priCont, terCol, terCont, isD);
    vec3 envB = glassEnv(normalize(vec3(q + lensSlope * disp * 0.75, 0.78)), surf, priCol, priCont, terCol, terCont, isD);
    vec3 col = vec3(envR.r, envG.g, envB.b);

    vec3 dichroic = 0.5 + 0.5 * cos(6.28318 * (r1 * 1.15 - r2 * 0.7 + length(lensSlope) * 0.45 + vec3(0.0, 0.33, 0.67)));
    float rimRing = exp(-pow(abs(ph1) - 0.88, 2.0) * 85.0) * smoothstep(1.35, 0.08, r1);
    float spec1 = pow(max(0.0, dot(N, normalize(vec3(-0.52, 0.64, 0.56)))), 34.0);
    float spec2 = pow(max(0.0, dot(N, normalize(vec3(0.62, -0.44, 0.64)))), 18.0);
    col = mix(col, mix(priCol, terCol, 0.5) * 0.5 + dichroic * 0.6, (0.20 + 0.28 * depth) * (0.35 + 0.65 * rimRing));
    col += mix(vec3(1.0), priCont, 0.25) * (spec1 * (isD > 0.5 ? 0.78 : 0.45) + spec2 * 0.28);
    col += vec3(0.95, 0.98, 1.0) * rimRing * (isD > 0.5 ? 0.26 : 0.32);
    return clamp(col, 0.0, 1.0);
  }

  float zoom = mix(1.42, 0.76, uControls.z);
  vec2 uv = pNorm * zoom;
  vec3 ro = vec3(par * 0.22, 2.75);
  vec3 rd = normalize(vec3(uv, -1.65));

  vec3 bg = glassEnv(rd, surf, priCol, priCont, terCol, terCont, isD);
  bg = mix(bg, outVar, 0.06);

  int maxSteps = uQuality > 0.5 ? 52 : 28;
  float distT = 0.0;
  bool hit = false;
  for (int i = 0; i < 52; i++) {
    if (i >= maxSteps) break;
    vec3 pos = ro + rd * distT;
    float d = mapGlassScene(pos, t, v);
    if (d < 0.0025) {
      hit = true;
      break;
    }
    if (distT > 5.2) break;
    distT += d * 0.86;
  }

  if (!hit) {
    return bg;
  }

  vec3 pos = ro + rd * distT;
  vec3 N = calcGlassNormal(pos, t, v);
  vec3 V = -rd;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.8);

  float dispSpread = 0.032 + depth * 0.078;
  vec3 rR = refract(rd, N, 1.0 / (1.48 - dispSpread));
  vec3 rG = refract(rd, N, 1.0 / 1.48);
  vec3 rB = refract(rd, N, 1.0 / (1.48 + dispSpread));
  vec3 reflDir = reflect(rd, N);

  vec3 refrCol = vec3(
    glassEnv(rR, surf, priCol, priCont, terCol, terCont, isD).r,
    glassEnv(rG, surf, priCol, priCont, terCol, terCont, isD).g,
    glassEnv(rB, surf, priCol, priCont, terCol, terCont, isD).b
  );
  vec3 reflCol = glassEnv(reflDir, surf, priCol, priCont, terCol, terCont, isD);

  vec3 L1 = normalize(vec3(-0.55, 0.72, 0.56));
  vec3 L2 = normalize(vec3(0.68, -0.38, 0.62));
  float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 62.0);
  float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 24.0);

  vec3 glassTint = isD > 0.5 ? mix(priCol, terCol, 0.35) : mix(priCol, terCol, 0.38);
  vec3 bodyAbsorb = isD > 0.5
    ? mix(vec3(1.0), glassTint, 0.28)
    : mix(vec3(0.84, 0.90, 0.89), mix(priCont, glassTint, 0.55), 0.52);
  vec3 tintedRefr = refrCol * bodyAbsorb * (0.86 + 0.14 * ndv);
  vec3 col = mix(tintedRefr, reflCol, clamp(0.14 + fresnel * (0.62 + 0.22 * depth), 0.0, 0.88));

  vec3 prismRim = vec3(1.0, 0.38, 0.72) * max(0.0, N.x) + vec3(0.24, 0.84, 1.0) * max(0.0, -N.x);
  if (isD > 0.5) {
    col += prismRim * fresnel * (0.28 + 0.34 * depth);
  } else {
    float edgeDark = smoothstep(0.15, 0.72, fresnel) * (1.0 - smoothstep(0.72, 0.98, fresnel));
    col = mix(col, mix(priCol * 0.45, terCol * 0.55, 0.45), edgeDark * 0.34);
    col = mix(col, mix(col, prismRim, 0.62), fresnel * (0.34 + 0.32 * depth));
  }
  col += vec3(1.0) * (spec1 * (isD > 0.5 ? 0.88 : 0.48) + spec2 * (isD > 0.5 ? 0.32 : 0.20));

  return clamp(col, 0.0, 1.0);
}

// ============================================================================
// ENGINE 3: LIQUID CAUSTIC (4 Domain-Warped Silk, Opal, Aurora & Chrome Styles)
// ============================================================================
vec3 renderEngineCaustic(
  vec2 pNorm, float t, vec2 par,
  vec3 surf, vec3 priCol, vec3 priCont, vec3 terCol, vec3 terCont, float isD
) {
  float v = uExtra.z;
  float zoom = mix(1.45, 0.72, uControls.z);
  vec2 p = rot2(uSeedA.x * 0.55 + uExtra.x) * (pNorm * zoom - par * 0.10);
  float comp = uControls.x;
  float depth = uControls.y;

  if (v > 1.5 && v < 2.5) {
    vec3 sky = isD > 0.5 ? mix(vec3(0.015, 0.025, 0.038), surf * 0.55, 0.5) : mix(surf, priCont, 0.25);
    vec3 col = sky;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float xFlow = p.x * (1.8 + fi * 0.65) + sin(p.y * 1.4 + uSeedB.z + fi * 1.7 + t * 0.24) * (0.45 + comp * 0.35);
      float curtain = exp(-pow(sin(xFlow + cos(p.y * 2.1 - fi)) * (2.6 + comp * 2.2), 2.0));
      float vertFade = smoothstep(-1.1, 0.15, p.y + 0.22 * sin(p.x * 2.2 + fi)) * smoothstep(1.25, -0.2, p.y);
      float striation = 0.72 + 0.28 * sin(p.x * (24.0 + fi * 8.0) + p.y * 3.0 + t * 0.5);
      vec3 bandCol = mix(priCol, mix(terCol, vec3(0.45, 0.85, 1.0), 0.4), fi / 3.0);
      if (isD > 0.5) {
        col += bandCol * curtain * vertFade * striation * (0.34 + 0.36 * depth);
      } else {
        col = mix(col, mix(bandCol, priCont, 0.35), clamp(curtain * vertFade * (0.38 + 0.32 * depth), 0.0, 0.72));
      }
    }
    return clamp(col, 0.0, 1.0);
  }

  vec2 q = p * (1.1 + comp * 1.15) + vec2(uSeedB.x, uSeedB.y);
  float phase = uSeedB.z + t * 0.26;
  vec2 w1 = vec2(
    sin(q.y * uSeedA.z + phase) + 0.55 * cos(q.x * uSeedA.w - phase * 0.7),
    cos(q.x * uSeedA.w - phase * 0.8) + 0.55 * sin(q.y * uSeedA.z + phase * 0.6)
  );
  vec2 w2 = vec2(
    sin((q.y + w1.y * 0.65) * 2.2 - uSeedB.w + t * 0.2),
    cos((q.x + w1.x * 0.65) * 2.1 + uSeedB.w - t * 0.18)
  );
  vec2 warped = q + (w1 * 0.46 + w2 * 0.32) * (0.55 + depth * 0.65);

  float field = sin(warped.x * 2.6 + warped.y * 1.8) * 0.5 + 0.5;
  float ridge = pow(1.0 - abs(sin(warped.x * 3.1 - warped.y * 2.4 + uSeedB.z)), 3.2 + depth * 2.6);

  if (v > 3.5 && v < 4.5) {
    // Bio Caustics: Dual-layer Worley/Voronoi cellular underwater caustic mesh
    vec2 cellP = p * (2.6 + comp * 2.2) + vec2(uSeedB.x * 3.0, uSeedB.y * 3.0);
    float minD1 = 8.0;
    float minD2 = 8.0;
    vec2 nCell = floor(cellP);
    vec2 fCell = fract(cellP);
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 nb = vec2(float(x), float(y));
        vec2 seedPt = nCell + nb;
        vec2 rnd = vec2(hash21(seedPt + uSeedB.z), hash21(seedPt * 1.73 + uSeedB.w));
        vec2 pt = nb + 0.5 + 0.42 * sin(t * 0.42 + 6.2831 * rnd);
        float d = length(pt - fCell);
        if (d < minD1) {
          minD2 = minD1;
          minD1 = d;
        } else if (d < minD2) {
          minD2 = d;
        }
      }
    }
    float edgeDist = minD2 - minD1;
    float web = exp(-edgeDist * (7.5 + depth * 6.5));
    float softCell = smoothstep(0.0, 0.85, minD1);
    vec3 waterBg = isD > 0.5
      ? mix(mix(surf, vec3(0.01, 0.04, 0.05), 0.45), mix(priCont, terCol, 0.35), softCell * 0.55)
      : mix(surf, mix(priCont, terCont, 0.35), 0.28 + softCell * 0.45);
    vec3 glowCol = mix(priCol, mix(terCol, vec3(0.88, 1.0, 0.98), 0.55), 0.45);
    vec3 col = isD > 0.5
      ? waterBg + glowCol * web * (0.62 + 0.52 * depth)
      : mix(waterBg, mix(vec3(1.0), glowCol, 0.38), web * (0.58 + 0.32 * depth));
    return clamp(col, 0.0, 1.0);
  }

  if (v > 4.5) {
    // Solar Corona: Sweeping radial polar plasma & magnetic light ribbons
    vec2 focus = vec2(uSeedB.x * 0.28, uSeedB.y * 0.24);
    vec2 rp = p - focus;
    float r = length(rp);
    float ang = atan(rp.y, rp.x);
    float swirl = ang + (1.4 + comp * 1.6) * sin(r * 2.4 - uSeedB.z + t * 0.24) + uSeedC.z * r * 0.9;
    float arcs = pow(0.5 + 0.5 * sin(swirl * (3.0 + floor(comp * 3.0)) + cos(r * 4.2 + uSeedB.w)), 2.6 + depth * 2.2);
    float ringBand = exp(-pow((r - (0.52 + uSeedC.x * 0.18)) / (0.28 + 0.16 * comp), 2.0));
    float core = exp(-r * r * 3.4);

    vec3 spaceBg = isD > 0.5 ? mix(vec3(0.02, 0.015, 0.025), surf * 0.65, 0.5) : mix(surf, priCont, 0.24);
    vec3 coronaCol = mix(priCol, terCol, smoothstep(0.15, 0.95, r));
    vec3 hotCol = mix(terCol, vec3(1.0, 0.96, 0.90), 0.58);
    vec3 col = mix(spaceBg, coronaCol, clamp(ringBand * 0.55 + arcs * ringBand * 0.65, 0.0, 0.88));
    if (isD > 0.5) {
      col += hotCol * (arcs * ringBand * (0.55 + 0.48 * depth) + core * 0.42);
    } else {
      col = mix(col, mix(hotCol, vec3(1.0), 0.45), clamp(arcs * ringBand * (0.45 + 0.35 * depth) + core * 0.35, 0.0, 0.85));
    }
    return clamp(col, 0.0, 1.0);
  }

  if (v > 2.5 && v < 3.5) {
    float dx = cos(warped.x * 2.6 + warped.y * 1.8) * 1.4;
    float dy = sin(warped.x * 2.2 - warped.y * 2.8) * 1.4;
    vec3 N = normalize(vec3(dx, dy, 1.15));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 R = reflect(-V, N);
    float band1 = smoothstep(-0.35, 0.65, R.y + 0.35 * sin(R.x * 3.0));
    float spec1 = pow(max(dot(N, normalize(vec3(-0.55, 0.68, 0.55))), 0.0), 36.0);
    float spec2 = pow(max(dot(N, normalize(vec3(0.65, -0.42, 0.62))), 0.0), 16.0);

    vec3 darkMetal = isD > 0.5 ? vec3(0.04, 0.05, 0.065) : mix(surf * 0.45, priCol * 0.38, 0.45);
    vec3 midMetal = isD > 0.5 ? mix(priCont, vec3(0.55, 0.58, 0.64), 0.55) : mix(priCont, vec3(0.76, 0.79, 0.83), 0.55);
    vec3 hiMetal = vec3(0.96, 0.975, 0.99);

    vec3 col = mix(darkMetal, midMetal, band1);
    col = mix(col, hiMetal, smoothstep(0.62, 0.95, band1) * 0.72 + ridge * 0.32 * depth);
    col += mix(priCol, vec3(1.0), 0.65) * spec1 * 0.78;
    col += mix(terCol, vec3(0.95), 0.5) * spec2 * 0.35;
    return clamp(col, 0.0, 1.0);
  }

  if (v > 0.5) {
    float filmThickness = (field * 4.5 + ridge * 2.4 + length(w2) * 1.2) * (0.75 + depth * 0.75);
    vec3 irid = 0.52 + 0.48 * cos(6.28318 * (filmThickness * 0.32 + vec3(0.0, 0.33, 0.67)));
    vec3 baseBg = isD > 0.5 ? mix(surf, vec3(0.04, 0.03, 0.07), 0.55) : mix(surf, priCont, 0.28);
    vec3 col = mix(baseBg, mix(priCol, terCol, field), isD > 0.5 ? 0.52 : 0.36);
    col = mix(col, irid, (0.28 + 0.46 * depth) * (0.45 + 0.55 * ridge));
    col += irid * pow(ridge, 1.8) * (isD > 0.5 ? 0.55 : 0.30);
    return clamp(col, 0.0, 1.0);
  }

  vec3 baseCol = isD > 0.5
    ? mix(surf, priCont * 0.75, field * 0.72)
    : mix(surf, priCont, 0.24 + field * 0.58);
  vec3 silk = mix(baseCol, mix(priCol, terCol, smoothstep(0.2, 0.85, field)), isD > 0.5 ? 0.46 : 0.32);
  vec3 causticGlow = mix(priCont, vec3(1.0, 0.96, 0.92), 0.55);
  if (isD > 0.5) {
    silk += causticGlow * ridge * (0.42 + 0.48 * depth);
  } else {
    silk = mix(silk, vec3(0.99, 0.995, 1.0), ridge * (0.34 + 0.36 * depth));
  }
  return clamp(silk, 0.0, 1.0);
}

vec3 evalWallpaper(vec2 uv) {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * 2.0;
  p.x *= aspect;
  vec2 par = uParallax;
  float t = uTime;
  float isD = uIsDark;

  float shift = uControls.w;
  vec3 surf = uSurface.rgb;
  vec3 surfLow = uSurfaceLow.rgb;
  vec3 surfCont = uSurfaceCont.rgb;
  vec3 priCol = shiftHue(uPrimary.rgb, shift);
  vec3 priCont = shiftHue(uPrimaryCont.rgb, shift * 0.85);
  vec3 secCont = shiftHue(uSecondaryCont.rgb, shift * 0.85);
  vec3 terCol = shiftHue(uTertiary.rgb, shift);
  vec3 terCont = shiftHue(uTertiaryCont.rgb, shift * 0.85);
  vec3 outVar = uOutlineVar.rgb;

  float zoom2d = mix(1.38, 0.68, uControls.z);
  vec2 p2d = rot2(uExtra.x) * (p * zoom2d - par * 0.08);

  vec3 col;
  if (uEngine < 0.5) {
    col = renderEngineExpressive(p2d, t, surf, surfLow, surfCont, priCol, priCont, secCont, terCol, terCont, outVar, isD);
  } else if (uEngine < 1.5) {
    col = renderEnginePaper(p2d, t, surf, surfLow, surfCont, priCol, priCont, secCont, terCol, outVar, isD);
  } else if (uEngine < 2.5) {
    col = renderEngineGlass(p, t, par, surf, priCol, priCont, terCol, terCont, outVar, isD);
  } else {
    col = renderEngineCaustic(p, t, par, surf, priCol, priCont, terCol, terCont, isD);
  }

  float grainStrength = (0.008 + uExtra.y * 0.055) * (isD > 0.5 ? 1.0 : 0.82);
  float g = (hash21(gl_FragCoord.xy + fract(t * 0.13) * 19.0) - 0.5) * grainStrength;
  col += vec3(g);

  float vig = 1.0 - smoothstep(0.62, 1.58, length((uv - 0.5) * 1.45));
  col *= mix(isD > 0.5 ? 0.86 : 0.94, 1.0, vig);

  return clamp(col, 0.0, 1.0);
}
`;

const WALLPAPER_FULLSCREEN_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
${GENERATIVE_WALLPAPER_CORE_GLSL}
void main() {
  fragColor = vec4(evalWallpaper(vUv), 1.0);
}
`;

const WALLPAPER_RECT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vLocalPx;
in vec2 vSizePx;
uniform vec2 uRectSize;
uniform float uCornerRadius;
out vec4 fragColor;
${GENERATIVE_WALLPAPER_CORE_GLSL}
void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 pos = (vUv - 0.5) * uRectSize;
  vec2 halfSize = uRectSize * 0.5;
  float r = min(uCornerRadius, min(halfSize.x, halfSize.y));
  vec2 q = abs(pos) - (halfSize - vec2(r));
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  float alpha = 1.0 - smoothstep(-0.8, 0.8, sd);
  if (alpha < 0.002) discard;
  vec3 col = evalWallpaper(uv);
  fragColor = vec4(col, alpha);
}
`;

const BLIT_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
out vec4 fragColor;
void main() {
  fragColor = texture(uTex, vUv);
}
`;

const THUMB_BLIT_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform vec2 uRectSize;
uniform float uCornerRadius;
uniform sampler2D uTex;
out vec4 fragColor;
void main() {
  vec2 pos = (vUv - 0.5) * uRectSize;
  vec2 halfSize = uRectSize * 0.5;
  float r = min(uCornerRadius, min(halfSize.x, halfSize.y));
  vec2 q = abs(pos) - (halfSize - vec2(r));
  float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  float alpha = 1.0 - smoothstep(-0.8, 0.8, sd);
  if (alpha < 0.002) discard;
  vec3 col = texture(uTex, vec2(vUv.x, 1.0 - vUv.y)).rgb;
  fragColor = vec4(col, alpha);
}
`;

const THUMB_TEX_SIZE = 128;
const FEED_CARD_TEX_W = 144;
const FEED_CARD_TEX_H = 240;
const FEED_CARD_SW_W = 72;
const FEED_CARD_SW_H = 120;
const FEED_CACHE_MAX = 48;

export class GenerativeWallpaperRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly fsProgram: WebGLProgram;
  private readonly rectProgram: WebGLProgram;
  private readonly blitProgram: WebGLProgram;
  private readonly thumbBlitProgram: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly isSoftwareRenderer: boolean;

  private swFbo: WebGLFramebuffer | null = null;
  private swTex: WebGLTexture | null = null;
  private swW = 0;
  private swH = 0;

  private thumbFbo: WebGLFramebuffer | null = null;
  private readonly thumbCache = new Map<string, { tex: WebGLTexture; key: string }>();
  private readonly feedCache = new Map<string, { tex: WebGLTexture; key: string }>();

  private readonly fsLocs: Record<string, WebGLUniformLocation | null>;
  private readonly rectLocs: Record<string, WebGLUniformLocation | null>;
  private readonly blitTexLoc: WebGLUniformLocation | null;
  private readonly thumbBlitLocs: {
    uViewport: WebGLUniformLocation | null;
    uRect: WebGLUniformLocation | null;
    uRectSize: WebGLUniformLocation | null;
    uCornerRadius: WebGLUniformLocation | null;
    uTex: WebGLUniformLocation | null;
  };

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.fsProgram = createProgram(gl, FULLSCREEN_QUAD_VS, WALLPAPER_FULLSCREEN_FS, 'wallpaper-fs');
    this.rectProgram = createProgram(gl, RECT_QUAD_VS, WALLPAPER_RECT_FS, 'wallpaper-rect');
    this.blitProgram = createProgram(gl, FULLSCREEN_QUAD_VS, BLIT_FS, 'wallpaper-blit');
    this.thumbBlitProgram = createProgram(gl, RECT_QUAD_VS, THUMB_BLIT_FS, 'wallpaper-thumb-blit');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create VAO for GenerativeWallpaperRenderer');
    this.vao = vao;

    const rendererStr = String(gl.getParameter(gl.RENDERER) ?? '');
    this.isSoftwareRenderer = /SwiftShader|llvmpipe|Software|ANGLE.*SwiftShader/i.test(rendererStr);

    const commonNames = [
      'uResolution',
      'uTime',
      'uParallax',
      'uEngine',
      'uIsDark',
      'uQuality',
      'uSeedA',
      'uSeedB',
      'uSeedC',
      'uControls',
      'uExtra',
      'uSurface',
      'uSurfaceLow',
      'uSurfaceCont',
      'uPrimary',
      'uPrimaryCont',
      'uSecondaryCont',
      'uTertiary',
      'uTertiaryCont',
      'uOutlineVar',
    ];

    this.fsLocs = {};
    for (const name of commonNames) {
      this.fsLocs[name] = gl.getUniformLocation(this.fsProgram, name);
    }
    this.rectLocs = {};
    for (const name of [...commonNames, 'uViewport', 'uRect', 'uRectSize', 'uCornerRadius']) {
      this.rectLocs[name] = gl.getUniformLocation(this.rectProgram, name);
    }
    this.blitTexLoc = gl.getUniformLocation(this.blitProgram, 'uTex');
    this.thumbBlitLocs = {
      uViewport: gl.getUniformLocation(this.thumbBlitProgram, 'uViewport'),
      uRect: gl.getUniformLocation(this.thumbBlitProgram, 'uRect'),
      uRectSize: gl.getUniformLocation(this.thumbBlitProgram, 'uRectSize'),
      uCornerRadius: gl.getUniformLocation(this.thumbBlitProgram, 'uCornerRadius'),
      uTex: gl.getUniformLocation(this.thumbBlitProgram, 'uTex'),
    };
  }

  private ensureSwTarget(w: number, h: number): void {
    const targetW = Math.max(64, Math.round(w * 0.5));
    const targetH = Math.max(64, Math.round(h * 0.5));
    if (this.swFbo && this.swW === targetW && this.swH === targetH) return;
    const gl = this.gl;
    if (this.swTex) gl.deleteTexture(this.swTex);
    if (this.swFbo) gl.deleteFramebuffer(this.swFbo);

    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, targetW, targetH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.swTex = tex;
    this.swFbo = fbo;
    this.swW = targetW;
    this.swH = targetH;
  }

  private uploadCommonUniforms(
    locs: Record<string, WebGLUniformLocation | null>,
    width: number,
    height: number,
    timeSec: number,
    parallaxX: number,
    parallaxY: number,
    config: WallpaperConfig,
    sitePalette: M3Palette,
    quality: number,
  ): void {
    const gl = this.gl;
    const params = deriveWallpaperShaderParams(config);
    const palette = resolveWallpaperPalette(config.paletteId, sitePalette);
    gl.uniform2f(locs.uResolution, width, height);
    gl.uniform1f(locs.uTime, timeSec);
    gl.uniform2f(locs.uParallax, parallaxX, parallaxY);
    gl.uniform1f(locs.uEngine, params.engineIndex);
    gl.uniform1f(locs.uIsDark, palette.mode === 'dark' ? 1.0 : 0.0);
    gl.uniform1f(locs.uQuality, quality);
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
  }

  renderFullscreen(
    width: number,
    height: number,
    timeSec: number,
    parallaxX: number,
    parallaxY: number,
    config: WallpaperConfig,
    palette: M3Palette,
    isSoftwareGl = this.isSoftwareRenderer,
  ): number {
    const gl = this.gl;
    const prevBlend = gl.isEnabled(gl.BLEND);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    const useSw = isSoftwareGl || this.isSoftwareRenderer;
    const prevVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const targetW = Math.max(2, prevVp[2] || width);
    const targetH = Math.max(2, prevVp[3] || height);

    if (useSw && targetW * targetH > 240_000) {
      this.ensureSwTarget(targetW, targetH);
      if (this.swFbo && this.swTex) {
        const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.swFbo);
        gl.viewport(0, 0, this.swW, this.swH);
        gl.useProgram(this.fsProgram);
        this.uploadCommonUniforms(this.fsLocs, this.swW, this.swH, timeSec, parallaxX, parallaxY, config, palette, 0.0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
        gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
        gl.useProgram(this.blitProgram);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.swTex);
        gl.uniform1i(this.blitTexLoc, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindVertexArray(null);
        if (prevBlend) gl.enable(gl.BLEND);
        return 2;
      }
    }

    gl.useProgram(this.fsProgram);
    this.uploadCommonUniforms(
      this.fsLocs,
      width,
      height,
      timeSec,
      parallaxX,
      parallaxY,
      config,
      palette,
      useSw ? 0.0 : 1.0,
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    if (prevBlend) gl.enable(gl.BLEND);
    return 1;
  }

  renderInRect(
    viewportW: number,
    viewportH: number,
    rect: Rect,
    cornerRadius: number,
    exportW: number,
    exportH: number,
    timeSec: number,
    parallaxX: number,
    parallaxY: number,
    config: WallpaperConfig,
    palette: M3Palette,
    isSoftwareGl = this.isSoftwareRenderer,
  ): number {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.rectProgram);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.rectLocs.uViewport, viewportW, viewportH);
    gl.uniform4f(this.rectLocs.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.uniform2f(this.rectLocs.uRectSize, rect.w, rect.h);
    gl.uniform1f(this.rectLocs.uCornerRadius, cornerRadius);
    this.uploadCommonUniforms(
      this.rectLocs,
      exportW,
      exportH,
      timeSec,
      parallaxX,
      parallaxY,
      config,
      palette,
      isSoftwareGl || this.isSoftwareRenderer ? 0.0 : 1.0,
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    return 1;
  }

  /**
   * Renders a wallpaper theme preview thumbnail using a 128x128 offscreen texture cache
   * so theme cards update immediately on palette/seed/theme changes at near-zero per-frame cost.
   */
  renderThumbnailInRect(
    viewportW: number,
    viewportH: number,
    rect: Rect,
    cornerRadius: number,
    config: WallpaperConfig,
    palette: M3Palette,
  ): number {
    const gl = this.gl;
    const slotKey = `${config.engine}:${config.variant}`;
    const contentKey = [
      slotKey,
      config.seed,
      config.paletteId,
      config.complexity.toFixed(2),
      config.refraction.toFixed(2),
      config.scale.toFixed(2),
      config.colorShift.toFixed(2),
      config.angle.toFixed(2),
      palette.mode,
      palette.primary[0].toFixed(3),
      palette.primary[1].toFixed(3),
      palette.primary[2].toFixed(3),
    ].join('|');

    const thumbSize = this.isSoftwareRenderer ? 64 : THUMB_TEX_SIZE;
    let entry = this.thumbCache.get(slotKey);
    if (!entry) {
      const tex = gl.createTexture();
      if (!tex) return 0;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        thumbSize,
        thumbSize,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, null);
      entry = { tex, key: '' };
      this.thumbCache.set(slotKey, entry);
    }

    let drawCalls = 0;
    if (entry.key !== contentKey) {
      if (!this.thumbFbo) {
        this.thumbFbo = gl.createFramebuffer();
      }
      if (this.thumbFbo) {
        const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
        const prevVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
        const prevBlend = gl.isEnabled(gl.BLEND);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.thumbFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, entry.tex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
          gl.disable(gl.BLEND);
          gl.viewport(0, 0, thumbSize, thumbSize);
          gl.useProgram(this.fsProgram);
          gl.bindVertexArray(this.vao);
          this.uploadCommonUniforms(
            this.fsLocs,
            thumbSize,
            thumbSize,
            1.6,
            0,
            0,
            config,
            palette,
            0.0,
          );
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          gl.bindVertexArray(null);
          entry.key = contentKey;
          drawCalls += 1;
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
        gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
        if (prevBlend) gl.enable(gl.BLEND);
      }
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.thumbBlitProgram);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.thumbBlitLocs.uViewport, viewportW, viewportH);
    gl.uniform4f(this.thumbBlitLocs.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.uniform2f(this.thumbBlitLocs.uRectSize, rect.w, rect.h);
    gl.uniform1f(this.thumbBlitLocs.uCornerRadius, cornerRadius);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, entry.tex);
    gl.uniform1i(this.thumbBlitLocs.uTex, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(null);
    return drawCalls + 1;
  }

  /**
   * Renders a portrait Explore-grid wallpaper card using a bounded LRU offscreen texture cache
   * with optional per-frame lazy bake throttling so scrolling remains fluid on mobile and software GL.
   */
  renderFeedCardInRect(
    viewportW: number,
    viewportH: number,
    rect: Rect,
    cornerRadius: number,
    cardId: string,
    config: WallpaperConfig,
    palette: M3Palette,
    allowBake: boolean,
  ): { drawCalls: number; baked: boolean; ready: boolean } {
    const gl = this.gl;
    const contentKey = [
      cardId,
      config.engine,
      config.variant,
      config.seed,
      config.paletteId,
      config.complexity.toFixed(2),
      config.refraction.toFixed(2),
      config.scale.toFixed(2),
      config.colorShift.toFixed(2),
      config.angle.toFixed(2),
      palette.mode,
      palette.primary[0].toFixed(3),
      palette.primary[1].toFixed(3),
      palette.primary[2].toFixed(3),
    ].join('|');

    const texW = this.isSoftwareRenderer ? FEED_CARD_SW_W : FEED_CARD_TEX_W;
    const texH = this.isSoftwareRenderer ? FEED_CARD_SW_H : FEED_CARD_TEX_H;
    let entry = this.feedCache.get(cardId);
    const isFresh = entry !== undefined && entry.key === contentKey;

    if (!isFresh && !allowBake) {
      return { drawCalls: 0, baked: false, ready: false };
    }

    let drawCalls = 0;
    let baked = false;

    if (!entry) {
      let recycledTex: WebGLTexture | null = null;
      if (this.feedCache.size >= FEED_CACHE_MAX) {
        const oldestKey = this.feedCache.keys().next().value;
        if (oldestKey !== undefined) {
          const oldest = this.feedCache.get(oldestKey);
          this.feedCache.delete(oldestKey);
          recycledTex = oldest?.tex ?? null;
        }
      }
      const tex = recycledTex ?? gl.createTexture();
      if (!tex) return { drawCalls: 0, baked: false, ready: false };
      if (!recycledTex) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindTexture(gl.TEXTURE_2D, null);
      }
      entry = { tex, key: '' };
      this.feedCache.set(cardId, entry);
    } else {
      // Refresh LRU order
      this.feedCache.delete(cardId);
      this.feedCache.set(cardId, entry);
    }

    if (entry.key !== contentKey) {
      if (!this.thumbFbo) {
        this.thumbFbo = gl.createFramebuffer();
      }
      if (this.thumbFbo) {
        const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
        const prevVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
        const prevBlend = gl.isEnabled(gl.BLEND);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.thumbFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, entry.tex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
          gl.disable(gl.BLEND);
          gl.viewport(0, 0, texW, texH);
          gl.useProgram(this.fsProgram);
          gl.bindVertexArray(this.vao);
          this.uploadCommonUniforms(this.fsLocs, texW, texH, 1.6, 0, 0, config, palette, 0.0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          gl.bindVertexArray(null);
          entry.key = contentKey;
          drawCalls += 1;
          baked = true;
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
        gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
        if (prevBlend) gl.enable(gl.BLEND);
      }
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.thumbBlitProgram);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.thumbBlitLocs.uViewport, viewportW, viewportH);
    gl.uniform4f(this.thumbBlitLocs.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.uniform2f(this.thumbBlitLocs.uRectSize, rect.w, rect.h);
    gl.uniform1f(this.thumbBlitLocs.uCornerRadius, cornerRadius);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, entry.tex);
    gl.uniform1i(this.thumbBlitLocs.uTex, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(null);
    return { drawCalls: drawCalls + 1, baked, ready: true };
  }

  renderToPixels(
    rawWidth: number,
    rawHeight: number,
    timeSec: number,
    config: WallpaperConfig,
    palette: M3Palette,
  ): { width: number; height: number; pixels: Uint8Array } | null {
    const gl = this.gl;
    const { width, height } = clampExportDimensions(rawWidth, rawHeight);
    const maxTex = (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) || 4096;
    const w = Math.min(width, maxTex);
    const h = Math.min(height, maxTex);

    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) {
      if (tex) gl.deleteTexture(tex);
      if (fbo) gl.deleteFramebuffer(fbo);
      return null;
    }

    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const prevVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const prevBlend = gl.isEnabled(gl.BLEND);

    try {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        return null;
      }

      gl.disable(gl.BLEND);
      gl.viewport(0, 0, w, h);
      gl.useProgram(this.fsProgram);
      gl.bindVertexArray(this.vao);
      this.uploadCommonUniforms(this.fsLocs, w, h, timeSec, 0, 0, config, palette, 1.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);

      const bottomUp = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bottomUp);

      const topDown = new Uint8Array(w * h * 4);
      const rowBytes = w * 4;
      for (let y = 0; y < h; y++) {
        const srcOff = (h - 1 - y) * rowBytes;
        const dstOff = y * rowBytes;
        topDown.set(bottomUp.subarray(srcOff, srcOff + rowBytes), dstOff);
      }

      return { width: w, height: h, pixels: topDown };
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
      gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
      if (prevBlend) gl.enable(gl.BLEND);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
    }
  }

  dispose(): void {
    const gl = this.gl;
    if (this.swTex) gl.deleteTexture(this.swTex);
    if (this.swFbo) gl.deleteFramebuffer(this.swFbo);
    if (this.thumbFbo) gl.deleteFramebuffer(this.thumbFbo);
    for (const entry of this.thumbCache.values()) {
      gl.deleteTexture(entry.tex);
    }
    this.thumbCache.clear();
    for (const entry of this.feedCache.values()) {
      gl.deleteTexture(entry.tex);
    }
    this.feedCache.clear();
    gl.deleteProgram(this.fsProgram);
    gl.deleteProgram(this.rectProgram);
    gl.deleteProgram(this.blitProgram);
    gl.deleteProgram(this.thumbBlitProgram);
    gl.deleteVertexArray(this.vao);
  }
}
