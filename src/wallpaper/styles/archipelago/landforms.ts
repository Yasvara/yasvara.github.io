import { WallpaperStyleModule } from '../../types';

export const ARCHIPELAGO_LANDFORM_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'arc-raja-ampat',
      engine: 'archipelago',
      variant: 0,
      label: 'Raja Ampat',
      subtitle: 'Wayag emerald karst islets & turquoise reef contours',
      defaultSeed: 0x0e7490,
      defaultPalette: 'banda',
      defaultComplexity: 0.62,
      defaultRefraction: 0.76,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#7CE8E2', '#0891B2', '#06191F'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p * (2.6 + comp * 1.4) + uSeedB.xy * 1.5;
  vec2 ripple = loopOrbit(0.06, 0.0);

  float elev = fbm2(q + ripple * 0.25) * 0.72 + ridgedFbm(q * 1.5 - uSeedB.xy) * 0.28;
  float shore = smoothstep(0.47, 0.54, elev);
  float reef = smoothstep(0.34, 0.50, elev) * (1.0 - shore);
  float contour = smoothstep(0.06, 0.0, abs(fract(elev * (8.0 + comp * 5.0)) - 0.5));
  float foam = smoothstep(0.03, 0.0, abs(elev - 0.495 + 0.008 * loopSin(1.0, q.x * 3.0)));

  vec3 deepSea = isD > 0.5 ? mix(surf, priCont, 0.42) : mix(priCol, surfLow, 0.35);
  vec3 lagoon = isD > 0.5 ? mix(priCol, terCol, 0.55) : mix(priCont, terCol, 0.55);
  vec3 karst = isD > 0.5 ? mix(surfLow, vec3(0.09, 0.28, 0.18), 0.75) : mix(terCol, vec3(0.10, 0.34, 0.20), 0.65);

  vec3 col = mix(deepSea, lagoon, reef);
  col = mix(col, mix(lagoon, vec3(0.92, 0.99, 0.98), 0.6), foam * 0.65 * depth);
  col = mix(col, karst, shore);
  col = mix(col, mix(karst, terCol, 0.45), contour * shore * 0.45);
  col += lagoon * contour * (1.0 - shore) * 0.18 * depth;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-bromo-caldera',
      engine: 'archipelago',
      variant: 1,
      label: 'Bromo Caldera',
      subtitle: 'Tengger volcanic ridges, sea of sand & dawn mist',
      defaultSeed: 0xc2410c,
      defaultPalette: 'merapi',
      defaultComplexity: 0.60,
      defaultRefraction: 0.72,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#FDBA74', '#DC4C19', '#190C08'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  float skyGrad = smoothstep(-0.35, 0.55, p.y);
  vec3 dawnHigh = isD > 0.5 ? mix(surf, priCont, 0.38) : mix(priCont, surf, 0.55);
  vec3 dawnLow = isD > 0.5 ? mix(priCol, terCol, 0.58) : mix(terCont, priCont, 0.45);
  vec3 col = mix(dawnLow, dawnHigh, skyGrad);

  // Rising sun glow behind Tengger ridge
  float sunD = length(p - vec2(uSeedB.x * 0.35, 0.18 + 0.03 * loopSin(1.0, 0.0)));
  col += mix(terCol, vec3(1.0, 0.88, 0.65), 0.5) * exp(-sunD * 3.8) * (isD > 0.5 ? 0.68 : 0.42);

  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float norm = fi / 5.0;
    float baseY = 0.08 - fi * 0.115;
    float xFreq = 2.1 + fi * 0.45 + comp * 1.4;
    float drift = loopSin(1.0, fi * 0.7) * 0.025;
    float ridge = ridgedFbm(vec2(p.x * xFreq + fi * 3.1 + uSeedB.z, fi * 1.7)) * (0.24 - fi * 0.022);
    float cone = exp(-pow((p.x - (0.14 - fi * 0.06)) * 3.8, 2.0)) * 0.12 * (1.0 - norm * 0.5);
    float yLine = baseY + ridge + cone + drift;
    float m = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, p.y - yLine);
    float mist = exp(-abs(p.y - yLine) * (10.0 + depth * 6.0)) * 0.38;

    vec3 ridgeCol = isD > 0.5
      ? mix(mix(priCont, terCol, 0.25), surf, 0.25 + norm * 0.68)
      : mix(mix(priCont, surfLow, 0.35), mix(priCol, vec3(0.14, 0.07, 0.05), 0.55), norm * 0.82);

    col = mix(col, ridgeCol, m);
    col = mix(col, mix(dawnLow, vec3(0.98, 0.90, 0.80), 0.35), mist * (1.0 - norm * 0.45) * depth);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-subak-terraces',
      engine: 'archipelago',
      variant: 2,
      label: 'Subak Terraces',
      subtitle: 'Jatiluwih emerald rice paddies & mirrored water steps',
      defaultSeed: 0x15803d,
      defaultPalette: 'pandan',
      defaultComplexity: 0.64,
      defaultRefraction: 0.70,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#A7F3B5', '#22964B', '#0A1910'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + vec2(uSeedB.x * 0.2, uSeedB.y * 0.15);
  float field = length(q * vec2(0.85, 1.25) - vec2(0.0, 0.35)) + fbm2(q * (2.2 + comp * 1.6) + uSeedB.zw * 0.2) * 0.42;
  float steps = 9.0 + comp * 7.0;
  float tier = floor(field * steps);
  float fTier = fract(field * steps);

  float waterRim = smoothstep(0.0, 0.14, fTier) * (1.0 - smoothstep(0.14, 0.36, fTier));
  float berm = 1.0 - smoothstep(0.0, 0.08 + aa * steps, fTier);
  float glint = 0.5 + 0.5 * sin(q.x * 12.0 + tier * 1.4 + uLoop.y * uExtra.w);

  float shade = clamp(tier / steps, 0.0, 1.0);
  vec3 paddyA = isD > 0.5 ? mix(surf, priCont, 0.45 + shade * 0.45) : mix(priCont, surf, 0.2 + shade * 0.35);
  vec3 paddyB = isD > 0.5 ? mix(priCol, terCol, 0.35 + shade * 0.4) : mix(priCol, terCol, 0.28 + shade * 0.35);
  vec3 col = mix(paddyA, paddyB, smoothstep(0.15, 0.92, fTier));

  vec3 waterSheen = isD > 0.5 ? mix(terCol, vec3(0.90, 0.98, 0.92), 0.48) : mix(surf, vec3(0.96, 1.0, 0.97), 0.62);
  col = mix(col, waterSheen, waterRim * (0.35 + 0.35 * glint) * depth);
  col = mix(col, isD > 0.5 ? surf * 0.55 : priCol * 0.55, berm * 0.65);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-danau-toba',
      engine: 'archipelago',
      variant: 3,
      label: 'Danau Toba',
      subtitle: 'Supervolcano caldera lake, Samosir reflections & mist',
      defaultSeed: 0x1e40af,
      defaultPalette: 'indigo',
      defaultComplexity: 0.56,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.15,
      swatches: ['#A5C4F3', '#2B4EA2', '#091021'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  float horizon = -0.02 + uSeedB.y * 0.12;
  bool isWater = p.y < horizon;
  vec2 sp = p;
  if (isWater) {
    float dist = horizon - p.y;
    float rip = sin(dist * 75.0 - uLoop.y * 2.0 * uExtra.w + vnoise(p * 12.0) * 3.0) * 0.012 * depth;
    sp.y = horizon + dist * 0.92;
    sp.x += rip;
  }

  vec3 skyTop = isD > 0.5 ? surf : mix(priCont, surf, 0.45);
  vec3 skyLow = isD > 0.5 ? mix(priCont, terCol, 0.35) : mix(surf, terCont, 0.42);
  vec3 col = mix(skyLow, skyTop, smoothstep(horizon, 0.55, sp.y));

  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float ridge = fbm2(vec2(sp.x * (2.2 + fi * 1.1 + comp) + fi * 4.1 + uSeedB.z, fi * 2.3)) * (0.28 - fi * 0.05);
    float yM = horizon + 0.04 + ridge - fi * 0.03;
    float m = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, sp.y - yM);
    vec3 mCol = isD > 0.5
      ? mix(priCont, surf, 0.35 + fi * 0.26)
      : mix(priCol, surfLow, 0.30 + fi * 0.22);
    col = mix(col, mCol, m);
  }

  if (isWater) {
    float dist = clamp((horizon - p.y) * 2.2, 0.0, 1.0);
    vec3 lakeTint = isD > 0.5 ? mix(surf, priCont, 0.55) : mix(priCol, priCont, 0.55);
    col = mix(col * 0.82, lakeTint, 0.28 + dist * 0.45);
    float shimmer = smoothstep(0.65, 0.98, sin(p.x * 26.0 + vnoise(p * 16.0) * 4.0 + uLoop.y * uExtra.w));
    col += mix(terCol, vec3(0.92, 0.97, 1.0), 0.5) * shimmer * 0.14 * depth * (1.0 - dist * 0.5);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-krakatau-magma',
      engine: 'archipelago',
      variant: 4,
      label: 'Krakatau Magma',
      subtitle: 'Basalt caldera fissures & glowing volcanic veins',
      defaultSeed: 0xb91c1c,
      defaultPalette: 'merapi',
      defaultComplexity: 0.66,
      defaultRefraction: 0.80,
      defaultScale: 0.52,
      defaultAngle: 0.04,
      defaultGrain: 0.18,
      swatches: ['#FDBA74', '#DC4C19', '#190C08'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p * (2.8 + comp * 2.2) + uSeedB.xy * 1.8;
  vec2 drift = loopOrbit(0.14, 0.5);
  vec2 warp = vec2(fbm2(q + drift), fbm2(q + vec2(4.2, 1.9) - drift));
  vec2 v = voronoi2(q + warp * 0.85, uLoop.y * uExtra.w);
  float crack = smoothstep(0.16, 0.01, v.y - v.x);
  float pulse = 0.72 + 0.28 * loopSin(1.0, v.x * 5.0);

  vec3 basalt = isD > 0.5 ? mix(surf, surfLow, 0.65) : mix(surfCont, priCont, 0.35);
  vec3 ember = mix(priCol, terCol, 0.55);
  vec3 coreGlow = mix(terCol, vec3(1.0, 0.94, 0.72), 0.65);

  float rockTex = ridgedFbm(q * 2.4 + warp * 0.6);
  vec3 col = basalt * (0.72 + 0.38 * rockTex);
  col = mix(col, ember, smoothstep(0.08, 0.62, crack) * (0.85 + 0.25 * depth));
  col += coreGlow * pow(crack, 2.2) * pulse * (isD > 0.5 ? 1.15 : 0.75) * depth;
  return clamp(col, 0.0, 1.0);
`,
  },
];
