import { WallpaperStyleModule } from '../../types';

export const PAPER_STRATA_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'pap-strata',
      engine: 'paper',
      variant: 0,
      label: 'Paper Strata',
      subtitle: '7-layer cut paper ridges & tactile drop shadows',
      defaultSeed: 0x4db6ac,
      defaultPalette: 'mint',
      defaultComplexity: 0.54,
      defaultRefraction: 0.68,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.24,
      swatches: ['#E0F2F1', '#26A69A', '#004D40'],
    },
    chunks: ['noise'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? surf : mix(surf, priCont, 0.25);

  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float norm = fi / 6.0;
    float yBase = 0.34 - fi * 0.125;
    float sway = loopSin(1.0, fi * 0.85) * 0.025;
    float curve = sin(p.x * (2.6 + comp * 2.2) + fi * 1.15 + uSeedB.z) * 0.085
                + cos(p.x * 5.2 - fi * 0.9 + uSeedB.w) * 0.032 + sway;
    float d = p.y - (yBase + curve);
    float sh = 1.0 - smoothstep(-0.005, 0.065 + depth * 0.04, d);
    col = mix(col, col * (isD > 0.5 ? 0.52 : 0.80), sh * 0.45 * depth);

    vec3 sheetCol = isD > 0.5
      ? mix(mix(priCol, terCol, norm * 0.45), surfLow, norm * 0.62)
      : mix(mix(priCont, surf, 0.25), mix(priCol, terCol, 0.3), norm * 0.72);
    float fiber = 0.96 + 0.08 * vnoise(p * 80.0 + fi * 13.0);
    col = mix(col, sheetCol * fiber, 1.0 - smoothstep(-aa * 1.5, aa * 1.5, d));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'pap-shadow-ribbons',
      engine: 'paper',
      variant: 1,
      label: 'Shadow Ribbons',
      subtitle: 'Translucent architectural paper waves & cast spine',
      defaultSeed: 0x2654c8,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.60,
      defaultRefraction: 0.72,
      defaultScale: 0.52,
      defaultAngle: 0.06,
      defaultGrain: 0.16,
      swatches: ['#BBDEFB', '#1E88E5', '#081736'],
    },
    chunks: ['noise'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.28);

  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float xOff = -0.38 + fi * 0.15 + sin(p.y * (3.2 + comp * 2.0) + fi * 1.1 + uSeedB.z + loopSin(1.0, fi * 0.5) * 0.5) * 0.14;
    float d = p.x - xOff;
    float sh = exp(-max(d, 0.0) * (14.0 - depth * 5.0)) * step(0.0, d);
    col = mix(col, col * (isD > 0.5 ? 0.45 : 0.76), sh * 0.55 * depth);
    vec3 tone = isD > 0.5 ? mix(priCont, priCol, fi / 5.0) : mix(surf, priCont, 0.25 + fi * 0.12);
    float edgeLight = exp(-abs(d) * 40.0) * 0.28;
    col = mix(col, tone + edgeLight * (isD > 0.5 ? terCol : vec3(1.0)), 1.0 - smoothstep(-aa * 1.5, aa * 1.5, d));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'pap-material-planes',
      engine: 'paper',
      variant: 2,
      label: 'Material Planes',
      subtitle: 'Angled cardstock sheets, stripes & sunlit orb',
      defaultSeed: 0xc4582a,
      defaultPalette: 'terra',
      defaultComplexity: 0.56,
      defaultRefraction: 0.66,
      defaultScale: 0.50,
      defaultAngle: 0.03,
      defaultGrain: 0.20,
      swatches: ['#FFE0B2', '#E65100', '#3E1C0B'],
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? surf : mix(surf, priCont, 0.22);

  float dOrb = sdCircle(p - vec2(0.20, 0.22) - loopOrbit(0.03, 0.0), 0.16 + comp * 0.04);
  col = mix(col, terCol, 1.0 - smoothstep(-aa, aa, dOrb));

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec2 qp = rot2(-0.42 + fi * 0.22 + uSeedA.x * 0.12 + loopSin(1.0, fi) * 0.05) * (p - vec2(-0.18 + fi * 0.12, -0.25 + fi * 0.14));
    float dPlane = qp.y;
    float sh = exp(-max(dPlane, 0.0) * 14.0) * step(0.0, dPlane);
    col = mix(col, col * (isD > 0.5 ? 0.48 : 0.78), sh * 0.55 * depth);
    vec3 sheet = i == 0 ? priCont : i == 1 ? priCol : i == 2 ? (isD > 0.5 ? surfCont : secCont) : terCont;
    float stripes = 0.5 + 0.5 * sin(qp.x * (36.0 + comp * 24.0));
    if (i == 2) sheet = mix(sheet, priCol, stripes * 0.22);
    col = mix(col, sheet * (0.95 + 0.08 * vnoise(p * 65.0)), 1.0 - smoothstep(-aa * 1.5, aa * 1.5, dPlane));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'pap-topo-contours',
      engine: 'paper',
      variant: 3,
      label: 'Topo Contours',
      subtitle: 'Cartographic elevation isolines & stepped terraces',
      defaultSeed: 0x3f8f6b,
      defaultPalette: 'site',
      defaultComplexity: 0.62,
      defaultRefraction: 0.58,
      defaultScale: 0.50,
      defaultAngle: 0.08,
      defaultGrain: 0.20,
      swatches: ['#DCEDC8', '#388E3C', '#102A14'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p * (2.2 + comp * 1.8) + uSeedB.xy * 1.5 + loopOrbit(0.08, 0.0);
  float h = fbm2(q) * 0.72 + fbm2(q * 2.1 + vec2(3.4, 1.2)) * 0.28;
  float levels = 8.0 + floor(comp * 8.0);
  float stepH = floor(h * levels) / levels;
  float fracH = fract(h * levels);

  float line = 1.0 - smoothstep(0.02, 0.075, min(fracH, 1.0 - fracH));
  float castSh = smoothstep(0.0, 0.22, fracH);

  vec3 lowCol = isD > 0.5 ? surf : mix(surf, priCont, 0.2);
  vec3 highCol = isD > 0.5 ? mix(priCol, terCol, 0.4) : mix(priCol, surfLow, 0.15);
  vec3 col = mix(lowCol, highCol, stepH);
  col *= 0.88 + 0.12 * mix(1.0, castSh, depth);
  col = mix(col, isD > 0.5 ? mix(terCol, vec3(0.96), 0.35) : mix(priCol, vec3(0.08), 0.35), line * (0.45 + 0.35 * depth));
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'pap-origami-fold',
      engine: 'paper',
      variant: 4,
      label: 'Origami Fold',
      subtitle: 'Faceted geometric paper creases & crisp studio light',
      defaultSeed: 0x8b46cc,
      defaultPalette: 'plum',
      defaultComplexity: 0.58,
      defaultRefraction: 0.70,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.22,
      swatches: ['#F3E5F5', '#8E24AA', '#311B92'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(uSeedA.x * 0.25) * p * (2.6 + comp * 2.6) + uSeedB.xy;
  vec2 cell = floor(q);
  vec2 f = fract(q);
  float tri = f.x + f.y > 1.0 ? 1.0 : 0.0;
  vec2 tid = cell * 2.0 + vec2(tri, step(f.x, f.y));

  float angle = hash21(tid) * TAU + loopSin(1.0, hash21(tid + 5.1) * TAU) * 0.45;
  vec3 n = normalize(vec3(cos(angle) * 0.72, sin(angle) * 0.72, 0.82));
  vec3 lightDir = normalize(vec3(0.55 + loopCos(1.0, 0.0) * 0.25, 0.65, 0.75));
  float ndl = clamp(dot(n, lightDir), 0.0, 1.0);

  vec3 darkFacet = isD > 0.5 ? mix(surf, priCont, 0.35) : mix(priCol, surfLow, 0.35);
  vec3 lightFacet = isD > 0.5 ? mix(priCol, terCol, 0.48) : mix(priCont, surf, 0.48);
  vec3 col = mix(darkFacet, lightFacet, pow(ndl, 0.85));

  float crease = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  float diag = abs(f.x + f.y - 1.0) * 0.707;
  float edge = 1.0 - smoothstep(0.0, 0.025, min(crease, diag));
  col = mix(col, isD > 0.5 ? mix(terCol, vec3(0.98), 0.4) : priCol * 0.75, edge * 0.35 * depth);
  col *= 0.94 + 0.10 * vnoise(p * 72.0);
  return clamp(col, 0.0, 1.0);
`,
  },
];
