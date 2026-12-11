import { createProgram } from './glUtils';
import type { KacaUniformParams } from './kacaEngine';
import { RGBA } from './m3Color';
import { getYasvaraWasmKernel, SDF_FLOATS_PER_INSTANCE, SDF_MAX_INSTANCES } from './wasmKernel';

const MAX_INSTANCES = SDF_MAX_INSTANCES;
const FLOATS_PER_INSTANCE = SDF_FLOATS_PER_INSTANCE; // 7 x vec4

export const enum SdfShapeType {
  RoundedRect = 0,
  ExpressiveMorph = 1,
  LiquidMetaball = 2,
  Icon = 3,
  PerCornerRect = 4,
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
out vec4 vParams;
out vec4 vFillColor;
out vec4 vStrokeColor;
out vec4 vRipple;
out vec4 vClipRect;
out vec4 vExtra;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  // Expand quad slightly for crisp AA and liquid metaball overhang
  float pad = aParams.z > 1.5 && aParams.z < 2.5 ? 24.0 : 3.0;
  vec2 rectPos = aRect.xy - vec2(pad);
  vec2 rectSize = aRect.zw + vec2(pad * 2.0);
  vec2 px = rectPos + corner * rectSize;

  vScreenPx = px;
  vHalfSize = aRect.zw * 0.5;
  vLocalPx = px - (aRect.xy + vHalfSize);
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

float sdIcon(vec2 p, float s, float iconId, float param) {
  vec2 q = p / max(s, 1.0); // normalized to [-1, 1] (+y down in screen space)
  float stroke = 0.145;

  if (iconId < 0.5) {
    // 0: Pure-Math Yasvara Y Brand Mark (flip y to +y-up canonical space)
    return sdYasvaraMark(vec2(q.x, -q.y)) * s;
  } else if (iconId < 1.5) {
    // 1: Morphing Sun (param=0) <-> Moon (param=1)
    float m = clamp(param, 0.0, 1.0);
    float coreR = mix(0.36, 0.62, m);
    float sunCore = length(q) - coreR;
    // Moon cutout moves in as m -> 1
    vec2 cutCenter = mix(vec2(1.45, -1.1), vec2(0.34, -0.26), m);
    float moon = max(sunCore, -(length(q - cutCenter) - 0.50));

    // 8 crisp radial rays shrink out as m -> 1
    float rayScale = 1.0 - m;
    float d = moon;
    if (rayScale > 0.02) {
      float ang = atan(q.y, q.x);
      float sector = mod(ang + 0.3927, 0.7854) - 0.3927;
      vec2 rp = vec2(cos(sector), sin(sector)) * length(q);
      float ray = sdSegment(rp, vec2(0.56, 0.0), vec2(0.56 + 0.26 * rayScale, 0.0)) - 0.075 * rayScale;
      d = min(d, ray);
    }
    return d * s;
  } else if (iconId < 2.5) {
    // 2: Download arrow
    float stem = sdSegment(q, vec2(0.0, -0.58), vec2(0.0, 0.28)) - stroke;
    float lWing = sdSegment(q, vec2(-0.38, -0.06), vec2(0.0, 0.32)) - stroke;
    float rWing = sdSegment(q, vec2(0.38, -0.06), vec2(0.0, 0.32)) - stroke;
    float tray = sdSegment(q, vec2(-0.54, 0.64), vec2(0.54, 0.64)) - stroke;
    return min(min(stem, tray), min(lWing, rWing)) * s;
  } else if (iconId < 3.5) {
    // 3: External Arrow Up-Right
    float diag = sdSegment(q, vec2(-0.46, 0.46), vec2(0.46, -0.46)) - stroke;
    float topBar = sdSegment(q, vec2(-0.14, -0.46), vec2(0.46, -0.46)) - stroke;
    float rightBar = sdSegment(q, vec2(0.46, -0.46), vec2(0.46, 0.14)) - stroke;
    return min(diag, min(topBar, rightBar)) * s;
  } else if (iconId < 4.5) {
    // 4: Copy (two overlapping rounded squares)
    float backBox = abs(sdRoundedBox(q - vec2(-0.18, -0.18), vec2(0.36, 0.42), 0.12)) - 0.095;
    float frontBox = abs(sdRoundedBox(q - vec2(0.18, 0.18), vec2(0.36, 0.42), 0.12)) - 0.095;
    return min(backBox, frontBox) * s;
  } else if (iconId < 5.5) {
    // 5: Checkmark
    float a = sdSegment(q, vec2(-0.52, 0.04), vec2(-0.12, 0.44)) - stroke;
    float b = sdSegment(q, vec2(-0.12, 0.44), vec2(0.56, -0.36)) - stroke;
    return min(a, b) * s;
  } else if (iconId < 6.5) {
    // 6: Close X
    float a = sdSegment(q, vec2(-0.44, -0.44), vec2(0.44, 0.44)) - stroke;
    float b = sdSegment(q, vec2(0.44, -0.44), vec2(-0.44, 0.44)) - stroke;
    return min(a, b) * s;
  } else if (iconId < 7.5) {
    // 7: Telemetry / Pulse wave
    float a = sdSegment(q, vec2(-0.72, 0.06), vec2(-0.34, 0.06)) - 0.11;
    float b = sdSegment(q, vec2(-0.34, 0.06), vec2(-0.12, -0.46)) - 0.11;
    float c = sdSegment(q, vec2(-0.12, -0.46), vec2(0.16, 0.48)) - 0.11;
    float d2 = sdSegment(q, vec2(0.16, 0.48), vec2(0.38, 0.06)) - 0.11;
    float e = sdSegment(q, vec2(0.38, 0.06), vec2(0.72, 0.06)) - 0.11;
    return min(min(min(a, b), min(c, d2)), e) * s;
  } else if (iconId < 8.5) {
    // 8: Chevron Right
    float a = sdSegment(q, vec2(-0.22, -0.44), vec2(0.26, 0.0)) - stroke;
    float b = sdSegment(q, vec2(0.26, 0.0), vec2(-0.22, 0.44)) - stroke;
    return min(a, b) * s;
  } else if (iconId < 9.5) {
    // 9: Filled rounded Play triangle (pointing right)
    vec2 p0 = vec2(-0.34, -0.46);
    vec2 p1 = vec2(-0.34, 0.46);
    vec2 p2 = vec2(0.50, 0.0);
    vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2;
    vec2 v0 = q - p0, v1 = q - p1, v2 = q - p2;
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
    float ca = cos(param);
    float sa = sin(param);
    vec2 rq = mat2(ca, -sa, sa, ca) * q;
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
    float cb = cos(-param * 1.5);
    float sb = sin(-param * 1.5);
    vec2 iq = mat2(cb, -sb, sb, cb) * q;
    float iAng = atan(iq.y, iq.x);
    float spokeSec = 6.2831853 / 3.0;
    float isa = mod(iAng + spokeSec * 0.5, spokeSec) - spokeSec * 0.5;
    vec2 isp = vec2(cos(isa), sin(isa)) * length(iq);
    float spoke = sdSegment(isp, vec2(0.10, 0.0), vec2(0.32, 0.0)) - 0.062;
    float hub = abs(length(iq) - 0.14) - 0.055;
    float innerRotor = min(spoke, hub);

    return min(ring, innerRotor) * s;
  } else if (iconId < 11.5) {
    // 11: Vulkan-inspired geometric V-prism frame glyph
    float lLeg = sdSegment(q, vec2(-0.56, -0.44), vec2(0.0, 0.54)) - 0.125;
    float rLeg = sdSegment(q, vec2(0.56, -0.44), vec2(0.0, 0.54)) - 0.125;
    float arc = abs(length(q - vec2(0.0, -0.28)) - 0.50) - 0.075;
    arc = max(arc, q.y + 0.18);
    return min(min(lLeg, rLeg), arc) * s;
  } else if (iconId < 12.5) {
    // 12: Clean Android dome head + antennae + eyes
    float dome = max(length(q - vec2(0.0, 0.36)) - 0.68, q.y - 0.36);
    float antL = sdSegment(q, vec2(-0.28, -0.24), vec2(-0.50, -0.58)) - 0.07;
    float antR = sdSegment(q, vec2(0.28, -0.24), vec2(0.50, -0.58)) - 0.07;
    float eyeL = length(q - vec2(-0.24, 0.08)) - 0.085;
    float eyeR = length(q - vec2(0.24, 0.08)) - 0.085;
    float head = min(dome, min(antL, antR));
    return max(head, -min(eyeL, eyeR)) * s;
  } else if (iconId < 13.5) {
    // 13: Crisp Material Symbols Search magnifying glass
    float ring = abs(length(q - vec2(-0.14, -0.14)) - 0.44) - 0.095;
    float handle = sdSegment(q, vec2(0.18, 0.18), vec2(0.64, 0.64)) - 0.105;
    return min(ring, handle) * s;
  } else if (iconId < 14.5) {
    // 14: Pure-Math GitHub Invertocat Mark (circle badge with carved Octocat silhouette)
    float outer = length(q) - 0.90;
    vec2 hp = vec2(abs(q.x), q.y);
    float head = length(vec2(hp.x * 0.86, (hp.y + 0.04) * 1.15)) - 0.44;
    float ear = sdSegment(hp, vec2(0.23, -0.32), vec2(0.39, -0.52)) - 0.092;
    float headEars = smin(head, ear, 0.085);
    float torso = sdRoundedBox(vec2(q.x, q.y - 0.58), vec2(0.25, 0.46), 0.22);
    float body = smin(headEars, torso, 0.075);
    float tail = sdBezier(q, vec2(-0.18, 0.62), vec2(-0.48, 0.70), vec2(-0.62, 0.44)) - 0.072;
    float cat = min(body, tail);
    return max(outer, -cat) * s;
  } else if (iconId < 15.5) {
    // 15: Minimal Smartphone Silhouette + Plus emblem (Open Maintainership)
    float frame = abs(sdRoundedBox(q, vec2(0.46, 0.80), 0.16)) - 0.075;
    float camDot = length(q - vec2(0.0, -0.60)) - 0.055;
    float plusH = sdSegment(q, vec2(-0.18, 0.04), vec2(0.18, 0.04)) - 0.065;
    float plusV = sdSegment(q, vec2(0.0, -0.14), vec2(0.0, 0.22)) - 0.065;
    return min(min(frame, camDot), min(plusH, plusV)) * s;
  } else {
    // 16: Kaca Optical Prism / Glass Lens Mark (beveled diamond + specular glint arc)
    vec2 ap = abs(q);
    float dDia = (ap.x * 0.78 + ap.y * 0.72) - 0.62;
    float outline = abs(dDia) - 0.085;
    float glint = sdSegment(q, vec2(-0.22, -0.24), vec2(0.08, -0.44)) - 0.065;
    float core = length(q - vec2(0.14, 0.16)) - 0.11;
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

// Physically-Based WebGL2 Yasvara Kaca Glass Shader:
// - 3D curved meniscus & quartic superellipse bevel normal (N)
// - Snell's Law refraction (interior convex magnification + steep bevel lensing)
// - True 5-band Cauchy spectral chromatic aberration (R, Y, G, C, B) on BOTH sharp & blurred layers
// - Schlick Fresnel grazing reflectance + dynamic studio softbox sheen (tilted by WallpaperParallax)
// - Dual-surface thick-glass optics (outer specular rim + inner TIR caustic rim + Beer-Lambert edge depth)
// - Etched micro-frost grain & subtle spectral edge on Frost / HyperOS 4 Frost paths
vec3 sampleCauchySpectrum(
  sampler2D tex,
  vec2 baseUv,
  vec2 refractUv,
  vec2 dispUv,
  float dispWeight
) {
  if (dispWeight < 0.002) {
    return texture(tex, clamp(baseUv + refractUv, vec2(0.001), vec2(0.999))).rgb;
  }
  // 5-band Cauchy wavelength taps: Red (-1), Yellow (-0.5), Green (0), Cyan (+0.5), Blue (+1)
  // Normalized weights sum to exactly 1.0 per channel so flat areas stay 100% color-neutral!
  vec3 cR = texture(tex, clamp(baseUv + refractUv - dispUv,        vec2(0.001), vec2(0.999))).rgb;
  vec3 cY = texture(tex, clamp(baseUv + refractUv - dispUv * 0.50, vec2(0.001), vec2(0.999))).rgb;
  vec3 cG = texture(tex, clamp(baseUv + refractUv,                 vec2(0.001), vec2(0.999))).rgb;
  vec3 cC = texture(tex, clamp(baseUv + refractUv + dispUv * 0.50, vec2(0.001), vec2(0.999))).rgb;
  vec3 cB = texture(tex, clamp(baseUv + refractUv + dispUv,        vec2(0.001), vec2(0.999))).rgb;

  return vec3(
    0.58 * cR.r + 0.34 * cY.r + 0.08 * cG.r,
    0.10 * cY.g + 0.80 * cG.g + 0.10 * cC.g,
    0.08 * cG.b + 0.34 * cC.b + 0.58 * cB.b
  );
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
  if (inCorner) {
    vec2 grad = isQuartic ? (s * qPos * qPos * qPos) : (s * qPos);
    normal = grad * inversesqrt(max(dot(grad, grad), 1e-10));
  } else if (dot(qPos, qPos) > 1e-8) {
    normal = s * (qPos * inversesqrt(dot(qPos, qPos)));
  } else {
    normal = s * step(q.yx, q.xy);
  }

  vec2 lightDir = uKacaLightDir;

  // ---- PATH 1: KACA FROST (Frosted Haze & HyperOS 4 Perceptual Frost) ----
  if (shaderPath < 1.5) {
    // Subtle frosted rim micro-dispersion (~2px) + etched sapphire frost micro-grain
    float frostBevel = (1.0 - smoothstep(0.0, 14.0, distFromEdge)) * glassStrength;
    vec2 frostRefr = vec2(-normal.x * invVp.x, normal.y * invVp.y) * (5.5 * frostBevel);
    vec2 frostDisp = vec2(-normal.x * invVp.x, normal.y * invVp.y) * (2.2 * frostBevel);
    vec3 rgb = sampleCauchySpectrum(uBackdropBlur, uv, frostRefr, frostDisp, frostBevel);
    rgb = applyKacaVibrancy(rgb, uKacaOptical.z);

    // Optional HyperOS 4 LINEAR_LIGHT perceptual blend
    if (uKacaLinearLight.a > 0.001) {
      vec3 llDelta = 2.0 * uKacaLinearLight.rgb - vec3(1.0);
      rgb = clamp(rgb + uKacaLinearLight.a * llDelta, 0.0, 1.0);
    }

    // Perceptual luminance governor / LAB clamp
    float curY = max(dot(rgb, kBt709), 0.0001);
    float kneeY = uKacaColor.y * curY / (curY + 0.55 * uKacaColor.y);
    float labY = clamp(curY, uKacaColor.x, uKacaColor.y);
    float targetY = mix(kneeY, labY, uKacaColor.z);
    float govScale = clamp(targetY / curY, isDark > 0.5 ? 0.25 : 0.85, isDark > 0.5 ? 1.8 : 1.35);
    rgb = clamp(rgb * mix(1.0, govScale, 0.72), 0.0, 1.0);

    float tintMix = clamp(uKacaColor.w * mix(0.60, 0.96, fillCol.a), 0.08, 0.72);
    rgb = mix(rgb, fillCol.rgb, tintMix);

    // Tactile etched micro-frost grain (blue-noise hash) + directional studio top sheen
    float grain = hash21(floor(screenPx) + vec2(17.3, 41.7)) - 0.5;
    rgb += vec3(grain * (isDark > 0.5 ? 0.016 : 0.012) * glassStrength);

    float dfFrost = max(0.0, dot(normal, -lightDir));
    float dbFrost = max(0.0, dot(normal,  lightDir));
    float rimLine = 1.0 - smoothstep(0.0, 1.9, abs(distFromEdge - 0.9));
    float innerFrostGlow = (1.0 - smoothstep(0.0, 8.0, distFromEdge)) * dfFrost * dfFrost;
    vec3 rimCol = isDark > 0.5 ? vec3(0.95, 0.98, 1.0) : vec3(1.0);
    rgb = mix(rgb, rimCol, clamp((rimLine * (0.35 + 0.65 * dfFrost) + innerFrostGlow * 0.22) * uKacaOptical.w * 0.85, 0.0, 0.65));
    // Whisper depth rim on opposite bottom-right edge
    float depthEdge = rimLine * (0.25 + 0.55 * dbFrost);
    rgb *= 1.0 - depthEdge * (isDark > 0.5 ? 0.14 : 0.06);
    return applyKacaDither(screenPx, rgb, 0.65 / 255.0);
  }

  // ---- PATH 2: PHYSICALLY-BASED REFRACTIVE LIQUID GLASS ----
  float bevelW = clamp(minHalf * uKacaMode.w, 10.0, 36.0);
  float invBevelK = 4.0 / max(bevelW, 1.0);

  // Smooth bevel lens slope + convex interior dome curvature (real curved thick crystal slab!)
  float medialDist = min(halfSize.x - absP.x, halfSize.y - absP.y);
  float medialFade = smoothstep(0.0, max(4.0, minHalf * 0.28), medialDist);
  float bevelFrac = clamp(1.0 - distFromEdge / max(bevelW, 1.0), 0.0, 1.0);
  float invP = pow(1.0 + distFromEdge * invBevelK, -uKacaLens.y);
  float slope = clamp((invP - uKacaLens.z) * uKacaLens.w, 0.0, 1.0) * smoothstep(bevelW + 1.5, bevelW * 0.65, distFromEdge);
  float edgeGuard = smoothstep(0.0, 1.35, distFromEdge);
  float lensProfile = slope * edgeGuard * medialFade * glassStrength;

  // True 3D meniscus surface normal N = (Nx, Ny, Nz)
  // Combines steep outer curved bevel + gentle interior convex magnification dome
  vec2 normLocal = localPx / max(halfSize, vec2(1.0));
  vec2 interiorSlope = normLocal * (0.11 * glassStrength);
  vec2 nXY = normal * (lensProfile * 0.86) + interiorSlope * (1.0 - lensProfile * 0.5);
  float nXY2 = min(dot(nXY, nXY), 0.92);
  vec3 N = vec3(nXY, sqrt(1.0 - nXY2));

  // Physical Schlick Fresnel reflectance (glass IOR ~ 1.52 => F0 = 0.043)
  float cosTheta = clamp(N.z, 0.0, 1.0);
  float fresnel = 0.043 + 0.957 * pow(1.0 - cosTheta, 4.2);

  // Snell's Law refraction vector: combines interior gentle lens bend + steep edge lensing
  vec2 bevelRefrPx = -normal * (uKacaLens.x * lensProfile);
  vec2 domeRefrPx = -normLocal * (uKacaLens.x * 0.16 * glassStrength);
  vec2 totalRefrPx = bevelRefrPx + domeRefrPx;
  vec2 baseRefrUv = vec2(totalRefrPx.x * invVp.x, -totalRefrPx.y * invVp.y);

  // True Cauchy Chromatic Aberration (visible 3px..11px spectral split along curved glass normal!)
  // Scales physically with glass dispersion constant (Abbe number) and grazing incidence (1 - cosTheta)
  float dispPx = uKacaLens.x * uKacaOptical.y * (0.35 + 1.35 * lensProfile + 0.65 * fresnel) * glassStrength;
  vec2 dispDir = mix(normal, normalize(normal + lightDir * 0.22), 0.35);
  vec2 dispUv = vec2(-dispDir.x * invVp.x, dispDir.y * invVp.y) * dispPx;
  float dispWeight = clamp(uKacaOptical.y * (lensProfile * 2.2 + fresnel * 1.4), 0.0, 1.0);

  // Sample BOTH the Dual-Kawase blurred layer AND sharp optical layer with 5-band Cauchy dispersion!
  vec3 blurSpec = sampleCauchySpectrum(uBackdropBlur, uv, baseRefrUv, dispUv * 0.85, dispWeight);
  vec3 refracted = blurSpec;

  float sharpBlend = clamp(uKacaOptical.x * (0.12 + 0.92 * lensProfile + 0.35 * bevelFrac * glassStrength), 0.0, 0.95);
  if (sharpBlend > 0.02) {
    vec3 sharpSpec = sampleCauchySpectrum(uBackdropSharp, uv, baseRefrUv, dispUv * 1.15, dispWeight);
    refracted = mix(blurSpec, sharpSpec, sharpBlend);
  }

  // BT.709 luma-preserving vibrancy + gentle dark-mode luminance governor
  vec3 rgb = applyKacaVibrancy(refracted, uKacaOptical.z);
  if (isDark > 0.5) {
    float curY = max(dot(rgb, kBt709), 0.0001);
    float targetY = uKacaColor.y * (curY / (curY + 0.55 * uKacaColor.y));
    float scaleY = clamp(targetY / curY, 0.30, 1.0);
    float govMix = (1.0 - 0.58 * lensProfile) * 0.72;
    rgb *= 1.0 - govMix * (1.0 - scaleY);
  }

  // Beer-Lambert optical slab absorption: thin center = crystal clear; thicker bevel = richer glass body
  float pathThickness = 1.0 + 0.55 * (1.0 - cosTheta);
  float tintMix = clamp(uKacaColor.w * mix(0.55, 0.98, fillCol.a) * (1.0 - 0.32 * lensProfile), 0.06, 0.62);
  rgb = mix(rgb, fillCol.rgb, tintMix);
  // Delicate physical edge-depth darkening right inside the grazing glass thickness
  float beerDepth = smoothstep(0.0, 1.0, fresnel) * smoothstep(0.0, 3.0, distFromEdge) * smoothstep(bevelW, 2.0, distFromEdge);
  rgb *= 1.0 - beerDepth * (isDark > 0.5 ? 0.16 : 0.065) * pathThickness * glassStrength;

  // Dynamic Studio Softbox Overhead Sheen (glides softly across glass face as mouse moves!)
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L1 = normalize(vec3(-lightDir * 0.85, 0.72));
  vec3 L2 = normalize(vec3( lightDir * 0.80, 0.58));
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);
  float specBroad = pow(max(0.0, dot(N, H1)), 14.0) * 0.18 + pow(max(0.0, dot(N, H2)), 20.0) * 0.10;
  float domeSheen = smoothstep(0.55, -0.85, dot(normLocal, lightDir)) * (0.045 + 0.06 * (1.0 - isDark));
  rgb += vec3(1.0) * (specBroad + domeSheen) * uKacaOptical.w * glassStrength * (isDark > 0.5 ? 0.55 : 0.75);

  // Algebraic Dual-Lobe Specular Outer Rim (x^4 * sqrt(x)) + Secondary Inner TIR Caustic Rim!
  float df = max(0.0, dot(normal, -lightDir));
  float db = max(0.0, dot(normal,  lightDir));
  float df2 = df * df;
  float db2 = db * db;
  float lobeFront = (df2 * df2) * sqrt(df);
  float lobeBack  = (db2 * db2) * sqrt(db);

  // Primary razor-crisp outer glass specular edge (at 0.9px)
  float outerRim = 1.0 - smoothstep(0.0, 1.9, abs(distFromEdge - 0.95));
  // Secondary Total-Internal-Reflection (TIR) inner caustic rim (at ~4.5px inside glass slab!)
  float tirDist = clamp(bevelW * 0.24, 3.5, 6.5);
  float innerTirRim = (1.0 - smoothstep(0.0, 3.2, abs(distFromEdge - tirDist))) * (0.28 + 0.72 * (lobeBack + lobeFront * 0.55));
  float g = clamp(1.0 - distFromEdge * 0.135, 0.0, 1.0);
  float innerGlow = g * sqrt(g);

  // Physical Spectral Dispersion Caustic Fringe along grazing Fresnel bevel (phase-locked to light angle!)
  // Red/amber leads slightly outward while cyan/blue trails slightly inward just like real optical glass!
  float causticAngle = atan(normal.y, normal.x) - atan(lightDir.y, lightDir.x);
  float prismPhase = causticAngle * 2.0 + distFromEdge * 0.26;
  vec3 spectralCaustic = vec3(
    0.52 + 0.48 * cos(prismPhase - 0.35),
    0.52 + 0.48 * cos(prismPhase - 2.25),
    0.52 + 0.48 * cos(prismPhase - 4.25)
  );
  // Subtle chromatic rim split: red shifted 0.7px outside rim, blue shifted 0.7px inside rim
  float rRim = 1.0 - smoothstep(0.0, 2.2, abs(distFromEdge - 0.55));
  float bRim = 1.0 - smoothstep(0.0, 2.4, abs(distFromEdge - 2.35));
  vec3 chromaRimSplit = vec3(rRim * 1.05, outerRim * 0.88, bRim * 1.12);
  float prismStrength = clamp(uKacaOptical.y * 2.4, 0.0, 0.88) * glassStrength;
  float grazingMask = (outerRim * 0.75 + innerTirRim * 0.65) * (0.35 + 0.65 * (lobeFront + lobeBack + fresnel));

  float rimLight = ((lobeFront * 1.15 + lobeBack * 0.88) * outerRim + 0.36 * innerTirRim + 0.28 * lobeFront * innerGlow) * uKacaOptical.w * glassStrength;

  if (isDark > 0.5) {
    rgb += (vec3(1.0) - rgb) * clamp(rimLight * 0.92 + fresnel * 0.14 * uKacaOptical.w, 0.0, 0.90);
    // Crisp prismatic chromatic edge refraction on dark glass
    rgb += spectralCaustic * chromaRimSplit * prismStrength * (0.18 + 0.28 * (lobeFront + lobeBack)) * (1.0 - rgb * 0.45);
  } else {
    // Crisp specular white glass highlight + physical spectral rim split + delicate opposing shadow lip
    rgb = mix(rgb, vec3(1.0), clamp(rimLight * 0.94 + outerRim * 0.24, 0.0, 0.94));
    rgb = mix(rgb, mix(rgb, spectralCaustic, 0.82), clamp(grazingMask * prismStrength * 0.42, 0.0, 0.48));
    // Subtle cyan/amber physical refractive edge fringe at outer bevel
    vec3 edgeFringe = (chromaRimSplit - vec3(outerRim)) * prismStrength * 0.20 * (0.4 + 0.6 * (lobeFront + lobeBack));
    rgb = clamp(rgb + edgeFringe, 0.0, 1.0);
    float shadowEdge = (1.0 - smoothstep(0.0, 2.1, abs(distFromEdge - 0.65))) * (0.28 + 0.52 * db);
    rgb *= 1.0 - shadowEdge * 0.09 * uKacaOptical.w * glassStrength;
  }

  return applyKacaDither(screenPx, rgb, 0.65 / 255.0);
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
  } else {
    // 4: M3 Expressive Per-Corner Rounded Box (vExtra = rTL, rTR, rBR, rBL)
    d = sdRoundedBox4(vLocalPx, vHalfSize, vExtra);
    effRadius = max(max(vExtra.x, vExtra.y), max(vExtra.z, vExtra.w));
    supportsGlass = true;
  }

  float aa = max(fwidth(d), 0.75);
  float fillMask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);

  if (fillMask <= 0.001 && borderW <= 0.0) {
    discard;
  }

  vec4 color = vec4(vFillColor.rgb, vFillColor.a * fillMask);

  // Live Yasvara Kaca Optical Glass Pass (refraction + dispersion + dual-lobe specular rim)
  if (supportsGlass && morph > 0.01 && uKacaMode.x > 0.5 && fillMask > 0.002) {
    float glassStrength = clamp(morph, 0.0, 1.0);
    vec3 glassRgb = evaluateKacaGlass(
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

  // Crisp hairline stroke
  if (borderW > 0.0 && vStrokeColor.a > 0.001) {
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

  private sharpTex: WebGLTexture | null = null;
  private blurTex: WebGLTexture | null = null;
  private kacaParams: KacaUniformParams | null = null;
  private lightDirX = 0.8660254;
  private lightDirY = 0.5;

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
  ): void {
    this.sharpTex = sharpTex;
    this.blurTex = blurTex;
    this.kacaParams = params;
    // Dynamically tilt the dual-lobe specular light direction with WallpaperParallax
    const lx = 0.8660254 + parallaxX * 0.42;
    const ly = 0.5 + parallaxY * 0.42;
    const inv = 1 / Math.max(0.001, Math.hypot(lx, ly));
    this.lightDirX = lx * inv;
    this.lightDirY = ly * inv;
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
    // Encode Kaca glass strength in slot 7 when not using ExpressiveMorph
    d[o + 7] =
      shapeType === SdfShapeType.ExpressiveMorph
        ? (opts.morphFactor ?? 0)
        : (opts.glass ?? opts.morphFactor ?? 0);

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
      clipX: clip?.x,
      clipY: clip?.y,
      clipW: clip?.w,
      clipH: clip?.h,
    });
  }

  public flush(viewportW: number, viewportH: number, timeSec: number): number {
    if (this.count === 0) return 0;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uViewportLoc, viewportW, viewportH);
    gl.uniform1f(this.uTimeLoc, timeSec);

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
    } else {
      gl.uniform4f(this.uKacaModeLoc, 0, 0, 2, 0);
    }

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, this.count * FLOATS_PER_INSTANCE));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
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
