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

// Clean rounded geometric 7-segment digit SDF for crisp lockscreen clock
float sdDigit(vec2 p, int d) {
  // Segments: 0=top, 1=tr, 2=br, 3=bot, 4=bl, 5=tl, 6=mid
  int mask = 0;
  if (d == 0) mask = 63;
  else if (d == 1) mask = 6;
  else if (d == 2) mask = 91;
  else if (d == 3) mask = 79;
  else if (d == 4) mask = 102;
  else if (d == 5) mask = 109;
  else if (d == 6) mask = 125;
  else if (d == 7) mask = 7;
  else if (d == 8) mask = 127;
  else if (d == 9) mask = 111;

  float w = 0.28, h = 0.48, th = 0.075;
  float res = 1e4;
  if ((mask & 1) != 0) res = min(res, sdSegment(p, vec2(-w, h), vec2(w, h)) - th);
  if ((mask & 2) != 0) res = min(res, sdSegment(p, vec2(w, h), vec2(w, 0.0)) - th);
  if ((mask & 4) != 0) res = min(res, sdSegment(p, vec2(w, 0.0), vec2(w, -h)) - th);
  if ((mask & 8) != 0) res = min(res, sdSegment(p, vec2(-w, -h), vec2(w, -h)) - th);
  if ((mask & 16) != 0) res = min(res, sdSegment(p, vec2(-w, 0.0), vec2(-w, -h)) - th);
  if ((mask & 32) != 0) res = min(res, sdSegment(p, vec2(-w, h), vec2(-w, 0.0)) - th);
  if ((mask & 64) != 0) res = min(res, sdSegment(p, vec2(-w, 0.0), vec2(w, 0.0)) - th);
  return res;
}

vec3 renderLockscreen(vec2 uv) {
  // Subtle Nusantara sky & depth-segmented volcanic ridge parallax
  vec2 par = vec2(uTiltX, uTiltY) * 0.04;
  vec3 skyTop = mix(uPrimaryContainer.rgb, uSurface.rgb, 0.52);
  vec3 skyBot = mix(uSurface.rgb, uSecondaryContainer.rgb, 0.45);
  vec3 col = mix(skyBot, skyTop, smoothstep(0.15, 0.95, uv.y));

  // Distant sun/celestial tonal disc
  float disc = 1.0 - smoothstep(0.14, 0.148, length((uv - vec2(0.5 + par.x * 0.4, 0.72 + par.y * 0.3)) * vec2(0.52, 1.0)));
  col = mix(col, mix(uTertiary.rgb, uPrimary.rgb, 0.45), disc * 0.32);

  // Far mountain layer (background plane)
  float mFar = 0.42 + 0.085 * sin(uv.x * 5.2 + 0.7 + par.x * 2.0) + 0.04 * cos(uv.x * 11.5 - 0.5);
  float farMask = 1.0 - smoothstep(mFar - 0.004, mFar + 0.004, uv.y);
  col = mix(col, mix(uPrimaryContainer.rgb, uSurfaceContainer.rgb, 0.45), farMask);

  // Big M3 Expressive Depth Clock (sandwiched behind foreground ridge!)
  int h1 = int(floor(uHours / 10.0));
  int h2 = int(mod(floor(uHours), 10.0));
  int m1 = int(floor(uMinutes / 10.0));
  int m2 = int(mod(floor(uMinutes), 10.0));

  vec2 cp = (uv - vec2(0.5, 0.67)) * vec2(1.0, 2.15);
  float dClock = 1e4;
  float sc = 0.21;
  dClock = min(dClock, sdDigit((cp - vec2(-0.18, 0.16)) / sc, h1) * sc);
  dClock = min(dClock, sdDigit((cp - vec2( 0.18, 0.16)) / sc, h2) * sc);
  dClock = min(dClock, sdDigit((cp - vec2(-0.18, -0.18)) / sc, m1) * sc);
  dClock = min(dClock, sdDigit((cp - vec2( 0.18, -0.18)) / sc, m2) * sc);
  float clockMask = 1.0 - smoothstep(-0.004, 0.004, dClock);
  col = mix(col, uPrimary.rgb, clockMask * 0.96);

  // Foreground depth-segmented ridge (LiteRT depth mask overlaps lower clock edge!)
  float mNear = 0.34 + 0.145 * exp(-pow((uv.x - 0.52 + par.x * 0.7) * 3.8, 2.0))
                     + 0.055 * sin(uv.x * 8.0 + 1.8 + par.x * 4.0);
  float nearMask = 1.0 - smoothstep(mNear - 0.003, mNear + 0.003, uv.y);
  vec3 ridgeCol = mix(uSurface.rgb, uPrimaryContainer.rgb, 0.30);
  col = mix(col, ridgeCol, nearMask);

  // Subtle rim highlight along segmented edge
  float rim = exp(-abs(uv.y - mNear) * 190.0);
  col = mix(col, uPrimary.rgb, rim * 0.38);

  // Date capsule pill near top
  float datePill = 1.0 - smoothstep(-0.003, 0.003, sdBox((uv - vec2(0.5, 0.865)) * vec2(0.52, 1.0), vec2(0.16, 0.022), 0.022));
  col = mix(col, uSurfaceHigh.rgb, datePill * 0.85);
  // Subtle placeholder bars inside date pill
  float dBar = 1.0 - smoothstep(-0.002, 0.002, sdBox((uv - vec2(0.5, 0.865)) * vec2(0.52, 1.0), vec2(0.095, 0.0045), 0.004));
  col = mix(col, uOnSurface.rgb, dBar * 0.72);

  // Bottom fingerprint / unlock glyph ring
  vec2 fpP = (uv - vec2(0.5, 0.13)) * vec2(0.52, 1.0);
  float fpOuter = abs(length(fpP) - 0.042) - 0.004;
  float fpInner = abs(length(fpP) - 0.024) - 0.0035;
  float fpMask = 1.0 - smoothstep(-0.002, 0.002, min(fpOuter, fpInner));
  col = mix(col, uPrimary.rgb, fpMask * 0.85);

  return col;
}

vec3 renderLarasHome(vec2 uv) {
  vec3 col = uSurface.rgb;
  vec2 p = vec2(uv.x * 0.52, uv.y);

  // Top Laras Expressive Header card
  float hdr = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.26, 0.80), vec2(0.21, 0.072), 0.032));
  col = mix(col, uPrimaryContainer.rgb, hdr);
  // Header title bar & subtitle bar
  float t1 = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.19, 0.822), vec2(0.088, 0.009), 0.005));
  float t2 = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.215, 0.785), vec2(0.112, 0.0055), 0.003));
  col = mix(col, uOnPrimaryContainer.rgb, t1 * 0.90 + t2 * 0.55);
  // Header clover glyph on right
  vec2 gP = (p - vec2(0.405, 0.80)) * 22.0;
  float gAng = atan(gP.y, gP.x);
  float gClover = 1.0 - smoothstep(-0.06, 0.06, length(gP) - (0.76 + 0.16 * cos(4.0 * gAng + uTime * 0.6)));
  col = mix(col, uPrimary.rgb, gClover * 0.92);

  // 2x2 Bento tiles: Integrity, Akar, Padat, Lelap
  vec2 centers[4];
  centers[0] = vec2(0.152, 0.585);
  centers[1] = vec2(0.368, 0.585);
  centers[2] = vec2(0.152, 0.375);
  centers[3] = vec2(0.368, 0.375);

  for (int i = 0; i < 4; i++) {
    vec2 c = centers[i];
    float tile = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - c, vec2(0.098, 0.092), 0.030));
    vec3 tileCol = (i == 0 || i == 3) ? uSurfaceContainer.rgb : uSurfaceHigh.rgb;
    col = mix(col, tileCol, tile);

    // Tile accent indicator shape
    vec2 ic = p - (c + vec2(-0.045, 0.036));
    float badge = 1.0 - smoothstep(-0.002, 0.002, length(ic) - 0.025);
    vec3 badgeCol = (i == 0) ? uPrimary.rgb : (i == 1) ? uTertiary.rgb : uPrimaryContainer.rgb;
    col = mix(col, badgeCol, badge);

    // Tile bar lines (title + compact metric bar)
    float l1 = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - (c + vec2(-0.012, -0.024)), vec2(0.056, 0.0065), 0.004));
    float l2 = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - (c + vec2(-0.026, -0.050)), vec2(0.042, 0.0045), 0.003));
    col = mix(col, uOnSurface.rgb, l1 * 0.85);
    col = mix(col, uOnSurfaceVar.rgb, l2 * 0.65);
  }

  // Bottom Pasang CoW OTA progress strip
  float otaCard = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.26, 0.195), vec2(0.21, 0.058), 0.026));
  col = mix(col, uSecondaryContainer.rgb, otaCard);
  float track = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.26, 0.175), vec2(0.17, 0.008), 0.004));
  float progW = 0.08 + 0.08 * (0.5 + 0.5 * sin(uTime * 1.1));
  float fill = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.09 + progW, 0.175), vec2(progW, 0.008), 0.004));
  col = mix(col, uSurface.rgb, track * 0.5);
  col = mix(col, uPrimary.rgb, fill);

  return col;
}

vec3 renderIntegrityAndTheme(vec2 uv) {
  vec3 col = uSurface.rgb;
  vec2 p = vec2(uv.x * 0.52, uv.y);

  // Hardware Attestation Verified Hero Card
  float card = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.26, 0.69), vec2(0.21, 0.155), 0.036));
  col = mix(col, uSurfaceContainer.rgb, card);

  // 3-node Certificate Chain (Root -> Interm -> Leaf)
  vec2 n0 = vec2(0.135, 0.735);
  vec2 n1 = vec2(0.260, 0.735);
  vec2 n2 = vec2(0.385, 0.735);
  float link = min(sdSegment(p, n0, n1), sdSegment(p, n1, n2)) - 0.0045;
  col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-0.002, 0.002, link)) * 0.6);

  // Traveling attestation verification pulse
  float pulseX = mix(0.135, 0.385, fract(uTime * 0.45));
  float pulse = exp(-pow(length(p - vec2(pulseX, 0.735)) * 42.0, 2.0));
  col = mix(col, uTertiary.rgb, pulse * 0.9);

  for (int i = 0; i < 3; i++) {
    vec2 nc = (i == 0) ? n0 : (i == 1) ? n1 : n2;
    float dN = length(p - nc) - 0.028;
    float nMask = 1.0 - smoothstep(-0.002, 0.002, dN);
    col = mix(col, uPrimary.rgb, nMask);
    float core = 1.0 - smoothstep(-0.002, 0.002, length(p - nc) - 0.011);
    col = mix(col, uOnPrimary.rgb, core);
  }

  // Verified status bar inside card
  float vPill = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.26, 0.615), vec2(0.15, 0.026), 0.022));
  col = mix(col, uPrimaryContainer.rgb, vPill);
  float vBar = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.26, 0.615), vec2(0.088, 0.006), 0.003));
  col = mix(col, uOnPrimaryContainer.rgb, vBar * 0.9);

  // Dynamic Material You Nusantara Palette Card
  float palCard = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.26, 0.35), vec2(0.21, 0.145), 0.036));
  col = mix(col, uSurfaceHigh.rgb, palCard);

  // 4 Nusantara seed swatches reacting live to active seed
  vec4 seeds[4];
  seeds[0] = uSeed0;
  seeds[1] = uSeed1;
  seeds[2] = uSeed2;
  seeds[3] = uSeed3;

  for (int i = 0; i < 4; i++) {
    vec2 sc = vec2(0.125 + float(i) * 0.09, 0.375);
    bool isSelected = abs(float(i) - uActiveSeed) < 0.4;
    float r = isSelected ? 0.032 : 0.025;
    float dotM = 1.0 - smoothstep(-0.002, 0.002, length(p - sc) - r);
    col = mix(col, seeds[i].rgb, dotM);
    if (isSelected) {
      float ring = abs(length(p - sc) - 0.040) - 0.0035;
      col = mix(col, uPrimary.rgb, 1.0 - smoothstep(-0.002, 0.002, ring));
    }
  }

  // Tonal ramp strip below swatches
  for (int i = 0; i < 5; i++) {
    vec2 bc = vec2(0.112 + float(i) * 0.074, 0.275);
    float sw = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - bc, vec2(0.030, 0.024), 0.010));
    vec3 cStep = mix(uPrimary.rgb, uPrimaryContainer.rgb, float(i) * 0.24);
    col = mix(col, cStep, sw);
  }

  return col;
}

void main() {
  // Smooth morph between the 3 live phone UI states based on Act 1 scroll progress
  float w1 = smoothstep(0.30, 0.42, uProgress);
  float w2 = smoothstep(0.66, 0.78, uProgress);

  vec3 col = renderLockscreen(vUv);
  if (w1 > 0.001) {
    col = mix(col, renderLarasHome(vUv), w1);
  }
  if (w2 > 0.001) {
    col = mix(col, renderIntegrityAndTheme(vUv), w2);
  }

  // Top-center POCO F7 status bar & punch-hole camera cutout
  vec2 p = vec2(vUv.x * 0.52, vUv.y);
  float punch = 1.0 - smoothstep(-0.002, 0.002, length(p - vec2(0.26, 0.962)) - 0.0145);
  col = mix(col, vec3(0.025, 0.028, 0.032), punch);

  // Subtle status signal & battery ticks
  float bat = 1.0 - smoothstep(-0.0015, 0.0015, sdBox(p - vec2(0.445, 0.962), vec2(0.018, 0.007), 0.003));
  float sig = 1.0 - smoothstep(-0.0015, 0.0015, sdBox(p - vec2(0.080, 0.962), vec2(0.022, 0.005), 0.0025));
  col = mix(col, uOnSurface.rgb, (bat + sig) * 0.72);

  // Bottom Android 16 gesture pill
  float navPill = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(0.26, 0.032), vec2(0.072, 0.0055), 0.005));
  col = mix(col, uOnSurface.rgb, navPill * 0.65);

  fragColor = vec4(col, 1.0);
}
`;

/**
 * Custom 3D Analytic Raymarched POCO F7 Hardware Model Shader (zero Three.js!)
 * Renders chamfered titanium frame, ultra-thin symmetric bezels, right-side volume/power keys,
 * rear camera island when rotated, and live FBO screen texture with Fresnel glass reflection.
 */
const PHONE_3D_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vSizePx;

uniform sampler2D uScreenTex;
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

float sdRoundBox3(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

// POCO F7 proportions: height ~1.72, width ~0.82, thickness ~0.095
const vec3 BODY_HALF = vec3(0.405, 0.855, 0.044);
const float BODY_BEVEL = 0.055;

vec2 mapPhone(vec3 p) {
  // 1: Main chassis
  float body = sdRoundBox3(p, BODY_HALF - vec3(BODY_BEVEL, BODY_BEVEL, 0.014), 0.055);
  // 2: Right-side volume rocker & power button
  float volBtn = sdRoundBox3(p - vec3(0.415, 0.24, 0.0), vec3(0.012, 0.14, 0.016), 0.006);
  float pwrBtn = sdRoundBox3(p - vec3(0.415, -0.02, 0.0), vec3(0.012, 0.068, 0.016), 0.006);
  float buttons = min(volBtn, pwrBtn);

  // 3: Rear camera island (vertical dual-lens pill on top-left rear)
  float camIsland = sdRoundBox3(p - vec3(-0.18, 0.48, -0.064), vec3(0.115, 0.24, 0.024), 0.036);

  float d = body;
  float matId = 0.0;
  if (buttons < d) { d = buttons; matId = 1.0; }
  if (camIsland < d) { d = camIsland; matId = 2.0; }
  return vec2(d, matId);
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.0025, 0.0);
  return normalize(vec3(
    mapPhone(p + e.xyy).x - mapPhone(p - e.xyy).x,
    mapPhone(p + e.yxy).x - mapPhone(p - e.yxy).x,
    mapPhone(p + e.yyx).x - mapPhone(p - e.yyx).x
  ));
}

void main() {
  float aspect = vSizePx.x / max(1.0, vSizePx.y);
  vec2 ndc = (vUv * 2.0 - 1.0);
  ndc.y = -ndc.y; // top-down vUv -> +Y up
  ndc.x *= aspect;

  // Camera framing
  vec3 ro = vec3(0.0, 0.0, 3.05);
  vec3 rd = normalize(vec3(ndc * 0.72, -1.78));

  // Rotate ray into phone local space
  mat2 rYaw = rot2(-uYaw);
  mat2 rPitch = rot2(-uPitch);

  ro.yz = rPitch * ro.yz;
  rd.yz = rPitch * rd.yz;
  ro.xz = rYaw * ro.xz;
  rd.xz = rYaw * rd.xz;

  // Ambient studio floor halo behind device (smoothly feathered to 0 before quad edges)
  float edgeFade = smoothstep(1.0, 0.42, max(abs(vUv.x * 2.0 - 1.0), abs(vUv.y * 2.0 - 1.0)));
  float haloD = length(ndc * vec2(1.0, 0.85));
  float halo = exp(-haloD * haloD * 2.4) * edgeFade;
  vec3 ambientBackdrop = mix(uPrimaryContainer.rgb, uPrimary.rgb, 0.28);

  // Fast bounding sphere reject
  float b = dot(ro, rd);
  float c = dot(ro, ro) - 1.45;
  if (b * b - c < 0.0) {
    float a = halo * (uIsDark > 0.5 ? 0.18 : 0.14);
    if (a < 0.002) discard;
    fragColor = vec4(ambientBackdrop, a);
    return;
  }

  // Tight 36-step raymarch for crisp chamfered hardware
  float t = max(0.0, -b - sqrt(max(0.0, b * b - c)));
  float tMax = -b + sqrt(max(0.0, b * b - c));
  float matId = -1.0;
  for (int i = 0; i < 36; i++) {
    vec3 p = ro + rd * t;
    vec2 res = mapPhone(p);
    if (res.x < 0.0012) {
      matId = res.y;
      break;
    }
    t += res.x * 0.92;
    if (t > tMax) break;
  }

  if (matId < 0.0) {
    float a = halo * (uIsDark > 0.5 ? 0.18 : 0.14);
    if (a < 0.002) discard;
    fragColor = vec4(ambientBackdrop, a);
    return;
  }

  vec3 pos = ro + rd * t;
  vec3 n = calcNormal(pos);
  vec3 v = normalize(-rd);

  // Studio 3-point lighting (warm key, cool fill, crisp rim)
  vec3 keyDir = normalize(vec3(0.65, 0.82, 0.95));
  vec3 fillDir = normalize(vec3(-0.8, 0.25, 0.6));
  vec3 rimDir = normalize(vec3(-0.35, -0.5, -0.85));

  float diffKey = max(dot(n, keyDir), 0.0);
  float diffFill = max(dot(n, fillDir), 0.0);
  float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.2);
  vec3 halfV = normalize(keyDir + v);
  float spec = pow(max(dot(n, halfV), 0.0), 42.0);
  float rim = pow(max(dot(n, rimDir), 0.0), 2.5);

  // Brushed titanium-slate chassis frame material
  vec3 frameBase = mix(vec3(0.22, 0.24, 0.26), uPrimaryContainer.rgb, 0.22);
  vec3 col = frameBase * (0.34 + 0.58 * diffKey + 0.22 * diffFill)
           + vec3(0.95, 0.97, 1.0) * spec * 0.45
           + uPrimary.rgb * (fresnel * 0.28 + rim * 0.22);

  // Front glass OLED screen (+Z face)
  if (matId < 0.5 && pos.z > 0.048 && n.z > 0.72) {
    // Symmetric ultra-thin POCO F7 bezel dimensions
    vec2 screenHalf = vec2(0.372, 0.822);
    vec2 sp = pos.xy;
    vec2 q = abs(sp) - (screenHalf - vec2(0.064));
    float screenSdf = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.064;

    // Bezel glass black border
    vec3 glassBlack = vec3(0.032, 0.036, 0.042) + vec3(0.8, 0.88, 0.95) * (spec * 0.26 + fresnel * 0.14);
    float screenMask = 1.0 - smoothstep(-0.004, 0.004, screenSdf);

    vec2 screenUv = (sp / (screenHalf * 2.0)) + 0.5;
    vec3 oled = texture(uScreenTex, clamp(screenUv, 0.0, 1.0)).rgb;

    // Subtle diagonal glass specular reflection over OLED
    float glassGlint = smoothstep(0.65, 1.0, dot(normalize(vec2(0.7, 0.7)), sp * 1.15 + vec2(0.15))) * 0.06;
    oled += vec3(1.0) * (spec * 0.14 + fresnel * 0.09 + glassGlint);

    col = mix(glassBlack, oled, screenMask);
  } else if (matId < 0.5 && pos.z < -0.048 && n.z < -0.72) {
    // Rear satin matte back panel
    vec3 backBase = mix(vec3(0.11, 0.13, 0.15), uPrimaryContainer.rgb, 0.34);
    col = backBase * (0.42 + 0.52 * diffKey + 0.25 * diffFill) + uPrimary.rgb * fresnel * 0.24;
    // Subtle Yasvara emblem etch on lower rear center
    float logoD = abs(length((pos.xy - vec2(0.0, -0.35)) * vec2(1.0, 1.0)) - 0.055) - 0.006;
    col = mix(col, uPrimary.rgb, (1.0 - smoothstep(-0.003, 0.003, logoD)) * 0.32);
  } else if (matId > 1.5) {
    // Rear camera island with dual optical lenses
    vec2 lp = pos.xy - vec2(-0.18, 0.48);
    float lens1 = length(lp - vec2(0.0, 0.095));
    float lens2 = length(lp - vec2(0.0, -0.095));
    float minL = min(lens1, lens2);
    float ringM = 1.0 - smoothstep(0.068, 0.074, minL);
    float glassM = 1.0 - smoothstep(0.050, 0.056, minL);
    vec3 islandCol = vec3(0.09, 0.10, 0.11) * (0.5 + 0.5 * diffKey) + spec * 0.35;
    islandCol = mix(islandCol, uPrimary.rgb * 0.75, ringM * (1.0 - glassM));
    islandCol = mix(islandCol, vec3(0.02, 0.03, 0.05) + vec3(0.35, 0.55, 0.75) * spec * 0.8, glassM);
    col = islandCol;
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

  private readonly sLoc: Record<string, WebGLUniformLocation | null>;
  private readonly hLoc: Record<string, WebGLUniformLocation | null>;

  constructor(gl: WebGL2RenderingContext, isSoftware: boolean) {
    this.gl = gl;
    this.screenProgram = createProgram(gl, FULLSCREEN_QUAD_VS, PHONE_SCREEN_FS, 'phone-screen');
    this.hardwareProgram = createProgram(gl, RECT_QUAD_VS, PHONE_3D_FS, 'phone-3d');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create Phone VAO');
    this.vao = vao;

    const rtW = isSoftware ? 320 : 480;
    const rtH = isSoftware ? 680 : 1020;
    this.screenRt = createRenderTarget(gl, rtW, rtH, true);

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
      uYaw: gl.getUniformLocation(this.hardwareProgram, 'uYaw'),
      uPitch: gl.getUniformLocation(this.hardwareProgram, 'uPitch'),
      uTime: gl.getUniformLocation(this.hardwareProgram, 'uTime'),
      uSurface: gl.getUniformLocation(this.hardwareProgram, 'uSurface'),
      uPrimary: gl.getUniformLocation(this.hardwareProgram, 'uPrimary'),
      uPrimaryContainer: gl.getUniformLocation(this.hardwareProgram, 'uPrimaryContainer'),
      uOutline: gl.getUniformLocation(this.hardwareProgram, 'uOutline'),
      uIsDark: gl.getUniformLocation(this.hardwareProgram, 'uIsDark'),
    };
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

    // Pass 2: Render 3D POCO F7 hardware sampling the live FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, currentFbo);
    gl.viewport(0, 0, pixelW, pixelH);
    gl.enable(gl.BLEND);

    gl.useProgram(this.hardwareProgram);
    gl.uniform2f(this.hLoc.uViewport, viewportW, viewportH);
    gl.uniform4f(this.hLoc.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.screenRt.texture);
    gl.uniform1i(this.hLoc.uScreenTex, 0);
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
    destroyRenderTarget(this.gl, this.screenRt);
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.screenProgram);
    this.gl.deleteProgram(this.hardwareProgram);
  }
}
