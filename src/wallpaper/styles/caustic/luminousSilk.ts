import { WallpaperStyleModule } from '../../types';

export const LUMINOUS_SILK_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'cau-silk-caustic',
      engine: 'caustic',
      variant: 0,
      label: 'Silk Caustic',
      subtitle: 'Domain-warped luminous silk folds & caustic ribbons',
      defaultSeed: 0x71d8a4,
      defaultPalette: 'mint',
      defaultComplexity: 0.60,
      defaultRefraction: 0.74,
      defaultScale: 0.52,
      defaultAngle: 0.06,
      defaultGrain: 0.14,
      swatches: ['#A7FFEB', '#00BFA5', '#072E29'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p * (2.2 + comp * 1.8) + uSeedB.xy;
  vec2 orb = loopOrbit(0.18, 0.0);
  vec2 w1 = vec2(fbm2(q + orb), fbm2(q + vec2(5.2, 1.3) - orb));
  vec2 w2 = vec2(fbm2(q + w1 * 1.7 + vec2(1.7, 9.2)), fbm2(q + w1 * 1.7 + vec2(8.3, 2.8)));
  float f = fbm2(q + w2 * (1.2 + depth * 0.7));

  float filament = pow(clamp(1.0 - abs(sin(f * 12.0)), 0.0, 1.0), 3.0);
  vec3 col = mix(isD > 0.5 ? surf : priCont, priCol, smoothstep(0.2, 0.82, f));
  col = mix(col, terCol, smoothstep(0.45, 0.92, length(w2) * 0.85) * 0.65);
  col += mix(terCol, vec3(0.95, 1.0, 0.98), 0.55) * filament * (0.45 + 0.4 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cau-opal-film',
      engine: 'caustic',
      variant: 1,
      label: 'Opal Film',
      subtitle: 'Thin-film soap bubble interference & pearl shimmer',
      defaultSeed: 0xa64de0,
      defaultPalette: 'plum',
      defaultComplexity: 0.66,
      defaultRefraction: 0.84,
      defaultScale: 0.54,
      defaultAngle: 0.11,
      defaultGrain: 0.12,
      swatches: ['#F8BBD0', '#AB47BC', '#220B38'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  vec2 q = p * (2.0 + comp * 1.6) + loopOrbit(0.15, 0.4);
  float w = fbm2(q + vec2(fbm2(q * 1.4), fbm2(q * 1.4 + 4.1)));
  vec3 irid = spectralTint(w * 2.2 + dot(p, vec2(0.5, 0.7)) + loopSin(1.0, 0.0) * 0.15);
  vec3 base = mix(isD > 0.5 ? surf : surfLow, priCol, 0.45);
  vec3 col = mix(base, mix(irid, priCol, 0.25), 0.48 + 0.44 * refr);
  float sheen = pow(clamp(sin(w * 14.0) * 0.5 + 0.5, 0.0, 1.0), 5.0);
  col += vec3(1.0) * sheen * (isD > 0.5 ? 0.35 : 0.28);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cau-aurora-veil',
      engine: 'caustic',
      variant: 2,
      label: 'Aurora Veil',
      subtitle: 'Flowing atmospheric polar curtains & night glow',
      defaultSeed: 0x26a6d8,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.54,
      defaultRefraction: 0.76,
      defaultScale: 0.48,
      defaultAngle: 0.02,
      defaultGrain: 0.16,
      swatches: ['#80DEEA', '#0288D1', '#071B30'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = mix(isD > 0.5 ? surf : priCont, isD > 0.5 ? surfLow : surf, smoothstep(-0.5, 0.5, p.y));

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float x = p.x * (2.4 + comp * 2.0) + fi * 1.7 + uSeedB.z;
    float ribbonY = -0.10 + fi * 0.09 + sin(x + loopSin(1.0, fi) * 0.7) * 0.14 + fbm2(vec2(x, fi)) * 0.18;
    float d = p.y - ribbonY;
    float curtain = exp(-max(d, 0.0) * 4.5) * exp(-max(-d, 0.0) * 26.0);
    float rays = 0.65 + 0.35 * sin(p.x * 38.0 + fi * 5.0 + loopCos(1.0, fi) * 1.4);
    vec3 veilCol = mix(priCol, terCol, fi / 3.0);
    col += veilCol * curtain * rays * (0.48 + 0.35 * depth);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cau-liquid-chrome',
      engine: 'caustic',
      variant: 3,
      label: 'Liquid Chrome',
      subtitle: 'Specular liquid mercury folds & studio reflections',
      defaultSeed: 0x5c6472,
      defaultPalette: 'mono',
      defaultComplexity: 0.58,
      defaultRefraction: 0.82,
      defaultScale: 0.52,
      defaultAngle: 0.09,
      defaultGrain: 0.14,
      swatches: ['#ECEFF1', '#607D8B', '#14181F'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  vec2 q = p * (2.4 + comp * 2.0) + loopOrbit(0.14, 0.0);
  vec2 w = vec2(fbm2(q), fbm2(q + vec2(3.1, 7.4)));
  float h0 = fbm2(q + w * 1.3);
  float hx = fbm2(q + w * 1.3 + vec2(0.03, 0.0)) - h0;
  float hy = fbm2(q + w * 1.3 + vec2(0.0, 0.03)) - h0;
  vec3 n = normalize(vec3(-hx * 18.0 * refr, -hy * 18.0 * refr, 1.0));
  vec3 rd = normalize(vec3(p, -1.4));
  vec3 ref = reflect(rd, n);

  vec3 env = studioEnv(ref, surf, priCol, terCol, isD);
  float metalSpec = pow(max(dot(ref, normalize(vec3(0.4, 0.8, 0.5))), 0.0), 22.0);
  vec3 col = env * 0.92 + vec3(0.98) * metalSpec * 0.72;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cau-bio-reef',
      engine: 'caustic',
      variant: 4,
      label: 'Bio Caustics',
      subtitle: 'Luminous Voronoi ocean light web & bioluminescence',
      defaultSeed: 0x22c8a8,
      defaultPalette: 'banda',
      defaultComplexity: 0.62,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.05,
      defaultGrain: 0.12,
      swatches: ['#A7FFEB', '#00897B', '#052924'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p * (3.6 + comp * 3.0) + uSeedB.xy;
  vec2 v1 = voronoi2(q, uLoop.y * uExtra.w);
  vec2 v2 = voronoi2(q * 1.45 + vec2(2.3, 4.1), -uLoop.y * uExtra.w);
  float c1 = pow(clamp(1.0 - (v1.y - v1.x) * 2.4, 0.0, 1.0), 3.0);
  float c2 = pow(clamp(1.0 - (v2.y - v2.x) * 2.4, 0.0, 1.0), 3.0);

  vec3 bg = mix(isD > 0.5 ? surf : priCont, isD > 0.5 ? priCont : surf, smoothstep(-0.5, 0.5, p.y));
  vec3 col = bg;
  col += priCol * c1 * (0.65 + 0.35 * depth);
  col += mix(terCol, vec3(0.92, 1.0, 0.98), 0.45) * c2 * 0.58 * depth;
  return clamp(col, 0.0, 1.0);
`,
  },
];
