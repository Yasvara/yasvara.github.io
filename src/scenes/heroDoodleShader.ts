import { createProgram } from '../engine/glUtils';
import { HeroDoodleBounds, resolveHeroDoodleGlassConfig } from '../engine/heroDoodle';
import { KacaArchetype } from '../engine/kacaEngine';
import type { M3Palette } from '../engine/m3Color';

const DOODLE_VS = `#version 300 es
precision highp float;

uniform vec2 uViewport;
uniform vec4 uRect; // x, y, w, h in CSS pixels

out vec2 vLocalPx;
out vec2 vScreenPx;
out vec2 vUv;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  vUv = corner;
  vLocalPx = corner * uRect.zw;
  vec2 screenPx = uRect.xy + vLocalPx;
  vScreenPx = screenPx;
  vec2 ndc = vec2(
    (screenPx.x / max(uViewport.x, 1.0)) * 2.0 - 1.0,
    1.0 - (screenPx.y / max(uViewport.y, 1.0)) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const DOODLE_FS = `#version 300 es
precision highp float;

in vec2 vLocalPx;
in vec2 vScreenPx;
in vec2 vUv;

uniform vec2 uViewport;
uniform vec2 uSize;      // w, h in CSS px
uniform vec4 uAnchors;   // wordmarkLeftPx, wordmarkRightPx, wordmarkMidYPx, wordmarkBottomPx
uniform vec4 uMotion;    // (spinAngle, wavePhase, morphValue 0..3, hover 0..1)
uniform vec4 uPulse;     // (pulseAge, originX 0..1, originY 0..1, fontSizePx)
uniform vec2 uCursor;    // damped cursor norm (-1..1, -1..1)
uniform float uIsDark;

uniform vec4 uPrimary;
uniform vec4 uPrimaryContainer;
uniform vec4 uSecondary;
uniform vec4 uSecondaryContainer;
uniform vec4 uTertiary;
uniform vec4 uTertiaryContainer;

uniform sampler2D uBackdropSharp;
uniform sampler2D uBackdropBlur;
uniform vec4 uKacaGlass; // (shaderPath, glassMix, refractionPx, dispersion)
uniform vec4 uKacaStyle; // (rimIntensity, frostBlurMix, tintStrength, hasBackdrop)

out vec4 fragColor;

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Analytical quadratic Bezier distance for M3 Expressive kinetic motion arcs & flourishes
float sdBezier(vec2 pos, vec2 A, vec2 B, vec2 C) {
  vec2 a = B - A;
  vec2 b = A - 2.0 * B + C;
  vec2 c = a * 2.0;
  vec2 d = A - pos;
  float kk = 1.0 / max(dot(b, b), 1e-6);
  float kx = kk * dot(a, b);
  float ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0;
  float kz = kk * dot(d, a);
  float res = 0.0;
  float p = ky - kx * kx;
  float p3 = p * p * p;
  float q = kx * (2.0 * kx * kx - 3.0 * ky) + kz;
  float h = q * q + 4.0 * p3;
  if (h >= 0.0) {
    h = sqrt(h);
    vec2 x = (vec2(h, -h) - q) * 0.5;
    vec2 uv = sign(x) * pow(abs(x), vec2(1.0 / 3.0));
    float t = clamp(uv.x + uv.y - kx, 0.0, 1.0);
    vec2 g = d + (c + b * t) * t;
    res = dot(g, g);
  } else {
    float z = sqrt(-p);
    float v = acos(clamp(q / (p * z * 2.0), -1.0, 1.0)) / 3.0;
    float m = cos(v);
    float n = sin(v) * 1.732050808;
    vec3 t = clamp(vec3(m + m, -n - m, n - m) * z - kx, 0.0, 1.0);
    vec2 g0 = d + (c + b * t.x) * t.x;
    vec2 g1 = d + (c + b * t.y) * t.y;
    res = min(dot(g0, g0), dot(g1, g1));
  }
  return sqrt(res);
}

// 4-state continuous Material 3 Expressive sculptural shape morpher:
// 0 = 8-lobe Scallop Cookie, 1 = 4-petal Clover, 2 = 12-lobe Sunny Burst, 3 = Soft Arch Squircle
float sdM3ExpressiveMorph(vec2 p, float r, float morph) {
  vec2 q = p / max(r, 1.0);
  float ang = atan(q.y, q.x);
  float len = length(q);

  float dScallop = (len - (0.87 + 0.115 * cos(8.0 * ang))) * r;
  float dClover  = (len - (0.82 + 0.180 * cos(4.0 * ang))) * r;
  float dSunny   = (len - (0.89 + 0.095 * cos(12.0 * ang))) * r;
  vec2 aq = abs(q);
  float dSquircle = (pow(pow(aq.x, 3.6) + pow(aq.y, 3.6), 1.0 / 3.6) - 0.92) * r;

  float m = mod(morph, 4.0);
  if (m < 1.0) return mix(dScallop, dClover, smoothstep(0.0, 1.0, m));
  if (m < 2.0) return mix(dClover, dSunny, smoothstep(0.0, 1.0, m - 1.0));
  if (m < 3.0) return mix(dSunny, dSquircle, smoothstep(0.0, 1.0, m - 2.0));
  return mix(dSquircle, dScallop, smoothstep(0.0, 1.0, m - 3.0));
}

// Crisp concave 4-point Material 3 Expressive Sparkle Star
float sdStar4(vec2 p, float r) {
  vec2 q = abs(p) / max(r, 1.0);
  float d = (pow(q.x, 0.56) + pow(q.y, 0.56) - 1.0) * r * 0.62;
  return max(d, length(p) - r * 1.04);
}

// Blend premultiplied-style over
vec4 overCol(vec4 dst, vec3 srcRgb, float srcA) {
  float a = clamp(srcA, 0.0, 1.0);
  float outA = a + dst.a * (1.0 - a);
  if (outA < 0.0001) return vec4(0.0);
  vec3 outRgb = (srcRgb * a + dst.rgb * dst.a * (1.0 - a)) / outA;
  return vec4(outRgb, outA);
}

vec3 sampleBackdropCauchy(vec2 uv, vec2 refrUv, vec2 dispUv, float blurMix) {
  vec2 uvR = clamp(uv + refrUv + dispUv, vec2(0.001), vec2(0.999));
  vec2 uvG = clamp(uv + refrUv,          vec2(0.001), vec2(0.999));
  vec2 uvB = clamp(uv + refrUv - dispUv, vec2(0.001), vec2(0.999));

  vec3 sharp = vec3(
    texture(uBackdropSharp, uvR).r,
    texture(uBackdropSharp, uvG).g,
    texture(uBackdropSharp, uvB).b
  );
  if (blurMix < 0.02) return sharp;

  vec3 blurred = vec3(
    texture(uBackdropBlur, uvR).r,
    texture(uBackdropBlur, uvG).g,
    texture(uBackdropBlur, uvB).b
  );
  return mix(sharp, blurred, blurMix);
}

// Composite an M3E sculptural ornament either as flat matte M3E (Stock AOSP) or authentic
// optical Kaca Glass (Borosilicate Liquid Glass / Prismatic Crown / Frosted Haze / HyperFrost / Acrylic).
vec4 compositeOrnament(
  vec4 dst,
  float d,
  float bevelW,
  vec3 flatFillRgb,
  float flatFillA,
  vec3 flatStrokeRgb,
  float flatStrokeA,
  float strokeWidth,
  vec3 glassTintRgb,
  vec3 glassAccentRgb,
  float glassBodyOpacity,
  vec2 invVp,
  vec2 screenUv,
  vec2 lightDir
) {
  // Compute SDF screen-space normal in uniform control flow BEFORE any fragment branch
  vec2 rawGrad = vec2(dFdx(d), -dFdy(d));
  float gradLen = length(rawGrad);
  vec2 normal = gradLen > 1e-4 ? (rawGrad / gradLen) : vec2(0.0, -1.0);

  float fillMask = 1.0 - smoothstep(-0.85, 0.85, d);
  float glassMix = uKacaGlass.y;

  // Stock AOSP / Off: pure crisp matte Material 3 Expressive aesthetic
  if (glassMix < 0.01) {
    dst = overCol(dst, flatFillRgb, fillMask * flatFillA);
    if (flatStrokeA > 0.001) {
      float strokeMask = 1.0 - smoothstep(0.0, strokeWidth, abs(d + 0.6));
      dst = overCol(dst, flatStrokeRgb, strokeMask * flatStrokeA);
    }
    return dst;
  }

  // Soft optical caustic drop-shadow just outside the glass charm so clear glass pops off bright backdrops
  float shadowDist = d - 0.5;
  float shadowAlpha = (1.0 - smoothstep(0.0, max(5.5, bevelW * 0.72), max(shadowDist, 0.0)))
    * smoothstep(-1.0, 1.5, d)
    * (uIsDark > 0.5 ? 0.26 : 0.13)
    * glassBodyOpacity;
  vec3 shadowRgb = uIsDark > 0.5 ? vec3(0.01, 0.03, 0.04) : mix(glassAccentRgb * 0.42, vec3(0.14, 0.20, 0.22), 0.55);
  dst = overCol(dst, shadowRgb, shadowAlpha);

  if (fillMask <= 0.001) return dst;

  float distFromEdge = max(-d, 0.0);
  float tBevel = clamp(distFromEdge / max(bevelW, 2.5), 0.0, 1.0);
  float uBevel = 1.0 - tBevel;
  float smoothU = uBevel * uBevel * (3.0 - 2.0 * uBevel);
  float bevelCurve = pow(smoothU, 1.18);

  // 3D curved borosilicate meniscus normal
  vec2 nXY = normal * (bevelCurve * 0.86);
  float nXY2 = min(dot(nXY, nXY), 0.90);
  vec3 N = vec3(nXY, sqrt(1.0 - nXY2));
  vec3 V = vec3(0.0, 0.0, 1.0);
  float cosTheta = clamp(N.z, 0.0, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - cosTheta, 3.8);

  // Snell's law refraction through Schott Borofloat 33 (IOR 1.474 -> eta = 0.6784)
  vec3 refrRay = refract(-V, N, 0.6784);
  vec2 refrPx = (refrRay.xy / max(abs(refrRay.z), 0.36)) * uKacaGlass.z;
  vec2 refrUv = vec2(refrPx.x * invVp.x, -refrPx.y * invVp.y);

  // Chromatic Cauchy prism dispersion concentrated cleanly on curved bevel lobes
  float dispAmt = uKacaGlass.w * (0.28 + 0.72 * bevelCurve);
  vec2 dispPx = refrPx * (dispAmt * 1.15);
  vec2 dispUv = vec2(dispPx.x * invVp.x, -dispPx.y * invVp.y);

  float isFrost = uKacaGlass.x < 1.5 ? 1.0 : 0.0;
  float blurMix = mix(uKacaStyle.y, uKacaStyle.y * 0.35, bevelCurve * (1.0 - isFrost));

  vec3 glassRgb;
  if (uKacaStyle.w > 0.5) {
    glassRgb = sampleBackdropCauchy(screenUv, refrUv, dispUv, blurMix);
  } else {
    glassRgb = mix(glassTintRgb, vec3(uIsDark > 0.5 ? 0.14 : 0.96), 0.45);
  }

  // Optical vibrancy lift
  float luma = dot(glassRgb, vec3(0.2126, 0.7152, 0.0722));
  glassRgb = clamp(mix(vec3(luma), glassRgb, mix(1.22, 1.32, isFrost)), 0.0, 1.0);

  // Mineral borosilicate cool edge tint + translucent Nusantara seed-tinted crystal body
  vec3 mineralEdge = uIsDark > 0.5 ? vec3(0.76, 0.94, 0.94) : vec3(0.86, 0.96, 0.96);
  glassRgb *= mix(vec3(1.0), mineralEdge, clamp(pow(1.0 - cosTheta, 1.8) * bevelCurve * 0.44, 0.0, 0.46));

  // Keep seed tint clearly legible in the body while crystal-clear near the curved specular bevel
  float bodyTintMix = clamp(uKacaStyle.z * mix(1.0, 0.56, bevelCurve * (1.0 - isFrost)), 0.12, 0.66);
  glassRgb = mix(glassRgb, glassTintRgb, bodyTintMix);

  // Subtle chromatic rainbow prism shimmer along curved bevels (especially expressive in Prismatic Crown)
  if (uKacaGlass.w > 0.08 && isFrost < 0.5) {
    float prismBand = smoothstep(0.18, 0.88, bevelCurve) * (1.0 - smoothstep(0.0, 1.2, abs(distFromEdge - 2.2) * 0.25));
    float ang = atan(normal.y, normal.x);
    vec3 prismCol = 0.5 + 0.5 * cos(vec3(0.0, 2.094, 4.188) + ang * 2.0 + uMotion.x);
    float prismStr = clamp((uKacaGlass.w - 0.07) * 1.45, 0.0, 0.48) * prismBand;
    glassRgb = mix(glassRgb, mix(glassRgb, prismCol, 0.65), prismStr);
  }

  // Cut-glass thickness groove (gives optical edge definition on bright light-mode wallpapers)
  float df = max(0.0, dot(normal, -lightDir));
  float db = max(0.0, dot(normal,  lightDir));
  float groove = (1.0 - smoothstep(0.0, 2.0, abs(distFromEdge - 2.1))) * (0.28 + 0.58 * db);
  vec3 grooveTint = uIsDark > 0.5 ? vec3(0.68, 0.80, 0.84) : mix(glassAccentRgb * 0.62, vec3(0.74, 0.82, 0.84), 0.52);
  glassRgb *= mix(vec3(1.0), grooveTint, groove * (uIsDark > 0.5 ? 0.30 : 0.26));

  // Dual-lobe directional studio specular + Fresnel rim + inner caustic crescent
  float rimLine = 1.0 - smoothstep(0.0, 1.55, abs(distFromEdge - 0.75));
  float innerCaustic = (1.0 - smoothstep(0.0, max(2.2, bevelW * 0.34), abs(distFromEdge - max(2.8, bevelW * 0.34))))
    * (0.20 + 0.80 * pow(db, 1.8));
  float topSheen = pow(df, 2.2) * (1.0 - smoothstep(0.0, max(5.0, bevelW * 0.9), distFromEdge));
  float rimAmt = (
    rimLine * (0.34 + 0.92 * pow(df, 1.6) + 0.48 * pow(db, 2.2))
    + innerCaustic * (isFrost > 0.5 ? 0.16 : 0.34)
    + topSheen * 0.32
    + fresnel * bevelCurve * 0.28
  ) * uKacaStyle.x;

  vec3 specularCol = uIsDark > 0.5 ? vec3(0.94, 0.985, 1.0) : vec3(1.0);
  if (uIsDark > 0.5) {
    glassRgb = clamp(glassRgb + specularCol * rimAmt * 0.72 + glassAccentRgb * rimLine * 0.22, 0.0, 1.0);
  } else {
    // Crisp tinted outer hairline so clear quartz edges never dissolve into pure white
    float outerHairline = 1.0 - smoothstep(0.0, 1.15, abs(distFromEdge - 0.55));
    glassRgb = mix(glassRgb, glassAccentRgb, outerHairline * 0.28);
    glassRgb = mix(glassRgb, specularCol, clamp(rimAmt * 0.74, 0.0, 0.86));
  }

  // Blend smoothly by glassMix (1.0 in any Kaca Glass mode)
  vec3 finalRgb = mix(flatFillRgb, glassRgb, glassMix);
  float finalAlpha = mix(flatFillA, clamp(glassBodyOpacity, 0.0, 0.98), glassMix);
  return overCol(dst, finalRgb, fillMask * finalAlpha);
}

void main() {
  vec2 px = vLocalPx;
  float leftPx = uAnchors.x;
  float rightPx = uAnchors.y;
  float midY = uAnchors.z;
  float botY = uAnchors.w;
  float wordW = max(60.0, rightPx - leftPx);
  float fs = uPulse.w; // fontSize in CSS px (68 desktop / 52 tablet / 40 mobile)

  float spin = uMotion.x;
  float wavePhase = uMotion.y;
  float morph = uMotion.z;
  float hover = uMotion.w;
  float pulseAge = uPulse.x;
  float pulseEnv = pulseAge < 1.4 ? exp(-pulseAge * 3.1) : 0.0;

  vec2 magNear = uCursor * (fs * 0.085);
  vec2 magFar  = -uCursor * (fs * 0.055);
  float darkBoost = mix(1.0, 1.15, uIsDark);
  float glassMix = uKacaGlass.y;

  vec2 invVp = 1.0 / max(uViewport, vec2(1.0));
  vec2 screenUv = clamp(vec2(vScreenPx.x * invVp.x, 1.0 - vScreenPx.y * invVp.y), vec2(0.001), vec2(0.999));
  // Architectural top-left key light tilted subtly by cursor parallax
  vec2 lightDir = normalize(vec2(0.62 - uCursor.x * 0.16, 0.78 - uCursor.y * 0.14));

  vec4 outCol = vec4(0.0);

  // =========================================================================
  // 1) BEHIND THE 'Y' MONOGRAM: MORPHING SCALLOP/CLOVER/SUNNY HALO + ORBITAL RING + SATELLITES
  // =========================================================================
  vec2 yCenter = vec2(leftPx + fs * 0.30, midY - fs * 0.02) + magFar;
  float yScale = 1.0 + hover * 0.09 + pulseEnv * 0.14;
  float haloR = fs * 0.53 * yScale;
  vec2 yp = rot2(spin * 0.45) * (px - yCenter);
  float dHalo = sdM3ExpressiveMorph(yp, haloR, morph);

  outCol = compositeOrnament(
    outCol,
    dHalo,
    clamp(haloR * 0.34, 7.0, 16.0),
    uPrimaryContainer.rgb,
    uIsDark > 0.5 ? 0.46 : 0.62,
    uPrimary.rgb,
    0.26 + hover * 0.24,
    1.35,
    mix(uPrimaryContainer.rgb, uPrimary.rgb, uIsDark > 0.5 ? 0.28 : 0.14),
    uPrimary.rgb,
    0.94,
    invVp,
    screenUv,
    lightDir
  );

  // Crisp dashed outer orbital ring around Y (subtle crystalline gleam in Glass mode)
  vec2 yOrbP = rot2(-spin * 0.35) * (px - yCenter);
  float orbR = fs * 0.66 * yScale;
  float dOrbRing = abs(length(yOrbP) - orbR) - 0.85;
  float orbAng = atan(yOrbP.y, yOrbP.x);
  float dashMask = smoothstep(-0.08, 0.12, cos(10.0 * orbAng));
  float orbSpec = 0.5 + 0.5 * dot(normalize(yOrbP + vec2(1e-4)), -lightDir);
  vec3 orbCol = mix(uPrimary.rgb, mix(uPrimary.rgb, vec3(1.0), 0.55 * orbSpec), glassMix);
  float orbAlpha = (1.0 - smoothstep(-0.75, 0.75, dOrbRing)) * dashMask * (0.24 + hover * 0.22 + glassMix * 0.12 * orbSpec);
  outCol = overCol(outCol, orbCol, orbAlpha);

  // Twin orbiting capsule satellites on the orbital track
  vec2 sat1Pos = yCenter + vec2(cos(spin * 0.9 - 2.35), sin(spin * 0.9 - 2.35)) * orbR;
  vec2 sat2Pos = yCenter + vec2(cos(spin * 0.9 + 0.85), sin(spin * 0.9 + 0.85)) * orbR;
  float dSat1 = length(px - sat1Pos) - fs * 0.056;
  float dSat2 = sdRoundedBox(rot2(spin * 0.9 + 0.85) * (px - sat2Pos), vec2(fs * 0.085, fs * 0.038), fs * 0.036);
  outCol = compositeOrnament(
    outCol, dSat1, max(3.0, fs * 0.05),
    uTertiary.rgb, 0.85, vec3(0.0), 0.0, 1.0,
    mix(uTertiaryContainer.rgb, uTertiary.rgb, 0.55), uTertiary.rgb, 0.94,
    invVp, screenUv, lightDir
  );
  outCol = compositeOrnament(
    outCol, dSat2, max(3.0, fs * 0.045),
    uSecondary.rgb, 0.78, vec3(0.0), 0.0, 1.0,
    mix(uSecondaryContainer.rgb, uSecondary.rgb, 0.52), uSecondary.rgb, 0.92,
    invVp, screenUv, lightDir
  );

  // =========================================================================
  // 2) TOP-LEFT / ABOVE 'svara': 4-POINT SPARKLE STAR + TILTED PILL + KINETIC ARC
  // =========================================================================
  vec2 starPos = vec2(leftPx + wordW * 0.31, midY - fs * 0.60) + magNear * 0.85;
  float starR = fs * (0.145 + hover * 0.025 + pulseEnv * 0.045);
  float dStar = sdStar4(rot2(-spin * 0.7 + sin(wavePhase * 0.5) * 0.2) * (px - starPos), starR);
  outCol = compositeOrnament(
    outCol, dStar, clamp(starR * 0.55, 4.0, 9.0),
    uTertiary.rgb, 0.90, vec3(0.0), 0.0, 1.0,
    mix(uTertiaryContainer.rgb, uTertiary.rgb, 0.52), uTertiary.rgb, 0.95,
    invVp, screenUv, lightDir
  );

  // Tilted expressive lozenge pill next to the sparkle
  vec2 pillPos = vec2(leftPx + wordW * 0.43, midY - fs * 0.64) + magNear * 0.6;
  vec2 pillP = rot2(-0.32 + sin(wavePhase * 0.45) * 0.12) * (px - pillPos);
  float dMiniPill = sdRoundedBox(pillP, vec2(fs * 0.155, fs * 0.062), fs * 0.06);
  outCol = compositeOrnament(
    outCol, dMiniPill, clamp(fs * 0.085, 4.0, 8.5),
    uTertiaryContainer.rgb, 0.88, uTertiary.rgb, 0.55, 1.25,
    mix(uTertiaryContainer.rgb, uTertiary.rgb, 0.24), uTertiary.rgb, 0.94,
    invVp, screenUv, lightDir
  );

  // Delicate curved kinetic swoosh arc bridging the upper accent toward AOSP
  vec2 arcA = vec2(leftPx + wordW * 0.49, midY - fs * 0.63) + magFar * 0.4;
  vec2 arcB = vec2(leftPx + wordW * 0.61, midY - fs * 0.75) + magNear * 0.4;
  vec2 arcC = vec2(leftPx + wordW * 0.73, midY - fs * 0.58) + magFar * 0.4;
  float dTopArc = sdBezier(px, arcA, arcB, arcC) - fs * 0.022;
  vec3 arcCol = mix(uSecondary.rgb, mix(uSecondary.rgb, vec3(1.0), uIsDark > 0.5 ? 0.35 : 0.22), glassMix);
  outCol = overCol(outCol, arcCol, (1.0 - smoothstep(-0.85, 0.85, dTopArc)) * (0.42 + hover * 0.28 + glassMix * 0.10));

  // =========================================================================
  // 3) TOP-RIGHT CROWN OF 'AOSP': SIGNATURE SCULPTURAL CLOVER/COOKIE + BURST RAYS
  // =========================================================================
  vec2 crownPos = vec2(rightPx + fs * 0.25, midY - fs * 0.34) + magNear * 1.1;
  float crownR = fs * (0.31 + hover * 0.045 + pulseEnv * 0.08);
  vec2 cp = rot2(-spin * 0.65 + 0.35) * (px - crownPos);
  float dCrownOuter = sdM3ExpressiveMorph(cp, crownR, morph + 1.0);
  // Carved inner diamond/circle aperture (true Material 3 Expressive negative-space craft!)
  float dCrownHole = sdStar4(rot2(spin * 0.9) * (px - crownPos), crownR * 0.42);
  float dCrown = max(dCrownOuter, -dCrownHole);

  outCol = compositeOrnament(
    outCol, dCrown, clamp(crownR * 0.36, 5.5, 12.5),
    uTertiaryContainer.rgb, uIsDark > 0.5 ? 0.82 : 0.94,
    uTertiary.rgb, 0.58 + hover * 0.30, 1.4,
    mix(uTertiaryContainer.rgb, uTertiary.rgb, uIsDark > 0.5 ? 0.34 : 0.24),
    uTertiary.rgb,
    0.96,
    invVp,
    screenUv,
    lightDir
  );

  // Inner floating core dot inside the crown aperture
  float dCrownCore = length(px - crownPos) - fs * 0.048;
  outCol = compositeOrnament(
    outCol, dCrownCore, max(2.8, fs * 0.045),
    uPrimary.rgb, 0.88, vec3(0.0), 0.0, 1.0,
    mix(uPrimaryContainer.rgb, uPrimary.rgb, 0.65), uPrimary.rgb, 0.95,
    invVp, screenUv, lightDir
  );

  // Satellite soft gem petal below-right of the crown
  vec2 gemPos = vec2(rightPx + fs * 0.54, midY + fs * 0.09) + magFar * 0.9;
  float gemR = fs * (0.145 + hover * 0.02);
  float dGem = sdM3ExpressiveMorph(rot2(spin * 0.8) * (px - gemPos), gemR, morph + 2.0);
  outCol = compositeOrnament(
    outCol, dGem, clamp(gemR * 0.52, 4.0, 8.5),
    uPrimaryContainer.rgb, 0.92, uPrimary.rgb, 0.58, 1.3,
    mix(uPrimaryContainer.rgb, uPrimary.rgb, 0.24), uPrimary.rgb, 0.94,
    invVp, screenUv, lightDir
  );

  // 3 Kinetic Material 3 Expressive Radiating Burst Ticks off the crown shoulder
  float tickBaseR = crownR + fs * 0.11;
  float tickLen = fs * (0.14 + hover * 0.05 + pulseEnv * 0.08);
  for (int i = 0; i < 3; i++) {
    float ang = -1.02 + float(i) * 0.48 + sin(wavePhase * 0.4 + float(i)) * 0.05;
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 ta = crownPos + dir * tickBaseR;
    vec2 tb = crownPos + dir * (tickBaseR + tickLen * (i == 1 ? 1.25 : 0.92));
    float dTick = sdSegment(px, ta, tb) - fs * 0.026;
    vec3 tickCol = (i == 1) ? uPrimary.rgb : uTertiary.rgb;
    vec3 tickFinal = mix(tickCol, mix(tickCol, vec3(1.0), uIsDark > 0.5 ? 0.32 : 0.18), glassMix);
    outCol = overCol(outCol, tickFinal, (1.0 - smoothstep(-0.8, 0.8, dTick)) * (0.68 + hover * 0.25));
  }

  // =========================================================================
  // 4) UNDER 'AOSP': LIVING ANDROID 16/17 SINUSOIDAL WAVY SQUIGGLE + GLIDING CAPSULE
  // =========================================================================
  float waveX0 = leftPx + wordW * 0.57;
  float waveX1 = rightPx + fs * 0.04;
  float waveY0 = min(uSize.y - fs * 0.11, botY + fs * 0.07);
  float waveAmp = fs * (0.046 + hover * 0.018 + pulseEnv * 0.025);
  float waveFreq = 0.22 * (68.0 / max(fs, 24.0));
  float waveThick = fs * 0.046;

  // Clamped X for accurate analytical rounded endpoints on the sine squiggle
  float cx = clamp(px.x, waveX0, waveX1);
  float wy = waveY0 + waveAmp * sin((cx - waveX0) * waveFreq - wavePhase);
  float slope = waveAmp * waveFreq * cos((cx - waveX0) * waveFreq - wavePhase);
  float dWaveCenter = abs(px.y - wy) / sqrt(1.0 + slope * slope);
  float dWave = (px.x >= waveX0 && px.x <= waveX1)
    ? (dWaveCenter - waveThick)
    : (length(px - vec2(cx, wy)) - waveThick);

  float waveT = clamp((px.x - waveX0) / max(1.0, waveX1 - waveX0), 0.0, 1.0);
  vec3 waveCol = mix(uPrimary.rgb, uTertiary.rgb, smoothstep(0.05, 0.95, waveT));
  vec3 waveGlassTint = mix(
    mix(uPrimaryContainer.rgb, uPrimary.rgb, 0.62),
    mix(uTertiaryContainer.rgb, uTertiary.rgb, 0.62),
    smoothstep(0.05, 0.95, waveT)
  );
  outCol = compositeOrnament(
    outCol, dWave, max(3.2, waveThick * 1.15),
    waveCol, clamp(0.84 * darkBoost, 0.0, 0.96), vec3(0.0), 0.0, 1.0,
    waveGlassTint, waveCol, 0.95,
    invVp, screenUv, lightDir
  );

  // Sliding M3 Expressive capsule bead gliding along the live sine wave
  float beadT = 0.5 + 0.42 * sin(wavePhase * 0.34);
  float beadX = mix(waveX0 + fs * 0.12, waveX1 - fs * 0.12, beadT);
  float beadY = waveY0 + waveAmp * sin((beadX - waveX0) * waveFreq - wavePhase);
  float beadAng = atan(waveAmp * waveFreq * cos((beadX - waveX0) * waveFreq - wavePhase), 1.0);
  float dBead = sdRoundedBox(rot2(-beadAng) * (px - vec2(beadX, beadY)), vec2(fs * 0.095, fs * 0.055), fs * 0.052);
  outCol = compositeOrnament(
    outCol, dBead, max(3.5, fs * 0.065),
    uTertiaryContainer.rgb, 0.98, uPrimary.rgb, 0.92, 1.35,
    mix(uTertiaryContainer.rgb, vec3(1.0), uIsDark > 0.5 ? 0.18 : 0.35),
    uPrimary.rgb, 0.97,
    invVp, screenUv, lightDir
  );

  // =========================================================================
  // 5) UNDER 'asva': REFINED MICRO-FLOURISH TRAIL + GRADUATED DOTS
  // =========================================================================
  vec2 trA = vec2(leftPx + wordW * 0.14, waveY0 + fs * 0.02);
  vec2 trB = vec2(leftPx + wordW * 0.28, waveY0 + fs * 0.08);
  vec2 trC = vec2(leftPx + wordW * 0.44, waveY0 - fs * 0.01);
  float dTrail = sdBezier(px, trA, trB, trC) - fs * 0.020;
  vec3 trailCol = mix(uSecondary.rgb, mix(uSecondary.rgb, vec3(1.0), uIsDark > 0.5 ? 0.35 : 0.20), glassMix);
  outCol = overCol(outCol, trailCol, (1.0 - smoothstep(-0.85, 0.85, dTrail)) * (0.36 + hover * 0.24 + glassMix * 0.08));

  vec2 dot1 = vec2(leftPx + wordW * 0.485, waveY0 + fs * 0.005);
  vec2 dot2 = vec2(leftPx + wordW * 0.525, waveY0 + fs * 0.005);
  outCol = overCol(outCol, mix(uPrimary.rgb, vec3(1.0), glassMix * 0.22), (1.0 - smoothstep(-0.8, 0.8, length(px - dot1) - fs * 0.032)) * 0.58);
  outCol = overCol(outCol, mix(uTertiary.rgb, vec3(1.0), glassMix * 0.22), (1.0 - smoothstep(-0.8, 0.8, length(px - dot2) - fs * 0.024)) * 0.68);

  // =========================================================================
  // 6) INTERACTIVE CLICK SHOCKWAVE: UNCLIPPED DUAL M3 EXPRESSIVE RINGS + SPARKLE BURST
  // =========================================================================
  if (pulseAge < 1.40) {
    float pProg = clamp(pulseAge / 1.40, 0.0, 1.0);
    float easeP = 1.0 - pow(1.0 - pProg, 3.0);
    vec2 pOrigin = vec2(uPulse.y * uSize.x, uPulse.z * uSize.y);
    float maxRingR = fs * 2.15;
    float fade = (1.0 - pProg) * (1.0 - pProg);

    // Outer 8-lobe scalloped shockwave ring (unclipped across full hero bleed!)
    float ringR1 = mix(fs * 0.16, maxRingR, easeP);
    float dPulse1 = sdM3ExpressiveMorph(rot2(spin * 1.15) * (px - pOrigin), ringR1, morph);
    float ringW1 = mix(fs * 0.052, fs * 0.012, easeP);
    float mask1 = (1.0 - smoothstep(-0.9, 0.9, abs(dPulse1) - ringW1)) * fade;
    vec3 ringCol1 = mix(mix(uPrimary.rgb, uTertiary.rgb, pProg), vec3(1.0), glassMix * 0.35);
    outCol = overCol(outCol, ringCol1, mask1 * 0.78);

    // Delayed inner echo ring (morph + 1.0 for playful M3 Expressive duality)
    float p2 = clamp((pulseAge - 0.10) / 1.25, 0.0, 1.0);
    if (p2 > 0.0) {
      float ease2 = 1.0 - pow(1.0 - p2, 3.0);
      float ringR2 = mix(fs * 0.10, maxRingR * 0.72, ease2);
      float dPulse2 = sdM3ExpressiveMorph(rot2(-spin * 0.9) * (px - pOrigin), ringR2, morph + 1.0);
      float ringW2 = mix(fs * 0.032, fs * 0.009, ease2);
      float mask2 = (1.0 - smoothstep(-0.9, 0.9, abs(dPulse2) - ringW2)) * (1.0 - p2) * (1.0 - p2);
      vec3 ringCol2 = mix(mix(uTertiary.rgb, uSecondary.rgb, p2), vec3(1.0), glassMix * 0.35);
      outCol = overCol(outCol, ringCol2, mask2 * 0.56);
    }

    // 6 kinetic sparkle confetti dots bursting outward from click point
    for (int j = 0; j < 6; j++) {
      float a = float(j) * 1.0471975 + morph * 0.45 + 0.25;
      float dist = mix(fs * 0.18, maxRingR * (0.86 + 0.18 * sin(float(j) * 2.1)), easeP);
      vec2 spPos = pOrigin + vec2(cos(a), sin(a)) * dist;
      float spR = mix(fs * 0.062, fs * 0.014, pProg);
      float dSp = (j % 2 == 0) ? sdStar4(rot2(spin * 2.0 + a) * (px - spPos), spR * 1.45) : (length(px - spPos) - spR);
      vec3 spCol = (j % 2 == 0) ? uTertiary.rgb : uPrimary.rgb;
      spCol = mix(spCol, vec3(1.0), glassMix * 0.32);
      outCol = overCol(outCol, spCol, (1.0 - smoothstep(-0.85, 0.85, dSp)) * fade * 0.92);
    }
  }

  if (outCol.a <= 0.003) discard;
  fragColor = outCol;
}
`;

export class HeroTitleDoodleRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly uViewportLoc: WebGLUniformLocation | null;
  private readonly uRectLoc: WebGLUniformLocation | null;
  private readonly uSizeLoc: WebGLUniformLocation | null;
  private readonly uAnchorsLoc: WebGLUniformLocation | null;
  private readonly uMotionLoc: WebGLUniformLocation | null;
  private readonly uPulseLoc: WebGLUniformLocation | null;
  private readonly uCursorLoc: WebGLUniformLocation | null;
  private readonly uIsDarkLoc: WebGLUniformLocation | null;
  private readonly uPrimaryLoc: WebGLUniformLocation | null;
  private readonly uPrimaryContainerLoc: WebGLUniformLocation | null;
  private readonly uSecondaryLoc: WebGLUniformLocation | null;
  private readonly uSecondaryContainerLoc: WebGLUniformLocation | null;
  private readonly uTertiaryLoc: WebGLUniformLocation | null;
  private readonly uTertiaryContainerLoc: WebGLUniformLocation | null;
  private readonly uBackdropSharpLoc: WebGLUniformLocation | null;
  private readonly uBackdropBlurLoc: WebGLUniformLocation | null;
  private readonly uKacaGlassLoc: WebGLUniformLocation | null;
  private readonly uKacaStyleLoc: WebGLUniformLocation | null;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, DOODLE_VS, DOODLE_FS, 'hero-doodle');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create HeroTitleDoodleRenderer VAO');
    this.vao = vao;

    this.uViewportLoc = gl.getUniformLocation(this.program, 'uViewport');
    this.uRectLoc = gl.getUniformLocation(this.program, 'uRect');
    this.uSizeLoc = gl.getUniformLocation(this.program, 'uSize');
    this.uAnchorsLoc = gl.getUniformLocation(this.program, 'uAnchors');
    this.uMotionLoc = gl.getUniformLocation(this.program, 'uMotion');
    this.uPulseLoc = gl.getUniformLocation(this.program, 'uPulse');
    this.uCursorLoc = gl.getUniformLocation(this.program, 'uCursor');
    this.uIsDarkLoc = gl.getUniformLocation(this.program, 'uIsDark');
    this.uPrimaryLoc = gl.getUniformLocation(this.program, 'uPrimary');
    this.uPrimaryContainerLoc = gl.getUniformLocation(this.program, 'uPrimaryContainer');
    this.uSecondaryLoc = gl.getUniformLocation(this.program, 'uSecondary');
    this.uSecondaryContainerLoc = gl.getUniformLocation(this.program, 'uSecondaryContainer');
    this.uTertiaryLoc = gl.getUniformLocation(this.program, 'uTertiary');
    this.uTertiaryContainerLoc = gl.getUniformLocation(this.program, 'uTertiaryContainer');
    this.uBackdropSharpLoc = gl.getUniformLocation(this.program, 'uBackdropSharp');
    this.uBackdropBlurLoc = gl.getUniformLocation(this.program, 'uBackdropBlur');
    this.uKacaGlassLoc = gl.getUniformLocation(this.program, 'uKacaGlass');
    this.uKacaStyleLoc = gl.getUniformLocation(this.program, 'uKacaStyle');
  }

  public render(
    bounds: HeroDoodleBounds,
    fontSize: number,
    viewportW: number,
    viewportH: number,
    spinAngle: number,
    wavePhase: number,
    morphValue: number,
    hoverAmount: number,
    pulseAge: number,
    pulseOriginX: number,
    pulseOriginY: number,
    cursorNormX: number,
    cursorNormY: number,
    palette: M3Palette,
    kacaArchetype: KacaArchetype = KacaArchetype.StockAosp,
    sharpTex: WebGLTexture | null = null,
    blurTex: WebGLTexture | null = null,
  ): number {
    const gl = this.gl;
    const isDark = palette.mode === 'dark';
    const glass = resolveHeroDoodleGlassConfig(kacaArchetype, isDark);
    const hasBackdrop = glass.glassMix > 0.01 && sharpTex !== null && blurTex !== null;

    gl.useProgram(this.program);
    gl.uniform2f(this.uViewportLoc, viewportW, viewportH);
    gl.uniform4f(this.uRectLoc, bounds.x, bounds.y, bounds.w, bounds.h);
    gl.uniform2f(this.uSizeLoc, bounds.w, bounds.h);
    gl.uniform4f(
      this.uAnchorsLoc,
      bounds.wordmarkLeftNorm * bounds.w,
      bounds.wordmarkRightNorm * bounds.w,
      bounds.wordmarkMidYNorm * bounds.h,
      bounds.wordmarkBottomNorm * bounds.h,
    );
    gl.uniform4f(this.uMotionLoc, spinAngle, wavePhase, morphValue, hoverAmount);
    gl.uniform4f(this.uPulseLoc, pulseAge, pulseOriginX, pulseOriginY, fontSize);
    gl.uniform2f(this.uCursorLoc, cursorNormX, cursorNormY);
    gl.uniform1f(this.uIsDarkLoc, isDark ? 1.0 : 0.0);

    gl.uniform4fv(this.uPrimaryLoc, palette.primary);
    gl.uniform4fv(this.uPrimaryContainerLoc, palette.primaryContainer);
    gl.uniform4fv(this.uSecondaryLoc, palette.secondary);
    gl.uniform4fv(this.uSecondaryContainerLoc, palette.secondaryContainer);
    gl.uniform4fv(this.uTertiaryLoc, palette.tertiary);
    gl.uniform4fv(this.uTertiaryContainerLoc, palette.tertiaryContainer);

    gl.uniform4f(this.uKacaGlassLoc, glass.shaderPath, glass.glassMix, glass.refractionPx, glass.dispersion);
    gl.uniform4f(
      this.uKacaStyleLoc,
      glass.rimIntensity,
      glass.frostBlurMix,
      glass.tintStrength,
      hasBackdrop ? 1.0 : 0.0,
    );

    if (hasBackdrop) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, sharpTex);
      gl.uniform1i(this.uBackdropSharpLoc, 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, blurTex);
      gl.uniform1i(this.uBackdropBlurLoc, 2);
    }

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);

    if (hasBackdrop) {
      gl.activeTexture(gl.TEXTURE0);
    }
    return 1;
  }

  public dispose(): void {
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
