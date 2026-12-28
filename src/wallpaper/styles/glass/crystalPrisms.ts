import { WallpaperStyleModule } from '../../types';

export const CRYSTAL_PRISM_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'gls-dew-spheres',
      engine: 'glass',
      variant: 5,
      label: 'Dew Spheres',
      subtitle: 'Clustered refractive liquid glass orbs & caustics',
      defaultSeed: 0x62b89a,
      defaultPalette: 'mint',
      defaultComplexity: 0.58,
      defaultRefraction: 0.80,
      defaultScale: 0.52,
      defaultAngle: 0.06,
      defaultGrain: 0.12,
      swatches: ['#B2DFDB', '#14B8A6', '#0A2C2A'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  vec3 col = mix(isD > 0.5 ? surf * 0.46 : priCont, isD > 0.5 ? priCont * 0.74 : surf, smoothstep(-0.55, 0.55, p.y + p.x * 0.35));
  float bgVig = smoothstep(1.0, 0.20, length(p));
  col *= mix(0.66, 1.05, bgVig);

  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 c = vec2(hash21(vec2(fi, 2.3)) - 0.5, hash21(vec2(fi, 6.7)) - 0.5) * vec2(0.68, 0.78);
    c += loopOrbit(0.04, fi * 1.1);
    float rad = 0.12 + 0.08 * hash21(vec2(fi, 9.1)) + comp * 0.025;
    vec2 d = p - c;
    float r = length(d);
    if (r < rad) {
      float z = sqrt(max(rad * rad - r * r, 0.0001));
      vec3 n = normalize(vec3(d, z));
      vec3 rd = normalize(vec3(p, -1.6));
      float fr = fresnelSchlick(max(dot(-rd, n), 0.0), 0.07);
      vec3 env = studioEnv(reflect(rd, n), surf, priCol, terCol, isD);
      vec3 specTint = spectralTint(fr * 1.3 + fi * 0.17) * 0.30 * refr;
      float innerCaustic = pow(max(dot(n, normalize(vec3(-0.38, -0.68, 0.55))), 0.0), 3.2);
      vec3 orbCore = mix(col * 0.74, priCol, 0.28) + mix(priCol, terCol, 0.45) * innerCaustic * (0.48 + 0.35 * refr);
      vec3 orb = mix(orbCore, env + specTint, 0.42 + 0.54 * fr);
      orb += vec3(0.96, 0.99, 1.0) * pow(max(dot(n, normalize(vec3(0.42, 0.74, 0.62))), 0.0), 48.0) * 0.95;
      col = mix(col, orb, smoothstep(rad, rad - 0.006, r));
    } else {
      col = mix(col, col * (isD > 0.5 ? 0.44 : 0.78), exp(-(r - rad) * 20.0) * 0.52 * refr);
    }
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gls-frosted-louvers',
      engine: 'glass',
      variant: 6,
      label: 'Frosted Louvers',
      subtitle: 'Diagonal satin glass blades & diffused chroma',
      defaultSeed: 0x0e7490,
      defaultPalette: 'banda',
      defaultComplexity: 0.56,
      defaultRefraction: 0.72,
      defaultScale: 0.50,
      defaultAngle: 0.08,
      defaultGrain: 0.16,
      swatches: ['#7CE8E2', '#0891B2', '#06191F'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  vec2 q = rot2(-0.55 + uSeedA.x * 0.15) * p;
  float blades = 8.0 + comp * 10.0;
  float cell = fract(q.x * blades);
  float id = floor(q.x * blades);
  vec2 rp = q + vec2((cell - 0.5) * 0.12 * refr, sin(id * 1.4 + loopSin(1.0, 0.0)) * 0.04);

  float g = smoothstep(-0.6, 0.6, rp.y + 0.22 * sin(rp.x * 3.0));
  vec3 col = mix(isD > 0.5 ? surf : priCont, isD > 0.5 ? priCol : terCol, g);
  col = mix(col, terCol, exp(-length(rp - vec2(0.1, 0.0) - loopOrbit(0.12, 0.0)) * 3.0) * 0.65);

  float bevel = smoothstep(0.0, 0.14, cell) * (1.0 - smoothstep(0.86, 1.0, cell));
  float edgeCrest = pow(max(1.0 - abs(cell - 0.08) * 11.0, 0.0), 2.5) * 0.34 * refr;
  float sheen = pow(1.0 - cell, 3.2) * 0.24 * refr;
  col = col * (0.74 + 0.28 * bevel) + vec3(0.95, 0.99, 1.0) * (sheen + edgeCrest);
  col *= 0.95 + 0.06 * vnoise(p * 120.0);
  float vig = smoothstep(1.02, 0.22, length(p));
  col *= mix(0.68, 1.06, vig);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gls-quartz-geode',
      engine: 'glass',
      variant: 7,
      label: 'Quartz Geode',
      subtitle: 'Banded agate crystal slices & refractive quartz heart',
      defaultSeed: 0x9333ea,
      defaultPalette: 'plum',
      defaultComplexity: 0.64,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.03,
      defaultGrain: 0.14,
      swatches: ['#E9D5FF', '#A855F7', '#170B24'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  vec2 q = p + vec2(uSeedB.x * 0.12, uSeedB.y * 0.12);
  float r = length(q) + fbm2(q * (3.2 + comp * 2.0) + loopOrbit(0.06, 0.0)) * 0.28;
  float bands = sin(r * (18.0 + comp * 12.0));
  vec2 v = voronoi2(q * 9.0, uLoop.y * uExtra.w * 0.4);
  float crystalCore = smoothstep(0.32, 0.12, r) * (1.0 - smoothstep(0.0, 0.08, v.y - v.x));

  vec3 col = mix(isD > 0.5 ? surf : priCont, priCol, smoothstep(-0.7, 0.7, bands));
  col = mix(col, terCol, smoothstep(0.45, 0.95, sin(r * 9.0 + 1.4)) * 0.52);
  col += mix(vec3(1.0), spectralTint(v.x * 2.0), 0.45) * crystalCore * (0.65 + 0.35 * refr);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gls-obsidian-mirror',
      engine: 'glass',
      variant: 8,
      label: 'Obsidian Mirror',
      subtitle: 'Volcanic dark glass ripples & crisp studio rim light',
      defaultSeed: 0x334155,
      defaultPalette: 'mono',
      defaultComplexity: 0.58,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.12,
      swatches: ['#D4D4D8', '#71717A', '#111113'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  vec2 q = p * (2.4 + comp * 1.8) + loopOrbit(0.08, 0.0);
  float h0 = fbm2(q);
  float hx = fbm2(q + vec2(0.04, 0.0)) - h0;
  float hy = fbm2(q + vec2(0.0, 0.04)) - h0;
  vec3 n = normalize(vec3(-hx * 12.0 * refr, -hy * 12.0 * refr, 1.0));
  vec3 rd = normalize(vec3(p, -1.5));
  vec3 ref = reflect(rd, n);
  float fr = fresnelSchlick(max(dot(-rd, n), 0.0), 0.12);

  vec3 env = studioEnv(ref, surf, priCol, terCol, isD);
  vec3 base = isD > 0.5 ? surf * 0.38 : mix(surf, priCont, 0.35);
  vec3 col = mix(base, env, 0.30 + 0.66 * fr);
  float spec = pow(max(dot(ref, normalize(vec3(0.45, 0.72, 0.55))), 0.0), 54.0);
  float rim = pow(max(dot(ref, normalize(vec3(-0.62, -0.35, 0.50))), 0.0), 24.0);
  col += vec3(0.96, 0.98, 1.0) * spec * (0.86 + 0.38 * refr);
  col += mix(priCol, vec3(0.75, 0.88, 1.0), 0.5) * rim * 0.24 * refr;
  float vig = smoothstep(1.02, 0.22, length(p));
  col *= mix(0.66, 1.06, vig);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gls-prism-refract',
      engine: 'glass',
      variant: 9,
      label: 'Spectral Beam',
      subtitle: 'Glass triangle prism splitting luminous spectrum rays',
      defaultSeed: 0x2563eb,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.54,
      defaultRefraction: 0.88,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#93C5FD', '#3B82F6', '#0A1328'],
    },
    chunks: ['sdf2d', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float refr = uControls.y;
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.22);

  // Incoming beam from left
  float inBeam = exp(-abs(p.y - p.x * 0.28) * 34.0) * smoothstep(0.05, -0.08, p.x);
  col += (isD > 0.5 ? vec3(0.96, 0.98, 1.0) : priCol) * inBeam * 0.75;

  // Dispersed rainbow fan exiting right
  if (p.x > -0.05) {
    float slope = (p.y - 0.02) / max(p.x + 0.14, 0.05);
    float fan = smoothstep(0.55, -0.35, abs(slope + 0.10)) * smoothstep(-0.05, 0.12, p.x);
    vec3 rainbow = spectralTint(slope * 1.1 + 0.35 + loopSin(1.0, 0.0) * 0.12);
    col += rainbow * fan * (isD > 0.5 ? 0.68 : 0.42) * refr;
  }

  vec2 tp = rot2(loopSin(1.0, 0.0) * 0.05) * (p - vec2(0.0, -0.04));
  float dTri = sdEquilateralTri(tp, 0.24);
  float mTri = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dTri);
  float rim = 1.0 - smoothstep(0.0, 0.012 + aa * 2.0, abs(dTri));
  col = mix(col, mix(col, studioEnv(normalize(vec3(tp, 0.8)), surf, priCol, terCol, isD), 0.55), mTri * 0.72);
  col += vec3(1.0) * rim * (0.65 + 0.3 * refr);
  return clamp(col, 0.0, 1.0);
`,
  },
];
