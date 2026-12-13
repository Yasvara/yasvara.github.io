import { WallpaperStyleModule } from '../../types';

/**
 * Surreal & Organic Pack B (variants 5..9):
 * Banda Abyssal, Subak Emerald, Solar Sail, Porcelain Kintsugi, Obsidian Magma.
 */
export const SURREAL_ORGANIC_CRAFT: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'sur-biolum-jelly',
      engine: 'surreal',
      variant: 5,
      label: 'Banda Abyssal',
      subtitle: 'Bioluminescent deep-sea jellyfish bell & glowing filament trails',
      defaultSeed: 0x3b82f6,
      defaultPalette: 'indigo',
      defaultComplexity: 0.68,
      defaultRefraction: 0.90,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#60A5FA', '#E879F9', '#050816'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 center = vec2(uSeedB.x * 0.14, 0.08 + uSeedB.y * 0.10 + loopSin(1.0, 0.0) * 0.035);
  vec2 q = rot2((uSeedA.x - 0.5) * 0.4) * (p - center);

  // Abyssal deep trench water
  vec3 col = isD > 0.5
    ? mix(surfLow * 0.25, priCont * 0.35, exp(-length(q) * 2.2))
    : mix(surf, priCont * 0.55, exp(-length(q) * 1.8));

  // Translucent scalloped jellyfish dome bell
  float pulse = 1.0 + 0.06 * loopCos(1.0, 0.0);
  vec2 bq = vec2(q.x / pulse, (q.y - 0.02) * 1.15);
  float rBell = length(bq);
  float ang = atan(bq.y, bq.x);
  float scallop = 0.015 * cos(q.x * (28.0 + comp * 14.0));
  float domeMask = (1.0 - smoothstep(0.21, 0.23, rBell)) * smoothstep(-0.04 + scallop, 0.02 + scallop, bq.y);
  float bellRim = exp(-abs(rBell - 0.215) * 32.0) * smoothstep(-0.04, 0.04, bq.y);
  float rib = pow(0.5 + 0.5 * cos(q.x * 38.0), 4.0) * domeMask;

  vec3 bellGlow = mix(priCol, terCol, smoothstep(-0.05, 0.22, bq.y));
  col += bellGlow * (domeMask * 0.38 + bellRim * (0.95 + 0.45 * depth) + rib * 0.35);
  col += mix(vec3(1.0), spectralTint(rBell * 2.2 + 0.2), 0.45) * exp(-length(bq - vec2(0.0, 0.08)) * 9.0) * 0.52;

  // Flowing luminous trailing tentacles below the bell
  if (q.y < 0.04) {
    float drop = max(0.04 - q.y, 0.0);
    for (int i = 0; i < 7; i++) {
      float fi = float(i) - 3.0;
      float sway = sin(drop * (7.5 + abs(fi) * 1.1) + fi * 1.4 - uLoop.y * uExtra.w) * (0.04 + drop * 0.14);
      float tx = fi * 0.042 + sway;
      float tGlow = exp(-abs(q.x - tx) * (58.0 + abs(fi) * 10.0)) * exp(-drop * 2.1) * smoothstep(0.0, 0.08, drop);
      vec3 tCol = mod(float(i), 2.0) < 0.5 ? priCol : terCol;
      col += mix(tCol, vec3(1.0, 0.95, 1.0), 0.35) * tGlow * (0.65 + 0.35 * depth);
    }
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'sur-jade-terrace',
      engine: 'surreal',
      variant: 6,
      label: 'Subak Emerald',
      subtitle: 'Aerial Bali terraced rice-field curves with sunlit water reflections',
      defaultSeed: 0x059669,
      defaultPalette: 'pandan',
      defaultComplexity: 0.68,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.06,
      defaultGrain: 0.13,
      swatches: ['#34D399', '#059669', '#051E16'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 tp = p * (1.8 + comp * 0.8) + vec2(uSeedB.x, uSeedB.y) * 1.4;
  float hill = fbm2(tp + loopOrbit(0.06, uSeedB.z)) * 1.15 + length(p - vec2(0.18, -0.22)) * 0.55;

  // Quantized terraced Subak water basins with crisp grassy bund embankments
  float steps = 9.0 + comp * 8.0;
  float hScaled = hill * steps;
  float idx = floor(hScaled);
  float frac = fract(hScaled);

  float bund = smoothstep(0.14, 0.02, frac) + smoothstep(0.92, 1.0, frac);
  float waterShimmer = 0.5 + 0.5 * sin(p.x * 42.0 + p.y * 18.0 + idx * 3.1 + loopCos(1.0, 0.0) * 1.5);
  float sunMirror = smoothstep(0.25, 0.88, frac) * (0.45 + 0.55 * waterShimmer);

  vec3 emerald = mix(isD > 0.5 ? surfLow * 0.5 : priCont, priCol, 0.45 + 0.45 * fract(idx * 0.37));
  vec3 waterTint = mix(emerald, mix(terCol, vec3(0.95, 0.99, 0.92), 0.55), sunMirror * (0.38 + 0.35 * depth));
  vec3 grassRim = isD > 0.5 ? surfLow * 0.25 : mix(surfLow * 0.55, priCont * 0.7, 0.5);

  vec3 col = mix(waterTint, grassRim, clamp(bund * 0.85, 0.0, 1.0));
  // Diagonal tropical morning sunbeam sweeping across the terraces
  float sunbeam = exp(-pow(p.x * 1.4 - p.y * 0.85 + 0.12, 2.0) * 4.5);
  col += mix(terCol, vec3(1.0, 0.97, 0.86), 0.62) * sunbeam * (0.28 + 0.22 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'sur-solar-sail',
      engine: 'surreal',
      variant: 7,
      label: 'Solar Sail',
      subtitle: 'Gossamer geometric gold-foil orbital sail catching grazing starlight',
      defaultSeed: 0xf59e0b,
      defaultPalette: 'songket',
      defaultComplexity: 0.62,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#FCD34D', '#F59E0B', '#0B0B10'],
    },
    chunks: ['sdf2d', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2((uSeedA.x - 0.5) * 0.7 + loopSin(1.0, 0.0) * 0.05) * p;

  // Deep orbital void + delicate star points
  vec3 col = isD > 0.5 ? surfLow * 0.32 : surf * 0.92;
  vec2 sg = floor(p * 32.0);
  if (hash21(sg + floor(uSeedB.z * 7.0)) > 0.955) {
    col += vec3(0.95, 0.97, 1.0) * exp(-length(fract(p * 32.0) - 0.5) * 18.0) * (isD > 0.5 ? 0.65 : 0.2);
  }

  // Sweeping origami gold-foil solar sail panels radiating from central mast
  float dTri1 = sdEquilateralTri(rot2(0.25) * (q - vec2(-0.08, 0.06)), 0.34);
  float dTri2 = sdEquilateralTri(rot2(-1.85) * (q - vec2(0.10, -0.05)), 0.32);
  float sail1 = 1.0 - smoothstep(-0.004, 0.004, dTri1);
  float sail2 = 1.0 - smoothstep(-0.004, 0.004, dTri2);

  // Micro-creased metallic Kapton foil grid lines & grazing solar glare
  float foilGrid1 = 0.5 + 0.5 * sin(q.x * (45.0 + comp * 30.0) + q.y * 22.0);
  float foilGrid2 = 0.5 + 0.5 * sin(q.y * (42.0 + comp * 28.0) - q.x * 18.0);
  float glare1 = exp(-pow(q.x * 2.2 - q.y * 1.4 - 0.1, 2.0) * 3.5);
  float glare2 = exp(-pow(q.x * 1.6 + q.y * 2.4 + 0.12, 2.0) * 4.0);

  vec3 gold1 = mix(priCont, mix(terCol, vec3(1.0, 0.93, 0.72), 0.58), 0.35 + 0.65 * glare1) * (0.84 + 0.16 * foilGrid1);
  vec3 gold2 = mix(priCol, mix(terCol, vec3(1.0, 0.96, 0.84), 0.62), 0.35 + 0.65 * glare2) * (0.84 + 0.16 * foilGrid2);

  col = mix(col, gold2, sail2 * 0.92);
  col = mix(col, gold1, sail1 * 0.96);

  // Crisp glowing titanium tension spars & central solar flare
  float edge1 = smoothstep(0.012, 0.002, abs(dTri1));
  float edge2 = smoothstep(0.012, 0.002, abs(dTri2));
  col += mix(terCol, vec3(1.0, 0.98, 0.92), 0.72) * max(edge1, edge2) * (0.75 + 0.25 * depth);
  col += vec3(1.0, 0.95, 0.82) * starSpike(q - vec2(-0.02, 0.02), 0.022) * (0.65 + 0.35 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'sur-porcelain-kintsugi',
      engine: 'surreal',
      variant: 8,
      label: 'Porcelain Kintsugi',
      subtitle: 'Crackled celadon ceramic glaze mended with glowing molten-gold veins',
      defaultSeed: 0x10b981,
      defaultPalette: 'mint',
      defaultComplexity: 0.66,
      defaultRefraction: 0.82,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.14,
      swatches: ['#A7F3D0', '#F59E0B', '#0C1A16'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 kp = p * (2.6 + comp * 2.2) + vec2(uSeedB.x, uSeedB.y) * 2.2;
  vec2 warp = vec2(fbm2(kp * 1.4), fbm2(kp * 1.4 + vec2(4.2, 1.9))) * 0.42;

  // Voronoi porcelain fracture network with organic hand-broken jitter
  vec2 v = voronoi2(kp + warp, uSeedB.z * TAU + uLoop.y * 0.25 * uExtra.w);
  float crackDist = v.y - v.x;
  float goldSeam = smoothstep(0.075, 0.012, crackDist);
  float fineCrazing = smoothstep(0.04, 0.006, voronoi2((kp + warp) * 2.3, uSeedB.w * TAU).y - voronoi2((kp + warp) * 2.3, uSeedB.w * TAU).x);

  // Smooth glazed porcelain ceramic shading with soft studio specular sheen
  float glazeNoise = fbm2(kp * 2.8);
  vec3 ceramic = mix(
    isD > 0.5 ? mix(surfLow * 0.65, priCont * 0.85, 0.6) : mix(surf, priCont * 0.65, 0.45),
    mix(priCol, vec3(0.95, 0.99, 0.97), isD > 0.5 ? 0.15 : 0.45),
    0.35 + 0.45 * glazeNoise
  );
  // Subtle ceramic shard depth tilt
  ceramic *= 0.82 + 0.26 * smoothstep(0.05, 0.75, v.x);
  // Soft porcelain glaze highlight
  float glazeSheen = exp(-pow(p.x * 1.5 - p.y * 1.1 + 0.2, 2.0) * 3.8);
  ceramic += vec3(1.0) * glazeSheen * (isD > 0.5 ? 0.18 : 0.24);

  // Subtle dark crazing hairline cracks under glaze
  vec3 col = mix(ceramic, ceramic * 0.72, fineCrazing * 0.35);

  // Molten kintsugi gold lacquer seam with metallic sparkle
  float goldShimmer = 0.68 + 0.32 * sin(p.x * 18.0 + p.y * 14.0 + glazeNoise * 6.0 + loopCos(1.0, 0.0) * 1.5);
  vec3 goldCol = mix(vec3(0.88, 0.64, 0.22), vec3(1.0, 0.93, 0.68), goldShimmer * (0.65 + 0.35 * depth));
  // Subtle warm recessed shadow right beside the gold seam
  float bevelShadow = smoothstep(0.11, 0.04, crackDist) * (1.0 - goldSeam);
  col *= 1.0 - bevelShadow * 0.32;
  col = mix(col, goldCol, goldSeam);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'sur-volcanic-obsidian',
      engine: 'surreal',
      variant: 9,
      label: 'Obsidian Magma',
      subtitle: 'Fractured volcanic basalt glass plates over incandescent caldera veins',
      defaultSeed: 0xef4444,
      defaultPalette: 'merapi',
      defaultComplexity: 0.70,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#F97316', '#EF4444', '#140908'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 mp = p * (3.0 + comp * 2.6) + vec2(uSeedB.x, uSeedB.y) * 2.5;
  vec2 flow = vec2(fbm2(mp * 0.9 + loopOrbit(0.08, 0.0)), fbm2(mp * 0.9 + vec2(3.7, -2.8))) * 0.55;

  // Voronoi obsidian basalt crust plates separating over glowing magma rivers
  vec2 v = voronoi2(mp + flow, uSeedB.z * TAU + uLoop.y * 0.3 * uExtra.w);
  float fissure = v.y - v.x;
  float pulse = 0.85 + 0.15 * loopSin(1.0, v.x * 6.0);

  // Dark specular volcanic glass plate surface
  float basaltTex = ridgedFbm((mp + flow) * 2.2);
  vec3 obsidian = isD > 0.5
    ? mix(surfLow * 0.26, surfCont * 0.52, basaltTex * 0.55)
    : mix(surfCont * 0.65, surf * 0.9, basaltTex * 0.55);
  // Grazing obsidian glass rim light from molten cracks
  float rimBounce = exp(-fissure * 8.5) * (0.45 + 0.55 * depth);

  // Incandescent multi-temperature caldera glow (white-gold core -> fiery orange -> crimson)
  float coreHeat = smoothstep(0.075, 0.005, fissure);
  float midHeat  = smoothstep(0.18, 0.02, fissure);
  vec3 magma = mix(priCol, terCol, midHeat);
  magma = mix(magma, vec3(1.0, 0.95, 0.78), coreHeat * pulse);

  vec3 col = obsidian + priCol * rimBounce * 0.42;
  col = mix(col, magma * (1.05 + 0.25 * depth), smoothstep(0.16, 0.025, fissure));
  return clamp(col, 0.0, 1.0);
`,
  },
];
