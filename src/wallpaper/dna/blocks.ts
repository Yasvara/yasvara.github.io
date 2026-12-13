import {
  DnaFieldId,
  DnaHarmonyId,
  DnaManifoldId,
  DnaMaterialId,
  DnaModulatorId,
  DnaOpticsId,
} from './types';

export const DNA_MANIFOLD_BLOCKS: Record<DnaManifoldId, string> = {
  'polar-spiral': `
  vec2 dp = p;
  {
    float r = length(dp);
    float a = atan(dp.y, dp.x) + r * (1.8 + uControls.x * 2.2) * sign(uSeedC.z + 0.01) + loopSin(1.0, uSeedB.z) * 0.25;
    dp = vec2(cos(a), sin(a)) * pow(max(r, 0.0005), 0.92);
  }
`,
  'mobius-inversion': `
  vec2 dp = p;
  {
    vec2 z = dp * 1.45 + vec2(uSeedB.x - 0.5, uSeedB.y - 0.5) * 0.32;
    float d2 = max(dot(z, z), 0.16);
    vec2 inv = vec2(z.x, -z.y) / d2;
    dp = mix(dp, inv * 0.65, 0.55 + 0.35 * uControls.y) + loopOrbit(0.08, uSeedB.z);
  }
`,
  'kaleido-dihedral': `
  vec2 dp = p;
  {
    float folds = 4.0 + floor(uSeedC.y * 4.0) * 2.0;
    float r = length(dp);
    float a = atan(dp.y, dp.x) + loopSin(1.0, uSeedB.z) * 0.16;
    float seg = TAU / folds;
    a = abs(mod(a + seg * 0.5, seg) - seg * 0.5);
    dp = vec2(cos(a), sin(a)) * r;
  }
`,
  'fluted-refraction': `
  vec2 dp = p;
  {
    float ribs = 12.0 + floor(uControls.x * 16.0);
    float u = fract(dp.x * ribs) - 0.5;
    dp.x += sin(u * PI) * (0.09 + 0.10 * uControls.y);
    dp.y += (u * u - 0.08) * 0.28 + loopSin(1.0, uSeedB.w) * 0.06;
  }
`,
  'hyperbolic-poincare': `
  vec2 dp = p;
  {
    float r2 = dot(dp, dp);
    float k = 1.0 / max(1.0 - min(r2 * 0.72, 0.82), 0.18);
    dp = dp * mix(1.0, k * 0.62, 0.65) + loopOrbit(0.06, uSeedB.w);
  }
`,
  'wave-ribbon': `
  vec2 dp = p;
  {
    float freq = 2.6 + uControls.x * 3.4;
    dp.x += sin(dp.y * freq + uSeedB.z * 3.0 + loopCos(1.0, 0.0) * 0.6) * 0.24;
    dp.y += cos(dp.x * freq * 0.85 + uSeedB.w * 3.0 + loopSin(1.0, 0.0) * 0.6) * 0.22;
  }
`,
  'isometric-prism': `
  vec2 dp = p;
  {
    mat2 iso = mat2(0.8660254, 0.5, -0.8660254, 0.5);
    vec2 q = iso * dp * (1.2 + uControls.x * 0.6);
    dp = mix(dp, q, 0.72) + loopOrbit(0.05, uSeedB.z);
  }
`,
  'golden-horizon': `
  vec2 dp = p;
  {
    float persp = 1.0 / (abs(dp.y) + 0.42);
    vec2 g = vec2(dp.x * persp * 0.48, sign(dp.y) * log(abs(dp.y) + 0.35));
    dp = mix(dp, g, 0.58) + vec2(loopSin(1.0, 0.0) * 0.08, 0.0);
  }
`,
};

export const DNA_FIELD_BLOCKS: Record<DnaFieldId, string> = {
  'raymarch-csg': `
  float fVal = 0.0;
  float fEdge = 0.0;
  vec3 fNormal = vec3(0.0, 0.0, 1.0);
  {
    vec3 ro = vec3(0.0, 0.0, -3.1);
    vec3 rd = normalize(vec3(dp * 1.15, 1.65));
    float rayT = 0.0;
    float hit = 0.0;
    vec3 hp = ro;
    float rotA = uSeedA.x * 1.8 + loopSin(1.0, 0.0) * 0.28;
    float rotB = uSeedA.y * 1.4 + loopCos(1.0, 0.4) * 0.22;
    int maxSteps = uQuality > 0.5 ? 36 : 20;
    for (int i = 0; i < 36; i++) {
      if (i >= maxSteps) break;
      vec3 q = ro + rd * rayT;
      q.xz = rot2(rotA) * q.xz;
      q.xy = rot2(rotB) * q.xy;
      float s1 = sdTorus3(q, vec2(0.66, 0.22 + 0.08 * uControls.x));
      float s2 = sdOctahedron3(q - vec3(0.18, 0.0, 0.0), 0.76);
      float s3 = sdSphere3(q, 0.58 + 0.14 * sin(q.x * 4.5 + q.y * 4.5));
      float d = smin(s1, max(-s2, s3), 0.24);
      if (d < 0.004) { hit = 1.0; hp = q; break; }
      rayT += d * 0.85;
      if (rayT > 6.5) break;
    }
    if (hit > 0.5) {
      fVal = clamp(1.0 - rayT * 0.18, 0.0, 1.0);
      fNormal = normalize(hp + vec3(0.0, 0.0, 0.25));
      fEdge = pow(1.0 - abs(dot(fNormal, -rd)), 2.5);
    } else {
      fVal = 0.15 + 0.25 * fbm2(dp * 2.5 + uSeedB.xy);
      fEdge = smoothstep(0.65, 0.12, length(dp));
    }
  }
`,
  'apollonian-fractal': `
  float fVal = 0.0;
  float fEdge = 0.0;
  vec3 fNormal = vec3(0.0, 0.0, 1.0);
  {
    vec2 z = dp * (1.85 + uControls.x * 1.35);
    float scale = 1.0;
    float trap = 10.0;
    for (int i = 0; i < 6; i++) {
      z = -1.0 + 2.0 * fract(0.5 * z + 0.5);
      float r2 = max(dot(z, z), 0.08);
      float k = (1.18 + 0.22 * uControls.y) / r2;
      z *= k;
      scale *= k;
      trap = min(trap, length(z));
    }
    float d = 0.25 * abs(z.y) / max(scale, 0.001);
    fVal = clamp(exp(-trap * 1.15) * 0.85 + smoothstep(0.08, 0.0, d) * 0.45, 0.0, 1.0);
    fEdge = smoothstep(0.05, 0.004, d);
    fNormal = normalize(vec3(sin(z.x * 3.0), cos(z.y * 3.0), 1.2));
  }
`,
  'curl-fluid': `
  float fVal = 0.0;
  float fEdge = 0.0;
  vec3 fNormal = vec3(0.0, 0.0, 1.0);
  {
    vec2 q = dp * (2.2 + uControls.x * 2.0) + uSeedB.xy * 2.0;
    float e = 0.06;
    for (int i = 0; i < 3; i++) {
      float n0 = fbm2(q);
      float nx = fbm2(q + vec2(e, 0.0));
      float ny = fbm2(q + vec2(0.0, e));
      vec2 curl = vec2(ny - n0, -(nx - n0)) / e;
      q += curl * (0.14 + 0.12 * uControls.y) + loopOrbit(0.04, float(i));
    }
    float v = fbm2(q * 1.15);
    float r = ridgedFbm(q * 1.45);
    fVal = clamp(v * 0.55 + r * 0.55, 0.0, 1.0);
    fEdge = pow(clamp(r, 0.0, 1.0), 2.4);
    fNormal = normalize(vec3(dFdx(fVal) * 18.0, dFdy(fVal) * 18.0, 0.65));
  }
`,
  'phyllotaxis-bloom': `
  float fVal = 0.0;
  float fEdge = 0.0;
  vec3 fNormal = vec3(0.0, 0.0, 1.0);
  {
    float r = length(dp);
    float a = atan(dp.y, dp.x);
    float petals = 8.0 + floor(uControls.x * 13.0);
    float spiralA = sin(a * petals + log(max(r, 0.002)) * 9.0 + loopCos(1.0, 0.0) * 0.8);
    float spiralB = cos(a * (petals + 5.0) - log(max(r, 0.002)) * 11.0 - loopSin(1.0, 0.0) * 0.8);
    float bloom = 0.5 + 0.5 * (spiralA * 0.55 + spiralB * 0.45);
    float core = exp(-r * 2.4);
    fVal = clamp(bloom * (0.48 + 0.52 * smoothstep(1.2, 0.05, r)) + core * 0.35, 0.0, 1.0);
    fEdge = smoothstep(0.06, 0.0, abs(spiralA * spiralB));
    fNormal = normalize(vec3(cos(a) * spiralA, sin(a) * spiralB, 1.1));
  }
`,
  'turing-organic': `
  float fVal = 0.0;
  float fEdge = 0.0;
  vec3 fNormal = vec3(0.0, 0.0, 1.0);
  {
    vec2 q = dp * (3.2 + uControls.x * 2.8) + uSeedB.xy * 3.0;
    vec2 warp = vec2(fbm2(q + 1.4), fbm2(q + vec2(4.7, 2.1))) - 0.5;
    float bands = sin(length(q + warp * 2.6) * 5.2 + warp.x * 7.0 + loopSin(1.0, 0.0) * 0.6);
    float ridge = smoothstep(-0.18, 0.22, bands);
    float coral = ridgedFbm(q * 0.85 + warp * 1.9);
    fVal = clamp(mix(ridge, coral, 0.42), 0.0, 1.0);
    fEdge = exp(-abs(bands) * 6.5);
    fNormal = normalize(vec3(warp.x * 1.8, warp.y * 1.8, 0.85));
  }
`,
  'voronoi-crystal': `
  float fVal = 0.0;
  float fEdge = 0.0;
  vec3 fNormal = vec3(0.0, 0.0, 1.0);
  {
    vec2 v = voronoi2(dp * (3.0 + uControls.x * 3.2) + uSeedB.xy * 2.0, uLoop.y * uExtra.w);
    float edge = v.y - v.x;
    fVal = clamp(1.0 - v.x * 0.85, 0.0, 1.0);
    fEdge = smoothstep(0.10, 0.012, edge);
    fNormal = normalize(vec3(dFdx(v.x) * 24.0, dFdy(v.x) * 24.0, 0.72));
  }
`,
  'interference-caustics': `
  float fVal = 0.0;
  float fEdge = 0.0;
  vec3 fNormal = vec3(0.0, 0.0, 1.0);
  {
    vec2 q = dp * (2.6 + uControls.x * 2.6);
    float acc = 0.0;
    for (int i = 0; i < 4; i++) {
      float ang = float(i) * 0.785398 + uSeedA.x * 1.5;
      vec2 dir = vec2(cos(ang), sin(ang));
      acc += sin(dot(q, dir) * (4.2 + float(i) * 1.4) + sin(dot(q, dir.yx) * 2.5) + loopSin(1.0, float(i)) * 0.7);
    }
    float caustic = exp(-abs(acc) * (1.2 + uControls.y * 1.4));
    fVal = clamp(0.5 + acc * 0.14 + caustic * 0.55, 0.0, 1.0);
    fEdge = pow(caustic, 1.8);
    fNormal = normalize(vec3(sin(acc), cos(acc), 1.0));
  }
`,
  'volumetric-nebula': `
  float fVal = 0.0;
  float fEdge = 0.0;
  vec3 fNormal = vec3(0.0, 0.0, 1.0);
  {
    vec2 q = dp * (1.8 + uControls.x * 1.5);
    float dens = 0.0;
    float light = 0.0;
    for (int i = 0; i < 5; i++) {
      float z = float(i) * 0.34;
      vec2 sp = q * (1.0 + z * 0.48) + vec2(uSeedB.x, uSeedB.y) * (1.5 + z) + loopOrbit(0.05 * (z + 0.5), z);
      float d = smoothstep(0.32, 0.82, fbm2(sp));
      float l = smoothstep(0.28, 0.78, fbm2(sp + vec2(0.18, 0.24)));
      dens += d * (1.0 - dens) * 0.42;
      light += d * (1.0 - l * 0.65) * 0.36;
    }
    fVal = clamp(dens, 0.0, 1.0);
    fEdge = clamp(light, 0.0, 1.0);
    fNormal = normalize(vec3(dp.x * 0.8, dp.y * 0.8, 1.0));
  }
`,
};

export const DNA_MODULATOR_BLOCKS: Record<DnaModulatorId, string> = {
  'dual-curl': `
  float modSig = ridgedFbm(dp * 3.4 + vec2(fVal * 1.6, fEdge * 1.2));
  fVal = clamp(mix(fVal, modSig, 0.26), 0.0, 1.0);
`,
  'harmonic-ripple': `
  float modSig = 0.5 + 0.5 * sin(fVal * 18.0 + length(dp) * 7.0 + loopCos(1.0, 0.0) * 0.9);
  fEdge = max(fEdge, smoothstep(0.92, 0.995, modSig) * 0.72);
`,
  'kintsugi-fissure': `
  float kCrack = batikCrackle(dp * (3.6 + uControls.x * 2.2) + fVal * 0.35);
  fEdge = max(fEdge, kCrack * 0.92);
`,
  'orbital-rings': `
  float rOrb = length(dp - (uSeedB.xy - 0.5) * 0.24);
  float rings = smoothstep(0.022, 0.004, abs(fract(rOrb * 6.0 + fVal * 0.4) - 0.5));
  fEdge = max(fEdge, rings * 0.75);
`,
  'topo-contours': `
  float contour = smoothstep(0.07, 0.015, abs(fract(fVal * (7.0 + uControls.x * 6.0)) - 0.5));
  fEdge = max(fEdge, contour * 0.82);
`,
  'silk-folds': `
  float fold = 0.5 + 0.5 * sin((dp.x * 4.2 + dp.y * 3.1) + fVal * 5.4);
  fVal = clamp(fVal * 0.78 + fold * 0.26, 0.0, 1.0);
`,
};

export const DNA_HARMONY_BLOCKS: Record<DnaHarmonyId, string> = {
  'obsidian-luminous': `
  vec3 hBase = isD > 0.5 ? surfLow * 0.42 : surf * 0.96;
  vec3 hMid  = mix(priCont, priCol, 0.55);
  vec3 hHi   = mix(terCol, vec3(0.98, 0.99, 1.0), 0.38);
`,
  'pearl-iridescent': `
  vec3 hBase = isD > 0.5 ? mix(surfLow * 0.6, priCont * 0.45, 0.4) : mix(surf, vec3(0.98), 0.45);
  vec3 hMid  = mix(priCol, spectralTint(fVal * 0.8 + uControls.w), 0.38);
  vec3 hHi   = mix(terCol, spectralTint(fVal * 1.2 + 0.28), 0.52);
`,
  'split-complementary': `
  vec3 hBase = isD > 0.5 ? surfLow * 0.5 : surfCont;
  vec3 hMid  = mix(priCol, shiftHue(terCol, 0.22), 0.45);
  vec3 hHi   = mix(terCol, shiftHue(priCol, -0.25), 0.52);
`,
  'mineral-duotone': `
  vec3 hBase = isD > 0.5 ? surfLow * 0.46 : surf;
  vec3 hMid  = mix(priCont, priCol, 0.72);
  vec3 hHi   = mix(priCol, terCol, 0.68);
`,
  'triadic-editorial': `
  vec3 hBase = isD > 0.5 ? surfLow * 0.48 : surf * 0.94;
  vec3 hMid  = mix(secCont, priCol, 0.65);
  vec3 hHi   = mix(terCol, vec3(1.0, 0.95, 0.86), 0.32);
`,
  'warm-cool-cinema': `
  vec3 hBase = isD > 0.5 ? mix(surfLow * 0.4, vec3(0.03, 0.06, 0.11), 0.45) : mix(surf, vec3(0.95, 0.97, 1.0), 0.3);
  vec3 hMid  = mix(priCol, vec3(0.18, 0.68, 0.88), 0.32);
  vec3 hHi   = mix(terCol, vec3(1.0, 0.76, 0.44), 0.46);
`,
};

export const DNA_MATERIAL_BLOCKS: Record<DnaMaterialId, string> = {
  'spectral-glass': `
  vec3 lDir = normalize(vec3(cos(uGenomeB.x), sin(uGenomeB.x), 0.85));
  float ndl = max(dot(fNormal, lDir), 0.0);
  float fres = fresnelSchlick(max(dot(fNormal, vec3(0.0, 0.0, 1.0)), 0.0), 0.08);
  vec3 env = studioEnv(reflect(vec3(0.0, 0.0, -1.0), fNormal), hBase, priCol, terCol, isD);
  vec3 col = mix(hBase, hMid, smoothstep(0.10, 0.88, fVal));
  col = mix(col, env, 0.34 + 0.38 * uControls.y);
  col += spectralTint(fVal * 1.15 + fres * 0.6) * (fEdge * 0.48 + fres * 0.32);
  col += hHi * pow(ndl, 10.0) * 0.42;
`,
  'liquid-chrome': `
  vec3 rdC = normalize(vec3(p * 0.65, -1.0));
  vec3 refl = reflect(rdC, fNormal);
  vec3 env = studioEnv(refl, hBase, hMid, hHi, isD);
  float spec = pow(max(dot(refl, normalize(vec3(0.45, 0.75, 0.5))), 0.0), 26.0);
  vec3 col = mix(hBase, env, 0.76);
  col = mix(col, hMid, fVal * 0.32);
  col += mix(vec3(1.0), hHi, 0.42) * (spec * 0.75 + fEdge * 0.55);
`,
  'subsurface-jade': `
  vec3 lDir = normalize(vec3(cos(uGenomeB.x), sin(uGenomeB.x), 0.72));
  float wrap = clamp((dot(fNormal, lDir) + 0.55) / 1.55, 0.0, 1.0);
  float sss = pow(clamp(1.0 - fVal * 0.72, 0.0, 1.0), 2.0) * (0.45 + 0.55 * uControls.y);
  vec3 col = mix(hBase, hMid, smoothstep(0.08, 0.88, fVal));
  col *= 0.68 + 0.46 * wrap;
  col += mix(hMid, hHi, 0.65) * sss * 0.48;
  col += hHi * fEdge * 0.42;
`,
  'velvet-iridescent': `
  float sheen = pow(1.0 - max(dot(fNormal, vec3(0.0, 0.0, 1.0)), 0.0), 2.2);
  vec3 col = mix(hBase, hMid, smoothstep(0.06, 0.92, fVal));
  col = mix(col, hHi, smoothstep(0.52, 0.98, fVal) * 0.52);
  col += mix(hHi, spectralTint(fVal * 0.9 + 0.15), 0.45) * (sheen * 0.58 + fEdge * 0.36);
`,
  'obsidian-magma': `
  float vein = pow(clamp(fEdge, 0.0, 1.0), 1.45);
  vec3 rock = mix(isD > 0.5 ? surfLow * 0.35 : surfCont * 0.75, hMid * 0.55, fVal * 0.65);
  vec3 glow = mix(hHi, vec3(1.0, 0.86, 0.52), 0.48);
  vec3 col = rock + glow * vein * (0.85 + 0.55 * uControls.y);
  col += hMid * pow(max(fVal, 0.0), 3.0) * 0.38;
`,
  'editorial-gold': `
  vec3 lDir = normalize(vec3(cos(uGenomeB.x), sin(uGenomeB.x), 0.82));
  float ndl = max(dot(fNormal, lDir), 0.0);
  vec3 gold = mix(terCol, vec3(0.98, 0.84, 0.48), 0.62);
  vec3 col = mix(hBase, hMid, smoothstep(0.12, 0.86, fVal));
  col = mix(col, gold, clamp(fEdge * 0.82 + pow(ndl, 6.0) * 0.34, 0.0, 1.0));
  col += vec3(1.0, 0.97, 0.88) * pow(ndl, 22.0) * 0.45;
`,
};

export const DNA_OPTICS_BLOCKS: Record<DnaOpticsId, string> = {
  'volumetric-rays': `
  {
    vec2 sunPos = vec2((uSeedB.x - 0.5) * 0.7, 0.38);
    float rayAngle = atan(p.y - sunPos.y, p.x - sunPos.x);
    float rays = pow(0.5 + 0.5 * sin(rayAngle * 14.0 + uSeedA.x * 5.0), 4.0) * exp(-length(p - sunPos) * 1.4);
    col += hHi * rays * (isD > 0.5 ? 0.34 : 0.20) * (0.4 + 0.6 * uControls.y);
  }
`,
  'diffraction-stars': `
  {
    vec2 sp1 = vec2((uSeedB.x - 0.5) * 0.55, (uSeedB.y - 0.5) * 0.55);
    vec2 sp2 = vec2(-(uSeedB.y - 0.5) * 0.48, (uSeedB.x - 0.5) * 0.42);
    float st = starSpike(p - sp1, 0.022) * 0.55 + starSpike(p - sp2, 0.014) * 0.38;
    col += mix(vec3(1.0), hHi, 0.4) * st * (isD > 0.5 ? 0.65 : 0.35);
  }
`,
  'prism-bokeh': `
  {
    float bk = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      vec2 c = vec2(sin(fi * 2.1 + uSeedB.z * 5.0), cos(fi * 1.7 + uSeedB.w * 5.0)) * 0.42;
      float d = length(p - c);
      bk += smoothstep(0.22, 0.06, d) * (0.28 + 0.45 * smoothstep(0.14, 0.18, d));
    }
    col += mix(hMid, hHi, 0.5) * bk * (isD > 0.5 ? 0.24 : 0.14);
  }
`,
  'mirror-horizon': `
  {
    float hor = exp(-abs(p.y + (uSeedB.y - 0.5) * 0.18) * 18.0);
    col += mix(hHi, vec3(1.0, 0.96, 0.90), 0.4) * hor * (isD > 0.5 ? 0.44 : 0.26);
  }
`,
  'aurora-veil': `
  {
    float veil = exp(-abs(p.y - sin(p.x * 3.2 + uSeedB.z * 4.0) * 0.22) * 5.5);
    col += mix(priCol, terCol, 0.5 + 0.5 * sin(p.x * 4.0)) * veil * (isD > 0.5 ? 0.32 : 0.18);
  }
`,
  'studio-rim': `
  {
    float rim = smoothstep(0.28, 0.95, length(p)) * (0.22 + 0.25 * fEdge);
    col += mix(priCol, hHi, 0.55) * rim * (isD > 0.5 ? 0.30 : 0.15);
  }
`,
};
