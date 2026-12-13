import { WallpaperStyleModule } from '../../types';

export const KINETIC_FLOW_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'kin-magnetic-field',
      engine: 'kinetic',
      variant: 5,
      label: 'Dipole Flux',
      subtitle: 'Magnetic field streamlines & glowing flux poles',
      defaultSeed: 0x0891b2,
      defaultPalette: 'banda',
      defaultComplexity: 0.60,
      defaultRefraction: 0.76,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#7CE8E2', '#0891B2', '#06191F'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 poleA = vec2(-0.24, 0.08) + loopOrbit(0.05, 0.0);
  vec2 poleB = vec2(0.24, -0.08) + loopOrbit(0.05, 3.14);
  float a1 = atan(p.y - poleA.y, p.x - poleA.x);
  float a2 = atan(p.y - poleB.y, p.x - poleB.x);
  float flux = a1 - a2;
  float lines = pow(0.5 + 0.5 * cos(flux * (10.0 + comp * 14.0) + uLoop.y * uExtra.w), 6.0);
  float poleGlow = exp(-length(p - poleA) * 7.0) + exp(-length(p - poleB) * 7.0);

  vec3 col = isD > 0.5 ? surf : mix(surf, priCont, 0.25);
  col = mix(col, priCol, lines * (0.72 + 0.25 * depth));
  col += mix(terCol, vec3(0.95, 1.0, 0.98), 0.45) * poleGlow * 0.65;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'kin-vortex-currents',
      engine: 'kinetic',
      variant: 6,
      label: 'Archipelago Current',
      subtitle: 'Throughflow ocean streamlines & sweeping eddy plumes',
      defaultSeed: 0x1d4ed8,
      defaultPalette: 'indigo',
      defaultComplexity: 0.64,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.14,
      swatches: ['#A5C4F3', '#2B4EA2', '#091021'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p * (2.6 + comp * 1.8) + loopOrbit(0.16, 0.0);
  float a = fbm2(q) * TAU;
  vec2 flow = vec2(cos(a), sin(a));
  float streaks = ridgedFbm(q * 2.2 + flow * 0.95);
  float fine = pow(streaks, 2.2);

  vec3 col = mix(isD > 0.5 ? surf : priCont, priCol, smoothstep(0.15, 0.85, streaks));
  col += mix(terCol, vec3(0.92, 0.97, 1.0), 0.4) * fine * (0.45 + 0.4 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'kin-pendulum-trace',
      engine: 'kinetic',
      variant: 7,
      label: 'Harmonograph',
      subtitle: 'Damped brass pendulum spiral engravings & sheen',
      defaultSeed: 0x8b5a2b,
      defaultPalette: 'sogan',
      defaultComplexity: 0.60,
      defaultRefraction: 0.70,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float r = length(p);
  float a = atan(p.y, p.x);
  float petals = 5.0 + floor(comp * 5.0);
  float wave = sin(r * 38.0 - a * petals + loopSin(1.0, 0.0) * 2.0) * sin(r * 24.0 + a * (petals - 2.0));
  float line = smoothstep(0.62, 0.98, abs(wave)) * exp(-r * 1.6);

  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.22);
  col = mix(col, priCol, line * 0.82);
  col += mix(terCol, vec3(1.0, 0.94, 0.78), 0.45) * pow(line, 2.0) * 0.55 * depth;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'kin-ribbon-braid',
      engine: 'kinetic',
      variant: 8,
      label: 'Helix Braid',
      subtitle: 'Interwoven DNA-like luminous strands & depth shading',
      defaultSeed: 0x15803d,
      defaultPalette: 'pandan',
      defaultComplexity: 0.58,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#A7F3B5', '#22964B', '#0A1910'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? surf : mix(surf, priCont, 0.25);

  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float ph = p.y * (5.0 + comp * 3.5) + fi * 2.0944 + uLoop.y * uExtra.w;
    float cx = sin(ph) * 0.24;
    float z = cos(ph);
    float w = 0.032 + (z * 0.5 + 0.5) * 0.025;
    float d = abs(p.x - cx) - w;
    float m = 1.0 - smoothstep(-0.008, 0.012, d);
    float shade = 0.55 + 0.45 * (z * 0.5 + 0.5);
    vec3 strandCol = i == 0 ? priCol : i == 1 ? terCol : priCont;
    col = mix(col, strandCol * mix(1.0, shade, depth), m * 0.94);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'kin-pulse-matrix',
      engine: 'kinetic',
      variant: 9,
      label: 'Kinetic Halftone',
      subtitle: 'Breathing radial dot matrix & smooth wave propagation',
      defaultSeed: 0xea580c,
      defaultPalette: 'terra',
      defaultComplexity: 0.62,
      defaultRefraction: 0.68,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#FDBA74', '#EA580C', '#1E0F0A'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  float grid = 12.0 + floor(comp * 10.0);
  vec2 g = p * grid;
  vec2 id = floor(g) + 0.5;
  vec2 f = fract(g) - 0.5;

  float dist = length(id / grid);
  float wave = 0.5 + 0.5 * sin(dist * 14.0 - uLoop.y * uExtra.w);
  float rad = 0.10 + wave * (0.28 + 0.08 * depth);
  float dDot = sdCircle(f, rad);

  vec3 col = isD > 0.5 ? surf : mix(surf, surfLow, 0.5);
  vec3 dotCol = mix(priCol, terCol, wave);
  col = mix(col, dotCol, 1.0 - smoothstep(-aa * grid, aa * grid, dDot));
  return clamp(col, 0.0, 1.0);
`,
  },
];
