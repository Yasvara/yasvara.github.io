import { WallpaperStyleModule } from '../../types';

export const ARCHIPELAGO_WONDERS_EXTENDED: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'arc-kawah-ijen-bluefire',
      engine: 'archipelago',
      variant: 10,
      label: 'Kawah Ijen Blue Fire',
      subtitle: 'Live GPU fluid electric-cyan sulfur flames & glowing acidic crater lake',
      defaultSeed: 0x06b6d4,
      defaultPalette: 'banda',
      defaultComplexity: 0.72,
      defaultRefraction: 0.90,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#38BDF8', '#06B6D4', '#040B14'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;

  // Live GPU curl-advected fluid sulfur flame field
  vec2 simUv = fract(vec2(p.x * 0.65 + 0.5, p.y * 0.65 + 0.5) + loopOrbit(0.03, uSeedB.z));
  vec3 fluid = texture(uSimTex, simUv).rgb;

  // Volcanic night sky + distant starlight
  vec3 nightSky = isD > 0.5 ? mix(surf, vec3(0.02, 0.05, 0.12), 0.72) : mix(surf, priCont, 0.35);
  vec3 col = mix(mix(priCont, vec3(0.05, 0.22, 0.34), 0.55), nightSky, smoothstep(-0.25, 0.55, p.y));

  // Jagged obsidian crater rim silhouettes
  float rimY = 0.06 + ridgedFbm(vec2(p.x * (2.6 + comp * 1.4) + uSeedB.x * 4.0, 1.3)) * 0.28 - abs(p.x) * 0.14;
  float mRim = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, p.y - rimY);
  vec3 basalt = isD > 0.5 ? mix(surfLow, vec3(0.03, 0.05, 0.08), 0.75) : mix(priCol, vec3(0.08, 0.12, 0.18), 0.65);
  col = mix(col, basalt * (0.78 + 0.30 * ridgedFbm(p * 6.0 + uSeedB.xy)), mRim);

  // Turquoise acidic crater lake in lower basin
  float lakeY = -0.22 + fbm2(vec2(p.x * 4.0 + uSeedB.z, 2.7)) * 0.06;
  float mLake = 1.0 - smoothstep(-0.015, 0.015, p.y - lakeY);
  float lakeRipple = 0.65 + 0.35 * sin(p.x * 24.0 + fluid.r * 5.0 + uLoop.y * uExtra.w);
  vec3 acidTeal = mix(priCol, vec3(0.08, 0.90, 0.88), 0.58);
  col = mix(col, acidTeal * (0.55 + 0.45 * lakeRipple), mLake * 0.88);

  // Electric neon-blue sulfur flames erupting from fumarole vents
  vec2 flameP = p - vec2(0.04, -0.06);
  float rise = smoothstep(-0.28, 0.34, flameP.y + 0.18);
  float plumeW = 0.22 + rise * 0.20;
  float ventMask = exp(-pow(flameP.x / plumeW, 2.0) * 2.2) * smoothstep(-0.24, 0.02, flameP.y) * smoothstep(0.42, -0.06, flameP.y);
  float wisps = fbm2(vec2(flameP.x * 6.0 + fluid.r * 1.8, flameP.y * 5.0 - loopSin(1.0, 0.0) * 0.6) + uSeedB.xy);
  float blueFire = pow(clamp(ventMask * (0.55 + 0.85 * fluid.b + 0.55 * wisps), 0.0, 1.0), 1.35);

  vec3 electricBlue = vec3(0.14, 0.62, 1.0);
  vec3 whiteCyanCore = vec3(0.82, 0.97, 1.0);
  col += electricBlue * blueFire * (1.05 + 0.55 * depth);
  col += whiteCyanCore * pow(blueFire, 2.5) * (0.85 + 0.45 * depth);

  // Floating glowing sulfur embers
  vec2 eg = fract(p * 11.0 + vec2(fluid.g * 0.6, -loopSin(1.0, 0.5) * 0.3)) - 0.5;
  float spark = exp(-length(eg) * 26.0) * smoothstep(0.55, 0.95, hash21(floor(p * 11.0))) * ventMask;
  col += whiteCyanCore * spark * 1.4;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-puncak-jaya-glacier',
      engine: 'archipelago',
      variant: 11,
      label: 'Puncak Jaya Cartensz',
      subtitle: 'Papua equatorial alpine glacier peaks, blue ice crevasses & cloud sea',
      defaultSeed: 0x0284c7,
      defaultPalette: 'indigo',
      defaultComplexity: 0.70,
      defaultRefraction: 0.82,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#E0F2FE', '#0284C7', '#081326'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;

  // High-altitude thin equatorial sky + crisp alpine dawn light
  vec3 zenith = isD > 0.5 ? mix(surf, vec3(0.03, 0.08, 0.22), 0.68) : mix(priCont, surf, 0.52);
  vec3 horizon = isD > 0.5 ? mix(priCol, terCol, 0.42) : mix(surf, terCont, 0.45);
  vec3 col = mix(horizon, zenith, smoothstep(-0.25, 0.55, p.y));

  float sunD = length(p - vec2(0.26, 0.28 + loopSin(1.0, 0.0) * 0.015));
  col += mix(terCol, vec3(1.0, 0.95, 0.82), 0.72) * (exp(-sunD * 5.2) * 0.62 + starSpike(p - vec2(0.26, 0.28), 0.018) * 0.65);

  // 5 layered faceted limestone & equatorial glacier ridges (Cartensz Pyramid)
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float norm = fi / 4.0;
    float baseY = 0.14 - fi * 0.11;
    float freq = 2.2 + fi * 0.75 + comp * 1.6;
    float px = p.x * freq + fi * 2.7 + uSeedB.z;
    float sharpPeak = exp(-pow((p.x - (0.04 - fi * 0.06)) * (3.2 + fi * 0.5), 2.0)) * (0.20 - fi * 0.025);
    float crag = ridgedFbm(vec2(px, fi * 1.9)) * (0.22 - fi * 0.02);
    float yLine = baseY + crag + sharpPeak;
    float m = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, p.y - yLine);

    // Directional facet lighting + glacier snowcap & glacial blue crevasse shade
    float slope = ridgedFbm(vec2(px + 0.08, fi * 1.9)) - ridgedFbm(vec2(px - 0.08, fi * 1.9));
    float litFace = smoothstep(-0.08, 0.12, slope);
    float snowMask = smoothstep(yLine - 0.09, yLine - 0.01, p.y) * (0.65 + 0.35 * litFace);

    vec3 granite = isD > 0.5 ? mix(surfLow, priCont, 0.25 + (1.0 - norm) * 0.45) : mix(priCol, surfLow, 0.25 + norm * 0.35);
    vec3 iceShadow = mix(priCol, vec3(0.32, 0.72, 0.96), 0.55);
    vec3 snowLit = mix(vec3(0.95, 0.98, 1.0), terCol, 0.18);
    vec3 rockCol = mix(granite * 0.72, mix(granite, iceShadow, 0.45), litFace);
    rockCol = mix(rockCol, mix(iceShadow, snowLit, litFace), snowMask * (0.82 - norm * 0.25));

    col = mix(col, rockCol, m);

    // Highland Papuan cloud sea nestled between ridges
    float cloudY = yLine - 0.055;
    float cloud = exp(-abs(p.y - cloudY) * 14.0) * fbm2(vec2(p.x * 5.0 + loopSin(1.0, fi * 0.8) * 0.4 + fi * 3.1, p.y * 6.0));
    col = mix(col, mix(vec3(0.92, 0.96, 1.0), horizon, 0.35), cloud * 0.58 * depth);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-komodo-pink-beach',
      engine: 'archipelago',
      variant: 12,
      label: 'Komodo Pink Atoll',
      subtitle: 'Flores rose-coral shoreline, live GPU wave caustics & emerald headland',
      defaultSeed: 0xe11d48,
      defaultPalette: 'banda',
      defaultComplexity: 0.68,
      defaultRefraction: 0.88,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#FDA4AF', '#2DD4BF', '#082026'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.02, 0.5);

  // Curved Flores bay coastline separating golden savannah headland, pink coral beach, and reef sea
  float bayCurve = sin(q.y * 3.2 + uSeedB.z) * 0.18 + fbm2(q * (3.2 + comp * 1.8) + uSeedB.xy) * 0.16;
  float shoreDist = q.x - bayCurve;

  // Live GPU wave-equation caustic field
  vec2 simUv = fract(q * (0.65 + comp * 0.35) + 0.5 + loopOrbit(0.025, 0.0));
  vec3 wave = texture(uSimTex, simUv).rgb;

  vec3 deepOcean = isD > 0.5 ? mix(surf, priCont, 0.52) : mix(priCol, surfLow, 0.32);
  vec3 turquoiseReef = mix(priCol, vec3(0.14, 0.88, 0.84), 0.58);
  vec3 pinkSand = isD > 0.5 ? mix(vec3(0.96, 0.64, 0.70), terCol, 0.22) : mix(vec3(0.99, 0.78, 0.82), surf, 0.20);
  vec3 savannahHill = isD > 0.5 ? mix(vec3(0.28, 0.44, 0.24), terCol, 0.35) : mix(terCol, vec3(0.32, 0.52, 0.26), 0.55);

  float mOcean = smoothstep(-0.02, 0.04, shoreDist);
  float mSand = (1.0 - mOcean) * smoothstep(-0.24, -0.14, shoreDist);
  float mLand = 1.0 - smoothstep(-0.22, -0.15, shoreDist);
  float shallowT = exp(-max(shoreDist, 0.0) * 3.8);

  // Crisp multi-wave surf foam arcs curling onto the pink coral sand
  float foam1 = exp(-abs(shoreDist - 0.025 - 0.015 * loopSin(1.0, q.y * 6.0)) * 55.0);
  float foam2 = exp(-abs(shoreDist - 0.085 - 0.018 * loopCos(1.0, q.y * 5.0)) * 45.0) * 0.65;
  float foamTex = 0.55 + 0.45 * fbm2(q * 18.0);

  vec3 seaCol = mix(deepOcean, turquoiseReef, shallowT);
  float caust = pow(clamp(wave.b * 1.15 + 0.25 * sin(q.x * 22.0 + q.y * 18.0 + wave.r * 5.0), 0.0, 1.0), 2.2);
  seaCol += mix(vec3(0.86, 1.0, 0.98), turquoiseReef, 0.35) * caust * (0.42 + 0.40 * depth) * (0.35 + 0.65 * shallowT);

  float hillRelief = ridgedFbm(q * (5.5 + comp * 2.5) + uSeedB.xy);
  float sandGrain = 0.90 + 0.16 * vnoise(q * 65.0);
  vec3 col = savannahHill * (0.68 + 0.46 * hillRelief) * mLand;
  col = mix(col, pinkSand * sandGrain, smoothstep(-0.22, -0.14, shoreDist));
  col = mix(col, seaCol, mOcean);
  col = mix(col, vec3(0.98, 0.97, 0.98), clamp((foam1 + foam2) * foamTex, 0.0, 1.0) * 0.88);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-derawan-jellyfish',
      engine: 'archipelago',
      variant: 13,
      label: 'Kakaban Golden Lake',
      subtitle: 'Kalimantan emerald marine lake, volumetric sunbeams & golden jellyfish',
      defaultSeed: 0x059669,
      defaultPalette: 'pandan',
      defaultComplexity: 0.68,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#FDE68A', '#10B981', '#051A16'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float grad = smoothstep(-0.55, 0.55, p.y);
  vec3 abyss = isD > 0.5 ? mix(surf, vec3(0.02, 0.10, 0.10), 0.65) : mix(priCol, surfLow, 0.42);
  vec3 jadeTop = isD > 0.5 ? mix(priCol, vec3(0.12, 0.68, 0.56), 0.55) : mix(priCont, terCol, 0.45);
  vec3 col = mix(abyss, jadeTop, grad);

  // Volumetric emerald-gold god-rays piercing down from sunlit canopy surface
  float rayX = (p.x - p.y * 0.36) * (6.0 + comp * 3.0) + loopSin(1.0, 0.0) * 0.3;
  float rays = pow(0.5 + 0.5 * sin(rayX + fbm2(vec2(rayX, 1.8)) * 1.6), 3.2) * smoothstep(-0.38, 0.52, p.y);
  col += mix(vec3(0.75, 0.98, 0.88), terCol, 0.4) * rays * (0.32 + 0.25 * depth);

  // 5 translucent glowing Kakaban stingless golden jellyfish at staggered parallax depths
  vec3 jellyGold = vec3(1.0, 0.82, 0.36);
  vec3 jellyRim = vec3(1.0, 0.96, 0.78);
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float s = 0.55 + 0.45 * fract(fi * 0.37 + 0.2);
    vec2 center = vec2(
      -0.30 + fi * 0.155 + sin(fi * 2.1 + uSeedB.z) * 0.08,
      -0.18 + fract(fi * 0.61 + 0.15) * 0.44 + loopSin(1.0, fi * 1.3) * 0.04
    );
    vec2 jp = (p - center) / s;
    float pulse = 1.0 + 0.08 * loopSin(2.0, fi * 1.1);
    vec2 bp = vec2(jp.x / pulse, jp.y * pulse);

    // Translucent dome bell
    float rDome = length(bp * vec2(1.0, 1.32));
    float dome = smoothstep(0.16, 0.135, rDome) * smoothstep(-0.02, 0.025, bp.y + 0.015);
    float domeRim = exp(-abs(rDome - 0.145) * 42.0) * smoothstep(-0.03, 0.03, bp.y + 0.015);
    float domeGlow = exp(-rDome * 9.0) * 0.45;

    // 4 trailing sinusoidal oral arms
    float tent = 0.0;
    for (int k = 0; k < 4; k++) {
      float fk = float(k) - 1.5;
      float tx = bp.x - fk * 0.032 - sin(bp.y * 18.0 + uLoop.y * uExtra.w + fi + fk) * 0.018;
      float inTent = smoothstep(0.01, -0.02, bp.y) * smoothstep(-0.30, -0.04, bp.y);
      tent += exp(-abs(tx) * 95.0) * inTent * 0.48;
    }

    float zFade = 0.55 + 0.45 * s;
    col += jellyGold * (dome * 0.42 + domeGlow * 0.55 + tent * 0.72) * zFade * (0.72 + 0.40 * depth);
    col += jellyRim * domeRim * 0.85 * zFade;
  }

  // Rising micro-bubbles
  vec2 bg = fract(p * 12.0 + vec2(0.0, -loopSin(1.0, 0.0) * 0.25)) - 0.5;
  float bub = exp(-abs(length(bg) - 0.09) * 55.0) * step(0.76, hash21(floor(p * 12.0)));
  col += vec3(0.88, 1.0, 0.95) * bub * 0.48;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-padar-tri-bay',
      engine: 'archipelago',
      variant: 14,
      label: 'Padar Tri-Bay Ridge',
      subtitle: 'Komodo iconic dragon-spine headland dividing black, pink & pearl bays',
      defaultSeed: 0xd97706,
      defaultPalette: 'merapi',
      defaultComplexity: 0.68,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#FCD34D', '#0EA5E9', '#16110D'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;

  // Golden-hour Flores sky & glowing horizon
  vec3 skyTop = isD > 0.5 ? mix(surf, vec3(0.07, 0.12, 0.24), 0.65) : mix(priCont, surf, 0.45);
  vec3 skyGold = isD > 0.5 ? mix(terCol, vec3(0.98, 0.68, 0.36), 0.55) : mix(terCont, vec3(1.0, 0.86, 0.64), 0.55);
  vec3 col = mix(skyGold, skyTop, smoothstep(-0.08, 0.52, p.y));

  // Ocean basin below horizon with three distinctly tinted crescent coves
  float horizon = 0.06;
  if (p.y < horizon) {
    float seaT = clamp((horizon - p.y) / 0.58, 0.0, 1.0);
    vec3 bayLeft = mix(vec3(0.06, 0.28, 0.42), priCol, 0.35);
    vec3 bayRight = mix(vec3(0.08, 0.56, 0.62), terCol, 0.25);
    vec3 bayCol = mix(bayLeft, bayRight, smoothstep(-0.18, 0.18, p.x));
    float shimmer = pow(0.5 + 0.5 * sin(p.x * 28.0 + fbm2(p * 14.0 + loopOrbit(0.15, 0.0)) * 4.0), 3.0);
    col = mix(mix(skyGold, bayCol, 0.45), bayCol, pow(seaT, 0.6));
    col += skyGold * shimmer * 0.24 * (1.0 - seaT * 0.55) * depth;
  }

  // Sculptural Y-shaped Padar dragon-spine mountain ridges jutting into the tri-bays
  float spineX = sin(p.y * 4.5 + 0.4) * 0.09 + (fbm2(p * 3.8 + uSeedB.xy) - 0.5) * 0.08;
  float armL = abs(p.x + 0.26 - (p.y + 0.18) * 0.65) - (0.14 - p.y * 0.22);
  float armR = abs(p.x - 0.24 + (p.y + 0.18) * 0.55) - (0.13 - p.y * 0.20);
  float centerRidge = abs(p.x - spineX) - (0.15 + smoothstep(0.08, -0.45, p.y) * 0.16);
  float dIsland = smin(centerRidge, min(armL, armR), 0.08);
  dIsland = max(dIsland, p.y - (0.16 + ridgedFbm(vec2(p.x * 4.0 + uSeedB.z, 1.2)) * 0.14));

  float mIsland = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dIsland);
  float mShore = exp(-max(dIsland, 0.0) * 34.0) * smoothstep(horizon, -0.05, p.y);

  // Ridged golden savannah & emerald slopes
  float relief = ridgedFbm(p * (6.0 + comp * 3.5) + uSeedB.xy);
  float sunSlope = smoothstep(-0.15, 0.15, p.x - spineX);
  vec3 shadowGrass = isD > 0.5 ? vec3(0.08, 0.18, 0.12) : vec3(0.16, 0.34, 0.20);
  vec3 sunlitSavannah = mix(terCol, vec3(0.84, 0.66, 0.32), 0.58);
  vec3 ridgeCol = mix(shadowGrass, sunlitSavannah, clamp(relief * 0.72 + sunSlope * 0.45, 0.0, 1.0));

  // Tri-colored cove beaches (obsidian-gold left, rose-pink center, pearl right)
  vec3 shoreTint = p.x < -0.10 ? vec3(0.24, 0.22, 0.24) : (p.x < 0.12 ? vec3(0.96, 0.72, 0.76) : vec3(0.96, 0.94, 0.88));
  col = mix(col, shoreTint, mShore * 0.75);
  col = mix(col, ridgeCol, mIsland);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-danau-kaolin-belitung',
      engine: 'archipelago',
      variant: 15,
      label: 'Kaolin Belitung',
      subtitle: 'Chalk-white mineral cliffs & electric sapphire lagoon reflections',
      defaultSeed: 0x0284c7,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.64,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#F8FAFC', '#0EA5E9', '#07182E'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.02, 0.3);

  // Electric sapphire Belitung kaolin mineral lagoon basin
  vec2 warp = vec2(fbm2(q * 2.8 + uSeedB.xy), fbm2(q * 2.8 + vec2(3.7, 6.1)));
  float basin = length((q + (warp - 0.5) * 0.26) * vec2(1.15, 0.92)) - 0.26;
  float isWater = 1.0 - smoothstep(-0.02, 0.025, basin);
  float depthPool = smoothstep(0.02, -0.22, basin);

  // Sculpted chalk-white kaolin terraced clay cliffs with striated erosion gullies
  float strata = ridgedFbm(q * (5.2 + comp * 3.5) + warp * 0.6);
  float terrace = floor(strata * (7.0 + comp * 4.0)) / (7.0 + comp * 4.0);
  float gully = ridgedFbm(vec2(atan(q.y, q.x) * 8.0, length(q) * 14.0));
  vec3 chalkBright = isD > 0.5 ? vec3(0.84, 0.89, 0.95) : vec3(0.97, 0.98, 1.0);
  vec3 chalkShadow = isD > 0.5 ? mix(surfCont, vec3(0.34, 0.42, 0.52), 0.65) : vec3(0.76, 0.82, 0.88);
  vec3 clayCol = mix(chalkShadow, chalkBright, clamp(mix(strata, terrace, 0.45) * 0.85 + 0.22 * gully, 0.0, 1.0));

  // Vivid mineral cyan-sapphire water with caustic ribbons
  vec2 v = voronoi2(q * (6.0 + comp * 3.5) + loopOrbit(0.16, 0.0), uLoop.y * uExtra.w);
  float caust = pow(clamp(1.0 - (v.y - v.x) * 2.4, 0.0, 1.0), 2.8);
  vec3 aquaEdge = vec3(0.24, 0.92, 0.98);
  vec3 deepSapphire = mix(priCol, vec3(0.04, 0.34, 0.78), 0.55);
  vec3 waterCol = mix(aquaEdge, deepSapphire, pow(depthPool, 0.75));
  waterCol += vec3(0.88, 0.99, 1.0) * caust * (0.45 + 0.35 * depth);

  float rimShadow = exp(-abs(basin) * 28.0);
  vec3 col = mix(clayCol, waterCol, isWater);
  col = mix(col, mix(chalkShadow, aquaEdge, 0.5), rimShadow * 0.38);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-lembah-baliem-mist',
      engine: 'archipelago',
      variant: 16,
      label: 'Lembah Baliem Papua',
      subtitle: 'Highland 7-tier rainforest silhouettes, silver river & volumetric mist',
      defaultSeed: 0x15803d,
      defaultPalette: 'pandan',
      defaultComplexity: 0.66,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#A7F3B5', '#15803D', '#071710'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;

  // Equatorial highland dawn sky
  vec3 skyHigh = isD > 0.5 ? mix(surf, priCont, 0.38) : mix(priCont, surf, 0.52);
  vec3 skyMist = isD > 0.5 ? mix(terCol, vec3(0.95, 0.88, 0.72), 0.45) : mix(surf, terCont, 0.42);
  vec3 col = mix(skyMist, skyHigh, smoothstep(-0.22, 0.55, p.y));

  // 7 atmospheric Papuan highland ridges receding into valley mist
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float norm = fi / 6.0;
    float baseY = 0.22 - fi * 0.095;
    float drift = loopSin(1.0, fi * 0.55) * 0.018;
    float ridge = fbm2(vec2(p.x * (2.0 + fi * 0.52 + comp * 1.2) + fi * 3.7 + uSeedB.z, fi * 1.4)) * (0.20 - fi * 0.015);
    float canopy = sin(p.x * (55.0 + fi * 14.0)) * 0.005 * norm;
    float yLine = baseY + ridge + canopy + drift;
    float m = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, p.y - yLine);

    vec3 farJade = isD > 0.5 ? mix(priCont, skyMist, 0.38) : mix(priCont, surf, 0.32);
    vec3 nearJungle = isD > 0.5 ? mix(surf, vec3(0.03, 0.14, 0.08), 0.78) : mix(priCol, vec3(0.05, 0.18, 0.10), 0.62);
    vec3 layerCol = mix(farJade, nearJungle, pow(norm, 1.15));
    col = mix(col, layerCol, m);

    // Drifting humid valley fog ribbon between each mountain tier
    float fogBand = exp(-abs(p.y - (yLine - 0.035)) * (13.0 + depth * 4.0)) * (0.45 + 0.55 * fbm2(vec2(p.x * 4.5 + loopSin(1.0, fi) * 0.3, fi * 2.1)));
    col = mix(col, skyMist, fogBand * (0.55 - norm * 0.28) * depth);
  }

  // Meandering silver Baliem River winding across lower valley floor
  float riverCenter = sin(p.y * 14.0 + uSeedB.z) * (0.16 * smoothstep(-0.08, -0.52, p.y));
  float riverW = 0.014 + smoothstep(-0.14, -0.52, p.y) * 0.065;
  float mRiver = (1.0 - smoothstep(riverW * 0.6, riverW, abs(p.x - riverCenter))) * smoothstep(-0.12, -0.22, p.y);
  col = mix(col, mix(skyMist, vec3(0.95, 0.99, 0.96), 0.55), mRiver * 0.82);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-wakatobi-turing-coral',
      engine: 'archipelago',
      variant: 17,
      label: 'Wakatobi Brain Coral',
      subtitle: 'Live GPU Gray-Scott Turing morphogenesis & bioluminescent Sulawesi reef',
      defaultSeed: 0x0d9488,
      defaultPalette: 'banda',
      defaultComplexity: 0.74,
      defaultRefraction: 0.88,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#2DD4BF', '#F472B6', '#04141A'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 simUv = fract(p * (0.72 + comp * 0.45) + 0.5 + loopOrbit(0.025, uSeedB.z));
  vec3 rd0 = texture(uSimTex, simUv).rgb;
  vec2 e = vec2(0.006, 0.0);
  float gx = texture(uSimTex, fract(simUv + e.xy)).g - texture(uSimTex, fract(simUv - e.xy)).g;
  float gy = texture(uSimTex, fract(simUv + e.yx)).g - texture(uSimTex, fract(simUv - e.yx)).g;

  // 3D subsurface-lit brain coral polyp labyrinth normal
  vec3 nrm = normalize(vec3(-gx * 16.0, -gy * 16.0, 0.82));
  vec3 lDir = normalize(vec3(cos(uGenomeB.x + loopSin(1.0, 0.0) * 0.4), sin(uGenomeB.x), 0.86));
  float ndl = max(dot(nrm, lDir), 0.0);
  float fres = fresnelSchlick(max(nrm.z, 0.0), 0.08);
  float spec = pow(max(dot(reflect(-lDir, nrm), vec3(0.0, 0.0, 1.0)), 0.0), 28.0);

  float coralRidge = smoothstep(0.12, 0.52, rd0.g);
  float polypGroove = smoothstep(0.08, 0.45, rd0.b);

  vec3 deepReef = isD > 0.5 ? mix(surf, vec3(0.02, 0.10, 0.15), 0.72) : mix(surf, priCont, 0.38);
  vec3 coralMagenta = mix(vec3(0.95, 0.34, 0.62), priCol, 0.38);
  vec3 biolumTeal = mix(terCol, vec3(0.16, 0.96, 0.88), 0.58);

  vec3 col = mix(deepReef, coralMagenta * (0.55 + 0.55 * ndl), coralRidge);
  col += biolumTeal * polypGroove * (0.48 + 0.52 * depth);
  col += mix(biolumTeal, vec3(0.95, 1.0, 0.98), 0.55) * (fres * 0.42 + spec * 0.65) * coralRidge;

  // Subtle floating marine snow / underwater caustic sheen
  float caust = pow(0.5 + 0.5 * sin(p.x * 16.0 + p.y * 12.0 + rd0.r * 5.0 + uLoop.y * uExtra.w), 4.0);
  col += biolumTeal * caust * 0.18 * depth;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-rinjani-segara-anak',
      engine: 'archipelago',
      variant: 18,
      label: 'Rinjani Segara Anak',
      subtitle: 'Lombok crescent caldera lake, smoking Barujari cone & starry alpine sky',
      defaultSeed: 0x1e3a8a,
      defaultPalette: 'indigo',
      defaultComplexity: 0.68,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.15,
      swatches: ['#93C5FD', '#1E40AF', '#060D1E'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;

  // Top-down / oblique dramatic aerial caldera relief of Mount Rinjani & Segara Anak
  vec2 q = p + vec2(0.0, -0.02);
  vec2 w = vec2(fbm2(q * 3.0 + uSeedB.xy), fbm2(q * 3.0 + vec2(5.2, 2.3))) - 0.5;
  vec2 qw = q + w * 0.12;

  float outerCaldera = length(qw * vec2(1.05, 0.94)) - 0.34;
  float barujariCone = length(qw - vec2(0.09, -0.04)) - 0.125;
  float lakeMask = (1.0 - smoothstep(-0.015, 0.02, outerCaldera)) * smoothstep(-0.015, 0.02, barujariCone);

  // 3D-shaded caldera crater walls + concentric volcanic slope contours
  float slopeRelief = ridgedFbm(q * (5.5 + comp * 3.5) + uSeedB.xy);
  float contour = 1.0 - smoothstep(0.0, 0.06, abs(fract((outerCaldera * 6.0 + slopeRelief * 1.6)) - 0.5));
  vec3 volcanicSlate = isD > 0.5 ? mix(surf, surfCont, 0.55) : mix(surfCont, priCont, 0.38);
  vec3 alpineMoss = mix(priCont, vec3(0.14, 0.38, 0.24), 0.45);
  vec3 col = mix(volcanicSlate, alpineMoss, smoothstep(0.04, 0.28, outerCaldera)) * (0.72 + 0.42 * slopeRelief);
  col = mix(col, mix(terCol, vec3(0.95, 0.92, 0.82), 0.35), contour * 0.22 * depth);

  // Deep sapphire Segara Anak crescent crater lake
  float lakeDepth = clamp(-outerCaldera * 3.2, 0.0, 1.0);
  float ripple = 0.72 + 0.28 * sin(length(qw) * 48.0 - uLoop.y * uExtra.w + w.x * 5.0);
  vec3 lakeCol = mix(mix(priCol, vec3(0.14, 0.72, 0.92), 0.52), mix(surfLow, priCol, 0.45), lakeDepth);
  col = mix(col, lakeCol * ripple, lakeMask * 0.94);

  // Smoking Gunung Barujari mini-cone with warm magma vent glow & drifting sulfur plume
  float coneMask = 1.0 - smoothstep(-0.015, 0.015, barujariCone);
  float vent = exp(-length(qw - vec2(0.09, -0.04)) * 34.0);
  col = mix(col, volcanicSlate * (0.65 + 0.45 * ridgedFbm(q * 14.0)), coneMask);
  col += mix(terCol, vec3(1.0, 0.55, 0.22), 0.65) * vent * (0.95 + 0.35 * loopSin(1.0, 0.0)) * depth;

  vec2 plumeP = q - vec2(0.09, -0.04);
  float plume = exp(-abs(plumeP.x - plumeP.y * 0.55) * 14.0) * smoothstep(-0.02, 0.06, plumeP.y) * smoothstep(0.38, 0.02, plumeP.y);
  float smoke = plume * fbm2(plumeP * 9.0 - vec2(loopSin(1.0, 0.0) * 0.2, loopCos(1.0, 0.0) * 0.3));
  col = mix(col, mix(vec3(0.92, 0.95, 1.0), terCol, 0.25), smoke * 0.65 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-banda-neira-spice',
      engine: 'archipelago',
      variant: 19,
      label: 'Banda Neira Volcano',
      subtitle: 'Maluku twin-cone spice island reflected in glassy twilight Banda Sea',
      defaultSeed: 0x6d28d9,
      defaultPalette: 'plum',
      defaultComplexity: 0.64,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#FDBA74', '#7C3AED', '#120821'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  float horizon = -0.04 + uSeedB.y * 0.08;
  bool isSea = p.y < horizon;

  vec2 sp = p;
  if (isSea) {
    float dist = horizon - p.y;
    float wave = sin(dist * 92.0 - uLoop.y * 2.0 * uExtra.w + vnoise(p * 14.0) * 3.5) * (0.008 + 0.012 * depth);
    sp.y = horizon + dist * 0.95;
    sp.x += wave;
  }

  // Maluku spice-sea twilight gradient (plum indigo to nutmeg amber)
  vec3 zenith = isD > 0.5 ? mix(surf, vec3(0.06, 0.04, 0.16), 0.72) : mix(priCont, surf, 0.45);
  vec3 twilight = isD > 0.5 ? mix(priCol, terCol, 0.52) : mix(terCont, priCont, 0.45);
  vec3 col = mix(twilight, zenith, smoothstep(horizon, 0.52, sp.y));

  // Glowing sunset clouds + equatorial twilight stars
  float cloud = fbm2(vec2(sp.x * 3.2 + loopSin(1.0, 0.0) * 0.15, sp.y * 6.5) + uSeedB.xy);
  col = mix(col, mix(terCol, vec3(1.0, 0.82, 0.62), 0.55), smoothstep(0.48, 0.78, cloud) * smoothstep(horizon, 0.34, sp.y) * 0.48);

  if (!isSea) {
    vec2 sg = fract(p * 18.0) - 0.5;
    float st = starSpike(sg, 0.032) * step(0.86, hash21(floor(p * 18.0))) * smoothstep(0.12, 0.46, p.y);
    col += vec3(1.0, 0.96, 0.90) * st * 0.72;
  }

  // Iconic symmetrical Gunung Api Banda Neira volcano cone
  float coneH = 0.36 * exp(-pow((sp.x - 0.02) * 3.4, 2.0)) + 0.11 * exp(-pow((sp.x + 0.28) * 4.5, 2.0));
  float ridgeDetail = ridgedFbm(vec2(sp.x * (7.0 + comp * 4.0) + uSeedB.z, 1.5)) * 0.032;
  float mVolcano = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, sp.y - (horizon + coneH + ridgeDetail));
  vec3 coneCol = isD > 0.5 ? mix(surfLow, vec3(0.04, 0.03, 0.08), 0.78) : mix(priCol, vec3(0.10, 0.07, 0.18), 0.72);
  float rimGlow = exp(-abs(sp.y - (horizon + coneH + ridgeDetail)) * 28.0) * 0.45 * depth;
  col += mix(terCol, vec3(1.0, 0.84, 0.60), 0.5) * rimGlow;
  col = mix(col, coneCol, mVolcano);

  // Warm coastal harbor lantern dots along Banda Neira shore
  float shoreLine = exp(-abs(sp.y - (horizon + 0.012)) * 90.0);
  float lanterns = smoothstep(0.74, 0.96, sin(sp.x * 68.0 + uSeedB.z)) * shoreLine * smoothstep(0.32, 0.05, abs(sp.x));
  col += vec3(1.0, 0.88, 0.55) * lanterns * 1.25;

  if (isSea) {
    float dSea = clamp((horizon - p.y) * 2.2, 0.0, 1.0);
    vec3 seaTint = isD > 0.5 ? mix(surf, priCont, 0.45) : mix(priCol, priCont, 0.48);
    col = mix(col * 0.86, seaTint, 0.22 + dSea * 0.42);
    float glint = pow(0.5 + 0.5 * sin(p.x * 34.0 + vnoise(p * 18.0) * 4.0 + uLoop.y * uExtra.w), 4.0);
    col += mix(terCol, vec3(1.0, 0.90, 0.72), 0.5) * glint * 0.22 * depth * (1.0 - dSea * 0.5);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-nusa-penida-kelingking',
      engine: 'archipelago',
      variant: 20,
      label: 'Kelingking Cliff',
      subtitle: 'Nusa Penida soaring limestone headland & swirling Indian Ocean surf',
      defaultSeed: 0x0e7490,
      defaultPalette: 'banda',
      defaultComplexity: 0.70,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#67E8F9', '#0E7490', '#051A22'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p;

  // Deep Indian Ocean swells with swirling turquoise coastal shelf
  vec2 swirl = vec2(fbm2(q * 3.0 + loopOrbit(0.08, 0.0)), fbm2(q * 3.0 + vec2(4.1, 2.7) - loopOrbit(0.08, 1.0)));
  vec3 deepInd = isD > 0.5 ? mix(surf, vec3(0.02, 0.14, 0.26), 0.68) : mix(priCol, surfLow, 0.35);
  vec3 shallowCyan = mix(priCol, vec3(0.12, 0.88, 0.90), 0.62);

  // Iconic Kelingking curved limestone headland spine (aerial dramatic angle)
  float spine = -0.10 + sin(q.y * 3.4 + 0.8) * 0.18 + smoothstep(-0.35, 0.45, q.y) * 0.14;
  float widthProfile = 0.075 + 0.12 * smoothstep(-0.32, 0.12, q.y) * smoothstep(0.48, 0.05, q.y) + 0.06 * exp(-pow((q.y + 0.28) * 7.5, 2.0));
  float rockNoise = (ridgedFbm(q * (6.0 + comp * 3.0) + uSeedB.xy) - 0.5) * 0.065;
  float dCliff = (q.x - spine) - widthProfile - rockNoise;
  // Cut off far tip cleanly to form the famous sea headland
  dCliff = max(dCliff, -(q.y + 0.36) - rockNoise * 0.5);

  float mCliff = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dCliff);
  float reefZone = exp(-max(dCliff, 0.0) * 4.5);

  // Dramatic crashing white Indian Ocean surf arcs hugging the limestone cliffs
  float swellWave = sin(dCliff * 38.0 - uLoop.y * 2.0 * uExtra.w + swirl.x * 3.8);
  float surfLine = exp(-max(dCliff, 0.0) * 18.0) * (0.45 + 0.55 * smoothstep(-0.2, 0.8, swellWave));
  float outerSwell = smoothstep(0.75, 0.98, sin(q.x * 16.0 - q.y * 8.0 + swirl.y * 3.0 + uLoop.y * uExtra.w)) * (1.0 - mCliff) * 0.22;

  vec3 seaCol = mix(deepInd, shallowCyan, clamp(reefZone * 0.9 + swirl.x * 0.25, 0.0, 1.0));
  seaCol = mix(seaCol, vec3(0.95, 0.99, 1.0), clamp(surfLine * (0.85 + 0.25 * depth) + outerSwell, 0.0, 1.0));

  // White limestone cliff face + lush emerald green ridge crown
  float crown = smoothstep(0.0, -0.09, dCliff);
  float strata = ridgedFbm(q * 11.0 + uSeedB.xy);
  vec3 limestone = mix(vec3(0.68, 0.66, 0.60), vec3(0.92, 0.90, 0.84), strata);
  vec3 emeraldCrown = isD > 0.5 ? mix(vec3(0.06, 0.32, 0.18), terCol, 0.25) : vec3(0.10, 0.48, 0.24);
  vec3 cliffCol = mix(limestone, emeraldCrown * (0.72 + 0.38 * strata), crown);

  vec3 col = mix(seaCol, cliffCol, mCliff);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-hutan-kalimantan-canopy',
      engine: 'archipelago',
      variant: 21,
      label: 'Rimba Kalimantan',
      subtitle: 'Ancient Bornean rainforest canopy, golden volumetric sunbeams & fireflies',
      defaultSeed: 0x166534,
      defaultPalette: 'pandan',
      defaultComplexity: 0.72,
      defaultRefraction: 0.82,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#86EFAC', '#166534', '#04120B'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;

  // Humid emerald jungle atmosphere illuminated from sunlit upper canopy gap
  vec3 canopyVoid = isD > 0.5 ? mix(surf, vec3(0.02, 0.09, 0.05), 0.78) : mix(priCol, surfLow, 0.35);
  vec3 sunGap = mix(terCol, vec3(0.96, 0.99, 0.80), 0.58);
  float gapD = length(p - vec2(0.06, 0.34));
  vec3 col = mix(canopyVoid, sunGap, exp(-gapD * 2.4) * (isD > 0.5 ? 0.88 : 0.68));

  // Dramatic diagonal volumetric god-rays piercing rainforest mist
  float angRay = atan(p.y - 0.42, p.x - 0.06);
  float rayPattern = pow(0.5 + 0.5 * sin(angRay * (16.0 + comp * 10.0) + fbm2(vec2(angRay * 3.0, 1.4)) * 2.2 + loopSin(1.0, 0.0) * 0.25), 3.0);
  float mistFade = smoothstep(-0.48, 0.38, p.y) * exp(-gapD * 1.15);
  col += sunGap * rayPattern * mistFade * (0.42 + 0.34 * depth);

  // 4 depth planes of fractal tropical dipterocarp & fern foliage silhouettes
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float norm = fi / 3.0;
    float sway = loopSin(1.0, fi * 1.1) * (0.012 + norm * 0.015);
    vec2 lp = vec2(p.x + sway, p.y) * (3.2 + fi * 1.4 + comp * 1.8) + vec2(fi * 3.7, fi * 2.1) + uSeedB.xy;
    float leafField = fbm2(lp) * 0.65 + ridgedFbm(lp * 1.8) * 0.35;
    // Frame around the sunlit canopy oculus
    float borderBias = smoothstep(0.18 + (1.0 - norm) * 0.14, 0.54, length(p - vec2(0.04, 0.18)));
    float mLeaf = smoothstep(0.46, 0.54, leafField * (0.55 + 0.85 * borderBias));

    vec3 leafCol = isD > 0.5
      ? mix(mix(priCol, vec3(0.06, 0.26, 0.14), 0.55), vec3(0.015, 0.06, 0.035), norm * 0.82)
      : mix(priCol, vec3(0.04, 0.16, 0.09), norm * 0.65);
    float subSurf = pow(clamp(1.0 - borderBias, 0.0, 1.0), 2.0) * (1.0 - norm * 0.5);
    col = mix(col, leafCol + sunGap * subSurf * 0.28, mLeaf * (0.72 + 0.26 * norm));
  }

  // Bioluminescent forest firefly motes drifting in humid air
  vec2 fg = fract(p * 8.5 + loopOrbit(0.08, 0.4)) - 0.5;
  vec2 fid = floor(p * 8.5 + loopOrbit(0.08, 0.4));
  float twinkle = 0.5 + 0.5 * loopSin(2.0, hash21(fid) * TAU);
  float firefly = exp(-length(fg) * 24.0) * step(0.76, hash21(fid + 7.3)) * twinkle;
  col += vec3(0.95, 1.0, 0.62) * firefly * (0.85 + 0.45 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
];
