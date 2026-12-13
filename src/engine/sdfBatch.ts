import { createProgram } from './glUtils';
import type { KacaUniformParams } from './kacaEngine';
import { RGBA } from './m3Color';
import type { OpticalCursorSnapshot } from './opticalCursor';
import { getYasvaraWasmKernel, SDF_FLOATS_PER_INSTANCE, SDF_MAX_INSTANCES } from './wasmKernel';

const MAX_INSTANCES = SDF_MAX_INSTANCES;
const FLOATS_PER_INSTANCE = SDF_FLOATS_PER_INSTANCE; // 7 x vec4

export const enum SdfShapeType {
  RoundedRect = 0,
  ExpressiveMorph = 1,
  LiquidMetaball = 2,
  Icon = 3,
  PerCornerRect = 4,
  OpticalCursor = 5,
}

export const enum SdfIconId {
  Emblem = 0,
  SunMoon = 1,
  Download = 2,
  ExternalArrow = 3,
  Copy = 4,
  Check = 5,
  Close = 6,
  Telemetry = 7,
  ChevronRight = 8,
  Play = 9,
  RustGear = 10,
  Vulkan = 11,
  Android = 12,
  Search = 13,
  GitHub = 14,
  PhoneOutline = 15,
  Glass = 16,
}

export interface SdfInstanceOptions {
  x: number;
  y: number;
  w: number;
  h: number;
  radius?: number;
  borderWidth?: number;
  shapeType?: SdfShapeType;
  morphFactor?: number;
  /** Kaca optical glass intensity [0..1] for RoundedRect / PerCornerRect / LiquidMetaball. */
  glass?: number;
  /** Thick deep-tinted optical crystal glass intensity [0..1] for primary CTAs & accent medallions. */
  thickGlass?: number;
  fill: RGBA;
  stroke?: RGBA;
  rippleX?: number;
  rippleY?: number;
  rippleRadius?: number;
  rippleAlpha?: number;
  clipX?: number;
  clipY?: number;
  clipW?: number;
  clipH?: number;
  extra0?: number;
  extra1?: number;
  extra2?: number;
  extra3?: number;
}

const TRANSPARENT: RGBA = [0, 0, 0, 0];

const SDF_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec4 aRect;
layout(location = 1) in vec4 aParams;     // radius, borderWidth, shapeType, morphFactor
layout(location = 2) in vec4 aFillColor;
layout(location = 3) in vec4 aStrokeColor;
layout(location = 4) in vec4 aRipple;     // originX, originY, radius, alpha
layout(location = 5) in vec4 aClipRect;   // x, y, w, h (w <= 0 => unclipped)
layout(location = 6) in vec4 aExtra;

uniform vec2 uViewport;

out vec2 vScreenPx;
out vec2 vLocalPx;
out vec2 vHalfSize;
out vec2 vCenterPx;
out vec4 vParams;
out vec4 vFillColor;
out vec4 vStrokeColor;
out vec4 vRipple;
out vec4 vClipRect;
out vec4 vExtra;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  // Expand quad for crisp AA, optical cursor lens halo, metaball overhang, or tightened glass caustic shadow
  bool isCursor = aParams.z > 4.5;
  bool isMetaball = aParams.z > 1.5 && aParams.z < 2.5;
  bool isGlassQuad = (aParams.z < 0.5 || (aParams.z > 3.5 && aParams.z < 4.5) || isMetaball) && aParams.w > 0.01;
  float pad = isCursor ? 24.0 : (isMetaball ? 28.0 : (isGlassQuad ? clamp(min(aRect.z, aRect.w) * 0.44, 12.0, 28.0) : 3.0));
  vec2 rectPos = aRect.xy - vec2(pad);
  vec2 rectSize = aRect.zw + vec2(pad * 2.0);
  vec2 px = rectPos + corner * rectSize;

  vScreenPx = px;
  vHalfSize = aRect.zw * 0.5;
  vCenterPx = aRect.xy + vHalfSize;
  vLocalPx = px - vCenterPx;
  vParams = aParams;
  vFillColor = aFillColor;
  vStrokeColor = aStrokeColor;
  vRipple = aRipple;
  vClipRect = aClipRect;
  vExtra = aExtra;

  vec2 ndc = vec2(
    (px.x / uViewport.x) * 2.0 - 1.0,
    1.0 - (px.y / uViewport.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const SDF_FS = `#version 300 es
precision highp float;

in vec2 vScreenPx;
in vec2 vLocalPx;
in vec2 vHalfSize;
in vec2 vCenterPx;
in vec4 vParams;
in vec4 vFillColor;
in vec4 vStrokeColor;
in vec4 vRipple;
in vec4 vClipRect;
in vec4 vExtra;

uniform vec2 uViewport;
uniform float uTime;
uniform sampler2D uBackdropSharp;
uniform sampler2D uBackdropBlur;
uniform vec4 uKacaMode;        // (shaderPath: 0=stock/1=frost/2=liquid, isDark, cornerExp, bevelRatio)
uniform vec4 uKacaLens;        // (refractionPx, falloffP, endP, invOneMinusEndP)
uniform vec4 uKacaOptical;     // (rimSharpMix, dispersion, saturation, rimIntensity)
uniform vec4 uKacaColor;       // (lumaFloor, lumaCeiling, labClampMix, tintAlpha)
uniform vec4 uKacaLinearLight; // (r, g, b, a) for HyperOS 4 LINEAR_LIGHT
uniform vec2 uKacaLightDir;    // normalized dynamic light direction driven by WallpaperParallax
uniform vec3 uKacaPointer;     // (pointerPxX, pointerPxY, pointerAlpha 0..1) for physical specular rim tracking
uniform vec4 uKacaCursor;      // (lensRadiusPx, press, modeCode, active01) for 3D mirror reflection inside glass
uniform vec4 uAdaptiveIcon;    // (enabled, glassBaseLuma, glassTintMix, 0.0) for dynamic icon contrast on glass

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / max(k, 0.0001);
  return min(a, b) - h * h * k * 0.25;
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  float cr = min(r, min(b.x, b.y));
  vec2 q = abs(p) - b + vec2(cr);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - cr;
}

float sdRoundedBox4(vec2 p, vec2 b, vec4 r) {
  // r = (rTL, rTR, rBR, rBL) in screen space (+y down)
  vec2 rx = (p.x > 0.0) ? vec2(r.y, r.z) : vec2(r.x, r.w);
  float cr = (p.y > 0.0) ? rx.y : rx.x;
  cr = min(cr, min(b.x, b.y));
  vec2 q = abs(p) - b + vec2(cr);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - cr;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdExpressiveShape(vec2 p, float r, float morph) {
  // morph: 0=squircle, 1=4-petal clover, 2=8-lobe gem/scallop, 3=circle
  vec2 q = p / max(r, 1.0);
  float ang = atan(q.y, q.x);
  float len = length(q);

  // Squircle (superellipse n=3.4)
  vec2 aq = abs(q);
  float dSquircle = (pow(pow(aq.x, 3.4) + pow(aq.y, 3.4), 1.0 / 3.4) - 0.94) * r;
  // 4-petal Clover
  float cloverR = 0.84 + 0.16 * cos(4.0 * ang);
  float dClover = (len - cloverR) * r;
  // 8-lobe Scallop / Gem
  float gemR = 0.89 + 0.095 * cos(8.0 * ang + 0.39);
  float dGem = (len - gemR) * r;
  // Circle
  float dCircle = (len - 0.96) * r;

  float m = clamp(morph, 0.0, 3.0);
  if (m < 1.0) return mix(dSquircle, dClover, m);
  if (m < 2.0) return mix(dClover, dGem, m - 1.0);
  return mix(dGem, dCircle, m - 2.0);
}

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

// Pure-math analytical Yasvara Y logo SDF in canonical +y-up space (q in [-1, 1])
float sdYasvaraMark(vec2 p) {
  vec2 q = vec2(abs(p.x), p.y);
  float r = 0.160;

  // C1-continuous twin curved arms: bold smooth U-crotch sweeping into organic flared tips
  vec2 A = vec2(0.000, -0.090);
  vec2 B = vec2(0.240, -0.090);
  vec2 C = vec2(0.440,  0.300);
  vec2 D = vec2(0.560,  0.540);
  vec2 E = vec2(0.680,  0.780);

  float dLowerArm = sdBezier(q, A, B, C) - r;
  float dUpperArm = sdBezier(q, C, D, E) - r;
  float dArm = min(dLowerArm, dUpperArm);

  // Straight vertical lower stem with rounded semicircular cap
  float dStem = sdSegment(q, vec2(0.0, -0.110), vec2(0.0, -0.780)) - r;

  // Smooth organic fillet where twin curved arms merge into vertical stem
  return smin(dArm, dStem, 0.105);
}

vec2 rot2dIcon(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c) * v;
}

float sdIcon(vec2 p, float s, float iconId, float param) {
  vec2 q = p / max(s, 1.0); // normalized to [-1, 1] (+y down in screen space)
  float stroke = 0.145;
  float t = clamp(param, 0.0, 1.5);
  float t01 = clamp(param, 0.0, 1.0);

  if (iconId < 0.5) {
    // 0: Pure-Math Yasvara Y Brand Mark (subtle celebratory tilt + arm lift on param)
    vec2 eq = rot2dIcon(q, -0.06 * sin(t01 * 3.14159));
    return sdYasvaraMark(vec2(eq.x, -eq.y)) * s;
  } else if (iconId < 1.5) {
    // 1: Morphing Sun (param=0) <-> Moon (param=1) with smooth orbital rotation
    float m = t01;
    vec2 mq = rot2dIcon(q, m * 0.62);
    float coreR = mix(0.36, 0.62, m);
    float sunCore = length(mq) - coreR;
    // Moon cutout glides in smoothly as m -> 1
    vec2 cutCenter = mix(vec2(1.45, -1.1), vec2(0.34, -0.26), m);
    float moon = max(sunCore, -(length(mq - cutCenter) - 0.50));

    // 8 crisp radial rays rotate & shrink out as m -> 1
    float rayScale = 1.0 - m;
    float d = moon;
    if (rayScale > 0.02) {
      vec2 rq = rot2dIcon(q, m * 0.7854);
      float ang = atan(rq.y, rq.x);
      float sector = mod(ang + 0.3927, 0.7854) - 0.3927;
      vec2 rp = vec2(cos(sector), sin(sector)) * length(rq);
      float ray = sdSegment(rp, vec2(0.56, 0.0), vec2(0.56 + 0.26 * rayScale, 0.0)) - 0.075 * rayScale;
      d = min(d, ray);
    }
    return d * s;
  } else if (iconId < 2.5) {
    // 2: Animated Download Arrow (arrow plunges toward tray while tray widens to catch it!)
    float drop = 0.15 * t01 + 0.07 * sin(t * 3.14159);
    float wingSpread = 0.05 * t01;
    vec2 aq = q - vec2(0.0, drop);
    float stem = sdSegment(aq, vec2(0.0, -0.64), vec2(0.0, 0.20)) - stroke;
    float lWing = sdSegment(aq, vec2(-0.38 - wingSpread, -0.10), vec2(0.0, 0.24)) - stroke;
    float rWing = sdSegment(aq, vec2(0.38 + wingSpread, -0.10), vec2(0.0, 0.24)) - stroke;
    float trayHalf = 0.54 + 0.09 * t01;
    float trayY = 0.64 + 0.04 * t01;
    float tray = sdSegment(q, vec2(-trayHalf, trayY), vec2(trayHalf, trayY)) - stroke;
    return min(min(stem, tray), min(lWing, rWing)) * s;
  } else if (iconId < 3.5) {
    // 3: Animated External Arrow Up-Right (launches diagonally along its 45-deg vector)
    vec2 eq = q - vec2(0.11 * t01, -0.11 * t01);
    float diag = sdSegment(eq, vec2(-0.46, 0.46), vec2(0.46, -0.46)) - stroke;
    float topBar = sdSegment(eq, vec2(-0.14, -0.46), vec2(0.46, -0.46)) - stroke;
    float rightBar = sdSegment(eq, vec2(0.46, -0.46), vec2(0.46, 0.14)) - stroke;
    return min(diag, min(topBar, rightBar)) * s;
  } else if (iconId < 4.5) {
    // 4: Animated Copy (overlapping document sheets peel apart diagonally with subtle tilt)
    float sep = 0.085 * t;
    vec2 bq = rot2dIcon(q - vec2(-0.18 - sep, -0.18 - sep), -0.07 * t01);
    vec2 fq = rot2dIcon(q - vec2(0.18 + sep, 0.18 + sep), 0.07 * t01);
    float backBox = abs(sdRoundedBox(bq, vec2(0.34, 0.40), 0.12)) - 0.092;
    float frontBox = abs(sdRoundedBox(fq, vec2(0.34, 0.40), 0.12)) - 0.092;
    return min(backBox, frontBox) * s;
  } else if (iconId < 5.5) {
    // 5: Animated Checkmark (joyful elastic pop tilt + extended tail)
    vec2 cq = rot2dIcon(q, -0.14 * sin(t01 * 3.14159));
    float ext = 0.06 * t01;
    float a = sdSegment(cq, vec2(-0.52, 0.04), vec2(-0.12, 0.44)) - stroke;
    float b = sdSegment(cq, vec2(-0.12, 0.44), vec2(0.56 + ext, -0.36 - ext)) - stroke;
    return min(a, b) * s;
  } else if (iconId < 6.5) {
    // 6: Animated Close X (crisp 90-degree spring spin on hover)
    vec2 xq = rot2dIcon(q, t * 1.5707963);
    float a = sdSegment(xq, vec2(-0.44, -0.44), vec2(0.44, 0.44)) - stroke;
    float b = sdSegment(xq, vec2(0.44, -0.44), vec2(-0.44, 0.44)) - stroke;
    return min(a, b) * s;
  } else if (iconId < 7.5) {
    // 7: Animated Telemetry / Pulse wave (peaks breathe dynamically)
    float amp = 1.0 + 0.18 * t01;
    float a = sdSegment(q, vec2(-0.72, 0.06), vec2(-0.34, 0.06)) - 0.11;
    float b = sdSegment(q, vec2(-0.34, 0.06), vec2(-0.12, -0.46 * amp)) - 0.11;
    float c = sdSegment(q, vec2(-0.12, -0.46 * amp), vec2(0.16, 0.48 * amp)) - 0.11;
    float d2 = sdSegment(q, vec2(0.16, 0.48 * amp), vec2(0.38, 0.06)) - 0.11;
    float e = sdSegment(q, vec2(0.38, 0.06), vec2(0.72, 0.06)) - 0.11;
    return min(min(min(a, b), min(c, d2)), e) * s;
  } else if (iconId < 8.5) {
    // 8: Animated Chevron Right (kinetic forward nudge + subtle open flare)
    vec2 cq = q - vec2(0.13 * t01, 0.0);
    float flare = 0.05 * t01;
    float a = sdSegment(cq, vec2(-0.22, -0.44 - flare), vec2(0.26 + flare, 0.0)) - stroke;
    float b = sdSegment(cq, vec2(0.26 + flare, 0.0), vec2(-0.22, 0.44 + flare)) - stroke;
    return min(a, b) * s;
  } else if (iconId < 9.5) {
    // 9: Animated Rounded Play Triangle (forward kinetic lunge + energetic tip stretch)
    vec2 pq = rot2dIcon(q - vec2(0.08 * t01, 0.0), -0.04 * sin(t * 3.14159));
    vec2 p0 = vec2(-0.34, -0.46 - 0.03 * t01);
    vec2 p1 = vec2(-0.34, 0.46 + 0.03 * t01);
    vec2 p2 = vec2(0.50 + 0.08 * t01, 0.0);
    vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2;
    vec2 v0 = pq - p0, v1 = pq - p1, v2 = pq - p2;
    vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
    vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
    vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
    float sg = sign(e0.x * e2.y - e0.y * e2.x);
    vec2 dd = min(
      min(
        vec2(dot(pq0, pq0), sg * (v0.x * e0.y - v0.y * e0.x)),
        vec2(dot(pq1, pq1), sg * (v1.x * e1.y - v1.y * e1.x))
      ),
      vec2(dot(pq2, pq2), sg * (v2.x * e2.y - v2.y * e2.x))
    );
    return (-sqrt(dd.x) * sign(dd.y) - 0.11) * s;
  } else if (iconId < 10.5) {
    // 10: Animated WebGL2 Rust Cog (param = rotation angle in radians)
    // Outer machined 12-tooth gear ring with 5 bolt holes + counter-rotating inner kinetic hub!
    vec2 rq = rot2dIcon(q, param);
    float r = length(rq);
    float ang = atan(rq.y, rq.x);

    // 12 crisp machined gear teeth
    float toothWave = clamp(cos(12.0 * ang) * 2.4, -1.0, 1.0);
    float outerR = 0.80 + 0.11 * toothWave;
    float outerGear = r - outerR;
    float innerBore = r - 0.44;
    float ring = max(outerGear, -innerBore);

    // 5 circular bolt holes stamped around flange
    float holeSector = 6.2831853 / 5.0;
    float ha = mod(ang + holeSector * 0.5, holeSector) - holeSector * 0.5;
    vec2 hp = vec2(cos(ha), sin(ha)) * r;
    float boltHole = length(hp - vec2(0.62, 0.0)) - 0.075;
    ring = max(ring, -boltHole);

    // Counter-rotating inner 3-spoke kinetic rotor (machined precision feel)
    vec2 iq = rot2dIcon(q, -param * 1.5);
    float iAng = atan(iq.y, iq.x);
    float spokeSec = 6.2831853 / 3.0;
    float isa = mod(iAng + spokeSec * 0.5, spokeSec) - spokeSec * 0.5;
    vec2 isp = vec2(cos(isa), sin(isa)) * length(iq);
    float spoke = sdSegment(isp, vec2(0.10, 0.0), vec2(0.32, 0.0)) - 0.062;
    float hub = abs(length(iq) - 0.14) - 0.055;
    float innerRotor = min(spoke, hub);

    return min(ring, innerRotor) * s;
  } else if (iconId < 11.5) {
    // 11: Animated Vulkan V-prism frame glyph (orbital arc tilts while V lifts dynamically)
    vec2 vq = q - vec2(0.0, -0.05 * t01);
    float lLeg = sdSegment(vq, vec2(-0.56, -0.44), vec2(0.0, 0.54)) - 0.125;
    float rLeg = sdSegment(vq, vec2(0.56, -0.44), vec2(0.0, 0.54)) - 0.125;
    vec2 aq = rot2dIcon(q - vec2(0.0, -0.28), 0.36 * sin(t * 2.2));
    float arc = abs(length(aq) - (0.50 + 0.04 * t01)) - 0.075;
    arc = max(arc, aq.y + 0.10);
    return min(min(lLeg, rLeg), arc) * s;
  } else if (iconId < 12.5) {
    // 12: Animated Android dome head (playful head-tilt + perking antennae + lively eyes)
    vec2 aq = rot2dIcon(q - vec2(0.0, 0.12), 0.16 * sin(t * 2.4)) + vec2(0.0, 0.12);
    float dome = max(length(aq - vec2(0.0, 0.36)) - 0.68, aq.y - 0.36);
    float antBoost = 0.06 * t01;
    float antL = sdSegment(aq, vec2(-0.28, -0.24), vec2(-0.50 - antBoost, -0.58 - antBoost)) - 0.07;
    float antR = sdSegment(aq, vec2(0.28, -0.24), vec2(0.50 + antBoost, -0.58 - antBoost)) - 0.07;
    float eyeR0 = 0.085 + 0.018 * t01;
    float eyeL = length(aq - vec2(-0.24, 0.08)) - eyeR0;
    float eyeR = length(aq - vec2(0.24, 0.08)) - eyeR0;
    float head = min(dome, min(antL, antR));
    return max(head, -min(eyeL, eyeR)) * s;
  } else if (iconId < 13.5) {
    // 13: Animated Material Symbols Search magnifying glass (pivots + zooms lens smoothly)
    vec2 sq = rot2dIcon(q, -0.20 * t01);
    float lensR = 0.44 + 0.045 * t01;
    float ring = abs(length(sq - vec2(-0.14, -0.14)) - lensR) - 0.095;
    float handle = sdSegment(sq, vec2(0.18, 0.18), vec2(0.64, 0.64)) - 0.105;
    return min(ring, handle) * s;
  } else if (iconId < 14.5) {
    // 14: Animated Pure-Math GitHub Invertocat Mark (head tilts, ears perk, Bezier tail wags!)
    float outer = length(q) - 0.90;
    float tilt = 0.12 * sin(t * 2.6);
    vec2 cq = rot2dIcon(q - vec2(0.0, 0.12), tilt) + vec2(0.0, 0.12);
    vec2 hp = vec2(abs(cq.x), cq.y);
    float earPerk = 0.055 * t01;
    float head = length(vec2(hp.x * 0.86, (hp.y + 0.04) * 1.15)) - 0.44;
    float ear = sdSegment(hp, vec2(0.23, -0.32), vec2(0.39 + earPerk * 0.4, -0.52 - earPerk)) - 0.092;
    float headEars = smin(head, ear, 0.085);
    float torso = sdRoundedBox(vec2(cq.x, cq.y - 0.58), vec2(0.25, 0.46), 0.22);
    float body = smin(headEars, torso, 0.075);
    // Expressive tail wag via animated Bezier control & tip points!
    float wag = 0.15 * sin(t * 4.2) * t01;
    float tail = sdBezier(
      q,
      vec2(-0.18, 0.62),
      vec2(-0.48, 0.68 - wag * 0.7),
      vec2(-0.62 + wag * 0.35, 0.42 - wag)
    ) - 0.072;
    float cat = min(body, tail);
    return max(outer, -cat) * s;
  } else if (iconId < 15.5) {
    // 15: Animated Smartphone Silhouette + Rotating Plus emblem
    vec2 pq = rot2dIcon(q, 0.08 * t01);
    float frame = abs(sdRoundedBox(pq, vec2(0.46, 0.80), 0.16)) - 0.075;
    float camDot = length(pq - vec2(0.0, -0.60)) - 0.055;
    vec2 plQ = rot2dIcon(pq - vec2(0.0, 0.04), t * 1.5707963);
    float plLen = 0.18 + 0.04 * t01;
    float plusH = sdSegment(plQ, vec2(-plLen, 0.0), vec2(plLen, 0.0)) - 0.065;
    float plusV = sdSegment(plQ, vec2(0.0, -plLen), vec2(0.0, plLen)) - 0.065;
    return min(min(frame, camDot), min(plusH, plusV)) * s;
  } else {
    // 16: Animated Kaca Optical Prism (45-deg diamond facet rotation + sweeping specular glint!)
    vec2 gq = rot2dIcon(q, t01 * 0.785398);
    vec2 ap = abs(gq);
    float dDia = (ap.x * 0.78 + ap.y * 0.72) - (0.62 + 0.04 * t01);
    float outline = abs(dDia) - 0.085;
    vec2 glintOff = vec2(0.14 * t01, -0.06 * t01);
    float glint = sdSegment(gq - glintOff, vec2(-0.22, -0.24), vec2(0.08, -0.44)) - 0.065;
    float core = length(gq - vec2(0.14 * (1.0 - t01), 0.16 * (1.0 - t01))) - (0.11 + 0.045 * t01);
    return min(outline, min(glint, core)) * s;
  }
}

const vec3 kBt709 = vec3(0.2126, 0.7152, 0.0722);

vec3 applyKacaVibrancy(vec3 rgb, float satBoost) {
  float luma = dot(rgb, kBt709);
  vec3 chroma = rgb - vec3(luma);
  float sat2 = min(dot(chroma, chroma) * 3.0, 1.0);
  float hiProtect = 1.0 - smoothstep(0.72, 1.0, luma);
  float gain = 1.0 + (satBoost - 1.0) * (1.0 - sat2) * hiProtect;
  float bGain = 1.0 + (gain - 1.0) * 0.88;
  return clamp(vec3(luma + chroma.r * gain, luma + chroma.g * gain, luma + chroma.b * bGain), 0.0, 1.0);
}

vec3 applyKacaDither(vec2 xy, vec3 rgb, float amp) {
  float ign = fract(52.9829189 * fract(dot(xy, vec2(0.06711056, 0.00583715))));
  float r2  = fract(dot(xy, vec2(0.754877666, 0.569840291)));
  return clamp(rgb + vec3((ign + r2 - 1.0) * amp), 0.0, 1.0);
}

// Physically-Based WebGL2 Yasvara Kaca Liquid Glass v5 Shader:
// - True 3D mouse/parallax perspective view ray V: moving the cursor physically shifts 3D Snell refraction depth & sweeps reflections!
// - C2-continuous curved squircle meniscus normal N + exact 3D Snell refract(-V, N, 1.0/1.52) (zero bevel crease)
// - Calibrated Abbe crown-glass 3-wavelength Cauchy dispersion (jewel-crisp micro-fringes, zero messy RGB text ghosts)
// - Physically-based GGX microfacet specular (studio skylights + 3D hovering cursor light + internal TIR back-face bounce!)
// - Ultra-fast adaptive bandwidth: 1-2 texture fetches in flat interior, 3 fetches in curved bevel rim
// True 5-Wavelength Spectral Cauchy Dispersion (Red 656nm -> Amber 587nm -> Green 546nm -> Cyan 486nm -> Blue/Violet 436nm)
// Sums to exact (1.0, 1.0, 1.0) so neutral whites stay pure; fast 1-fetch path across flat distortion-free interiors!
vec3 sampleCauchy3(
  sampler2D tex,
  vec2 baseUv,
  vec2 refractUv,
  vec2 dispUv,
  float dispWeight
) {
  vec2 centerUv = clamp(baseUv + refractUv, vec2(0.001), vec2(0.999));
  if (dispWeight < 0.005 || dot(dispUv, dispUv) < 1e-8) {
    return texture(tex, centerUv).rgb;
  }
  vec3 cR  = texture(tex, clamp(baseUv + refractUv - dispUv * 1.05, vec2(0.001), vec2(0.999))).rgb;
  vec3 cY  = texture(tex, clamp(baseUv + refractUv - dispUv * 0.48, vec2(0.001), vec2(0.999))).rgb;
  vec3 cG  = texture(tex, centerUv).rgb;
  vec3 cC  = texture(tex, clamp(baseUv + refractUv + dispUv * 0.56, vec2(0.001), vec2(0.999))).rgb;
  vec3 cB  = texture(tex, clamp(baseUv + refractUv + dispUv * 1.24, vec2(0.001), vec2(0.999))).rgb;

  // Normalized CIE-like spectral tristimulus weights (exact sum = 1.0 per RGB channel)
  float r = cR.r * 0.46 + cY.r * 0.38 + cG.r * 0.16;
  float g = cY.g * 0.24 + cG.g * 0.52 + cC.g * 0.24;
  float b = cG.b * 0.12 + cC.b * 0.40 + cB.b * 0.48;
  return vec3(r, g, b);
}

// Physically-based GGX microfacet specular distribution (razor-sharp crystal core + silky grazing tail)
float ggxSpec(vec3 N, vec3 H, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float ndh = max(dot(N, H), 0.0);
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / (3.14159265 * denom * denom + 1e-5);
}

// Analytical architectural skylight + horizon studio reflection along 3D reflected ray R (0 texture fetches!)
vec3 sampleStudioEnv(vec3 R, vec2 lightDir, float isDark) {
  // Smooth architectural overhead window gradient (-R.y points upward in screen-Y-down coordinates)
  float skyGrad = smoothstep(-0.32, 0.58, -R.y);
  float horizonBand = exp(-pow(R.y * 4.5, 2.0));
  vec2 rDir = R.xy * inversesqrt(max(dot(R.xy, R.xy), 1e-5));
  float rTilt = smoothstep(0.06, 0.62, length(R.xy));
  float keyWindow = smoothstep(0.32, 0.93, dot(rDir, -lightDir)) * rTilt;
  float fillWindow = smoothstep(0.46, 0.95, dot(rDir, lightDir)) * smoothstep(0.20, 0.78, length(R.xy));
  vec3 skyCol = isDark > 0.5 ? vec3(0.86, 0.92, 1.0) : vec3(1.0, 0.998, 0.994);
  vec3 gndCol = isDark > 0.5 ? vec3(0.04, 0.06, 0.09) : vec3(0.74, 0.79, 0.85);
  vec3 env = mix(gndCol, skyCol, skyGrad);
  env += (isDark > 0.5 ? vec3(0.14, 0.18, 0.24) : vec3(0.08, 0.09, 0.11)) * horizonBand * rTilt;
  return env + vec3(1.0) * (keyWindow * (isDark > 0.5 ? 0.62 : 0.48) + fillWindow * (isDark > 0.5 ? 0.26 : 0.20));
}

// True 3D Ray-Plane Mirror Reflection of the Optical Crystal Cursor curving & prism-splitting inside glass
vec3 applyCursorMirrorReflection(
  vec3 rgb,
  vec2 screenPx,
  vec3 N,
  vec3 R,
  float bevelCurve,
  float fresnel,
  float isDark,
  float glassStrength
) {
  float activeAlpha = uKacaPointer.z * uKacaCursor.w;
  if (activeAlpha <= 0.004) return rgb;

  vec2 dCursor = screenPx - uKacaPointer.xy;
  if (dot(dCursor, dCursor) > 13500.0) return rgb;

  // Intersect 3D reflected ray R = reflect(-V, N) with cursor hover plane z = zHover
  float zHover = mix(15.0, 9.5, uKacaCursor.y);
  vec2 reflHit = screenPx + (R.xy / max(abs(R.z), 0.32)) * zHover;
  vec2 delta = reflHit - uKacaPointer.xy;

  // Curved-bevel chromatic prism RGB split along surface normal N.xy
  float nLen = length(N.xy);
  float prismSplit = nLen * bevelCurve * 3.4;
  vec2 prismAxis = nLen > 0.001 ? (N.xy / nLen) : vec2(0.7071, 0.7071);

  float ringR = max(8.0, uKacaCursor.x * 0.96);
  float ringW = mix(1.95, 2.75, bevelCurve);

  float dR = abs(length(delta + prismAxis * prismSplit) - ringR);
  float dG = abs(length(delta) - ringR);
  float dB = abs(length(delta - prismAxis * prismSplit) - ringR);

  vec3 ringSpectrum = vec3(
    exp(-pow(dR / ringW, 2.0)),
    exp(-pow(dG / ringW, 2.0)),
    exp(-pow(dB / ringW, 2.0))
  );

  float distDelta = length(delta);
  float coreRefl = exp(-dot(delta, delta) / 20.0);
  float discRefl = (1.0 - smoothstep(ringR * 0.72, ringR * 1.15, distDelta)) * (0.14 + 0.28 * bevelCurve);

  float mirrorStrength = activeAlpha * glassStrength * (0.30 + 0.70 * clamp(fresnel * 1.85 + bevelCurve * 0.65, 0.0, 1.0));
  if (isDark > 0.5) {
    vec3 reflAdd = (ringSpectrum * 0.54 + vec3(coreRefl * 0.36 + discRefl * 0.14)) * mirrorStrength;
    return clamp(rgb + reflAdd, 0.0, 1.0);
  } else {
    float outerHalo = exp(-pow((distDelta - (ringR + 1.8)) / 2.2, 2.0)) * mirrorStrength;
    rgb = mix(rgb, rgb * vec3(0.74, 0.82, 0.88), clamp(outerHalo * 0.38, 0.0, 0.32));
    vec3 prismCol = vec3(1.0, 0.72, 0.44) * ringSpectrum.r
                  + vec3(0.96, 0.99, 1.0) * ringSpectrum.g
                  + vec3(0.42, 0.84, 1.0) * ringSpectrum.b;
    vec3 highlightCol = mix(vec3(1.0), clamp(prismCol, 0.0, 1.0), clamp(bevelCurve * 0.78, 0.0, 0.78));
    float lumaMask = clamp(max(ringSpectrum.g, max(ringSpectrum.r, ringSpectrum.b)) * 0.62 + coreRefl * 0.42 + discRefl * 0.18, 0.0, 0.86);
    return mix(rgb, highlightCol, clamp(lumaMask * mirrorStrength, 0.0, 0.72));
  }
}

vec3 evaluateKacaGlass(
  vec2 screenPx,
  vec2 localPx,
  vec2 halfSize,
  float d,
  float effRadius,
  vec4 fillCol,
  float glassStrength
) {
  vec2 invVp = 1.0 / max(uViewport, vec2(1.0));
  vec2 uv = clamp(vec2(screenPx.x * invVp.x, 1.0 - screenPx.y * invVp.y), vec2(0.001), vec2(0.999));
  float distFromEdge = max(-d, 0.0);
  float isDark = uKacaMode.y;
  float shaderPath = uKacaMode.x;

  // Shared 2D analytical superellipse outward normal
  float minHalf = max(1.0, min(halfSize.x, halfSize.y));
  float e = min(max(effRadius, 4.0), minHalf);
  float n = uKacaMode.z;
  vec2 absP = abs(localPx);
  vec2 q = absP - halfSize + vec2(e);
  vec2 qPos = max(q, vec2(0.0));
  bool inCorner = (qPos.x > 0.0001 && qPos.y > 0.0001);
  bool isQuartic = abs(n - 4.0) < 0.05;

  vec2 s = sign(localPx);
  vec2 normal;
  // Analytical curved-corner curvature weight (0 along straight flats, smoothly peaking to 1 across rounded corner arcs)
  float cornerCurvature = 0.0;
  if (inCorner) {
    vec2 grad = isQuartic ? (s * qPos * qPos * qPos) : (s * qPos);
    normal = grad * inversesqrt(max(dot(grad, grad), 1e-10));
    float qLen2 = max(dot(qPos, qPos), 1e-6);
    float diagFocus = clamp((2.0 * qPos.x * qPos.y) / qLen2, 0.0, 1.0);
    cornerCurvature = smoothstep(0.02, 0.52, diagFocus);
  } else if (dot(qPos, qPos) > 1e-8) {
    normal = s * (qPos * inversesqrt(dot(qPos, qPos)));
  } else {
    normal = s * step(q.yx, q.xy);
  }

  // Stable architectural key light (gently tilted by parallax, never abruptly flipping 180deg at card edges!)
  vec2 lightDir = uKacaLightDir;
  // Separate physical 3D hovering cursor light & proximity for smooth GGX bevel & internal caustic tracking
  vec2 toCursor = uKacaPointer.xy - screenPx;
  float cursorDist = length(toCursor);
  float cursorProx = uKacaPointer.z * exp(-cursorDist / 420.0);
  vec2 cursorDir2D = toCursor / max(cursorDist, 1.0);

  // ---- PATH 1: KACA FROST (Frosted Haze & HyperOS 4 Perceptual Frost) ----
  if (shaderPath < 1.5) {
    float frostBevel = (1.0 - smoothstep(0.0, 15.0, distFromEdge)) * glassStrength;
    vec2 frostRefr = vec2(-normal.x * invVp.x, normal.y * invVp.y) * (6.2 * frostBevel);
    vec2 frostDisp = vec2(-normal.x * invVp.x, normal.y * invVp.y) * (1.5 * frostBevel * (0.2 + 0.8 * cornerCurvature));
    vec3 rgb = sampleCauchy3(uBackdropBlur, uv, frostRefr, frostDisp, frostBevel * cornerCurvature);
    rgb = applyKacaVibrancy(rgb, uKacaOptical.z);

    if (uKacaLinearLight.a > 0.001) {
      vec3 llDelta = 2.0 * uKacaLinearLight.rgb - vec3(1.0);
      rgb = clamp(rgb + uKacaLinearLight.a * llDelta, 0.0, 1.0);
    }

    float curY = max(dot(rgb, kBt709), 0.0001);
    float kneeY = uKacaColor.y * curY / (curY + 0.55 * uKacaColor.y);
    float labY = clamp(curY, uKacaColor.x, uKacaColor.y);
    float targetY = mix(kneeY, labY, uKacaColor.z);
    float govScale = clamp(targetY / curY, isDark > 0.5 ? 0.25 : 0.85, isDark > 0.5 ? 1.8 : 1.35);
    rgb = clamp(rgb * mix(1.0, govScale, 0.72), 0.0, 1.0);

    float tintMix = clamp(uKacaColor.w * mix(0.56, 0.94, fillCol.a), 0.08, 0.68);
    rgb = mix(rgb, fillCol.rgb, tintMix);

    float grain = hash21(floor(screenPx) + vec2(17.3, 41.7)) - 0.5;
    rgb += vec3(grain * (isDark > 0.5 ? 0.017 : 0.013) * glassStrength);

    float dfFrost = max(0.0, dot(normal, -lightDir));
    float dbFrost = max(0.0, dot(normal,  lightDir));
    float cursorRimBoost = max(0.0, dot(normal, cursorDir2D)) * cursorProx * (1.0 - smoothstep(0.0, 2.2, abs(distFromEdge - 0.95)));
    float rimLine = 1.0 - smoothstep(0.0, 1.75, abs(distFromEdge - 0.85));
    float tirGroove = (1.0 - smoothstep(0.0, 2.4, abs(distFromEdge - 2.6))) * (0.28 + 0.52 * dbFrost);
    float innerFrostGlow = (1.0 - smoothstep(0.0, 9.0, distFromEdge)) * dfFrost * dfFrost;
    vec3 rimCol = isDark > 0.5 ? vec3(0.95, 0.98, 1.0) : vec3(1.0);
    rgb *= 1.0 - tirGroove * (isDark > 0.5 ? 0.16 : 0.075) * glassStrength;
    rgb = mix(
      rgb,
      rimCol,
      clamp((rimLine * (0.38 + 0.62 * dfFrost) + innerFrostGlow * 0.24 + cursorRimBoost * 0.42) * uKacaOptical.w * 0.90, 0.0, 0.76)
    );
    return applyKacaDither(screenPx, rgb, 0.65 / 255.0);
  }

  // ---- PATH 2: OPTICAL BOROSILICATE CLEAR LIQUID GLASS (SCHOTT BOROFLOAT 33 + CURVED-BEVEL PRISM) ----
  float bevelW = clamp(minHalf * uKacaMode.w, 12.0, 26.0);
  float medialDist = min(halfSize.x - absP.x, halfSize.y - absP.y);
  float medialFade = smoothstep(0.0, max(3.5, minHalf * 0.24), medialDist);

  // C2-continuous curved optical meniscus profile continuous right to distFromEdge = 0 (zero unlit edge rim bug!)
  float tBevel = clamp(distFromEdge / bevelW, 0.0, 1.0);
  float uBevel = 1.0 - tBevel;
  float smoothU = uBevel * uBevel * (3.0 - 2.0 * uBevel);
  float bevelCurve = pow(smoothU, 1.18) * medialFade * glassStrength;

  // True 3D borosilicate meniscus normal N = (Nx, Ny, Nz)
  vec2 normLocal = localPx / max(halfSize, vec2(1.0));
  vec2 nXY = normal * (bevelCurve * 0.89) + normLocal * (0.042 * glassStrength * (1.0 - bevelCurve * 0.72));
  float nXY2 = min(dot(nXY, nXY), 0.92);
  vec3 N = vec3(nXY, sqrt(1.0 - nXY2));

  // True 3D mouse-tilted perspective view vector V
  vec2 vpHalf = max(uViewport * 0.5, vec2(1.0));
  vec2 globalViewTilt = clamp((uKacaPointer.xy - vpHalf) / vpHalf, vec2(-1.0), vec2(1.0)) * (0.18 * uKacaPointer.z);
  vec2 localViewTilt = clamp(toCursor / 640.0, vec2(-0.26), vec2(0.26)) * (0.18 * cursorProx);
  vec3 V = normalize(vec3(globalViewTilt + localViewTilt, 1.0));

  // Continuous radial cursor reflection & edge-catchlight proximity (symmetric inside & outside border — zero 180deg flip!)
  float cursorRimProx  = uKacaPointer.z * exp(-pow(cursorDist / 118.0, 2.0));
  float cursorFaceSpot = uKacaPointer.z * exp(-pow(cursorDist / 108.0, 2.0));
  float cursorFaceWide = uKacaPointer.z * exp(-pow(cursorDist / 235.0, 2.0));

  // Exact Snell's law refraction for optical borosilicate glass (IOR = 1.474 => eta = 0.6784, F0 = 0.0367)
  vec3 R = reflect(-V, N);
  vec3 refrRay = refract(-V, N, 0.6784);
  float cosTheta = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = 0.0367 + 0.9633 * pow(1.0 - cosTheta, 4.4);

  // Project 3D Snell-refracted ray through precision borosilicate slab onto backdrop plane
  vec2 refractPx = (refrRay.xy / max(abs(refrRay.z), 0.34)) * (uKacaLens.x * glassStrength);
  vec2 baseRefrUv = vec2(refractPx.x * invVp.x, -refractPx.y * invVp.y);

  // REALISTIC OPTICAL CHROMATIC ABERRATION ON CURVED BEVELS ONLY:
  // Zero dispersion across flat interiors; smooth 5-wavelength Cauchy dispersion on curved bevels & corners
  float bevelPrismZone = smoothstep(0.14, 0.86, bevelCurve);
  float cornerFocus = 0.24 + 0.76 * cornerCurvature;
  float dispBoost = 1.0 + cursorRimProx * 0.55;
  float dispWeight = clamp(bevelPrismZone * cornerFocus * uKacaOptical.y * 3.4 * dispBoost, 0.0, 1.0);
  vec2 rawDispPx = refractPx * (uKacaOptical.y * 0.62 * bevelPrismZone * cornerFocus * dispBoost);
  float maxDispPx = mix(3.8, 8.2, clamp((uKacaOptical.y - 0.11) * 4.2, 0.0, 1.0));
  float rawDispLen = length(rawDispPx);
  vec2 dispPx = rawDispLen > maxDispPx ? (rawDispPx * (maxDispPx / rawDispLen)) : rawDispPx;
  vec2 dispUv = vec2(dispPx.x * invVp.x, -dispPx.y * invVp.y);

  // Ultra-clear borosilicate interior transparency + razor-sharp curved bevel spectral refraction
  float interiorSharp = clamp((uKacaOptical.x - 0.34) * 1.48, 0.0, 0.94);
  float sharpBlend = clamp(mix(interiorSharp, 1.0, smoothstep(0.04, 0.32, bevelCurve)), 0.0, 1.0);
  vec3 refracted;
  if (sharpBlend > 0.96) {
    refracted = sampleCauchy3(uBackdropSharp, uv, baseRefrUv, dispUv, dispWeight);
  } else if (sharpBlend < 0.04) {
    refracted = texture(uBackdropBlur, clamp(uv + baseRefrUv, vec2(0.001), vec2(0.999))).rgb;
  } else {
    vec3 blurSpec = texture(uBackdropBlur, clamp(uv + baseRefrUv, vec2(0.001), vec2(0.999))).rgb;
    vec3 sharpSpec = sampleCauchy3(uBackdropSharp, uv, baseRefrUv, dispUv, dispWeight);
    refracted = mix(blurSpec, sharpSpec, sharpBlend);
  }

  // Optical vibrancy + dark-mode legibility governor
  vec3 rgb = applyKacaVibrancy(refracted, uKacaOptical.z);
  if (isDark > 0.5) {
    float curY = max(dot(rgb, kBt709), 0.0001);
    float targetY = uKacaColor.y * (curY / (curY + 0.55 * uKacaColor.y));
    float scaleY = clamp(targetY / curY, 0.34, 1.0);
    float govMix = (1.0 - 0.78 * bevelCurve) * 0.62;
    rgb *= 1.0 - govMix * (1.0 - scaleY);
  }

  // Water-white borosilicate Beer-Lambert transmission + authentic cool-aqua optical mineral edge depth at grazing bevels
  float grazingPath = pow(1.0 - cosTheta, 2.15) * bevelCurve;
  vec3 boroMineralEdge = isDark > 0.5 ? vec3(0.76, 0.94, 0.93) : vec3(0.87, 0.965, 0.96);
  rgb *= mix(vec3(1.0), boroMineralEdge, clamp(grazingPath * (isDark > 0.5 ? 0.52 : 0.34) * glassStrength, 0.0, 0.56));

  // Minimal optical body veil (preserves clean optical clarity rather than milky paint)
  float tintMix = clamp(uKacaColor.w * mix(0.38, 0.92, fillCol.a) * (1.0 - 0.74 * bevelCurve), 0.012, 0.24);
  rgb = mix(rgb, fillCol.rgb, tintMix);

  // Analytical 3D Fresnel Studio Skylight Reflection
  vec3 envCol = sampleStudioEnv(R, lightDir, isDark);
  float envStrength = clamp(fresnel * (0.24 + 0.56 * uKacaOptical.w) * (0.10 + 0.90 * bevelCurve) * glassStrength, 0.0, 0.60);
  rgb = mix(rgb, envCol, envStrength);

  // Precision cut-glass thickness channel (suppressed cleanly where cursor illuminates the rim so edges never look dark/unlit!)
  float df = max(0.0, dot(normal, -lightDir));
  float db = max(0.0, dot(normal,  lightDir));
  float wallSuppress = 1.0 - cursorRimProx * 0.85;
  float wallChannel = (1.0 - smoothstep(0.0, 2.1, abs(distFromEdge - 2.35))) * (0.20 + 0.54 * db) * wallSuppress;
  float backWallEdge = (1.0 - smoothstep(0.0, 1.8, abs(distFromEdge - 4.45))) * (0.12 + 0.40 * fresnel) * wallSuppress;
  vec3 edgeDepthTint = isDark > 0.5 ? vec3(0.76, 0.85, 0.87) : vec3(0.86, 0.92, 0.93);
  float edgeDepthAmt = clamp((wallChannel * (isDark > 0.5 ? 0.24 : 0.11) + backWallEdge * (isDark > 0.5 ? 0.16 : 0.055)) * glassStrength, 0.0, 0.38);
  rgb *= mix(vec3(1.0), edgeDepthTint, edgeDepthAmt);

  // Physically-Based GGX Microfacet Specular + LIVE INTERACTIVE CURSOR STUDIO REFLECTION ON GLASS!
  vec3 L1 = normalize(vec3(-lightDir * 0.88, 0.68));
  vec3 L2 = normalize(vec3( lightDir * 0.84, 0.58));
  vec3 Lcur = normalize(vec3(toCursor, 88.0));
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);
  vec3 Hcur = normalize(Lcur + V);

  float ggxKey = clamp(ggxSpec(N, H1, 0.16) * 0.11 + ggxSpec(N, H2, 0.24) * 0.065, 0.0, 0.72);
  float ggxCurBevel = clamp(ggxSpec(N, Hcur, 0.18) * 0.18, 0.0, 0.72) * cursorRimProx * bevelCurve;
  // Visible glossy hovering cursor reflection pool + crisp specular glint across the glass face
  float curFaceReflect = (cursorFaceSpot * 0.22 + cursorFaceWide * 0.085) * (isDark > 0.5 ? 1.65 : 1.15);
  float curTightGlint  = uKacaPointer.z * exp(-pow(cursorDist / 44.0, 2.0)) * (0.28 + 0.72 * bevelCurve);
  float domeSheen = smoothstep(0.62, -0.88, dot(normLocal, lightDir)) * (isDark > 0.5 ? 0.024 : 0.048);
  vec3 curReflectCol = isDark > 0.5 ? vec3(0.94, 0.98, 1.0) : vec3(1.0, 1.0, 1.0);
  rgb += vec3(0.985, 0.996, 1.0) * (ggxKey + ggxCurBevel * 1.45 + curTightGlint * 0.16 + domeSheen) * uKacaOptical.w * glassStrength * (isDark > 0.5 ? 0.80 : 0.92);
  rgb = mix(rgb, curReflectCol, clamp(curFaceReflect * glassStrength, 0.0, isDark > 0.5 ? 0.34 : 0.36));

  // Directional Dual-Lobe Specular Outer Rim + CONTINUOUS CURSOR-TRACKED BEVEL CATCHLIGHT + Internal Caustic Arc
  float df2 = df * df;
  float db2 = db * db;
  float lobeFront = (df2 * df2) * sqrt(df);
  float lobeBack  = (db2 * db2) * sqrt(db);

  // Continuous radial cursor rim catchlight (lights the exact bevel directly under/near your cursor with zero edge dead-zone!)
  float curRimGlow = cursorRimProx * (0.55 + 0.45 * bevelCurve);

  float outerRim = 1.0 - smoothstep(0.0, 1.35, abs(distFromEdge - 0.70));
  float tirDist = clamp(bevelW * 0.27, 4.4, 7.2);
  float innerCaustic = (1.0 - smoothstep(0.0, 3.1, abs(distFromEdge - tirDist)))
    * (0.16 + 0.84 * (lobeBack * 1.18 + lobeFront * 0.36 + curRimGlow * 1.10));
  float innerLip = pow(clamp(1.0 - distFromEdge * 0.14, 0.0, 1.0), 1.75);

  float rimLight = (
    (lobeFront * 1.35 + lobeBack * 0.82 + curRimGlow * 1.50) * outerRim
    + 0.38 * innerCaustic
    + 0.22 * (lobeFront + curRimGlow * 0.80) * innerLip
  ) * uKacaOptical.w * glassStrength;

  if (isDark > 0.5) {
    rgb += (vec3(0.96, 0.995, 1.0) - rgb) * clamp(rimLight * 0.94 + outerRim * (0.18 + 0.46 * curRimGlow) + fresnel * 0.18 * uKacaOptical.w, 0.0, 0.96);
  } else {
    rgb = mix(rgb, vec3(1.0), clamp(rimLight * 0.94 + outerRim * (0.20 + 0.42 * df + 0.62 * curRimGlow), 0.0, 0.96));
    // Crisp cool-tinted optical silhouette hairline (recedes cleanly when cursor illuminates the bevel!)
    float outerSilhouette = (1.0 - smoothstep(0.0, 0.95, distFromEdge)) * (0.12 + 0.44 * db) * (1.0 - curRimGlow * 0.92);
    rgb *= mix(vec3(1.0), vec3(0.84, 0.90, 0.92), outerSilhouette * 0.36 * glassStrength);
  }

  // REALISTIC OPTICAL SPECTRAL CHROMATIC ABERRATION ON CURVED BEVELS (Applied AFTER white specular rim so Light Mode never washes it out!)
  // Cool cyan-violet on the outer chamfer, subtle aqua transition mid-bevel, warm peach-amber on the inner TIR band.
  // Strict curved-bevel isolation (zero flat-interior color fringing), awakening smoothly as the cursor grazes the glass!
  if (bevelPrismZone > 0.01) {
    float prismCorner = smoothstep(0.08, 0.82, cornerCurvature);
    float prismLoc = clamp((0.28 + 0.72 * prismCorner) * (0.42 + 0.58 * max(df, db)) + curRimGlow * 1.05, 0.0, 1.55);
    float outerPrismBand = (1.0 - smoothstep(0.0, 2.2, abs(distFromEdge - 1.65))) * bevelPrismZone;
    float midPrismBand   = (1.0 - smoothstep(0.0, 2.0, abs(distFromEdge - 3.25))) * bevelPrismZone;
    float innerPrismBand = (1.0 - smoothstep(0.0, 2.8, abs(distFromEdge - 5.10))) * bevelPrismZone;
    float prismBase = clamp(uKacaOptical.y * 4.4, 0.24, 0.88);
    float prismEnergy = prismBase * prismLoc * glassStrength;

    vec3 cyanViolet = isDark > 0.5 ? vec3(0.34, 0.82, 1.0) : vec3(0.32, 0.68, 1.0);
    vec3 aquaMid    = isDark > 0.5 ? vec3(0.46, 0.96, 0.86) : vec3(0.42, 0.88, 0.82);
    vec3 amberCoral = isDark > 0.5 ? vec3(1.0, 0.68, 0.42) : vec3(1.0, 0.58, 0.34);

    // Subtractive-balanced spectral filter so crisp delicate dispersion reads authentically on both white & dark surfaces
    float outerAmt = clamp(outerPrismBand * prismEnergy * (isDark > 0.5 ? 0.52 : 0.42), 0.0, 0.52);
    float midAmt   = clamp(midPrismBand   * prismEnergy * (isDark > 0.5 ? 0.22 : 0.16), 0.0, 0.22);
    float innerAmt = clamp(innerPrismBand * prismEnergy * (isDark > 0.5 ? 0.44 : 0.34), 0.0, 0.44);

    rgb = mix(rgb, cyanViolet, outerAmt);
    rgb = mix(rgb, aquaMid,    midAmt);
    rgb = mix(rgb, amberCoral, innerAmt);
  }

  rgb = applyCursorMirrorReflection(rgb, screenPx, N, R, bevelCurve, fresnel, isDark, glassStrength);

  return applyKacaDither(screenPx, rgb, 0.65 / 255.0);
}

// Physically-Based Thick Deep-Tinted Optical Crystal Glass ("14mm Schott Emerald / Jewel Filter Glass"):
// - High-curvature domed meniscus (IOR 1.56 dense flint/crown crystal)
// - Beer-Lambert optical depth absorption: velvety dark jewel core keeps crisp white text >7:1 legible
//   while visibly refracting & magnifying the 3D sculptural glass background through the thick lens
// - Luminous internal caustic glow concentrated along the bottom light-exit bevel
// - Crisp liquid-silver overhead softbox specular + subtle curved-bevel prism + cursor-tracking 3D glint
vec3 evaluateThickCrystalGlass(
  vec2 screenPx,
  vec2 localPx,
  vec2 halfSize,
  float d,
  float effRadius,
  vec4 fillCol,
  float glassStrength
) {
  vec2 invVp = 1.0 / max(uViewport, vec2(1.0));
  vec2 uv = clamp(vec2(screenPx.x * invVp.x, 1.0 - screenPx.y * invVp.y), vec2(0.001), vec2(0.999));
  float distFromEdge = max(-d, 0.0);
  float isDark = uKacaMode.y;
  float shaderPath = uKacaMode.x;

  // Shared 2D analytical superellipse outward normal & corner curvature
  float minHalf = max(1.0, min(halfSize.x, halfSize.y));
  float e = min(max(effRadius, 4.0), minHalf);
  float n = uKacaMode.z;
  vec2 absP = abs(localPx);
  vec2 q = absP - halfSize + vec2(e);
  vec2 qPos = max(q, vec2(0.0));
  bool inCorner = (qPos.x > 0.0001 && qPos.y > 0.0001);
  bool isQuartic = abs(n - 4.0) < 0.05;

  vec2 s = sign(localPx);
  vec2 normal;
  float cornerCurvature = 0.0;
  if (inCorner) {
    vec2 grad = isQuartic ? (s * qPos * qPos * qPos) : (s * qPos);
    normal = grad * inversesqrt(max(dot(grad, grad), 1e-10));
    float qLen2 = max(dot(qPos, qPos), 1e-6);
    float diagFocus = clamp((2.0 * qPos.x * qPos.y) / qLen2, 0.0, 1.0);
    cornerCurvature = smoothstep(0.02, 0.52, diagFocus);
  } else if (dot(qPos, qPos) > 1e-8) {
    normal = s * (qPos * inversesqrt(dot(qPos, qPos)));
  } else {
    normal = s * step(q.yx, q.xy);
  }

  vec2 lightDir = uKacaLightDir;
  vec2 toCursor = uKacaPointer.xy - screenPx;
  float cursorDist = length(toCursor);
  float cursorProx = uKacaPointer.z * exp(-cursorDist / 380.0);
  vec2 cursorDir2D = toCursor / max(cursorDist, 1.0);

  // Thick, pillowed crystal dome bevel continuous right to distFromEdge = 0 (zero unlit outer border bug!)
  float bevelW = clamp(minHalf * 0.48, 8.5, 22.0);
  float medialDist = min(halfSize.x - absP.x, halfSize.y - absP.y);
  float medialFade = smoothstep(0.0, max(2.5, minHalf * 0.22), medialDist);
  float tBevel = clamp(distFromEdge / bevelW, 0.0, 1.0);
  float uBevel = 1.0 - tBevel;
  float smoothU = uBevel * uBevel * (3.0 - 2.0 * uBevel);
  float bevelCurve = pow(smoothU, 1.12) * medialFade * glassStrength;

  // Continuous radial cursor reflection & edge-catchlight proximity (symmetric inside & outside border!)
  float cursorRimProx  = uKacaPointer.z * exp(-pow(cursorDist / 115.0, 2.0));
  float cursorFaceSpot = uKacaPointer.z * exp(-pow(cursorDist / 102.0, 2.0));
  float cursorFaceWide = uKacaPointer.z * exp(-pow(cursorDist / 220.0, 2.0));

  // True 3D domed crystal normal N = (Nx, Ny, Nz) — subtle curved watch-crystal crown across interior + steep bevel rim
  vec2 normLocal = localPx / max(halfSize, vec2(1.0));
  vec2 nXY = normal * (bevelCurve * 0.92) + normLocal * (0.14 * glassStrength * (1.0 - bevelCurve * 0.65));
  float nXY2 = min(dot(nXY, nXY), 0.93);
  vec3 N = vec3(nXY, sqrt(1.0 - nXY2));

  // True 3D mouse-tilted perspective view vector V
  vec2 vpHalf = max(uViewport * 0.5, vec2(1.0));
  vec2 globalViewTilt = clamp((uKacaPointer.xy - vpHalf) / vpHalf, vec2(-1.0), vec2(1.0)) * (0.18 * uKacaPointer.z);
  vec2 localViewTilt = clamp(toCursor / 620.0, vec2(-0.26), vec2(0.26)) * (0.18 * cursorProx);
  vec3 V = normalize(vec3(globalViewTilt + localViewTilt, 1.0));

  // Exact Snell refraction through dense optical crystal (IOR 1.56 => eta = 0.6410, F0 = 0.0479)
  vec3 R = reflect(-V, N);
  vec3 refrRay = refract(-V, N, 0.6410);
  float cosTheta = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = 0.0479 + 0.9521 * pow(1.0 - cosTheta, 4.2);

  float lensPower = shaderPath > 1.5 ? max(uKacaLens.x, 28.0) * 1.24 : 16.0;
  vec2 refractPx = (refrRay.xy / max(abs(refrRay.z), 0.30)) * (lensPower * glassStrength);
  vec2 baseRefrUv = vec2(refractPx.x * invVp.x, -refractPx.y * invVp.y);

  // Realistic 5-tap Cauchy dispersion strictly on curved bevels (intensified smoothly under hovering cursor!)
  float bevelPrismZone = smoothstep(0.14, 0.86, bevelCurve);
  float cornerFocus = 0.24 + 0.76 * cornerCurvature;
  float dispBoost = 1.0 + cursorRimProx * 0.60;
  float dispWeight = clamp(bevelPrismZone * cornerFocus * max(uKacaOptical.y, 0.11) * 3.2 * dispBoost, 0.0, 1.0);
  vec2 rawDispPx = refractPx * (max(uKacaOptical.y, 0.11) * 0.56 * bevelPrismZone * cornerFocus * dispBoost);
  float maxDispPx = 4.2;
  float rawDispLen = length(rawDispPx);
  vec2 dispPx = rawDispLen > maxDispPx ? (rawDispPx * (maxDispPx / rawDispLen)) : rawDispPx;
  vec2 dispUv = vec2(dispPx.x * invVp.x, -dispPx.y * invVp.y);

  // Single-tap blurred interior + full 5-tap Cauchy sharp bevel dispersion (halves texture bandwidth!)
  vec3 refrBlur = texture(uBackdropBlur, clamp(uv + baseRefrUv, vec2(0.001), vec2(0.999))).rgb;
  vec3 refrSharp = sampleCauchy3(uBackdropSharp, uv, baseRefrUv, dispUv, dispWeight);
  vec3 refracted = mix(refrBlur, refrSharp, shaderPath > 1.5 ? smoothstep(0.06, 0.52, bevelCurve) * 0.85 + 0.15 : 0.18);
  refracted = applyKacaVibrancy(refracted, 1.28);

  float df = max(0.0, dot(normal, -lightDir));
  float db = max(0.0, dot(normal,  lightDir));
  float fillY = dot(fillCol.rgb, kBt709);

  vec3 rgb;
  if (fillY < 0.48) {
    // ---- DEEP VELVETY BEER-LAMBERT JEWEL CRYSTAL (Light Mode primary buttons & medallions) ----
    vec3 filterTint = clamp(fillCol.rgb * 1.42 + vec3(0.015), 0.0, 1.0);
    float coreDepth = mix(0.46, 0.68, 1.0 - bevelCurve);
    vec3 deepCore = fillCol.rgb * coreDepth;
    vec3 transmitted = refracted * filterTint * mix(0.44, 0.96, bevelCurve);
    rgb = mix(deepCore, transmitted, 0.40 + 0.36 * bevelCurve);

    // Subtle rich inner emerald/jewel absorption darkening at outer cut-glass wall (recedes where cursor lights it!)
    float cutWall = (1.0 - smoothstep(0.0, 2.5, abs(distFromEdge - 2.3))) * (0.26 + 0.58 * db) * (1.0 - cursorRimProx * 0.80);
    rgb *= 1.0 - cutWall * 0.40 * glassStrength;

    // SIGNATURE LUXURY DETAIL: Luminous internal caustic focus along bottom light-exit bevel!
    float causticDist = clamp(bevelW * 0.42, 4.2, 8.2);
    float innerEdgeMask = smoothstep(0.6, 3.2, distFromEdge);
    float innerCausticBand = (1.0 - smoothstep(0.0, causticDist * 0.96, abs(distFromEdge - causticDist)))
      * innerEdgeMask * (0.16 + 0.84 * pow(db, 1.55));
    float bottomPool = smoothstep(0.08, 0.94, normLocal.y) * innerEdgeMask * (0.30 + 0.70 * bevelCurve);
    vec3 jewelCausticCol = clamp(fillCol.rgb * 2.10 + vec3(0.04, 0.12, 0.08), 0.0, 1.0);
    rgb += jewelCausticCol * (innerCausticBand * 0.46 + bottomPool * 0.12) * (1.0 + cursorRimProx * 0.45) * glassStrength;

    // Subtle watch-crystal overhead gloss gradient across the upper dome (never milky!)
    float topDomeSheen = smoothstep(0.32, -0.96, normLocal.y) * (1.0 - bevelCurve * 0.45);
    rgb += mix(vec3(0.86, 0.97, 0.93), vec3(1.0), 0.65) * topDomeSheen * 0.095 * glassStrength;
  } else {
    // ---- ILLUMINATED THICK JADE / ACCENT CRYSTAL (Dark Mode light-pastel primary with dark ink) ----
    vec3 brightCore = fillCol.rgb * 0.84;
    vec3 transmitted = refracted * 0.30 + fillCol.rgb * 0.72;
    rgb = mix(brightCore, transmitted, 0.26 + 0.28 * bevelCurve);

    float cutWall = (1.0 - smoothstep(0.0, 3.2, abs(distFromEdge - 2.8))) * (0.28 + 0.58 * db) * (1.0 - cursorRimProx * 0.80);
    rgb *= mix(vec3(1.0), fillCol.rgb * 0.42, cutWall * 0.50 * glassStrength);

    float causticDist = clamp(bevelW * 0.38, 3.8, 7.4);
    float innerEdgeMask = smoothstep(0.6, 3.0, distFromEdge);
    float innerCausticBand = (1.0 - smoothstep(0.0, causticDist * 0.92, abs(distFromEdge - causticDist)))
      * innerEdgeMask * (0.18 + 0.82 * pow(db, 1.45));
    rgb += mix(fillCol.rgb, vec3(1.0), 0.45) * innerCausticBand * 0.26 * glassStrength;
  }

  // Analytical 3D Fresnel Studio Softbox Reflection
  vec3 envCol = sampleStudioEnv(R, lightDir, isDark);
  float envStrength = clamp(
    fresnel * (fillY < 0.48 ? 0.62 : 0.40) * (0.14 + 0.86 * bevelCurve) * glassStrength,
    0.0,
    fillY < 0.48 ? 0.54 : 0.34
  );
  rgb = mix(rgb, envCol, envStrength);

  // Tight Physically-Based GGX Microfacet Specular + LIVE INTERACTIVE CURSOR CRYSTAL REFLECTION!
  vec3 L1 = normalize(vec3(-lightDir * 0.88, 0.66));
  vec3 L2 = normalize(vec3( lightDir * 0.84, 0.56));
  vec3 Lcur = normalize(vec3(toCursor, 84.0));
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);
  vec3 Hcur = normalize(Lcur + V);

  float ggxKey = clamp(ggxSpec(N, H1, 0.13) * 0.13 + ggxSpec(N, H2, 0.22) * 0.06, 0.0, 0.78);
  float ggxCurBevel = clamp(ggxSpec(N, Hcur, 0.15) * 0.28, 0.0, 0.85) * cursorRimProx * bevelCurve;
  float curCrystalSheen = (cursorFaceSpot * 0.24 + cursorFaceWide * 0.10) * (fillY < 0.48 ? 1.15 : 0.65);
  rgb += vec3(0.97, 1.0, 0.99) * (ggxKey + ggxCurBevel) * (fillY < 0.48 ? 0.92 : 0.62) * glassStrength;
  rgb = mix(rgb, vec3(0.94, 1.0, 0.98), clamp(curCrystalSheen * glassStrength, 0.0, 0.30));

  // Razor-Sharp Dual-Lobe Crystal Chamfer Rim + Continuous Radial Cursor Rim Catchlight
  float df2 = df * df;
  float db2 = db * db;
  float lobeFront = (df2 * df2) * sqrt(df);
  float lobeBack  = (db2 * db2) * sqrt(db);
  float curRimGlow = cursorRimProx * (0.55 + 0.45 * bevelCurve);

  float outerRim = 1.0 - smoothstep(0.0, 1.32, abs(distFromEdge - 0.74));
  float innerRim = 1.0 - smoothstep(0.0, 2.20, abs(distFromEdge - 2.20));

  vec3 topRimCol = vec3(0.96, 1.0, 0.99);
  vec3 botRimCol = clamp(fillCol.rgb * 1.95 + vec3(0.18, 0.28, 0.24), 0.0, 1.0);
  float topRimAmt = clamp(((0.22 + 0.92 * lobeFront + 1.25 * curRimGlow) * outerRim + 0.24 * (lobeFront + curRimGlow * 0.72) * innerRim) * glassStrength, 0.0, 0.94);
  float botRimAmt = clamp(((0.12 + 0.62 * lobeBack) * outerRim + 0.16 * lobeBack * innerRim) * glassStrength, 0.0, 0.52);
  rgb = mix(rgb, topRimCol, topRimAmt * (fillY < 0.48 ? 0.88 : 0.74));
  rgb = mix(rgb, botRimCol, botRimAmt * (fillY < 0.48 ? 0.42 : 0.26));

  // Precision deep optical silhouette bevel hairline on very outer edge (recedes cleanly under cursor glow!)
  float edgeHair = (1.0 - smoothstep(0.0, 1.05, distFromEdge)) * (0.14 + 0.46 * db) * (1.0 - curRimGlow * 0.90);
  rgb *= mix(vec3(1.0), fillCol.rgb * 0.38, edgeHair * 0.44 * glassStrength);

  // Realistic Curved-Bevel Chromatic Prism Gleam (Applied AFTER white specular rim so prism stays crystal clear!)
  if (bevelPrismZone > 0.01) {
    float prismCorner = smoothstep(0.08, 0.82, cornerCurvature);
    float prismLoc = clamp((0.28 + 0.72 * prismCorner) * (0.42 + 0.58 * max(df, db)) + curRimGlow * 1.05, 0.0, 1.55);
    float outerPrism = (1.0 - smoothstep(0.0, 2.1, abs(distFromEdge - 1.55))) * bevelPrismZone;
    float innerPrism = (1.0 - smoothstep(0.0, 2.7, abs(distFromEdge - 4.35))) * bevelPrismZone;
    float prismEnergy = clamp(max(uKacaOptical.y, 0.12) * 3.8, 0.26, 0.78) * prismLoc * glassStrength;
    rgb = mix(rgb, vec3(0.42, 0.88, 1.0), clamp(outerPrism * prismEnergy * 0.46, 0.0, 0.48));
    rgb = mix(rgb, vec3(1.0, 0.72, 0.42), clamp(innerPrism * prismEnergy * 0.36, 0.0, 0.38));
  }

  rgb = applyCursorMirrorReflection(rgb, screenPx, N, R, bevelCurve, fresnel, isDark, glassStrength);

  return applyKacaDither(screenPx, rgb, 0.65 / 255.0);
}

// Option 2: Miniature Blown-Borosilicate Optical Crystal Cursor (Liquid) & Crisp M3 Ring (Solid)
// Renders a 0ms hardware-locked precision pinpoint core + spring-smoothed optical refraction lens droplet.
vec4 evaluateOpticalCursor(
  vec2 screenPx,
  vec2 localPx,
  float rLens,
  float isLiquid,
  float isDark,
  float alpha,
  vec4 accentCol,
  vec4 extra
) {
  if (alpha <= 0.004) return vec4(0.0);
  vec2 coreLocal = localPx - extra.xy; // 0ms hardware pinpoint offset relative to smoothed lens center
  float press = extra.z;
  float modeCode = extra.w; // 0=default, 1=pointer, 2=text, 3=grab
  float dLens = length(localPx) - rLens;
  float dCore = length(coreLocal);

  vec4 outCol = vec4(0.0);

  if (isLiquid > 0.5) {
    // Soft contact shadow directly under the floating crystal droplet
    float dShadow = length(localPx - vec2(1.5, 4.0)) - rLens;
    if (dLens > 0.0 && dShadow < 14.0) {
      float sh = exp(-max(dShadow, 0.0) * 0.24) * (isDark > 0.5 ? 0.34 : 0.14) * alpha;
      outCol = vec4(isDark > 0.5 ? vec3(0.0, 0.01, 0.02) : vec3(0.04, 0.10, 0.12), sh);
    }

    // Borosilicate optical droplet lens interior & curved prism rim
    float lensMask = 1.0 - smoothstep(-0.85, 0.85, dLens);
    if (lensMask > 0.002) {
      vec2 invVp = 1.0 / max(uViewport, vec2(1.0));
      vec2 uv = clamp(vec2(screenPx.x * invVp.x, 1.0 - screenPx.y * invVp.y), vec2(0.002), vec2(0.998));

      vec2 norm2 = localPx / max(rLens, 1.0);
      float rNorm = clamp(length(norm2), 0.0, 1.0);
      float rimCurve = smoothstep(0.42, 1.0, rNorm);
      float domeSlope = pow(rNorm, 1.85) * 0.86;
      vec2 nXY = norm2 * domeSlope;
      vec3 N = vec3(nXY, sqrt(max(0.08, 1.0 - dot(nXY, nXY))));
      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 R = reflect(-V, N);
      vec3 refr = refract(-V, N, 0.6784);
      float fresnel = 0.04 + 0.96 * pow(1.0 - clamp(N.z, 0.0, 1.0), 3.6);

      float magPx = mix(10.5, 14.5, clamp(modeCode * 0.5, 0.0, 1.0)) * (1.0 - press * 0.22);
      vec2 baseRefrUv = vec2(refr.x * magPx * invVp.x, -refr.y * magPx * invVp.y);
      vec2 dispUv = baseRefrUv * (0.48 * rimCurve);
      vec3 lensRgb = sampleCauchy3(uBackdropSharp, uv, baseRefrUv, dispUv, rimCurve);
      lensRgb = applyKacaVibrancy(lensRgb, 1.18);

      // Studio Fresnel skylight + dual-lobe specular rim catchlight
      vec2 lightDir = uKacaLightDir;
      vec2 out2 = rNorm > 0.001 ? (norm2 / rNorm) : vec2(0.0, -1.0);
      float df = max(0.0, dot(out2, -lightDir));
      float db = max(0.0, dot(out2,  lightDir));
      vec3 envCol = sampleStudioEnv(R, lightDir, isDark);
      lensRgb = mix(lensRgb, envCol, clamp(fresnel * 0.42, 0.0, 0.45));

      float outerRim = 1.0 - smoothstep(0.0, 1.55, abs(-dLens - 0.75));
      float innerRim = 1.0 - smoothstep(0.0, 2.6, abs(-dLens - 2.6));
      vec3 rimSpec = isDark > 0.5 ? vec3(0.95, 0.99, 1.0) : vec3(1.0);
      lensRgb = mix(lensRgb, rimSpec, clamp(outerRim * (0.42 + 0.56 * df) + innerRim * 0.22 * db, 0.0, 0.92));

      // Subtle cool/warm curved-bevel prism gleam around the droplet rim
      float prismRing = (1.0 - smoothstep(0.0, 2.2, abs(-dLens - 1.9))) * rimCurve;
      lensRgb = mix(lensRgb, vec3(0.38, 0.84, 1.0), prismRing * (0.24 + 0.28 * df));
      lensRgb = mix(lensRgb, vec3(1.0, 0.68, 0.38), prismRing * (0.18 + 0.24 * db));

      // Crisp optical silhouette edge in Light Mode so crystal droplet reads effortlessly on white
      if (isDark < 0.5) {
        float sil = (1.0 - smoothstep(0.0, 1.25, -dLens)) * (0.28 + 0.38 * db);
        lensRgb *= mix(vec3(1.0), vec3(0.72, 0.80, 0.85), sil);
      }

      // Pointer / Grab accent ring tint
      if (modeCode > 0.5 && modeCode < 1.5 || modeCode > 2.5) {
        lensRgb = mix(lensRgb, mix(accentCol.rgb, vec3(1.0), isDark > 0.5 ? 0.35 : 0.15), outerRim * 0.42);
      }

      float lensAlpha = lensMask * alpha * mix(0.88, 0.96, clamp(fresnel + outerRim, 0.0, 1.0));
      outCol.rgb = mix(outCol.rgb, lensRgb, lensAlpha);
      outCol.a = max(outCol.a, lensAlpha);
    }
  } else {
    // Solid Stock AOSP Mode: clean Material 3 crisp translucent accent ring
    float ringW = modeCode > 0.5 ? 1.85 : 1.55;
    float ringMask = (1.0 - smoothstep(ringW * 0.45, ringW + 0.75, abs(dLens))) * alpha;
    if (ringMask > 0.002) {
      vec3 ringCol = mix(accentCol.rgb, isDark > 0.5 ? vec3(0.95) : vec3(0.10), 0.28);
      outCol = vec4(ringCol, ringMask * 0.82);
    }
  }

  // 0ms Hardware-Locked Precision Core (Pinpoint Dot or Crisp I-Beam for text input)
  float coreMask = 0.0;
  float haloMask = 0.0;
  if (modeCode > 1.5 && modeCode < 2.5) {
    // Text I-beam hairline
    float dBar = sdRoundedBox(coreLocal, vec2(0.85, 8.0), 0.85);
    coreMask = 1.0 - smoothstep(-0.6, 0.6, dBar);
    haloMask = (1.0 - smoothstep(0.2, 2.2, dBar)) * (1.0 - coreMask);
  } else {
    float coreR = mix(2.35, 1.85, press);
    coreMask = 1.0 - smoothstep(coreR - 0.65, coreR + 0.65, dCore);
    haloMask = (1.0 - smoothstep(coreR + 0.2, coreR + 2.1, dCore)) * (1.0 - coreMask);
  }

  if (haloMask > 0.002) {
    vec3 haloCol = isDark > 0.5 ? vec3(0.02, 0.04, 0.05) : vec3(1.0);
    float ha = haloMask * alpha * 0.76;
    outCol.rgb = mix(outCol.rgb, haloCol, ha);
    outCol.a = max(outCol.a, ha);
  }
  if (coreMask > 0.002) {
    vec3 coreCol = modeCode > 0.5 ? accentCol.rgb : (isDark > 0.5 ? vec3(0.98, 1.0, 1.0) : vec3(0.08, 0.14, 0.12));
    float ca = coreMask * alpha;
    outCol.rgb = mix(outCol.rgb, coreCol, ca);
    outCol.a = max(outCol.a, ca);
  }

  return outCol;
}

void main() {
  if (vClipRect.z > 0.0) {
    if (
      vScreenPx.x < vClipRect.x ||
      vScreenPx.x > vClipRect.x + vClipRect.z ||
      vScreenPx.y < vClipRect.y ||
      vScreenPx.y > vClipRect.y + vClipRect.w
    ) {
      discard;
    }
  }

  float radius = vParams.x;
  float borderW = vParams.y;
  float shapeType = vParams.z;
  float morph = vParams.w;

  float d = 0.0;
  float effRadius = radius;
  bool supportsGlass = false;

  if (shapeType < 0.5) {
    // 0: Rounded Rect / Pill / Squircle
    d = sdRoundedBox(vLocalPx, vHalfSize, radius);
    supportsGlass = true;
  } else if (shapeType < 1.5) {
    // 1: M3 Expressive Morphing Shape
    float r = min(vHalfSize.x, vHalfSize.y);
    d = sdExpressiveShape(vLocalPx, r, morph);
  } else if (shapeType < 2.5) {
    // 2: Liquid Metaball Pill (smooth-min between primary pill & trailing spring pill)
    float d1 = sdRoundedBox(vLocalPx, vHalfSize, radius);
    vec2 trailOffset = vec2(vExtra.x, 0.0);
    vec2 trailHalf = vec2(max(4.0, vExtra.y), vHalfSize.y * 0.92);
    float d2 = sdRoundedBox(vLocalPx - trailOffset, trailHalf, radius);
    d = smin(d1, d2, max(2.0, vExtra.z));
    supportsGlass = true;
  } else if (shapeType < 3.5) {
    // 3: Analytic SDF Vector Icon
    float s = min(vHalfSize.x, vHalfSize.y);
    d = sdIcon(vLocalPx, s, vExtra.x, vExtra.y);
  } else if (shapeType < 4.5) {
    // 4: M3 Expressive Per-Corner Rounded Box (vExtra = rTL, rTR, rBR, rBL)
    d = sdRoundedBox4(vLocalPx, vHalfSize, vExtra);
    effRadius = max(max(vExtra.x, vExtra.y), max(vExtra.z, vExtra.w));
    supportsGlass = true;
  } else {
    // 5: Option 2 — Optical Crystal Cursor Lens + 0ms Precision Pinpoint Core
    vec4 curOut = evaluateOpticalCursor(
      vScreenPx,
      vLocalPx,
      min(vHalfSize.x, vHalfSize.y),
      radius,
      borderW,
      morph,
      vFillColor,
      vExtra
    );
    if (curOut.a <= 0.002) discard;
    fragColor = curOut;
    return;
  }

  float aa = max(fwidth(d), 0.75);
  float fillMask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);

  // Zero-extra-draw-call physical borosilicate & thick-crystal REFRACTIVE CAUSTIC SHADOW beneath floating glass slabs
  if (fillMask <= 0.001) {
    float maxShadowDist = clamp(min(vHalfSize.x, vHalfSize.y) * 0.88, 12.0, 28.0);
    if (supportsGlass && morph > 0.01 && uKacaMode.x > 0.5 && d > 0.0 && d < maxShadowDist) {
      bool isThickCrystal = morph > 1.005;
      float gStr = isThickCrystal ? clamp(morph - 1.0, 0.0, 1.0) : clamp(morph, 0.0, 1.0);
      float isDark = uKacaMode.y;
      float shadowScale = clamp(maxShadowDist / 28.0, 0.45, 1.0);
      vec2 lightShift = vec2(uKacaLightDir.x * 4.5, abs(uKacaLightDir.y) * 9.5 + 3.0) * shadowScale;
      vec2 shLocal = vLocalPx - lightShift;
      float dSh;
      if (shapeType > 3.5) {
        dSh = sdRoundedBox4(shLocal, vHalfSize, vExtra);
      } else if (shapeType > 1.5 && shapeType < 2.5) {
        vec2 trailOffset = vec2(vExtra.x, 0.0);
        vec2 trailHalf = vec2(max(4.0, vExtra.y), vHalfSize.y * 0.92);
        dSh = smin(
          sdRoundedBox(shLocal, vHalfSize, radius),
          sdRoundedBox(shLocal - trailOffset, trailHalf, radius),
          max(2.0, vExtra.z)
        );
      } else {
        dSh = sdRoundedBox(shLocal, vHalfSize, radius);
      }

      // Compute outward radial direction from the card edge for directional caustic transmission
      vec2 outDir = normalize(vLocalPx / max(vHalfSize, vec2(1.0)) + vec2(1e-5));
      float lightTransAlign = clamp(dot(outDir, normalize(lightShift)), 0.0, 1.0);
      float fade = smoothstep(maxShadowDist, 1.8, d);

      // 1) Cool borosilicate or deep tinted crystal outer shadow envelope (scaled cleanly to avoid muddy chip halos!)
      float contactAO = exp(-d * (0.68 / shadowScale)) * (isThickCrystal ? 0.50 : 0.38);
      float softDrop  = exp(-max(dSh, 0.0) * ((isThickCrystal ? 0.115 : 0.125) / shadowScale)) * (isThickCrystal ? 0.88 : 0.76);
      float shAlpha = (contactAO + softDrop) * fade * gStr * (isDark > 0.5 ? 0.36 : (isThickCrystal ? 0.20 : 0.135));

      // 2) Optical refractive caustic light ribbon focused inside the cast shadow (Liquid Glass path)
      float isLiquid = step(1.5, uKacaMode.x);
      float causticBand = exp(-pow((d - 7.0 * shadowScale) / (3.6 * shadowScale), 2.0));
      float causticCore = exp(-pow((d - 4.0 * shadowScale) / (1.8 * shadowScale), 2.0)) * 0.62;
      float causticStrength = (causticBand + causticCore) * (0.20 + 0.80 * lightTransAlign * lightTransAlign)
        * fade * gStr * isLiquid * uKacaOptical.w;
      if (shAlpha <= 0.002 && causticStrength <= 0.002) discard;

      // Sample local backdrop color only when needed (skip texture fetch on dark non-liquid shadows)
      vec3 bgCol = vec3(0.0);
      if (isLiquid > 0.5 || isDark < 0.5) {
        vec2 invVp = 1.0 / max(uViewport, vec2(1.0));
        vec2 bgUv = clamp(vec2(vScreenPx.x * invVp.x, 1.0 - vScreenPx.y * invVp.y), vec2(0.002), vec2(0.998));
        bgCol = texture(uBackdropBlur, bgUv).rgb;
      }

      vec3 shadowRgb = isDark > 0.5
        ? vec3(0.002, 0.010, 0.016)
        : (isThickCrystal
            ? mix(vFillColor.rgb * 0.28, vec3(0.02, 0.08, 0.07), 0.45)
            : mix(bgCol * 0.38, vec3(0.04, 0.11, 0.13), 0.58));

      // Luminous focused caustic ribbon — clear aqua-white for borosilicate, rich jewel-tinted glow for thick crystal!
      vec3 causticRgb = isDark > 0.5
        ? mix(bgCol * 1.65 + vec3(0.14, 0.26, 0.25), vec3(0.74, 0.98, 0.95), 0.54)
        : mix(min(bgCol * 1.15 + vec3(0.18, 0.22, 0.21), vec3(1.0)), vec3(0.94, 1.0, 0.99), 0.72);
      if (isThickCrystal) {
        vec3 jewelGlow = clamp(vFillColor.rgb * (isDark > 0.5 ? 1.15 : 1.95) + vec3(0.08, 0.18, 0.14), 0.0, 1.0);
        causticRgb = mix(causticRgb, jewelGlow, isDark > 0.5 ? 0.74 : 0.68);
      }

      // Carve the bright focused caustic pocket right through the shadow penumbra
      float causticMix = clamp(causticStrength * (isDark > 0.5 ? 0.58 : (isThickCrystal ? 0.76 : 0.88)), 0.0, 0.92);
      vec3 outCol = mix(shadowRgb, causticRgb, causticMix);
      float outAlpha = max(
        shAlpha * (1.0 - causticMix * (isDark > 0.5 ? 0.14 : (isThickCrystal ? 0.28 : 0.44))),
        causticStrength * (isDark > 0.5 ? 0.22 : (isThickCrystal ? 0.32 : 0.26))
      );
      if (outAlpha <= 0.002) discard;
      fragColor = vec4(outCol, clamp(outAlpha, 0.0, 0.95));
      return;
    }
    discard;
  }

  vec4 color = vec4(vFillColor.rgb, vFillColor.a * fillMask);

  // Dynamic per-icon adaptive contrast on stacked Kaca Glass (matches TextEngine WCAG perceptual crossover!)
  if (shapeType > 2.5 && shapeType < 3.5 && uAdaptiveIcon.x > 0.5 && uKacaMode.x > 0.5 && vExtra.z < 0.5) {
    vec2 invVp = 1.0 / max(uViewport, vec2(1.0));
    vec2 cuv = clamp(vec2(vCenterPx.x * invVp.x, 1.0 - vCenterPx.y * invVp.y), vec2(0.002), vec2(0.998));
    vec3 bg = texture(uBackdropBlur, cuv).rgb;
    float bgY = dot(bg, kBt709);
    float effY = mix(bgY, uAdaptiveIcon.y, uAdaptiveIcon.z);
    vec3 ink = color.rgb;
    float inkY = dot(ink, kBt709);
    float chroma = max(ink.r, max(ink.g, ink.b)) - min(ink.r, min(ink.g, ink.b));
    if (inkY < 0.52) {
      float darkBg = 1.0 - smoothstep(0.49, 0.53, effY);
      float targetLuma = mix(1.0, 0.88, clamp(inkY / 0.48, 0.0, 1.0));
      vec3 lifted = mix(vec3(targetLuma), clamp(ink * 2.1 + vec3(0.38), 0.0, 1.0), clamp(chroma * 2.4, 0.0, 0.85));
      color.rgb = mix(ink, lifted, darkBg);
    } else {
      float brightBg = smoothstep(0.52, 0.56, effY);
      float targetLuma = mix(0.20, 0.06, clamp((inkY - 0.52) / 0.48, 0.0, 1.0));
      vec3 deepened = mix(vec3(targetLuma), ink * 0.34, clamp(chroma * 2.4, 0.0, 0.85));
      color.rgb = mix(ink, deepened, brightBg);
    }
  }

  // Live Yasvara Kaca Optical Glass Pass (Clear Borosilicate OR Thick Deep-Tinted Crystal Glass)
  bool isActiveLiquidGlass = supportsGlass && morph > 0.01 && uKacaMode.x > 1.5;
  if (supportsGlass && morph > 0.01 && uKacaMode.x > 0.5 && fillMask > 0.002) {
    bool isThickCrystal = morph > 1.005;
    float glassStrength = isThickCrystal ? clamp(morph - 1.0, 0.0, 1.0) : clamp(morph, 0.0, 1.0);
    vec3 glassRgb = isThickCrystal
      ? evaluateThickCrystalGlass(
          vScreenPx,
          vLocalPx,
          vHalfSize,
          d,
          effRadius,
          vFillColor,
          glassStrength
        )
      : evaluateKacaGlass(
          vScreenPx,
          vLocalPx,
          vHalfSize,
          d,
          effRadius,
          vFillColor,
          glassStrength
        );
    color.rgb = mix(vFillColor.rgb, glassRgb, glassStrength);
    color.a = mix(vFillColor.a, 1.0, glassStrength) * fillMask;
  }

  // GPU Material 3 Sparkle / Ink Ripple analytically clipped to exact SDF
  if (vRipple.w > 0.004 && fillMask > 0.01) {
    float rDist = length(vScreenPx - vRipple.xy);
    float rEdge = max(8.0, vRipple.z);
    float ripMask = 1.0 - smoothstep(rEdge - 18.0, rEdge + 2.0, rDist);
    float sparkle = hash21(floor(vScreenPx * 0.5) + vec2(floor(uTime * 18.0), 7.0));
    float shimmer = 0.76 + 0.24 * smoothstep(0.55, 0.98, sparkle);
    vec3 rippleTint = mix(vec3(1.0), vStrokeColor.a > 0.1 ? vStrokeColor.rgb : vec3(1.0), 0.25);
    float alpha = ripMask * vRipple.w * shimmer;
    color.rgb = mix(color.rgb, rippleTint, alpha);
    color.a = max(color.a, alpha * fillMask);
  }

  // Crisp hairline stroke (suppressed on active Liquid Glass cards so optical glass edges stay pure; preserved for focus rings & Stock/Frost!)
  if (borderW > 0.0 && vStrokeColor.a > 0.001 && (!isActiveLiquidGlass || borderW > 1.35)) {
    float outerM = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);
    float innerM = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d + borderW);
    float strokeMask = clamp(outerM - innerM, 0.0, 1.0) * vStrokeColor.a;
    color.rgb = mix(color.rgb, vStrokeColor.rgb, strokeMask);
    color.a = max(color.a, strokeMask);
  }

  if (color.a <= 0.002) discard;
  fragColor = color;
}
`;

export class SdfBatchRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private readonly data: Float32Array;
  private count = 0;

  private readonly uViewportLoc: WebGLUniformLocation | null;
  private readonly uTimeLoc: WebGLUniformLocation | null;
  private readonly uBackdropSharpLoc: WebGLUniformLocation | null;
  private readonly uBackdropBlurLoc: WebGLUniformLocation | null;
  private readonly uKacaModeLoc: WebGLUniformLocation | null;
  private readonly uKacaLensLoc: WebGLUniformLocation | null;
  private readonly uKacaOpticalLoc: WebGLUniformLocation | null;
  private readonly uKacaColorLoc: WebGLUniformLocation | null;
  private readonly uKacaLinearLightLoc: WebGLUniformLocation | null;
  private readonly uKacaLightDirLoc: WebGLUniformLocation | null;
  private readonly uKacaPointerLoc: WebGLUniformLocation | null;
  private readonly uKacaCursorLoc: WebGLUniformLocation | null;
  private readonly uAdaptiveIconLoc: WebGLUniformLocation | null;

  private sharpTex: WebGLTexture | null = null;
  private blurTex: WebGLTexture | null = null;
  private kacaParams: KacaUniformParams | null = null;
  private lightDirX = 0.8660254;
  private lightDirY = 0.5;
  private pointerPxX = 0;
  private pointerPxY = 0;
  private pointerAlpha = 0;
  private cursorRadiusPx = 14.5;
  private cursorPress = 0;
  private cursorModeCode = 0;
  private cursorActive = 0;
  private adaptiveIconsEnabled = false;
  private adaptiveGlassBaseLuma = 0.96;
  private adaptiveGlassTintMix = 0.14;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, SDF_VS, SDF_FS, 'sdf-batch');
    this.uViewportLoc = gl.getUniformLocation(this.program, 'uViewport');
    this.uTimeLoc = gl.getUniformLocation(this.program, 'uTime');
    this.uBackdropSharpLoc = gl.getUniformLocation(this.program, 'uBackdropSharp');
    this.uBackdropBlurLoc = gl.getUniformLocation(this.program, 'uBackdropBlur');
    this.uKacaModeLoc = gl.getUniformLocation(this.program, 'uKacaMode');
    this.uKacaLensLoc = gl.getUniformLocation(this.program, 'uKacaLens');
    this.uKacaOpticalLoc = gl.getUniformLocation(this.program, 'uKacaOptical');
    this.uKacaColorLoc = gl.getUniformLocation(this.program, 'uKacaColor');
    this.uKacaLinearLightLoc = gl.getUniformLocation(this.program, 'uKacaLinearLight');
    this.uKacaLightDirLoc = gl.getUniformLocation(this.program, 'uKacaLightDir');
    this.uKacaPointerLoc = gl.getUniformLocation(this.program, 'uKacaPointer');
    this.uKacaCursorLoc = gl.getUniformLocation(this.program, 'uKacaCursor');
    this.uAdaptiveIconLoc = gl.getUniformLocation(this.program, 'uAdaptiveIcon');

    // Zero-copy Float32Array view directly inside hand-written WAT WebAssembly.Memory
    this.data = getYasvaraWasmKernel().sdfBuffer;

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) throw new Error('Failed to create SdfBatch VAO/VBO');
    this.vao = vao;
    this.vbo = vbo;

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);

    const stride = FLOATS_PER_INSTANCE * 4;
    for (let loc = 0; loc < 7; loc++) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, loc * 16);
      gl.vertexAttribDivisor(loc, 1);
    }

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  public setKacaBackdrop(
    sharpTex: WebGLTexture | null,
    blurTex: WebGLTexture | null,
    params: KacaUniformParams | null,
    parallaxX = 0,
    parallaxY = 0,
    pointerPxX = 0,
    pointerPxY = 0,
    pointerAlpha = 0,
  ): void {
    this.sharpTex = sharpTex;
    this.blurTex = blurTex;
    this.kacaParams = params;
    // Dynamically tilt & normalize the dual-lobe specular light direction in native WASM SIMD128 (`f64x2`)
    const kernel = getYasvaraWasmKernel();
    kernel.computeKacaLightF64x2(parallaxX, parallaxY);
    this.lightDirX = kernel.kacaLightMemF64[0];
    this.lightDirY = kernel.kacaLightMemF64[1];
    this.pointerPxX = pointerPxX;
    this.pointerPxY = pointerPxY;
    this.pointerAlpha = pointerAlpha;
  }

  public setOpticalCursor(
    radiusPx: number,
    press: number,
    modeCode: number,
    active: boolean,
  ): void {
    this.cursorRadiusPx = radiusPx;
    this.cursorPress = press;
    this.cursorModeCode = modeCode;
    this.cursorActive = active ? 1.0 : 0.0;
  }

  public setAdaptiveIcons(
    enabled: boolean,
    glassBaseLuma = 0.96,
    glassTintMix = 0.14,
  ): void {
    this.adaptiveIconsEnabled = enabled;
    this.adaptiveGlassBaseLuma = glassBaseLuma;
    this.adaptiveGlassTintMix = glassTintMix;
  }

  public begin(): void {
    this.count = 0;
  }

  public push(opts: SdfInstanceOptions): void {
    if (this.count >= MAX_INSTANCES) return;
    const o = this.count * FLOATS_PER_INSTANCE;
    const d = this.data;
    const shapeType = opts.shapeType ?? SdfShapeType.RoundedRect;

    d[o + 0] = opts.x;
    d[o + 1] = opts.y;
    d[o + 2] = opts.w;
    d[o + 3] = opts.h;

    d[o + 4] = opts.radius ?? 0;
    d[o + 5] = opts.borderWidth ?? 0;
    d[o + 6] = shapeType;
    // Encode Kaca glass strength in slot 7 when not using ExpressiveMorph:
    //   [0..1]   => Clear Optical Borosilicate Glass
    //   (1..2]   => Thick Deep-Tinted Optical Crystal Glass (1.0 + strength)
    const thickVal = opts.thickGlass !== undefined && opts.thickGlass > 0.005
      ? 1.0 + Math.min(1.0, Math.max(0.01, opts.thickGlass))
      : null;
    d[o + 7] =
      shapeType === SdfShapeType.ExpressiveMorph
        ? (opts.morphFactor ?? 0)
        : (thickVal ?? opts.glass ?? opts.morphFactor ?? 0);

    d[o + 8] = opts.fill[0];
    d[o + 9] = opts.fill[1];
    d[o + 10] = opts.fill[2];
    d[o + 11] = opts.fill[3];

    const st = opts.stroke ?? TRANSPARENT;
    d[o + 12] = st[0];
    d[o + 13] = st[1];
    d[o + 14] = st[2];
    d[o + 15] = st[3];

    d[o + 16] = opts.rippleX ?? 0;
    d[o + 17] = opts.rippleY ?? 0;
    d[o + 18] = opts.rippleRadius ?? 0;
    d[o + 19] = opts.rippleAlpha ?? 0;

    d[o + 20] = opts.clipX ?? 0;
    d[o + 21] = opts.clipY ?? 0;
    d[o + 22] = opts.clipW ?? 0;
    d[o + 23] = opts.clipH ?? 0;

    d[o + 24] = opts.extra0 ?? 0;
    d[o + 25] = opts.extra1 ?? 0;
    d[o + 26] = opts.extra2 ?? 0;
    d[o + 27] = opts.extra3 ?? 0;

    this.count++;
  }

  public pushIcon(
    icon: SdfIconId,
    cx: number,
    cy: number,
    size: number,
    color: RGBA,
    param = 0,
    clip?: { x: number; y: number; w: number; h: number },
    adaptive = true,
  ): void {
    const half = size * 0.5;
    this.push({
      x: cx - half,
      y: cy - half,
      w: size,
      h: size,
      shapeType: SdfShapeType.Icon,
      fill: color,
      extra0: icon,
      extra1: param,
      extra2: adaptive ? 0 : 1,
      clipX: clip?.x,
      clipY: clip?.y,
      clipW: clip?.w,
      clipH: clip?.h,
    });
  }

  public pushOpticalCursor(
    snap: OpticalCursorSnapshot,
    isDark: boolean,
    isLiquid: boolean,
    accentColor: RGBA,
  ): void {
    if (!snap.active || snap.alpha <= 0.004) return;
    const r = snap.radius;
    this.push({
      x: snap.lensX - r,
      y: snap.lensY - r,
      w: r * 2,
      h: r * 2,
      radius: isLiquid ? 1.0 : 0.0,
      borderWidth: isDark ? 1.0 : 0.0,
      shapeType: SdfShapeType.OpticalCursor,
      morphFactor: snap.alpha,
      fill: accentColor,
      extra0: snap.coreX - snap.lensX,
      extra1: snap.coreY - snap.lensY,
      extra2: snap.press,
      extra3: snap.modeCode,
    });
  }

  public flush(viewportW: number, viewportH: number, timeSec: number): number {
    if (this.count === 0) return 0;

    // 4-plane branchless native W3C WebAssembly SIMD128 (`f32x4` + `i8x16.shuffle` + 7x `v128` memcpy)
    // viewport frustum culling & stream compaction before uploading GPU vertex buffer!
    const visibleCount = getYasvaraWasmKernel().cullAndPackSdfSimd128(
      this.count,
      viewportW,
      viewportH,
      36,
    );
    if (visibleCount <= 0) {
      this.count = 0;
      return 0;
    }

    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uViewportLoc, viewportW, viewportH);
    gl.uniform1f(this.uTimeLoc, timeSec);
    gl.uniform4f(
      this.uKacaCursorLoc,
      this.cursorRadiusPx,
      this.cursorPress,
      this.cursorModeCode,
      this.cursorActive,
    );

    const kp = this.kacaParams;
    if (kp && this.sharpTex && this.blurTex && kp.shaderPath > 0) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.sharpTex);
      gl.uniform1i(this.uBackdropSharpLoc, 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.blurTex);
      gl.uniform1i(this.uBackdropBlurLoc, 2);

      gl.uniform4f(
        this.uKacaModeLoc,
        kp.shaderPath,
        kp.isDark ? 1.0 : 0.0,
        kp.cornerExponent,
        kp.bevelRatio,
      );
      gl.uniform4f(
        this.uKacaLensLoc,
        kp.refractionPx,
        kp.falloffP,
        kp.endP,
        kp.invOneMinusEndP,
      );
      gl.uniform4f(
        this.uKacaOpticalLoc,
        kp.rimSharpMix,
        kp.dispersion,
        kp.saturation,
        kp.rimIntensity,
      );
      gl.uniform4f(
        this.uKacaColorLoc,
        kp.lumaFloor,
        kp.lumaCeiling,
        kp.labClampMix,
        kp.tintAlpha,
      );
      gl.uniform4fv(this.uKacaLinearLightLoc, kp.linearLightRgba);
      gl.uniform2f(this.uKacaLightDirLoc, this.lightDirX, this.lightDirY);
      gl.uniform3f(this.uKacaPointerLoc, this.pointerPxX, this.pointerPxY, this.pointerAlpha);
      gl.uniform4f(
        this.uAdaptiveIconLoc,
        this.adaptiveIconsEnabled ? 1.0 : 0.0,
        this.adaptiveGlassBaseLuma,
        this.adaptiveGlassTintMix,
        0.0,
      );
    } else {
      if (this.sharpTex) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.sharpTex);
        gl.uniform1i(this.uBackdropSharpLoc, 1);
      }
      gl.uniform4f(this.uKacaModeLoc, 0, 0, 2, 0);
      gl.uniform2f(this.uKacaLightDirLoc, this.lightDirX, this.lightDirY);
      gl.uniform3f(this.uKacaPointerLoc, this.pointerPxX, this.pointerPxY, this.pointerAlpha);
      gl.uniform4f(this.uAdaptiveIconLoc, 0.0, 0.96, 0.14, 0.0);
    }

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, visibleCount * FLOATS_PER_INSTANCE));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, visibleCount);
    gl.bindVertexArray(null);

    this.count = 0;
    return 1;
  }

  public dispose(): void {
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteBuffer(this.vbo);
    this.gl.deleteProgram(this.program);
  }
}
