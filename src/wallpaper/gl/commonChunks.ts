import { GlslChunkId } from '../types';

export const GLSL_CORE_PREAMBLE = `
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uParallax;
uniform float uIsDark;
uniform float uQuality;
uniform vec4 uSeedA;        // (rotA, rotB, freqA, freqB)
uniform vec4 uSeedB;        // (offsetX, offsetY, phaseA, phaseB)
uniform vec4 uSeedC;        // (asymmetry, motifMix, twistBias, ridgeSharpness)
uniform vec4 uGenomeA;      // (focalX, focalY, warpMode 0..4, warpStrength)
uniform vec4 uGenomeB;      // (lightAzimuth, anisoScale, accentSplit, variationMix)
uniform vec4 uControls;     // (complexity, refraction, scale, colorShift)
uniform vec4 uExtra;        // (angleRad, grainAmount, variantFloat, motionMode)
uniform vec4 uLoop;         // (phase01, angleRad 0..2PI, cos(angle), sin(angle))
uniform vec4 uSurface;
uniform vec4 uSurfaceLow;
uniform vec4 uSurfaceCont;
uniform vec4 uPrimary;
uniform vec4 uPrimaryCont;
uniform vec4 uSecondaryCont;
uniform vec4 uTertiary;
uniform vec4 uTertiaryCont;
uniform vec4 uOutlineVar;
uniform sampler2D uSimTex;
uniform sampler2D uSimTex;
uniform sampler2D uSimTex;

const float TAU = 6.28318530718;
const float PI  = 3.14159265359;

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
  float angle = shiftTurns * PI;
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

// Seamless periodic loop helpers: strictly C-infinity continuous at phase 0.0 == 1.0
float loopSin(float harmonic, float phaseOffset) {
  return sin(uLoop.y * harmonic + phaseOffset) * uExtra.w;
}

float loopCos(float harmonic, float phaseOffset) {
  return cos(uLoop.y * harmonic + phaseOffset) * uExtra.w;
}

vec2 loopOrbit(float radius, float phaseOffset) {
  float a = uLoop.y + phaseOffset;
  return vec2(cos(a), sin(a)) * radius * uExtra.w;
}

// Pure-codec 4-point optical diffraction spike for crisp stars & specular highlights
float starSpike(vec2 d, float radius) {
  float core = exp(-length(d) / max(radius, 0.0005));
  float ax = exp(-abs(d.x) / max(radius * 0.24, 0.0003)) * exp(-abs(d.y) / max(radius * 5.2, 0.002));
  float ay = exp(-abs(d.y) / max(radius * 0.24, 0.0003)) * exp(-abs(d.x) / max(radius * 5.2, 0.002));
  return core + (ax + ay) * 0.58;
}

// Pure-Codec Generative Genome v2 spatial transform: 8 distinct optical topologies per seed
vec2 applyCodecGenomeSpace(vec2 p) {
  float mixV = uGenomeB.w;
  if (mixV < 0.001) return p;

  vec2 q = p;
  // Expressive anisotropic macro/panoramic lens breathing & rule-of-thirds focal shift
  float aniso = uGenomeB.y;
  q.x *= mix(1.0, aniso, 0.52 * mixV);
  q.y /= mix(1.0, aniso, 0.34 * mixV);
  q += uGenomeA.xy * 0.72;

  float mode = uGenomeA.z;
  float str = uGenomeA.w;
  if (str > 0.001) {
    if (mode < 1.5) {
      // Mode 1: sweeping editorial S-curve silk shear
      q.x += sin(q.y * 3.4 + uSeedB.z * 2.0) * str * 0.68;
      q.y += cos(q.x * 2.8 + uSeedB.w * 2.0) * str * 0.44;
    } else if (mode < 2.5) {
      // Mode 2: deep gravitational spiral vortex
      float r = length(q);
      float ang = exp(-r * 1.85) * str * 3.6 * sign(uSeedC.z + 0.01);
      q = rot2(ang) * q;
    } else if (mode < 3.5) {
      // Mode 3: architectural fluted-glass optical refraction columns
      float ribs = 14.0 + floor(fract(uSeedC.y * 7.0) * 14.0);
      float u = fract(q.x * ribs) - 0.5;
      q.x += sin(u * PI) * (str * 0.14);
      q.y += (u * u - 0.08) * (str * 0.22);
    } else if (mode < 4.5) {
      // Mode 4: dihedral kaleidoscope mirror fold (invents fresh symmetric artwork!)
      float folds = 4.0 + floor(fract(uSeedC.y * 5.0) * 3.0) * 2.0;
      float r = length(q);
      float a = atan(q.y, q.x);
      float seg = TAU / folds;
      float foldedA = abs(mod(a + seg * 0.5, seg) - seg * 0.5);
      vec2 kf = vec2(cos(foldedA), sin(foldedA)) * r;
      q = mix(q, kf, smoothstep(0.14, 0.44, str));
    } else if (mode < 5.5) {
      // Mode 5: polar radial bloom / concentric medallion lens
      float r = length(q);
      float a = atan(q.y, q.x);
      vec2 pol = vec2(cos(a * 2.0 + r * 2.4) * r, sin(a * 2.0 - r * 1.8) * r);
      q = mix(q, pol, clamp(str * 1.35, 0.0, 0.72));
    } else if (mode < 6.5) {
      // Mode 6: hyperbolic wide-angle macro lens curve
      float r2 = dot(q, q);
      q *= 1.0 + (r2 - 0.18) * str * 1.65;
    } else {
      // Mode 7: organic dual-harmonic liquid wave warp
      vec2 w1 = vec2(sin(q.y * 5.2 + q.x * 2.4 + uSeedB.z * 3.0), cos(q.x * 4.8 - q.y * 2.6 + uSeedB.w * 3.0));
      vec2 w2 = vec2(cos(q.y * 9.0 - q.x * 4.2), sin(q.x * 8.4 + q.y * 3.8));
      q += (w1 * 0.34 + w2 * 0.12) * str;
    }
  }
  return q;
}

// Flagship studio editorial color finish: silky filmic shoulder, directional light sheen & subtle vignette
vec3 applyStudioEditorialGrade(vec3 col, vec2 uv, vec2 p, vec3 pri, vec3 ter, float isD) {
  vec3 c = max(col, vec3(0.0));

  // Directional studio key-light & cool/warm editorial micro-sheen
  vec2 lightDir = vec2(cos(uGenomeB.x), sin(uGenomeB.x));
  float keyGrad = clamp(dot(p, lightDir) * 0.55 + 0.5, 0.0, 1.0);
  vec3 sheenTint = mix(pri, ter, clamp(0.5 + uGenomeB.z * 0.75, 0.0, 1.0));
  c += sheenTint * (keyGrad - 0.42) * (isD > 0.5 ? 0.085 : 0.06) * (0.45 + 0.55 * uControls.y);

  // Subtle fluted-glass specular catch-light when Genome Mode 3 is active
  if (uGenomeB.w > 0.5 && uGenomeA.z > 2.5 && uGenomeA.z < 3.5) {
    float ribs = 14.0 + floor(fract(uSeedC.y * 7.0) * 14.0);
    float ribEdge = pow(abs(sin(p.x * ribs * PI)), 14.0);
    c += mix(vec3(1.0), ter, 0.35) * ribEdge * (isD > 0.5 ? 0.08 : 0.06);
  }

  // Soft filmic highlight shoulder compression (silky luminous highlights, never harsh RGB clipping)
  vec3 softHi = c / (vec3(1.0) + max(c - vec3(0.82), vec3(0.0)) * 0.72);
  c = mix(c, softHi, 0.78);

  // Crisp editorial micro-contrast & optical vignette framing for phone clocks/icons
  vec2 v = uv - 0.5;
  float vig = 1.0 - dot(v, v) * (isD > 0.5 ? 0.42 : 0.16);
  c *= clamp(vig, 0.72, 1.04);

  // Subtle S-curve richness without crushing shadows or blowing out light mode
  vec3 sCurve = c * c * (3.0 - 2.0 * c);
  c = mix(c, sCurve, isD > 0.5 ? 0.14 : 0.08);
  return clamp(c, 0.0, 1.0);
}
`;

export const GLSL_CHUNKS: Record<GlslChunkId, string> = {
  noise: `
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

float ridgedFbm(vec2 p) {
  float v = 0.0;
  float amp = 0.55;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    v += amp * n * n;
    p = m * p * 2.04 + vec2(2.3, 4.1);
    amp *= 0.5;
  }
  return v;
}

vec2 voronoi2(vec2 x, float phaseAngle) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float md1 = 8.0;
  float md2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vec2(hash21(n + g), hash21(n + g + 17.3));
      o = 0.5 + 0.42 * sin(phaseAngle + TAU * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md1) {
        md2 = md1;
        md1 = d;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }
  return vec2(sqrt(md1), sqrt(md2));
}
`,

  sdf2d: `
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

float sdEquilateralTri(vec2 p, float r) {
  const float k = 1.7320508;
  p.x = abs(p.x) - r;
  p.y = p.y + r / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}

float sdVesica(vec2 p, float r, float d) {
  p = abs(p);
  float b = sqrt(max(r * r - d * d, 0.0001));
  return ((p.y - b) * d > p.x * b) ? length(p - vec2(0.0, b)) : length(p - vec2(-d, 0.0)) - r;
}

float sdRhombus(vec2 p, vec2 b) {
  p = abs(p);
  float h = clamp((-2.0 * (p.x * b.x - p.y * b.y) + b.x * b.x - b.y * b.y) / max(dot(b, b), 0.0001), -1.0, 1.0);
  float d = length(p - 0.5 * b * vec2(1.0 - h, 1.0 + h));
  return d * sign(p.x * b.y + p.y * b.x - b.x * b.y);
}
`,

  sdf3d: `
float sdSphere3(vec3 p, float r) {
  return length(p) - r;
}

float sdTorus3(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

float sdRoundBox3(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sdCapsule3(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

float sdOctahedron3(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
}
`,

  optics: `
vec3 spectralTint(float x) {
  return 0.52 + 0.48 * cos(TAU * (x + vec3(0.0, 0.33, 0.67)));
}

float fresnelSchlick(float cosTheta, float f0) {
  return f0 + (1.0 - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 studioEnv(vec3 rd, vec3 surf, vec3 pri, vec3 ter, float isD) {
  float h = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 base = mix(surf, mix(pri, ter, 0.42), smoothstep(0.15, 0.92, h));
  float keyStrip = smoothstep(0.72, 0.96, dot(rd, normalize(vec3(0.45, 0.72, 0.52))));
  float rimStrip = smoothstep(0.68, 0.95, dot(rd, normalize(vec3(-0.62, 0.25, 0.74))));
  vec3 env = base * (isD > 0.5 ? 0.62 : 0.95);
  env += mix(pri, vec3(1.0), 0.65) * keyStrip * (isD > 0.5 ? 1.1 : 0.85);
  env += mix(ter, vec3(1.0), 0.5) * rimStrip * (isD > 0.5 ? 0.85 : 0.6);
  return env;
}
`,

  batik: `
float batikWaxGrain(vec2 p, float scale) {
  vec2 g = floor(p * scale);
  vec2 f = fract(p * scale) - 0.5;
  float warp = sin(p.x * 9.0 + p.y * 7.0) * 0.14;
  float fiberX = 0.5 + 0.5 * sin((p.x + warp) * scale * 2.2);
  float fiberY = 0.5 + 0.5 * sin((p.y - warp) * scale * 2.2);
  float dotSpec = 1.0 - smoothstep(0.18, 0.42, length(f));
  return mix(fiberX * fiberY, dotSpec, 0.22 + 0.15 * hash21(g));
}

float batikIsenDots(vec2 cellUv, float spacing, float radius, float aa) {
  vec2 q = fract(cellUv * spacing) - 0.5;
  return 1.0 - smoothstep(radius - aa * spacing, radius + aa * spacing, length(q));
}

float batikCrackle(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(hash21(i + g), hash21(i + g + 31.7));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  }
  return smoothstep(0.055, 0.008, sqrt(d2) - sqrt(d1));
}
`,
};
