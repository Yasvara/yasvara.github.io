import { WallpaperStyleModule } from '../../types';

export const PLASMA_AURORA_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'cau-solar-corona',
      engine: 'caustic',
      variant: 5,
      label: 'Solar Corona',
      subtitle: 'Sweeping magnetic plasma ribbons & warm flare',
      defaultSeed: 0xe66834,
      defaultPalette: 'merapi',
      defaultComplexity: 0.58,
      defaultRefraction: 0.80,
      defaultScale: 0.52,
      defaultAngle: 0.08,
      defaultGrain: 0.14,
      swatches: ['#FFE0B2', '#EA580C', '#3A1406'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float r = length(p);
  float a = atan(p.y, p.x);
  float corona = fbm2(vec2(cos(a) * 2.2 + loopCos(1.0, 0.0) * 0.35, sin(a) * 2.2 + loopSin(1.0, 0.0) * 0.35) * (1.2 + comp));
  float ring = exp(-abs(r - (0.28 + corona * 0.12)) * (9.0 - depth * 3.5));
  float rays = pow(0.5 + 0.5 * sin(a * 8.0 + corona * 5.0 + loopSin(1.0, 0.0) * 0.8), 2.5) * exp(-r * 2.2);

  vec3 col = isD > 0.5 ? surf : mix(surf, priCont, 0.28);
  col += priCol * rays * 0.65;
  col += mix(terCol, vec3(1.0, 0.94, 0.78), 0.55) * ring * (0.85 + 0.35 * depth);
  col = mix(col, isD > 0.5 ? surf * 0.5 : priCol * 0.55, 1.0 - smoothstep(0.18, 0.21, r));
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cau-velvet-nebula',
      engine: 'caustic',
      variant: 6,
      label: 'Velvet Mesh',
      subtitle: 'Silky multi-stop fluid gradient mesh & soft bloom',
      defaultSeed: 0x7c3aed,
      defaultPalette: 'plum',
      defaultComplexity: 0.52,
      defaultRefraction: 0.72,
      defaultScale: 0.50,
      defaultAngle: 0.05,
      defaultGrain: 0.16,
      swatches: ['#E9D5FF', '#A855F7', '#170B24'],
    },
    chunks: ['noise'],
    glslBody: `
  float depth = uControls.y;
  vec2 c1 = vec2(-0.32, 0.26) + loopOrbit(0.14, 0.0);
  vec2 c2 = vec2(0.30, 0.14) + loopOrbit(0.16, 2.09);
  vec2 c3 = vec2(-0.08, -0.32) + loopOrbit(0.14, 4.18);
  vec2 w = vec2(fbm2(p * 2.2 + loopOrbit(0.1, 0.0)), fbm2(p * 2.2 + 3.7)) - 0.5;
  vec2 pw = p + w * (0.24 + uControls.x * 0.22);

  vec3 col = isD > 0.5 ? surf : mix(surf, surfLow, 0.4);
  col = mix(col, priCol, exp(-dot(pw - c1, pw - c1) * (3.2 - depth * 0.8)) * 0.88);
  col = mix(col, terCol, exp(-dot(pw - c2, pw - c2) * (3.0 - depth * 0.8)) * 0.82);
  col = mix(col, priCont, exp(-dot(pw - c3, pw - c3) * 2.6) * 0.78);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cau-oil-slick',
      engine: 'caustic',
      variant: 7,
      label: 'Chroma Swirl',
      subtitle: 'Iridescent vortex currents & dark glossy contours',
      defaultSeed: 0x0e7490,
      defaultPalette: 'banda',
      defaultComplexity: 0.62,
      defaultRefraction: 0.82,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.12,
      swatches: ['#7CE8E2', '#0891B2', '#06191F'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  float r = length(p);
  vec2 q = rot2(r * (2.6 + comp * 2.4) + loopSin(1.0, 0.0) * 0.7) * p;
  float swirl = fbm2(q * 3.0 + uSeedB.xy);
  vec3 irid = spectralTint(swirl * 2.4 + r * 0.9);
  vec3 base = isD > 0.5 ? surf : mix(surf, priCont, 0.3);
  vec3 col = mix(base, mix(priCol, irid, 0.58 * refr), smoothstep(0.18, 0.82, swirl));
  float contour = pow(clamp(sin(swirl * 16.0) * 0.5 + 0.5, 0.0, 1.0), 6.0);
  col += mix(terCol, vec3(1.0), 0.5) * contour * 0.35;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cau-amber-resin',
      engine: 'caustic',
      variant: 8,
      label: 'Amber Resin',
      subtitle: 'Translucent honeyed lacquer swirls & golden veins',
      defaultSeed: 0xb45309,
      defaultPalette: 'sogan',
      defaultComplexity: 0.58,
      defaultRefraction: 0.76,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.16,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p * (2.0 + comp * 1.6) + loopOrbit(0.12, 0.0);
  float n1 = fbm2(q);
  float n2 = ridgedFbm(q * 1.6 + vec2(n1 * 1.4, -n1 * 1.2));
  vec3 deepAmber = isD > 0.5 ? surf : mix(priCont, surf, 0.35);
  vec3 honey = mix(priCol, terCol, 0.58);
  vec3 col = mix(deepAmber, honey, smoothstep(0.18, 0.85, n1));
  col += mix(terCol, vec3(1.0, 0.94, 0.72), 0.55) * pow(n2, 2.4) * (0.45 + 0.4 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cau-plasma-arc',
      engine: 'caustic',
      variant: 9,
      label: 'Magnetic Ribbon',
      subtitle: 'Luminous harmonic wave arcs & soft prism bloom',
      defaultSeed: 0x2563eb,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.60,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#93C5FD', '#3B82F6', '#0A1328'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.22);

  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float yWave = sin(p.x * (3.2 + comp * 2.4 + fi * 0.4) + fi * 1.1 + uLoop.y * uExtra.w) * (0.14 + fi * 0.02);
    float d = abs(p.y - yWave);
    float glow = exp(-d * (18.0 - depth * 6.0));
    float core = exp(-d * 75.0);
    vec3 arcCol = mix(priCol, terCol, fi / 5.0);
    col += arcCol * glow * 0.28 + mix(arcCol, vec3(1.0), 0.6) * core * 0.42;
  }
  return clamp(col, 0.0, 1.0);
`,
  },
];
