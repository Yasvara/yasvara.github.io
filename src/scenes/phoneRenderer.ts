import {
  createProgram,
  createRenderTarget,
  destroyRenderTarget,
  FULLSCREEN_QUAD_VS,
  RECT_QUAD_VS,
  RenderTarget,
} from '../engine/glUtils';
import { M3Palette, YASVARA_SEEDS } from '../engine/m3Color';
import { Rect } from '../engine/layout';
import pocoBackAlbedoUrl from '../assets/images/poco_f7_back_albedo_1796935810696.jpg';
import pocoTitaniumGrainUrl from '../assets/images/poco_f7_titanium_grain_1796935812166.jpg';

/**
 * Offscreen FBO shader rendering the live Yasvara / Laras Android 16 OS screen:
 * - progress 0.00..0.35: Lockscreen Depth Wallpaper (volcanic mountain planes + live clock)
 * - progress 0.35..0.70: Laras Home (M3 Expressive Bento status tiles: Integrity, Akar, Padat, Lelap)
 * - progress 0.70..1.00: Integrity Attestation & Dynamic Theme cards reacting live to Nusantara seeds
 */
const PHONE_SCREEN_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform float uTime;
uniform float uProgress;   // 0..1 hero scroll progress
uniform float uTiltX;
uniform float uTiltY;
uniform float uActiveSeed; // 0..3
uniform float uHours;
uniform float uMinutes;
uniform vec4 uSurface;
uniform vec4 uSurfaceContainer;
uniform vec4 uSurfaceHigh;
uniform vec4 uPrimary;
uniform vec4 uOnPrimary;
uniform vec4 uPrimaryContainer;
uniform vec4 uOnPrimaryContainer;
uniform vec4 uSecondaryContainer;
uniform vec4 uTertiary;
uniform vec4 uOnSurface;
uniform vec4 uOnSurfaceVar;
uniform vec4 uSeed0;
uniform vec4 uSeed1;
uniform vec4 uSeed2;
uniform vec4 uSeed3;

out vec4 fragColor;

float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdArc(vec2 p, vec2 center, float r, float a0, float a1) {
  vec2 q = p - center;
  float a = atan(q.y, q.x);
  float mid = 0.5 * (a0 + a1);
  float halfSpan = 0.5 * (a1 - a0);
  float diff = mod(a - mid + 3.14159265, 6.2831853) - 3.14159265;
  float clamped = clamp(diff, -halfSpan, halfSpan) + mid;
  vec2 closest = center + r * vec2(cos(clamped), sin(clamped));
  return length(p - closest);
}

// Smooth rounded Material 3 Expressive display numeral SDF (0-9) for Android 17 lockscreen clock
float sdDigit(vec2 p, int d) {
  const float PI = 3.14159265;
  const float HPI = 1.57079633;
  float th = 0.090;
  float res = 1e4;

  if (d == 0) {
    res = abs(sdBox(p, vec2(0.24, 0.43), 0.235)) - th;
  } else if (d == 1) {
    res = min(res, sdSegment(p, vec2(0.05, -0.42), vec2(0.05, 0.42)) - th);
    res = min(res, sdSegment(p, vec2(-0.15, 0.24), vec2(0.05, 0.42)) - th);
  } else if (d == 2) {
    res = min(res, sdArc(p, vec2(0.0, 0.20), 0.22, -0.26, PI * 0.92) - th);
    res = min(res, sdSegment(p, vec2(0.212, 0.144), vec2(-0.22, -0.42)) - th);
    res = min(res, sdSegment(p, vec2(-0.22, -0.42), vec2(0.24, -0.42)) - th);
  } else if (d == 3) {
    res = min(res, sdArc(p, vec2(-0.01, 0.22), 0.20, -HPI, PI * 0.84) - th);
    res = min(res, sdArc(p, vec2(0.0, -0.20), 0.22, -PI * 0.86, HPI) - th);
  } else if (d == 4) {
    res = min(res, sdSegment(p, vec2(0.11, 0.42), vec2(-0.24, -0.10)) - th);
    res = min(res, sdSegment(p, vec2(-0.24, -0.10), vec2(0.26, -0.10)) - th);
    res = min(res, sdSegment(p, vec2(0.11, 0.42), vec2(0.11, -0.42)) - th);
  } else if (d == 5) {
    res = min(res, sdSegment(p, vec2(-0.17, 0.42), vec2(0.21, 0.42)) - th);
    res = min(res, sdSegment(p, vec2(-0.17, 0.42), vec2(-0.18, 0.02)) - th);
    res = min(res, sdArc(p, vec2(-0.01, -0.18), 0.24, -PI * 0.85, PI * 0.72) - th);
  } else if (d == 6) {
    res = min(res, abs(length(p - vec2(0.0, -0.19)) - 0.23) - th);
    res = min(res, sdSegment(p, vec2(-0.20, -0.075), vec2(0.08, 0.42)) - th);
  } else if (d == 7) {
    res = min(res, sdSegment(p, vec2(-0.23, 0.42), vec2(0.23, 0.42)) - th);
    res = min(res, sdSegment(p, vec2(0.23, 0.42), vec2(-0.06, -0.42)) - th);
  } else if (d == 8) {
    res = min(res, abs(length(p - vec2(0.0, 0.22)) - 0.195) - th);
    res = min(res, abs(length(p - vec2(0.0, -0.20)) - 0.225) - th);
  } else if (d == 9) {
    res = min(res, abs(length(p - vec2(0.0, 0.19)) - 0.23) - th);
    res = min(res, sdSegment(p, vec2(0.20, 0.075), vec2(-0.08, -0.42)) - th);
  }
  return res;
}

vec3 renderLockscreen(vec2 uv) {
  // Pure Flat Google Material 3 Expressive Lockscreen Wallpaper synced to active seed motif (zero glow)
  vec2 par = vec2(sin(uTiltX), uTiltY) * 0.032;
  vec2 p = vec2(uv.x * 0.48, uv.y);
  vec3 col = mix(uSurface.rgb, uPrimaryContainer.rgb, 0.56);

  // ---- BACKGROUND DEPTH LAYER (behind big Material You clock) ----
  if (uActiveSeed < 0.5) {
    // 0: Rimba (Botanical Contour)
    vec2 discP = (uv - vec2(0.72 + par.x * 0.3, 0.78 + par.y * 0.25)) * vec2(0.48, 1.0);
    float disc = 1.0 - smoothstep(-0.003, 0.003, length(discP) - 0.13);
    col = mix(col, uSecondaryContainer.rgb, disc);

    float mFar = 0.43 + 0.065 * sin(uv.x * 4.4 + 0.6 + par.x * 1.6);
    float farMask = 1.0 - smoothstep(mFar - 0.003, mFar + 0.003, uv.y);
    col = mix(col, uSecondaryContainer.rgb, farMask);
  } else if (uActiveSeed < 1.5) {
    // 1: Batu (Architectural Monolith Strata)
    float diag = uv.y - (0.58 - (uv.x - 0.5) * 0.42 + par.x * 0.25);
    col = mix(col, uSurface.rgb, smoothstep(-0.003, 0.003, diag) * 0.72);
    vec2 slabC = p - vec2(0.32 + par.x * 0.25, 0.72 + par.y * 0.2);
    float c = cos(-0.34), s = sin(-0.34);
    vec2 rSlab = mat2(c, -s, s, c) * slabC;
    float dSlab = sdBox(rSlab, vec2(0.15, 0.22), 0.026);
    col = mix(col, uSecondaryContainer.rgb, (1.0 - smoothstep(-0.003, 0.003, dSlab)) * 0.92);
    float dRule = abs(dSlab - 0.022) - 0.0024;
    col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-0.002, 0.002, dRule)) * 0.34);
  } else if (uActiveSeed < 2.5) {
    // 2: Senja (Solar Horizon & Concentric Arcs)
    vec2 sunC = vec2(0.24 + par.x * 0.22, 0.66 + par.y * 0.20);
    float dSun = length(p - sunC);
    col = mix(col, uSecondaryContainer.rgb, (1.0 - smoothstep(-0.003, 0.003, dSun - 0.165)) * 0.94);
    float ring1 = abs(dSun - 0.215) - 0.0028;
    float ring2 = abs(dSun - 0.275) - 0.0022;
    col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-0.002, 0.002, min(ring1, ring2))) * 0.38);
    float mFar = 0.41 + 0.045 * cos(uv.x * 3.6 + 0.4 + par.x * 1.4);
    col = mix(col, uSurfaceHigh.rgb, (1.0 - smoothstep(mFar - 0.003, mFar + 0.003, uv.y)) * 0.75);
  } else {
    // 3: Samudra (Fluid Acoustic Wavefronts)
    float w1 = 0.76 + 0.055 * sin(uv.x * 5.2 + 0.4 + par.x * 1.5);
    col = mix(col, uSecondaryContainer.rgb, (1.0 - smoothstep(w1 - 0.003, w1 + 0.003, uv.y)) * 0.68);
    float w2 = 0.52 + 0.062 * cos(uv.x * 4.6 - 0.9 + par.x * 2.1);
    col = mix(col, uSurface.rgb, (1.0 - smoothstep(-0.003, 0.003, abs(uv.y - w2) - 0.075)) * 0.62);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float wl = 0.44 + fi * 0.14 + 0.045 * sin(uv.x * (4.4 + fi * 0.8) + fi * 1.1 + par.x * 1.8);
      col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-0.002, 0.002, abs(uv.y - wl) - 0.0024)) * 0.35);
    }
  }

  // Big Material 3 Expressive Stacked Clock (sandwiched cleanly behind foreground depth plane)
  int h1 = int(floor(uHours / 10.0));
  int h2 = int(mod(floor(uHours), 10.0));
  int m1 = int(floor(uMinutes / 10.0));
  int m2 = int(mod(floor(uMinutes), 10.0));

  vec2 cp = (uv - vec2(0.5, 0.655)) * vec2(1.0, 2.09);
  float dClock = 1e4;
  float sc = 0.225;
  dClock = min(dClock, sdDigit((cp - vec2(-0.175, 0.165)) / sc, h1) * sc);
  dClock = min(dClock, sdDigit((cp - vec2( 0.175, 0.165)) / sc, h2) * sc);
  dClock = min(dClock, sdDigit((cp - vec2(-0.175, -0.175)) / sc, m1) * sc);
  dClock = min(dClock, sdDigit((cp - vec2( 0.175, -0.175)) / sc, m2) * sc);
  float clockMask = 1.0 - smoothstep(-0.0035, 0.0035, dClock);
  vec3 clockTint = mix(uPrimary.rgb, uOnPrimaryContainer.rgb, 0.16);
  col = mix(col, clockTint, clockMask);

  // ---- FOREGROUND DEPTH-SEGMENTED LAYER (matches seed motif geometry) ----
  float nearMask = 0.0;
  if (uActiveSeed < 0.5) {
    float mNear = 0.31 + 0.115 * exp(-pow((uv.x - 0.50 + par.x * 0.6) * 3.4, 2.0))
                       + 0.035 * sin(uv.x * 6.5 + 1.5 + par.x * 3.0);
    nearMask = 1.0 - smoothstep(mNear - 0.003, mNear + 0.003, uv.y);
  } else if (uActiveSeed < 1.5) {
    // Stepped cantilevered monolith terrace
    float terrace = 0.30 + 0.085 * smoothstep(0.32, 0.38, uv.x + par.x * 0.35) + (uv.x - 0.5) * 0.16;
    nearMask = 1.0 - smoothstep(terrace - 0.003, terrace + 0.003, uv.y);
  } else if (uActiveSeed < 2.5) {
    // Smooth layered twilight horizon curve
    float horz = 0.33 + 0.072 * sin(uv.x * 3.2 - 0.5 + par.x * 2.2) + 0.025 * cos(uv.x * 6.0);
    nearMask = 1.0 - smoothstep(horz - 0.003, horz + 0.003, uv.y);
  } else {
    // Sweeping acoustic wave crest
    float crest = 0.32 + 0.078 * sin(uv.x * 5.0 + 0.8 + par.x * 2.6) + 0.030 * cos(uv.x * 8.4 - 0.4);
    nearMask = 1.0 - smoothstep(crest - 0.003, crest + 0.003, uv.y);
  }
  col = mix(col, uPrimaryContainer.rgb, nearMask);

  // Clean Material 3 date chip near top
  float datePill = 1.0 - smoothstep(-0.003, 0.003, sdBox((uv - vec2(0.5, 0.875)) * vec2(0.48, 1.0), vec2(0.135, 0.020), 0.020));
  col = mix(col, uSurface.rgb, datePill);
  float dBar = 1.0 - smoothstep(-0.002, 0.002, sdBox((uv - vec2(0.5, 0.875)) * vec2(0.48, 1.0), vec2(0.082, 0.0042), 0.004));
  col = mix(col, uOnSurface.rgb, dBar * 0.78);

  // Bottom Material 3 ultrasonic fingerprint ring
  vec2 fpP = (uv - vec2(0.5, 0.135)) * vec2(0.48, 1.0);
  float fpBg = 1.0 - smoothstep(-0.003, 0.003, length(fpP) - 0.048);
  col = mix(col, uSurface.rgb, fpBg);
  float fpOuter = abs(length(fpP) - 0.026) - 0.0032;
  float fpInner = abs(length(fpP) - 0.014) - 0.0028;
  float fpMask = 1.0 - smoothstep(-0.002, 0.002, min(fpOuter, fpInner));
  col = mix(col, uPrimary.rgb, fpMask);

  return col;
}

vec3 renderLarasHome(vec2 uv) {
  vec3 col = uSurface.rgb;
  vec2 p = vec2(uv.x * 0.48, uv.y);

  // Top Laras Expressive Header card
  float hdr = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.24, 0.80), vec2(0.195, 0.072), 0.030));
  col = mix(col, uPrimaryContainer.rgb, hdr);
  float t1 = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.175, 0.822), vec2(0.082, 0.009), 0.005));
  float t2 = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.198, 0.785), vec2(0.104, 0.0055), 0.003));
  col = mix(col, uOnPrimaryContainer.rgb, t1 * 0.90 + t2 * 0.55);
  vec2 gP = (p - vec2(0.375, 0.80)) * 22.0;
  float gAng = atan(gP.y, gP.x);
  float gClover = 1.0 - smoothstep(-0.06, 0.06, length(gP) - (0.76 + 0.16 * cos(4.0 * gAng + uTime * 0.6)));
  col = mix(col, uPrimary.rgb, gClover * 0.92);

  // 2x2 Bento tiles
  vec2 centers[4];
  centers[0] = vec2(0.140, 0.585);
  centers[1] = vec2(0.340, 0.585);
  centers[2] = vec2(0.140, 0.375);
  centers[3] = vec2(0.340, 0.375);

  for (int i = 0; i < 4; i++) {
    vec2 c = centers[i];
    float tile = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - c, vec2(0.091, 0.092), 0.028));
    vec3 tileCol = (i == 0 || i == 3) ? uSurfaceContainer.rgb : uSurfaceHigh.rgb;
    col = mix(col, tileCol, tile);

    vec2 ic = p - (c + vec2(-0.042, 0.036));
    float badge = 1.0 - smoothstep(-0.002, 0.002, length(ic) - 0.024);
    vec3 badgeCol = (i == 0) ? uPrimary.rgb : (i == 1) ? uTertiary.rgb : uPrimaryContainer.rgb;
    col = mix(col, badgeCol, badge);

    float l1 = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - (c + vec2(-0.010, -0.024)), vec2(0.052, 0.0065), 0.004));
    float l2 = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - (c + vec2(-0.024, -0.050)), vec2(0.038, 0.0045), 0.003));
    col = mix(col, uOnSurface.rgb, l1 * 0.85);
    col = mix(col, uOnSurfaceVar.rgb, l2 * 0.65);
  }

  // Bottom Pasang CoW OTA progress strip
  float otaCard = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.24, 0.195), vec2(0.195, 0.058), 0.026));
  col = mix(col, uSecondaryContainer.rgb, otaCard);
  float track = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.24, 0.175), vec2(0.155, 0.008), 0.004));
  float progW = 0.075 + 0.075 * (0.5 + 0.5 * sin(uTime * 1.1));
  float fill = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.085 + progW, 0.175), vec2(progW, 0.008), 0.004));
  col = mix(col, uSurface.rgb, track * 0.5);
  col = mix(col, uPrimary.rgb, fill);

  return col;
}

vec3 renderIntegrityAndTheme(vec2 uv) {
  vec3 col = uSurface.rgb;
  vec2 p = vec2(uv.x * 0.48, uv.y);

  // Hardware Attestation Verified Hero Card
  float card = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.24, 0.69), vec2(0.195, 0.155), 0.034));
  col = mix(col, uSurfaceContainer.rgb, card);

  vec2 n0 = vec2(0.125, 0.735);
  vec2 n1 = vec2(0.240, 0.735);
  vec2 n2 = vec2(0.355, 0.735);
  float link = min(sdSegment(p, n0, n1), sdSegment(p, n1, n2)) - 0.0045;
  col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-0.002, 0.002, link)) * 0.6);

  float pulseX = mix(0.125, 0.355, fract(uTime * 0.35));
  float dotP = 1.0 - smoothstep(-0.002, 0.002, length(p - vec2(pulseX, 0.735)) - 0.011);
  col = mix(col, uTertiary.rgb, dotP);

  for (int i = 0; i < 3; i++) {
    vec2 nc = (i == 0) ? n0 : (i == 1) ? n1 : n2;
    float dN = length(p - nc) - 0.026;
    float nMask = 1.0 - smoothstep(-0.002, 0.002, dN);
    col = mix(col, uPrimary.rgb, nMask);
    float core = 1.0 - smoothstep(-0.002, 0.002, length(p - nc) - 0.010);
    col = mix(col, uOnPrimary.rgb, core);
  }

  float vPill = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.24, 0.615), vec2(0.14, 0.026), 0.022));
  col = mix(col, uPrimaryContainer.rgb, vPill);
  float vBar = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.24, 0.615), vec2(0.082, 0.006), 0.003));
  col = mix(col, uOnPrimaryContainer.rgb, vBar * 0.9);

  float palCard = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.24, 0.35), vec2(0.195, 0.145), 0.034));
  col = mix(col, uSurfaceHigh.rgb, palCard);

  vec4 seeds[4];
  seeds[0] = uSeed0;
  seeds[1] = uSeed1;
  seeds[2] = uSeed2;
  seeds[3] = uSeed3;

  for (int i = 0; i < 4; i++) {
    vec2 sc = vec2(0.115 + float(i) * 0.083, 0.375);
    bool isSelected = abs(float(i) - uActiveSeed) < 0.4;
    float r = isSelected ? 0.030 : 0.023;
    float dotM = 1.0 - smoothstep(-0.002, 0.002, length(p - sc) - r);
    col = mix(col, seeds[i].rgb, dotM);
    if (isSelected) {
      float ring = abs(length(p - sc) - 0.038) - 0.0035;
      col = mix(col, uPrimary.rgb, 1.0 - smoothstep(-0.002, 0.002, ring));
    }
  }

  for (int i = 0; i < 5; i++) {
    vec2 bc = vec2(0.104 + float(i) * 0.068, 0.275);
    float sw = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - bc, vec2(0.028, 0.024), 0.010));
    vec3 cStep = mix(uPrimary.rgb, uPrimaryContainer.rgb, float(i) * 0.24);
    col = mix(col, cStep, sw);
  }

  return col;
}

void main() {
  float w1 = smoothstep(0.30, 0.42, uProgress);
  float w2 = smoothstep(0.66, 0.78, uProgress);

  vec3 col = renderLockscreen(vUv);
  if (w1 > 0.001) {
    col = mix(col, renderLarasHome(vUv), w1);
  }
  if (w2 > 0.001) {
    col = mix(col, renderIntegrityAndTheme(vUv), w2);
  }

  // Authentic POCO F7 centered small punch-hole front camera with sapphire lens ring
  vec2 p = vec2(vUv.x * 0.48, vUv.y);
  float holeDist = length(p - vec2(0.24, 0.964));
  float punch = 1.0 - smoothstep(-0.0018, 0.0018, holeDist - 0.0125);
  float lensCore = 1.0 - smoothstep(-0.0015, 0.0015, holeDist - 0.0052);
  vec3 camCol = mix(vec3(0.018, 0.020, 0.025), vec3(0.06, 0.11, 0.16), lensCore);
  col = mix(col, camCol, punch);

  // Subtle status signal & battery ticks
  float bat = 1.0 - smoothstep(-0.0015, 0.0015, sdBox(p - vec2(0.415, 0.964), vec2(0.017, 0.0065), 0.003));
  float sig = 1.0 - smoothstep(-0.0015, 0.0015, sdBox(p - vec2(0.065, 0.964), vec2(0.020, 0.0048), 0.0025));
  col = mix(col, uOnSurface.rgb, (bat + sig) * 0.72);

  // Bottom Android 16 gesture bar
  float navPill = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.24, 0.028), vec2(0.068, 0.0048), 0.0045));
  col = mix(col, uOnSurface.rgb, navPill * 0.65);

  fragColor = vec4(col, 1.0);
}
`;

/**
 * Authentic 3D Analytic Raymarched POCO F7 Cyber Silver Limited Edition Shader (zero Three.js!)
 * Physical geometry matched to POCO F7 (onyx): 163.1 x 77.9 x 8.2 mm flat-rail CNC silver aluminum frame,
 * continuous rounded corners, razor-thin symmetric front OLED bezels, right-side volume & power keys,
 * and pixel-aligned protruding vertical dual-camera pill + Nano Banana PBR Cyber Silver backplate
 * with live GPU Sobel normal mapping, studio softbox environment reflections, and emissive green light blades.
 */
const PHONE_3D_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vSizePx;

uniform sampler2D uScreenTex;
uniform sampler2D uBackAlbedoTex;
uniform sampler2D uFrameMetalTex;
uniform float uHasBackTex;
uniform float uHasMetalTex;
uniform float uYaw;
uniform float uPitch;
uniform float uTime;
uniform vec4 uSurface;
uniform vec4 uPrimary;
uniform vec4 uPrimaryContainer;
uniform vec4 uOutline;
uniform float uIsDark;

out vec4 fragColor;

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float sdRoundRect2(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - (b - vec2(r));
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// Flat-rail smartphone chassis: exact rounded XY silhouette extruded along Z with tight CNC micro-chamfer
float sdExtrudedRoundBox(vec3 p, vec2 halfXY, float cornerR, float halfZ, float edgeBevel) {
  float dXY = sdRoundRect2(p.xy, halfXY, cornerR);
  float dZ = abs(p.z) - (halfZ - edgeBevel);
  vec2 w = vec2(dXY + edgeBevel, dZ);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - edgeBevel;
}

// POCO F7 (onyx) exact real-world ratios: 163.1 x 77.9 x 8.2 mm -> aspect 2.094, thickness 0.1053
const vec2 BODY_HALF = vec2(0.382, 0.800);
const float BODY_CORNER_R = 0.104;
const float BODY_HALF_Z = 0.041;
const float BODY_BEVEL = 0.0085;

// Protruding rear pill camera island aligned pixel-for-pixel to uBackAlbedoTex (u=0.220, v=0.794)
// In phone local coordinates, +X is right edge when viewing front (+Z), which becomes LEFT edge when viewing back (-Z).
const vec2 CAM_CENTER = vec2(0.214, 0.470);
const vec2 CAM_HALF = vec2(0.106, 0.266);
const float CAM_CORNER_R = 0.104;

vec2 mapPhone(vec3 p) {
  // 0: Flat-rail CNC brushed aluminum POCO F7 chassis
  float body = sdExtrudedRoundBox(p, BODY_HALF, BODY_CORNER_R, BODY_HALF_Z, BODY_BEVEL);

  // 1: Right-side CNC aluminum volume rocker & power key (+X edge, matching official POCO F7)
  vec3 vp = p - vec3(BODY_HALF.x + 0.0055, 0.245, 0.0);
  float volBtn = sdExtrudedRoundBox(vec3(vp.z, vp.y, vp.x), vec2(0.010, 0.140), 0.006, 0.0085, 0.0035);
  vec3 pp = p - vec3(BODY_HALF.x + 0.0055, -0.020, 0.0);
  float pwrBtn = sdExtrudedRoundBox(vec3(pp.z, pp.y, pp.x), vec2(0.010, 0.070), 0.006, 0.0085, 0.0035);
  float buttons = min(volBtn, pwrBtn);

  // 2: Protruding rear vertical pill camera island (rises cleanly 0.022 off rear glass with silver CNC rim)
  float camIsland = sdExtrudedRoundBox(
    p - vec3(CAM_CENTER.x, CAM_CENTER.y, -(BODY_HALF_Z + 0.008)),
    CAM_HALF,
    CAM_CORNER_R,
    0.0155,
    0.0055
  );

  float d = body;
  float matId = 0.0;
  if (buttons < d) { d = buttons; matId = 1.0; }
  if (camIsland < d) { d = camIsland; matId = 2.0; }
  return vec2(d, matId);
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.0018, 0.0);
  return normalize(vec3(
    mapPhone(p + e.xyy).x - mapPhone(p - e.xyy).x,
    mapPhone(p + e.yxy).x - mapPhone(p - e.yxy).x,
    mapPhone(p + e.yyx).x - mapPhone(p - e.yyx).x
  ));
}

// Clean photography studio softbox environment reflection (overhead key strip + cool/warm side bounce cards)
vec3 sampleStudioEnv(vec3 r) {
  float up = smoothstep(-0.35, 0.85, r.y);
  vec3 sky = mix(vec3(0.24, 0.26, 0.29), vec3(0.84, 0.87, 0.91), up);

  // Primary overhead studio softbox strip
  float softbox1 = smoothstep(0.62, 0.92, dot(r, normalize(vec3(0.35, 0.82, 0.45))));
  // Crisp diagonal studio edge reflection strip (gives brushed CNC silver aluminum authentic sheen)
  float strip = smoothstep(0.76, 0.96, dot(r, normalize(vec3(-0.78, 0.30, 0.54))));
  // Subtle warm side bounce card
  float warmBounce = smoothstep(0.45, 0.92, dot(r, normalize(vec3(0.85, -0.10, -0.50))));
  // Cool rim fill from behind
  float backRim = smoothstep(0.68, 0.94, dot(r, normalize(vec3(-0.25, 0.55, -0.80))));

  vec3 env = sky;
  env += vec3(1.00, 0.99, 0.97) * softbox1 * 0.72;
  env += vec3(0.92, 0.96, 1.00) * strip * 0.58;
  env += vec3(0.96, 0.92, 0.88) * warmBounce * 0.34;
  env += vec3(0.86, 0.92, 1.00) * backRim * 0.46;
  return env;
}

float sampleTriplanarMetal(vec3 pos, vec3 n) {
  if (uHasMetalTex < 0.5) return 0.5;
  vec3 w = abs(n);
  w /= max(w.x + w.y + w.z, 1e-4);
  float gx = texture(uFrameMetalTex, pos.yz * 2.4).r;
  float gy = texture(uFrameMetalTex, pos.xz * 2.4).r;
  float gz = texture(uFrameMetalTex, pos.xy * 2.4).r;
  return gx * w.x + gy * w.y + gz * w.z;
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

void main() {
  float aspect = vSizePx.x / max(1.0, vSizePx.y);
  vec2 ndc = (vUv * 2.0 - 1.0);
  ndc.y = -ndc.y; // top-down vUv -> +Y up
  ndc.x *= aspect;

  // Camera framing tuned so 163.1x77.9mm POCO F7 fills the showcase cleanly with breathing room
  vec3 ro = vec3(0.0, 0.0, 2.98);
  vec3 rd = normalize(vec3(ndc * 0.71, -1.78));

  // Rotate ray into phone local space
  mat2 rYaw = rot2(-uYaw);
  mat2 rPitch = rot2(-uPitch);

  ro.yz = rPitch * ro.yz;
  rd.yz = rPitch * rd.yz;
  ro.xz = rYaw * ro.xz;
  rd.xz = rYaw * rd.xz;

  // Pure floating studio contact drop-shadow beneath the 3D POCO F7 (no overlapping pad over M3 Expressive backdrop)
  vec2 shP = (ndc - vec2(0.0, -0.78)) * vec2(1.72, 7.6);
  float groundShadow = exp(-dot(shP, shP) * 1.85) * (uIsDark > 0.5 ? 0.42 : 0.20);
  vec3 bgOut = vec3(0.04, 0.05, 0.06);
  float bgAlpha = groundShadow * 0.65;

  // Fast bounding sphere reject
  float b = dot(ro, rd);
  float c = dot(ro, ro) - 1.25;
  if (b * b - c < 0.0) {
    if (bgAlpha < 0.003) discard;
    fragColor = vec4(bgOut, bgAlpha);
    return;
  }

  // Crisp 52-step raymarch for razor-sharp CNC aluminum chamfers & protruding camera island
  float t = max(0.0, -b - sqrt(max(0.0, b * b - c)));
  float tMax = -b + sqrt(max(0.0, b * b - c));
  float matId = -1.0;
  for (int i = 0; i < 52; i++) {
    vec3 p = ro + rd * t;
    vec2 res = mapPhone(p);
    if (res.x < 0.0009) {
      matId = res.y;
      break;
    }
    t += res.x * 0.94;
    if (t > tMax) break;
  }

  if (matId < 0.0) {
    if (bgAlpha < 0.003) discard;
    fragColor = vec4(bgOut, bgAlpha);
    return;
  }

  vec3 pos = ro + rd * t;
  vec3 n = calcNormal(pos);
  vec3 v = normalize(-rd);

  // World-space aligned studio 3-point lighting (tracks camera so both Front & Back stay brightly lit!)
  // Transform fixed studio lights into phone local space using the same yaw/pitch rotation
  vec3 keyW = normalize(vec3(0.55, 0.78, 0.85));
  vec3 fillW = normalize(vec3(-0.78, 0.22, 0.62));
  vec3 rimW = normalize(vec3(-0.30, -0.45, -0.84));
  keyW.yz = rPitch * keyW.yz; keyW.xz = rYaw * keyW.xz;
  fillW.yz = rPitch * fillW.yz; fillW.xz = rYaw * fillW.xz;
  rimW.yz = rPitch * rimW.yz; rimW.xz = rYaw * rimW.xz;

  float diffKey = max(dot(n, keyW), 0.0);
  float diffFill = max(dot(n, fillW), 0.0);
  float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.6);
  vec3 halfKey = normalize(keyW + v);
  float specTight = pow(max(dot(n, halfKey), 0.0), 64.0);
  float specBroad = pow(max(dot(n, halfKey), 0.0), 18.0);

  // Transform reflection vector back to camera/studio space for stable studio softbox reflections
  vec3 reflLocal = reflect(-v, n);
  vec3 reflStudio = reflLocal;
  mat2 invYaw = rot2(uYaw);
  mat2 invPitch = rot2(uPitch);
  reflStudio.xz = invYaw * reflStudio.xz;
  reflStudio.yz = invPitch * reflStudio.yz;
  vec3 envCol = sampleStudioEnv(normalize(reflStudio));

  // ---- Material 0 & 1 Default: POCO F7 CNC Brushed Silver Aluminum Frame & Side Keys ----
  float metalGrain = sampleTriplanarMetal(pos, n);
  vec3 silverMetal = mix(vec3(0.68, 0.70, 0.73), vec3(0.84, 0.86, 0.89), metalGrain);

  // Subtle authentic POCO F7 polycarbonate antenna bands on left/right CNC rails
  if (matId < 0.5 && abs(n.x) > 0.75) {
    float band = 1.0 - smoothstep(0.007, 0.011, abs(abs(pos.y) - 0.62));
    silverMetal = mix(silverMetal, vec3(0.56, 0.58, 0.61), band * 0.65);
  }
  // Bottom CNC rail USB-C port & speaker grilles when tilted
  if (matId < 0.5 && n.y < -0.75) {
    float usbc = 1.0 - smoothstep(0.002, 0.005, sdRoundRect2(pos.xz, vec2(0.048, 0.013), 0.008));
    float spk = 0.0;
    for (int s = 0; s < 4; s++) {
      float sx = 0.115 + float(s) * 0.024;
      spk = max(spk, 1.0 - smoothstep(0.003, 0.006, length(pos.xz - vec2(sx, 0.0))));
    }
    silverMetal = mix(silverMetal, vec3(0.10, 0.11, 0.12), max(usbc, spk));
  }

  // PBR metallic aluminum shading (high metalness, low-mid satin roughness)
  vec3 col = silverMetal * (0.28 + 0.42 * diffKey + 0.24 * diffFill)
           + envCol * silverMetal * (0.48 + 0.36 * fresnel)
           + vec3(1.0) * (specTight * 0.34 + specBroad * 0.12);

  // Subtle recessed dark groove framing the side buttons
  if (matId > 0.5 && matId < 1.5) {
    col *= 0.96;
  }

  // ---- Front Face (+Z): Silver CNC Outer Lip + Ultra-Thin Uniform Black Glass Bezels + Live OLED ----
  if (matId < 0.5 && pos.z > BODY_HALF_Z - BODY_BEVEL * 0.5 && n.z > 0.80) {
    float dPerimeter = sdRoundRect2(pos.xy, BODY_HALF, BODY_CORNER_R);
    // Thin brushed silver CNC aluminum outer bezel lip visible around front glass (matches POCO F7 photo)
    float glassMask = 1.0 - smoothstep(-0.003, 0.002, dPerimeter + 0.011);

    // Ultra-thin uniform symmetric black bezel around 6.83" AMOLED screen
    vec2 screenHalf = BODY_HALF - vec2(0.030, 0.032);
    float screenR = BODY_CORNER_R - 0.026;
    float screenSdf = sdRoundRect2(pos.xy, screenHalf, screenR);
    float screenMask = 1.0 - smoothstep(-0.0025, 0.0025, screenSdf);

    // Glossy obsidian front glass bezel with studio softbox sweep
    vec3 glassBezel = vec3(0.032, 0.035, 0.040)
                    + envCol * (0.055 + 0.22 * fresnel)
                    + vec3(1.0) * specTight * 0.18;

    // Subtle micro-slit earpiece speaker embedded at top center of bezel
    float earpiece = 1.0 - smoothstep(-0.0015, 0.0015, sdRoundRect2(pos.xy - vec2(0.0, BODY_HALF.y - 0.020), vec2(0.064, 0.0035), 0.003));
    glassBezel = mix(glassBezel, vec3(0.01, 0.012, 0.015), earpiece * 0.85);

    vec2 screenUv = (pos.xy / (screenHalf * 2.0)) + 0.5;
    vec3 oled = texture(uScreenTex, clamp(screenUv, 0.0, 1.0)).rgb;

    // Realistic anti-reflective Corning Gorilla Glass studio sweep across display
    oled += envCol * (0.022 + 0.08 * fresnel) + vec3(1.0) * specTight * 0.07;

    vec3 frontFace = mix(glassBezel, oled, screenMask);
    col = mix(col, frontFace, glassMask);
  }
  // ---- Rear Face (-Z): Nano Banana POCO F7 Cyber Silver Limited Edition Backplate + GPU Sobel Normal Map ----
  else if (matId < 0.5 && pos.z < -(BODY_HALF_Z - BODY_BEVEL * 0.5) && n.z < -0.80) {
    float dPerimeter = sdRoundRect2(pos.xy, BODY_HALF, BODY_CORNER_R);
    // Keep bright brushed silver CNC aluminum edge frame cleanly framing the Cyber Silver backplate
    float backGlassMask = 1.0 - smoothstep(-0.003, 0.002, dPerimeter + 0.012);

    // Exact UV mapping: ImageBitmap row 0 (v=0) is TOP of photo; looking at rear (-Z), +X is LEFT (u=0)
    vec2 backUv = vec2(
      0.5 - pos.x / (BODY_HALF.x * 2.0),
      0.5 - pos.y / (BODY_HALF.y * 2.0)
    );
    vec2 clampedUv = clamp(backUv, vec2(0.004), vec2(0.996));

    vec3 albedo;
    vec3 bumpedN = n;
    float roughness = 0.34;
    float metalness = 0.45;
    float emissive = 0.0;

    if (uHasBackTex > 0.5) {
      albedo = texture(uBackAlbedoTex, clampedUv).rgb;

      // Pixel-exact GPU Sobel normal perturbation directly from the Nano Banana albedo map
      vec2 texel = vec2(1.0 / 512.0, 1.0 / 910.0);
      float hL = luma(texture(uBackAlbedoTex, clamp(clampedUv - vec2(texel.x, 0.0), 0.002, 0.998)).rgb);
      float hR = luma(texture(uBackAlbedoTex, clamp(clampedUv + vec2(texel.x, 0.0), 0.002, 0.998)).rgb);
      float hD = luma(texture(uBackAlbedoTex, clamp(clampedUv - vec2(0.0, texel.y), 0.002, 0.998)).rgb);
      float hU = luma(texture(uBackAlbedoTex, clamp(clampedUv + vec2(0.0, texel.y), 0.002, 0.998)).rgb);

      // Subtle micro-relief across upper cyber-mecha louvers, dot matrix, and diagonal seams (v < 0.55 is top half)
      float reliefStrength = mix(0.28, 0.75, smoothstep(0.55, 0.36, clampedUv.y));
      // Tangent space on -Z face with top-down V: +u goes along -X, +v goes along -Y
      vec3 bumpGrad = vec3((hR - hL) * reliefStrength, (hU - hD) * reliefStrength, 0.0);
      bumpedN = normalize(n + bumpGrad);

      // Material classification directly from albedo chromaticity & luminance
      float lum = luma(albedo);
      float greenBlade = smoothstep(0.10, 0.24, albedo.g - max(albedo.r, albedo.b));
      float redAccent = smoothstep(0.18, 0.35, albedo.r - max(albedo.g, albedo.b));
      float silverPanel = smoothstep(0.42, 0.65, lum) * (1.0 - greenBlade) * (1.0 - redAccent);

      emissive = greenBlade * 0.85;
      roughness = mix(0.42, 0.26, silverPanel);
      roughness = mix(roughness, 0.14, redAccent);
      metalness = mix(0.32, 0.68, silverPanel);

      // Add subtle bead-blasted metallic micro-sparkle on the frosted Cyber Silver lower glass
      albedo = mix(albedo, albedo * (0.94 + 0.12 * metalGrain), silverPanel * 0.55);
    } else {
      float diagSplit = smoothstep(0.62, 0.65, backUv.y + backUv.x * 0.46);
      albedo = mix(vec3(0.14, 0.15, 0.17), vec3(0.70, 0.72, 0.75), diagSplit);
    }

    float bDiffKey = max(dot(bumpedN, keyW), 0.0);
    float bDiffFill = max(dot(bumpedN, fillW), 0.0);
    float bFresnel = pow(1.0 - max(dot(bumpedN, v), 0.0), 3.4);
    float shininess = mix(96.0, 22.0, roughness);
    float bSpec = pow(max(dot(bumpedN, halfKey), 0.0), shininess);

    vec3 bReflLocal = reflect(-v, bumpedN);
    vec3 bReflStudio = bReflLocal;
    bReflStudio.xz = invYaw * bReflStudio.xz;
    bReflStudio.yz = invPitch * bReflStudio.yz;
    vec3 bEnv = sampleStudioEnv(normalize(bReflStudio));

    // Balanced studio PBR lighting: keeps dark cyber-mecha crisp & Cyber Silver bright metallic
    vec3 diffuseLit = albedo * (0.58 + 0.40 * bDiffKey + 0.20 * bDiffFill);
    vec3 envTint = mix(vec3(1.0), albedo * 1.15, metalness);
    vec3 specLit = bEnv * envTint * (0.14 + 0.26 * metalness + 0.28 * bFresnel)
                 + vec3(1.0) * bSpec * mix(0.38, 0.14, roughness);

    // Subtle contact ambient occlusion around the protruding camera island base
    float dCamAo = sdRoundRect2(pos.xy - CAM_CENTER, CAM_HALF, CAM_CORNER_R);
    float camAo = smoothstep(0.0, 0.045, max(dCamAo, 0.0));
    vec3 backCol = (diffuseLit + specLit * 0.58) * (0.72 + 0.28 * camAo);
    backCol += albedo * emissive;

    col = mix(col, backCol, backGlassMask);
  }
  // ---- Protruding Rear Dual-Camera Pill Island (matId == 2.0) ----
  else if (matId > 1.5) {
    // Check if we're on the flat top lens glass face vs the raised CNC metallic outer bezel wall
    float dCamTop = sdRoundRect2(pos.xy - CAM_CENTER, CAM_HALF, CAM_CORNER_R);
    float topFaceMask = smoothstep(-0.62, -0.88, n.z) * (1.0 - smoothstep(-0.008, -0.002, dCamTop + 0.011));

    // Raised beveled CNC silver-gunmetal metallic outer camera bezel ring
    vec3 ringBase = mix(vec3(0.46, 0.48, 0.51), vec3(0.80, 0.82, 0.86), metalGrain);
    vec3 bezelCol = ringBase * (0.30 + 0.48 * diffKey + 0.22 * diffFill)
                  + envCol * ringBase * (0.52 + 0.36 * fresnel)
                  + vec3(1.0) * specTight * 0.46;

    // Top optical glass surface: pixel-aligned with uBackAlbedoTex so lenses & twin green blades sit flush!
    vec2 backUv = vec2(
      0.5 - pos.x / (BODY_HALF.x * 2.0),
      0.5 - pos.y / (BODY_HALF.y * 2.0)
    );
    vec3 camTex = uHasBackTex > 0.5
      ? texture(uBackAlbedoTex, clamp(backUv, vec2(0.004), vec2(0.996))).rgb
      : vec3(0.08, 0.09, 0.10);

    // Detect the signature POCO F7 glowing emerald diagonal blades for crisp self-emission
    float greenBlade = smoothstep(0.09, 0.22, camTex.g - max(camTex.r, camTex.b));

    // Optical sapphire glass reflection + subtle emerald/indigo AR coating tint on the 2 lens centers
    vec2 lp = pos.xy - CAM_CENTER;
    float dLens1 = length(lp - vec2(0.0, 0.135));
    float dLens2 = length(lp - vec2(0.0, -0.135));
    float minLens = min(dLens1, dLens2);
    float arCoating = (1.0 - smoothstep(0.025, 0.062, minLens)) * 0.22;
    vec3 arTint = vec3(0.18, 0.45, 0.65) * arCoating * (0.3 + specBroad);

    vec3 glassCol = camTex * (0.72 + 0.34 * diffKey + 0.18 * diffFill)
                  + envCol * (0.10 + 0.28 * fresnel)
                  + vec3(1.0) * specTight * 0.38
                  + arTint
                  + camTex * greenBlade * 0.95;

    col = mix(bezelCol, glassCol, topFaceMask);
  }

  fragColor = vec4(col, 1.0);
}
`;

export class PhoneHardwareRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly screenProgram: WebGLProgram;
  private readonly hardwareProgram: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly screenRt: RenderTarget;
  private readonly baseUrl: string;
  private readonly onAssetLoaded?: () => void;

  private readonly backAlbedoTex: WebGLTexture;
  private readonly frameMetalTex: WebGLTexture;
  private hasBackTex = false;
  private hasMetalTex = false;
  private disposed = false;

  private readonly sLoc: Record<string, WebGLUniformLocation | null>;
  private readonly hLoc: Record<string, WebGLUniformLocation | null>;

  constructor(
    gl: WebGL2RenderingContext,
    isSoftware: boolean,
    baseUrl = '',
    onAssetLoaded?: () => void,
  ) {
    this.gl = gl;
    this.baseUrl = baseUrl;
    this.onAssetLoaded = onAssetLoaded;
    this.screenProgram = createProgram(gl, FULLSCREEN_QUAD_VS, PHONE_SCREEN_FS, 'phone-screen');
    this.hardwareProgram = createProgram(gl, RECT_QUAD_VS, PHONE_3D_FS, 'phone-3d');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create Phone VAO');
    this.vao = vao;

    const rtW = isSoftware ? 320 : 480;
    const rtH = isSoftware ? 670 : 1005;
    this.screenRt = createRenderTarget(gl, rtW, rtH, true);

    this.backAlbedoTex = this.createPlaceholderTex(180, 184, 190, gl.CLAMP_TO_EDGE);
    this.frameMetalTex = this.createPlaceholderTex(196, 200, 206, gl.REPEAT);

    this.sLoc = {
      uTime: gl.getUniformLocation(this.screenProgram, 'uTime'),
      uProgress: gl.getUniformLocation(this.screenProgram, 'uProgress'),
      uTiltX: gl.getUniformLocation(this.screenProgram, 'uTiltX'),
      uTiltY: gl.getUniformLocation(this.screenProgram, 'uTiltY'),
      uActiveSeed: gl.getUniformLocation(this.screenProgram, 'uActiveSeed'),
      uHours: gl.getUniformLocation(this.screenProgram, 'uHours'),
      uMinutes: gl.getUniformLocation(this.screenProgram, 'uMinutes'),
      uSurface: gl.getUniformLocation(this.screenProgram, 'uSurface'),
      uSurfaceContainer: gl.getUniformLocation(this.screenProgram, 'uSurfaceContainer'),
      uSurfaceHigh: gl.getUniformLocation(this.screenProgram, 'uSurfaceHigh'),
      uPrimary: gl.getUniformLocation(this.screenProgram, 'uPrimary'),
      uOnPrimary: gl.getUniformLocation(this.screenProgram, 'uOnPrimary'),
      uPrimaryContainer: gl.getUniformLocation(this.screenProgram, 'uPrimaryContainer'),
      uOnPrimaryContainer: gl.getUniformLocation(this.screenProgram, 'uOnPrimaryContainer'),
      uSecondaryContainer: gl.getUniformLocation(this.screenProgram, 'uSecondaryContainer'),
      uTertiary: gl.getUniformLocation(this.screenProgram, 'uTertiary'),
      uOnSurface: gl.getUniformLocation(this.screenProgram, 'uOnSurface'),
      uOnSurfaceVar: gl.getUniformLocation(this.screenProgram, 'uOnSurfaceVar'),
      uSeed0: gl.getUniformLocation(this.screenProgram, 'uSeed0'),
      uSeed1: gl.getUniformLocation(this.screenProgram, 'uSeed1'),
      uSeed2: gl.getUniformLocation(this.screenProgram, 'uSeed2'),
      uSeed3: gl.getUniformLocation(this.screenProgram, 'uSeed3'),
    };

    this.hLoc = {
      uViewport: gl.getUniformLocation(this.hardwareProgram, 'uViewport'),
      uRect: gl.getUniformLocation(this.hardwareProgram, 'uRect'),
      uScreenTex: gl.getUniformLocation(this.hardwareProgram, 'uScreenTex'),
      uBackAlbedoTex: gl.getUniformLocation(this.hardwareProgram, 'uBackAlbedoTex'),
      uFrameMetalTex: gl.getUniformLocation(this.hardwareProgram, 'uFrameMetalTex'),
      uHasBackTex: gl.getUniformLocation(this.hardwareProgram, 'uHasBackTex'),
      uHasMetalTex: gl.getUniformLocation(this.hardwareProgram, 'uHasMetalTex'),
      uYaw: gl.getUniformLocation(this.hardwareProgram, 'uYaw'),
      uPitch: gl.getUniformLocation(this.hardwareProgram, 'uPitch'),
      uTime: gl.getUniformLocation(this.hardwareProgram, 'uTime'),
      uSurface: gl.getUniformLocation(this.hardwareProgram, 'uSurface'),
      uPrimary: gl.getUniformLocation(this.hardwareProgram, 'uPrimary'),
      uPrimaryContainer: gl.getUniformLocation(this.hardwareProgram, 'uPrimaryContainer'),
      uOutline: gl.getUniformLocation(this.hardwareProgram, 'uOutline'),
      uIsDark: gl.getUniformLocation(this.hardwareProgram, 'uIsDark'),
    };

    void this.loadPbrTexture(pocoBackAlbedoUrl, this.backAlbedoTex, gl.CLAMP_TO_EDGE, () => {
      this.hasBackTex = true;
    });
    void this.loadPbrTexture(pocoTitaniumGrainUrl, this.frameMetalTex, gl.REPEAT, () => {
      this.hasMetalTex = true;
    });
  }

  private createPlaceholderTex(r: number, g: number, b: number, wrap: number): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create PBR placeholder texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([r, g, b, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  }

  private resolveUrl(assetUrl: string): string {
    if (/^(https?:|data:|blob:)/i.test(assetUrl)) return assetUrl;
    const base =
      this.baseUrl ||
      (typeof globalThis.location !== 'undefined' ? globalThis.location.href : 'http://localhost:3000/');
    try {
      return new URL(assetUrl, base).href;
    } catch {
      return assetUrl;
    }
  }

  private async loadPbrTexture(
    assetUrl: string,
    targetTex: WebGLTexture,
    wrap: number,
    onReady: () => void,
  ): Promise<void> {
    try {
      const res = await fetch(this.resolveUrl(assetUrl));
      if (!res.ok || this.disposed) return;
      const blob = await res.blob();
      if (this.disposed) return;
      const bitmap = await createImageBitmap(blob);
      if (this.disposed) {
        bitmap.close();
        return;
      }

      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, targetTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);

      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      if (aniso) {
        const maxAniso = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
        gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso || 4));
      }

      gl.bindTexture(gl.TEXTURE_2D, null);
      bitmap.close();
      onReady();
      this.onAssetLoaded?.();
    } catch {
      // Fallback procedural material remains active if texture fetch fails
    }
  }

  public render(
    rect: Rect,
    viewportW: number,
    viewportH: number,
    pixelW: number,
    pixelH: number,
    timeSec: number,
    heroProgress: number,
    yaw: number,
    pitch: number,
    palette: M3Palette,
    currentFbo: WebGLFramebuffer | null,
  ): number {
    const gl = this.gl;
    const now = new Date();
    const activeSeedIdx = Math.max(0, YASVARA_SEEDS.findIndex((s) => s.id === palette.seed));

    // Pass 1: Render live Yasvara / Laras UI into offscreen phone screen FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.screenRt.fbo);
    gl.viewport(0, 0, this.screenRt.width, this.screenRt.height);
    gl.disable(gl.BLEND);

    gl.useProgram(this.screenProgram);
    gl.uniform1f(this.sLoc.uTime, timeSec);
    gl.uniform1f(this.sLoc.uProgress, heroProgress);
    gl.uniform1f(this.sLoc.uTiltX, yaw);
    gl.uniform1f(this.sLoc.uTiltY, pitch);
    gl.uniform1f(this.sLoc.uActiveSeed, activeSeedIdx);
    gl.uniform1f(this.sLoc.uHours, now.getHours());
    gl.uniform1f(this.sLoc.uMinutes, now.getMinutes());
    gl.uniform4fv(this.sLoc.uSurface, palette.surface);
    gl.uniform4fv(this.sLoc.uSurfaceContainer, palette.surfaceContainer);
    gl.uniform4fv(this.sLoc.uSurfaceHigh, palette.surfaceContainerHigh);
    gl.uniform4fv(this.sLoc.uPrimary, palette.primary);
    gl.uniform4fv(this.sLoc.uOnPrimary, palette.onPrimary);
    gl.uniform4fv(this.sLoc.uPrimaryContainer, palette.primaryContainer);
    gl.uniform4fv(this.sLoc.uOnPrimaryContainer, palette.onPrimaryContainer);
    gl.uniform4fv(this.sLoc.uSecondaryContainer, palette.secondaryContainer);
    gl.uniform4fv(this.sLoc.uTertiary, palette.tertiary);
    gl.uniform4fv(this.sLoc.uOnSurface, palette.onSurface);
    gl.uniform4fv(this.sLoc.uOnSurfaceVar, palette.onSurfaceVariant);
    gl.uniform4fv(this.sLoc.uSeed0, YASVARA_SEEDS[0].swatch);
    gl.uniform4fv(this.sLoc.uSeed1, YASVARA_SEEDS[1].swatch);
    gl.uniform4fv(this.sLoc.uSeed2, YASVARA_SEEDS[2].swatch);
    gl.uniform4fv(this.sLoc.uSeed3, YASVARA_SEEDS[3].swatch);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2: Render 3D POCO F7 Cyber Silver hardware sampling live screen FBO + Nano Banana PBR maps
    gl.bindFramebuffer(gl.FRAMEBUFFER, currentFbo);
    gl.viewport(0, 0, pixelW, pixelH);
    gl.enable(gl.BLEND);

    gl.useProgram(this.hardwareProgram);
    gl.uniform2f(this.hLoc.uViewport, viewportW, viewportH);
    gl.uniform4f(this.hLoc.uRect, rect.x, rect.y, rect.w, rect.h);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.screenRt.texture);
    gl.uniform1i(this.hLoc.uScreenTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.backAlbedoTex);
    gl.uniform1i(this.hLoc.uBackAlbedoTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.frameMetalTex);
    gl.uniform1i(this.hLoc.uFrameMetalTex, 2);

    gl.uniform1f(this.hLoc.uHasBackTex, this.hasBackTex ? 1.0 : 0.0);
    gl.uniform1f(this.hLoc.uHasMetalTex, this.hasMetalTex ? 1.0 : 0.0);
    gl.uniform1f(this.hLoc.uYaw, yaw);
    gl.uniform1f(this.hLoc.uPitch, pitch);
    gl.uniform1f(this.hLoc.uTime, timeSec);
    gl.uniform4fv(this.hLoc.uSurface, palette.surface);
    gl.uniform4fv(this.hLoc.uPrimary, palette.primary);
    gl.uniform4fv(this.hLoc.uPrimaryContainer, palette.primaryContainer);
    gl.uniform4fv(this.hLoc.uOutline, palette.outline);
    gl.uniform1f(this.hLoc.uIsDark, palette.mode === 'dark' ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    return 2;
  }

  public dispose(): void {
    this.disposed = true;
    destroyRenderTarget(this.gl, this.screenRt);
    this.gl.deleteTexture(this.backAlbedoTex);
    this.gl.deleteTexture(this.frameMetalTex);
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.screenProgram);
    this.gl.deleteProgram(this.hardwareProgram);
  }
}
