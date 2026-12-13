import { WallpaperStyleModule } from '../../types';

export const ARCHIPELAGO_TEMPLES_SEA_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'arc-borobudur-stupa',
      engine: 'archipelago',
      variant: 5,
      label: 'Borobudur Stupa',
      subtitle: 'Sacred concentric mandala terraces & perforated bells',
      defaultSeed: 0x7c5329,
      defaultPalette: 'sogan',
      defaultComplexity: 0.62,
      defaultRefraction: 0.68,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.20,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(uLoop.y * 0.08 * uExtra.w) * p;
  float r = length(q);
  float a = atan(q.y, q.x);

  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.55) : mix(surf, priCont, 0.25);

  // Outer square Kamadhatu/Rupadhatu terraces
  for (int i = 3; i >= 0; i--) {
    float fi = float(i);
    float s = 0.24 + fi * 0.115;
    float dBox = sdRoundBox(rot2(fi * 0.06) * q, vec2(s), 0.015);
    float mBox = 1.0 - smoothstep(-aa, aa, dBox);
    float rim = 1.0 - smoothstep(0.0, aa * 2.5, abs(dBox));
    vec3 stone = isD > 0.5
      ? mix(surfLow, priCont, 0.28 + (3.0 - fi) * 0.16)
      : mix(priCont, surf, 0.25 + fi * 0.15);
    col = mix(col, stone, mBox);
    col = mix(col, isD > 0.5 ? terCol : priCol, rim * 0.55);
  }

  // Three circular Arupadhatu stupa rings
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float ringR = 0.12 + fk * 0.095;
    float count = 8.0 + fk * 6.0 + floor(comp * 4.0) * 2.0;
    float seg = TAU / count;
    float localA = mod(a + seg * 0.5, seg) - seg * 0.5;
    vec2 sp = vec2(cos(localA), sin(localA)) * r - vec2(ringR, 0.0);
    float dStupa = sdCircle(sp, 0.026 - fk * 0.003);
    float mStupa = 1.0 - smoothstep(-aa, aa, dStupa);
    float ringLine = 1.0 - smoothstep(0.0, aa * 2.0, abs(r - ringR));
    col = mix(col, mix(terCol, priCol, 0.35), ringLine * 0.45);
    col = mix(col, isD > 0.5 ? mix(terCol, vec3(0.98, 0.92, 0.8), 0.35) : priCol, mStupa * 0.92);
  }

  // Central Great Stupa spire + warm dawn halo
  float dMain = sdCircle(q, 0.068);
  float mMain = 1.0 - smoothstep(-aa, aa, dMain);
  col += mix(terCol, vec3(1.0, 0.92, 0.72), 0.45) * exp(-r * 5.2) * (0.45 + 0.12 * loopSin(1.0, 0.0)) * depth;
  col = mix(col, isD > 0.5 ? terCol : mix(priCol, terCol, 0.4), mMain);
  col *= 0.94 + 0.10 * vnoise(p * 42.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-kelimutu-lakes',
      engine: 'archipelago',
      variant: 6,
      label: 'Kelimutu Lakes',
      subtitle: 'Flores tri-colored volcanic mineral craters',
      defaultSeed: 0x0d9488,
      defaultPalette: 'banda',
      defaultComplexity: 0.60,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.16,
      swatches: ['#7CE8E2', '#2DD4BF', '#06191F'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + vec2(uSeedB.x * 0.12, uSeedB.y * 0.12);
  vec2 w = vec2(fbm2(q * 3.0 + loopOrbit(0.08, 0.0)), fbm2(q * 3.0 + vec2(3.1, 6.2) - loopOrbit(0.08, 1.0))) - 0.5;
  vec2 pw = q + w * (0.16 + comp * 0.10);

  float d1 = length(pw - vec2(-0.22, 0.16)) - 0.24;
  float d2 = length(pw - vec2(0.24, 0.10)) - 0.21;
  float d3 = length(pw - vec2(0.02, -0.26)) - 0.23;

  vec3 rock = isD > 0.5 ? mix(surf, surfLow, 0.55) : mix(surfCont, surfLow, 0.5);
  float rockRelief = ridgedFbm(q * (4.5 + comp * 3.0) + uSeedB.xy);
  vec3 col = rock * (0.78 + 0.34 * rockRelief);

  vec3 lake1 = isD > 0.5 ? mix(priCol, vec3(0.2, 0.92, 0.86), 0.45) : mix(priCol, vec3(0.12, 0.78, 0.76), 0.45);
  vec3 lake2 = isD > 0.5 ? mix(terCol, vec3(0.22, 0.78, 0.42), 0.42) : mix(terCol, vec3(0.18, 0.66, 0.38), 0.45);
  vec3 lake3 = isD > 0.5 ? mix(priCont, vec3(0.55, 0.22, 0.28), 0.55) : mix(secCont, vec3(0.45, 0.24, 0.32), 0.45);

  float m1 = 1.0 - smoothstep(-0.02, 0.03, d1);
  float m2 = 1.0 - smoothstep(-0.02, 0.03, d2);
  float m3 = 1.0 - smoothstep(-0.02, 0.03, d3);

  float swirl = 0.75 + 0.25 * fbm2(pw * 7.0 + loopOrbit(0.2, 0.0));
  col = mix(col, lake1 * swirl, m1 * 0.94);
  col = mix(col, lake2 * swirl, m2 * 0.94);
  col = mix(col, lake3 * swirl, m3 * 0.92);

  float rimGlow = exp(-abs(d1) * 18.0) + exp(-abs(d2) * 18.0) + exp(-abs(d3) * 18.0);
  col = mix(col, isD > 0.5 ? surf * 0.6 : priCol * 0.45, clamp(rimGlow, 0.0, 1.0) * 0.35 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-bunaken-reef',
      engine: 'archipelago',
      variant: 7,
      label: 'Bunaken Reef',
      subtitle: 'Sulawesi coral wall, sunbeams & ocean caustics',
      defaultSeed: 0x0284c7,
      defaultPalette: 'banda',
      defaultComplexity: 0.64,
      defaultRefraction: 0.80,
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
  float grad = smoothstep(-0.55, 0.55, p.y);
  vec3 deep = isD > 0.5 ? surf : mix(priCol, surfLow, 0.35);
  vec3 shallow = isD > 0.5 ? mix(priCol, terCol, 0.52) : mix(priCont, terCol, 0.45);
  vec3 col = mix(deep, shallow, grad);

  // Diagonal volumetric underwater sunbeams
  float beamCoord = (p.x - p.y * 0.45) * (5.5 + comp * 3.0) + loopSin(1.0, 0.0) * 0.35;
  float rays = pow(0.5 + 0.5 * sin(beamCoord + fbm2(vec2(beamCoord, 1.3)) * 1.4), 3.0) * smoothstep(-0.35, 0.5, p.y);
  col += mix(terCol, vec3(0.88, 0.99, 1.0), 0.55) * rays * (0.28 + 0.22 * depth);

  // Luminous Voronoi caustic web
  vec2 v = voronoi2(p * (4.5 + comp * 3.0) + loopOrbit(0.15, 0.0), uLoop.y * uExtra.w);
  float caust = pow(clamp(1.0 - (v.y - v.x) * 2.2, 0.0, 1.0), 3.0);
  col += mix(priCol, vec3(0.92, 1.0, 0.98), 0.5) * caust * (0.35 + 0.25 * depth);

  // Coral shelf silhouette at bottom
  float coral = -0.34 + fbm2(vec2(p.x * 6.0 + uSeedB.z, 2.1)) * 0.22 + abs(sin(p.x * 18.0)) * 0.04;
  float mCoral = 1.0 - smoothstep(-0.015, 0.015, p.y - coral);
  col = mix(col, isD > 0.5 ? mix(surf, priCont, 0.3) : mix(priCol, vec3(0.05, 0.14, 0.2), 0.48), mCoral * 0.92);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-wayang-shadow',
      engine: 'archipelago',
      variant: 8,
      label: 'Wayang Gunungan',
      subtitle: 'Kayon cosmic tree shadowplay & blencong oil-lamp glow',
      defaultSeed: 0x92400e,
      defaultPalette: 'sogan',
      defaultComplexity: 0.62,
      defaultRefraction: 0.72,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.22,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p;
  float flicker = 0.92 + 0.08 * loopSin(2.0, 0.4) + 0.05 * loopCos(1.0, 0.0);

  // Warm backlit kelir cotton screen
  float lampD = length(q - vec2(0.0, 0.04));
  vec3 screenCenter = isD > 0.5 ? mix(terCol, vec3(1.0, 0.88, 0.62), 0.52) : mix(surf, terCont, 0.45);
  vec3 screenEdge = isD > 0.5 ? mix(surf, priCont, 0.38) : mix(priCont, terCol, 0.28);
  vec3 col = mix(screenEdge, screenCenter * flicker, exp(-lampD * 1.9));

  // Gunungan / Kayon leaf-mountain silhouette
  vec2 gq = vec2(abs(q.x), q.y + 0.02);
  float profile = 0.28 * pow(clamp(1.0 - (gq.y + 0.34) / 0.74, 0.0, 1.0), 0.72) * (1.0 + 0.14 * sin(gq.y * 18.0));
  float inY = step(-0.34, gq.y) * step(gq.y, 0.40);
  float dKayon = max(gq.x - profile, max(-0.34 - gq.y, gq.y - 0.40));
  float mKayon = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dKayon);

  // Intricate filigree perforations inside the Gunungan
  float branches = abs(sin(gq.x * (24.0 + comp * 14.0) - gq.y * 14.0)) * abs(sin(gq.y * 22.0 + gq.x * 10.0));
  float lace = smoothstep(0.52, 0.72, branches) * smoothstep(0.02, 0.06, -dKayon);
  float trunk = 1.0 - smoothstep(0.012, 0.018, gq.x) * step(-0.34, gq.y) * step(gq.y, 0.26);

  vec3 puppetShadow = isD > 0.5 ? mix(surf, vec3(0.04, 0.025, 0.015), 0.82) : mix(priCol, vec3(0.12, 0.07, 0.03), 0.72);
  float shadowBlur = 1.0 - smoothstep(-0.01, 0.09, dKayon);
  col = mix(col, puppetShadow, shadowBlur * 0.28 * depth);
  col = mix(col, puppetShadow, mKayon * (1.0 - lace * 0.65 * trunk) * inY);
  col *= 0.94 + 0.10 * batikWaxGrain(p, 46.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'arc-prambanan-spire',
      engine: 'archipelago',
      variant: 9,
      label: 'Prambanan Spire',
      subtitle: 'Roro Jonggrang terraced Hindu temple silhouettes at dusk',
      defaultSeed: 0x6d28d9,
      defaultPalette: 'plum',
      defaultComplexity: 0.58,
      defaultRefraction: 0.70,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#E9D5FF', '#9333EA', '#170B24'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  float skyT = smoothstep(-0.35, 0.55, p.y);
  vec3 duskTop = isD > 0.5 ? surf : mix(priCont, surf, 0.45);
  vec3 duskHorizon = isD > 0.5 ? mix(priCol, terCol, 0.55) : mix(terCont, priCont, 0.45);
  vec3 col = mix(duskHorizon, duskTop, skyT);

  // Subtle twilight moon halo
  float moonD = length(p - vec2(-0.24, 0.28 + 0.02 * loopSin(1.0, 0.0)));
  col += mix(terCol, vec3(1.0, 0.95, 0.90), 0.65) * (exp(-moonD * 5.0) * 0.48 + (1.0 - smoothstep(0.05, 0.054, moonD)) * 0.75);

  // 3 stepped Candi Prambanan spires (Siwa center, Wisnu & Brahma flanking)
  float spires = 1.0;
  for (int i = -1; i <= 1; i++) {
    float fi = float(i);
    float cx = fi * 0.26;
    float hMax = i == 0 ? 0.34 : 0.20;
    float wBase = i == 0 ? 0.13 : 0.095;
    float ly = p.y + 0.42;
    float tiers = 6.0 + floor(comp * 4.0);
    float stepY = floor(clamp(ly / (hMax + 0.42), 0.0, 1.0) * tiers) / tiers;
    float halfW = wBase * pow(1.0 - stepY, 1.25);
    float dSpire = max(abs(p.x - cx) - halfW, p.y - hMax);
    spires = min(spires, dSpire);
  }

  float mTemple = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, spires);
  float rim = exp(-max(spires, 0.0) * 24.0) * 0.55 * depth;
  vec3 templeCol = isD > 0.5 ? mix(surf, vec3(0.05, 0.03, 0.08), 0.75) : mix(priCol, vec3(0.14, 0.08, 0.22), 0.65);

  col += mix(terCol, vec3(1.0, 0.88, 0.94), 0.45) * rim;
  col = mix(col, templeCol, mTemple);
  return clamp(col, 0.0, 1.0);
`,
  },
];
