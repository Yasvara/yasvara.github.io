import { WallpaperStyleModule } from '../../types';

export const ARCH_NUSANTARA_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'arh-pendopo-timber',
      engine: 'architectural',
      variant: 5,
      label: 'Pendopo Joglo',
      subtitle: 'Javanese tumpang sari carved teak ceiling coffers',
      defaultSeed: 0x7c4a21,
      defaultPalette: 'sogan',
      defaultComplexity: 0.62,
      defaultRefraction: 0.68,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.22,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? surf : mix(surf, priCont, 0.28);

  int tiers = 7;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float norm = fi / 6.0;
    float s = 0.46 - fi * 0.056;
    float dBox = sdRoundBox(p, vec2(s, s * (1.05 + comp * 0.12)), 0.012);
    float m = 1.0 - smoothstep(-aa, aa, dBox);
    float rim = 1.0 - smoothstep(0.0, 0.009 + aa * 2.0, abs(dBox));
    float wood = 0.90 + 0.16 * fbm2(vec2(p.x * 26.0, p.y * 6.0 + fi * 3.1));
    vec3 teak = isD > 0.5
      ? mix(surfLow, mix(priCol, terCol, 0.45), norm * 0.82)
      : mix(priCont, mix(priCol, vec3(0.24, 0.12, 0.05), 0.35), norm * 0.72);
    col = mix(col, teak * wood, m);
    col = mix(col, mix(terCol, vec3(0.98, 0.90, 0.70), 0.45), rim * (0.55 + 0.3 * depth));
  }
  float lantern = exp(-length(p) * 8.5) * (0.65 + 0.2 * loopSin(1.0, 0.0));
  col += mix(terCol, vec3(1.0, 0.94, 0.75), 0.55) * lantern * depth;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arh-candi-relief',
      engine: 'architectural',
      variant: 6,
      label: 'Candi Andesite',
      subtitle: 'Carved volcanic stone temple blocks & moss veins',
      defaultSeed: 0x4b5563,
      defaultPalette: 'pandan',
      defaultComplexity: 0.64,
      defaultRefraction: 0.66,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.24,
      swatches: ['#A7F3B5', '#22964B', '#0A1910'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 g = p * vec2(4.0 + comp * 3.0, 7.0 + comp * 5.0);
  float row = floor(g.y);
  g.x += mod(row, 2.0) * 0.5;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;

  float h = hash21(id);
  float bevel = smoothstep(0.47, 0.40, abs(f.x)) * smoothstep(0.46, 0.36, abs(f.y));
  float stoneTex = fbm2(p * 28.0 + h * 9.0);
  float carving = sin(f.x * 16.0) * cos(f.y * 12.0) * step(0.55, h);

  vec3 andesite = (isD > 0.5 ? mix(surfLow, surfCont, 0.55) : mix(surfCont, priCont, 0.35)) * (0.78 + 0.32 * stoneTex + 0.08 * carving);
  vec3 moss = isD > 0.5 ? priCol : mix(priCol, terCol, 0.45);
  float mossMask = (1.0 - bevel) * smoothstep(0.38, 0.76, fbm2(p * 6.5 + loopOrbit(0.05, 0.0)));

  vec3 col = andesite * (0.75 + 0.25 * bevel);
  col = mix(col, moss, mossMask * (0.65 + 0.3 * depth));
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arh-phinisi-sail',
      engine: 'architectural',
      variant: 7,
      label: 'Phinisi Sails',
      subtitle: 'Bugis-Makassar billowing twin schooner sails & monsoon wind',
      defaultSeed: 0x0e7490,
      defaultPalette: 'banda',
      defaultComplexity: 0.56,
      defaultRefraction: 0.68,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#7CE8E2', '#0891B2', '#06191F'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float depth = uControls.y;
  vec3 col = mix(isD > 0.5 ? surf : priCont, isD > 0.5 ? priCont : surf, smoothstep(-0.5, 0.5, p.y));

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float billow = loopSin(1.0, fi * 0.8) * 0.035;
    vec2 sp = p - vec2(-0.24 + fi * 0.16, -0.05 + fi * 0.04);
    float curve = sin(sp.y * 4.2 + 0.6) * (0.12 + billow);
    float sailEdge = max(sp.x - (0.14 + curve), -sp.x - 0.08 + sp.y * 0.28);
    float dSail = max(sailEdge, max(sp.y - 0.34, -sp.y - 0.26));
    float mSail = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dSail);
    float shade = smoothstep(-0.12, 0.22, sp.x - curve * 0.6);
    vec3 canvas = isD > 0.5
      ? mix(mix(priCont, surfLow, 0.3), mix(terCol, vec3(0.98, 0.95, 0.88), 0.55), shade)
      : mix(priCont, vec3(0.99, 0.97, 0.93), shade);
    col = mix(col, canvas, mSail * (0.85 + 0.12 * depth));
  }
  float sea = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, p.y + 0.30 + sin(p.x * 12.0 + uLoop.y * uExtra.w) * 0.012);
  col = mix(col, isD > 0.5 ? mix(surf, priCol, 0.45) : priCol, sea * 0.92);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arh-tongkonan-roof',
      engine: 'architectural',
      variant: 8,
      label: 'Tongkonan Arc',
      subtitle: 'Torajan soaring saddle roofs & ancestral carving bands',
      defaultSeed: 0x9f1239,
      defaultPalette: 'songket',
      defaultComplexity: 0.60,
      defaultRefraction: 0.70,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.20,
      swatches: ['#F6C96E', '#B91C47', '#1C0910'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = mix(isD > 0.5 ? surf : priCont, isD > 0.5 ? priCont : surf, smoothstep(-0.4, 0.55, p.y));

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float norm = fi / 4.0;
    float lift = 0.04 * loopSin(1.0, fi * 0.5);
    float saddle = pow(abs(p.x) * (1.65 + fi * 0.12), 2.15) * (0.58 + comp * 0.25) - 0.16 + fi * 0.115 + lift;
    float dRoof = p.y - saddle;
    float mRoof = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dRoof);
    float bambooRibs = 0.5 + 0.5 * sin(p.x * 85.0 + fi * 4.0);
    float trim = 1.0 - smoothstep(0.0, 0.012, abs(dRoof));

    vec3 roofCol = isD > 0.5
      ? mix(mix(priCol, surfLow, 0.35), surf, norm * 0.55)
      : mix(priCol, surfLow, 0.22 + norm * 0.35);
    col = mix(col, roofCol * (0.90 + 0.14 * bambooRibs), mRoof);
    col = mix(col, mix(terCol, vec3(0.98, 0.90, 0.68), 0.45), trim * (0.65 + 0.3 * depth));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arh-islamic-muqarnas',
      engine: 'architectural',
      variant: 9,
      label: 'Star Lattice',
      subtitle: 'Precision 8-fold geometric mashrabiya & brass inlay',
      defaultSeed: 0x0d9488,
      defaultPalette: 'mint',
      defaultComplexity: 0.64,
      defaultRefraction: 0.68,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#99F6E4', '#14B8A6', '#091918'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  float grid = 3.2 + comp * 2.8;
  vec2 g = rot2(uLoop.y * 0.05 * uExtra.w) * p * grid;
  vec2 f = fract(g) - 0.5;

  float sq1 = sdRoundBox(f, vec2(0.32), 0.01);
  float sq2 = sdRoundBox(rot2(0.7854) * f, vec2(0.32), 0.01);
  float star = min(sq1, sq2);
  float inner = max(sq1, sq2);

  float lineA = 1.0 - smoothstep(0.0, 0.028 + aa * grid, abs(star));
  float lineB = 1.0 - smoothstep(0.0, 0.022 + aa * grid, abs(inner));
  float mCenter = 1.0 - smoothstep(-aa * grid, aa * grid, inner);

  vec3 col = isD > 0.5 ? surf : mix(surf, priCont, 0.25);
  col = mix(col, isD > 0.5 ? priCont : secCont, mCenter * 0.85);
  vec3 brass = isD > 0.5 ? mix(terCol, vec3(0.98, 0.94, 0.82), 0.45) : priCol;
  col = mix(col, brass, max(lineA, lineB) * (0.75 + 0.22 * depth));
  return clamp(col, 0.0, 1.0);
`,
  },
];
