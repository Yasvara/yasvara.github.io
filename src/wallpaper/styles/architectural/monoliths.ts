import { WallpaperStyleModule } from '../../types';

export const ARCH_MONOLITH_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'arh-brutalist-sun',
      engine: 'architectural',
      variant: 0,
      label: 'Brutalist Sun',
      subtitle: 'Raw concrete monolith walls & sharp midday shadow shafts',
      defaultSeed: 0x52525b,
      defaultPalette: 'mono',
      defaultComplexity: 0.54,
      defaultRefraction: 0.68,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.24,
      swatches: ['#D4D4D8', '#71717A', '#111113'],
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  float concrete = 0.92 + 0.14 * fbm2(p * 24.0);
  vec3 wall = (isD > 0.5 ? mix(surf, surfCont, 0.55) : mix(surf, surfLow, 0.45)) * concrete;

  float sunAngle = 0.55 + loopSin(1.0, 0.0) * 0.22;
  float beam = smoothstep(0.18, 0.0, abs(p.x * cos(sunAngle) + p.y * sin(sunAngle) - 0.12));
  vec3 col = mix(wall, mix(wall, isD > 0.5 ? priCol : vec3(1.0), 0.35), beam * (0.45 + 0.35 * depth));

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec2 bp = p - vec2(-0.34 + fi * 0.22, -0.18 + fi * 0.12);
    float dBox = sdRoundBox(bp, vec2(0.12 + comp * 0.04, 0.38), 0.004);
    float dSh = sdRoundBox(bp - vec2(0.06, -0.05), vec2(0.12 + comp * 0.04, 0.38), 0.004);
    col = mix(col, col * (isD > 0.5 ? 0.42 : 0.72), (1.0 - smoothstep(-0.01, 0.05, dSh)) * 0.58 * depth);
    vec3 slab = (isD > 0.5 ? mix(surfLow, priCont, 0.22 + fi * 0.15) : mix(surfCont, priCont, 0.2 + fi * 0.14)) * concrete;
    col = mix(col, slab, 1.0 - smoothstep(-aa, aa, dBox));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arh-terracotta-breeze',
      engine: 'architectural',
      variant: 1,
      label: 'Roster Breeze',
      subtitle: 'Indonesian tropical terracotta roster ventilation blocks',
      defaultSeed: 0xc2410c,
      defaultPalette: 'terra',
      defaultComplexity: 0.60,
      defaultRefraction: 0.72,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.22,
      swatches: ['#FDBA74', '#EA580C', '#1E0F0A'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  float grid = 3.8 + floor(comp * 4.0);
  vec2 g = p * grid;
  vec2 f = fract(g) - 0.5;

  float frame = max(abs(f.x), abs(f.y)) - 0.46;
  float hole = min(sdCircle(f, 0.24), sdRhombus(f, vec2(0.32, 0.32)));
  float innerShift = loopSin(1.0, 0.0) * 0.04;
  float holeSh = min(sdCircle(f - vec2(0.06 + innerShift, -0.06), 0.24), sdRhombus(f - vec2(0.06 + innerShift, -0.06), vec2(0.32, 0.32)));

  vec3 clay = (isD > 0.5 ? mix(priCont, priCol, 0.45) : mix(priCol, terCont, 0.35)) * (0.94 + 0.10 * vnoise(p * 65.0));
  vec3 cavity = isD > 0.5 ? surf * 0.55 : mix(surf, priCont, 0.45);
  vec3 sunlight = isD > 0.5 ? mix(terCol, vec3(1.0, 0.92, 0.75), 0.45) : vec3(1.0, 0.96, 0.88);

  float mHole = 1.0 - smoothstep(-aa * grid, aa * grid, hole);
  float mSun = (1.0 - smoothstep(-aa * grid, aa * grid, holeSh)) * (1.0 - mHole);
  float mortar = 1.0 - smoothstep(0.0, 0.04, -frame);

  vec3 col = clay;
  col = mix(col, cavity, mHole);
  col = mix(col, mix(clay, sunlight, 0.42), mSun * depth);
  col = mix(col, isD > 0.5 ? surf : surfCont, mortar * 0.75);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arh-colonnade-light',
      engine: 'architectural',
      variant: 2,
      label: 'Colonnade Rhythm',
      subtitle: 'Fluted travertine pillars & sweeping gallery shadows',
      defaultSeed: 0x8b5a2b,
      defaultPalette: 'sogan',
      defaultComplexity: 0.58,
      defaultRefraction: 0.70,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.20,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float cols = 5.0 + floor(comp * 6.0);
  float cx = fract(p.x * cols) - 0.5;
  float pill = sqrt(max(0.0, 1.0 - (cx * 2.2) * (cx * 2.2)));
  float lightPhase = 0.35 + loopSin(1.0, 0.0) * 0.45;
  float ndl = clamp(cx * 1.4 * cos(lightPhase) + pill * 0.85, 0.0, 1.0);

  vec3 stone = mix(isD > 0.5 ? surfLow : priCont, isD > 0.5 ? terCol : surf, ndl);
  float gap = smoothstep(0.38, 0.44, abs(cx));
  vec3 bg = mix(isD > 0.5 ? surf : priCol, isD > 0.5 ? priCont : terCont, smoothstep(-0.5, 0.5, p.y));

  vec3 col = mix(stone, bg, gap);
  col *= 0.93 + 0.12 * fbm2(vec2(p.x * 16.0, p.y * 6.0));
  col = mix(col, col * 0.72, (1.0 - ndl) * 0.45 * depth * (1.0 - gap));
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arh-spiral-stair',
      engine: 'architectural',
      variant: 3,
      label: 'Helix Atrium',
      subtitle: 'Logarithmic architectural staircase & skylight oculus',
      defaultSeed: 0x2563eb,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.62,
      defaultRefraction: 0.70,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#93C5FD', '#3B82F6', '#0A1328'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float r = max(length(p), 0.001);
  float a = atan(p.y, p.x) + uLoop.y * 0.25 * uExtra.w;
  float spiral = log(r) * (2.6 + comp * 2.0) + a / TAU * 3.0;
  float stepF = fract(spiral);
  float stairMask = smoothstep(0.0, 0.08, stepF) * (1.0 - smoothstep(0.92, 1.0, stepF));
  float shadow = smoothstep(0.0, 0.35, stepF);

  vec3 well = isD > 0.5 ? surf : mix(priCol, surfLow, 0.35);
  vec3 wall = isD > 0.5 ? mix(priCont, priCol, clamp(r * 1.4, 0.0, 1.0)) : mix(surf, priCont, clamp(r * 1.4, 0.0, 1.0));
  vec3 col = mix(well, wall, stairMask);
  col *= 0.72 + 0.28 * mix(1.0, shadow, depth);
  col += mix(terCol, vec3(1.0), 0.5) * exp(-r * 6.5) * (isD > 0.5 ? 0.85 : 0.45);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arh-cantilever-grid',
      engine: 'architectural',
      variant: 4,
      label: 'Pavilion Louvers',
      subtitle: 'Modernist orthogonal skylight beams & warm shadows',
      defaultSeed: 0x334155,
      defaultPalette: 'mono',
      defaultComplexity: 0.56,
      defaultRefraction: 0.66,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.18,
      swatches: ['#D4D4D8', '#71717A', '#111113'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(0.24 + uSeedA.x * 0.14) * p;
  float gX = fract(q.x * (6.0 + comp * 6.0));
  float gY = fract(q.y * (4.0 + comp * 4.0));
  float beam = max(smoothstep(0.84, 0.90, gX), smoothstep(0.86, 0.92, gY));
  vec2 shOff = vec2(0.14 + loopSin(1.0, 0.0) * 0.06, -0.12);
  float shBeam = max(smoothstep(0.84, 0.90, fract(q.x * (6.0 + comp * 6.0) - shOff.x)), smoothstep(0.86, 0.92, fract(q.y * (4.0 + comp * 4.0) - shOff.y)));

  vec3 floorCol = mix(isD > 0.5 ? surfLow : surf, isD > 0.5 ? priCont : priCont, smoothstep(-0.6, 0.6, p.y));
  vec3 col = mix(floorCol, floorCol * (isD > 0.5 ? 0.48 : 0.76), shBeam * 0.62 * depth);
  col = mix(col, isD > 0.5 ? priCol : mix(priCol, vec3(0.12), 0.45), beam * 0.92);
  col *= 0.95 + 0.08 * vnoise(p * 60.0);
  return clamp(col, 0.0, 1.0);
`,
  },
];
