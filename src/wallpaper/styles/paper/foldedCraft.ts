import { WallpaperStyleModule } from '../../types';

export const PAPER_CRAFT_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'pap-arch-pavilion',
      engine: 'paper',
      variant: 5,
      label: 'Arch Pavilion',
      subtitle: 'Nested sunlit architectural arches & deep portals',
      defaultSeed: 0xd26a3b,
      defaultPalette: 'terra',
      defaultComplexity: 0.54,
      defaultRefraction: 0.66,
      defaultScale: 0.52,
      defaultAngle: 0.0,
      defaultGrain: 0.20,
      swatches: ['#FFCCBC', '#D84315', '#3E1C0B'],
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? mix(priCol, terCol, 0.55) : mix(terCont, surf, 0.35);

  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float norm = fi / 5.0;
    float w = 0.44 - fi * 0.056;
    float h = 0.42 - fi * 0.048;
    vec2 ap = p - vec2(loopSin(1.0, fi * 0.5) * 0.015, -0.06 - fi * 0.02);
    float dArch = min(sdCircle(ap - vec2(0.0, h * 0.32), w), sdRoundBox(ap + vec2(0.0, h * 0.18), vec2(w, h * 0.5), 0.0));
    float wall = smoothstep(-aa * 1.5, aa * 1.5, dArch);
    float castSh = exp(-max(-dArch, 0.0) * (16.0 - depth * 6.0)) * (1.0 - wall);
    vec3 archCol = isD > 0.5
      ? mix(surf, priCont, 0.22 + norm * 0.55)
      : mix(surf, priCont, 0.15 + norm * 0.52);
    col = mix(col, col * (isD > 0.5 ? 0.55 : 0.78), castSh * 0.52 * depth);
    col = mix(col, archCol * (0.95 + 0.08 * vnoise(p * 65.0 + fi * 9.0)), wall);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'pap-terrazzo-cut',
      engine: 'paper',
      variant: 6,
      label: 'Terrazzo Craft',
      subtitle: 'Inlaid mineral chips on warm matte gallery paper',
      defaultSeed: 0x6e5a44,
      defaultPalette: 'sogan',
      defaultComplexity: 0.62,
      defaultRefraction: 0.52,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.24,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float scale = 4.2 + comp * 3.8;
  vec2 g = p * scale + uSeedB.xy * 2.0;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.45) : mix(surf, surfLow, 0.35);

  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 cid = id + vec2(float(x), float(y));
      float h = hash21(cid);
      vec2 off = vec2(hash21(cid + 1.3), hash21(cid + 7.9)) - 0.5;
      vec2 cp = rot2(h * TAU + loopSin(1.0, h * TAU) * 0.2) * (f - vec2(float(x), float(y)) - off * 0.55);
      float d = sdEquilateralTri(cp, 0.16 + 0.14 * hash21(cid + 12.1)) - 0.02;
      float m = 1.0 - smoothstep(-aa * scale, aa * scale, d);
      vec3 chip = h < 0.32 ? priCol : h < 0.62 ? terCol : h < 0.85 ? priCont : secCont;
      col = mix(col, chip, m * 0.92);
    }
  }
  col *= 0.94 + 0.10 * vnoise(p * 85.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'pap-bauhaus-blocks',
      engine: 'paper',
      variant: 7,
      label: 'Bauhaus Collage',
      subtitle: 'Balanced modernist semicircles, grids & matte blocks',
      defaultSeed: 0x1d4ed8,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.54,
      defaultRefraction: 0.60,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.20,
      swatches: ['#93C5FD', '#3B82F6', '#0A1328'],
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  vec2 g = p * (2.2 + floor(comp * 2.0)) + vec2(0.5);
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash21(id + floor(uSeedB.xy * 10.0));
  vec2 rf = rot2(floor(h * 4.0) * 1.5708) * f;

  vec3 col = isD > 0.5 ? surfLow : surf;
  vec3 cA = h < 0.35 ? priCol : h < 0.7 ? priCont : terCol;
  vec3 cB = h < 0.5 ? secCont : (isD > 0.5 ? surfCont : terCont);

  float d;
  if (h < 0.38) {
    d = sdCircle(rf + vec2(0.5, 0.5), 0.92 + 0.06 * loopSin(1.0, h * TAU));
  } else if (h < 0.72) {
    d = rf.x + rf.y + 0.05 * loopSin(1.0, h * TAU);
  } else {
    d = sdCircle(rf, 0.34 + 0.04 * loopCos(1.0, h * TAU));
  }
  col = mix(cB, cA, 1.0 - smoothstep(-aa * 3.0, aa * 3.0, d));
  col *= 0.95 + 0.09 * vnoise(p * 75.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'pap-pleated-fan',
      engine: 'paper',
      variant: 8,
      label: 'Pleated Accordion',
      subtitle: 'Sunlit folded paper pleats & rhythmic shadow flutes',
      defaultSeed: 0x0f766e,
      defaultPalette: 'mint',
      defaultComplexity: 0.60,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.06,
      defaultGrain: 0.22,
      swatches: ['#99F6E4', '#14B8A6', '#091918'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(0.18 + uSeedA.x * 0.22) * p;
  float pleats = 10.0 + comp * 14.0;
  float wave = q.x * pleats + sin(q.y * 2.8 + uSeedB.z + loopSin(1.0, 0.0) * 0.5) * 1.4;
  float fold = abs(fract(wave) - 0.5) * 2.0;
  float side = step(0.5, fract(wave));

  float shade = mix(0.45 + 0.35 * fold, 0.72 + 0.28 * (1.0 - fold), side);
  vec3 base = mix(isD > 0.5 ? surfLow : priCont, isD > 0.5 ? priCol : surf, smoothstep(-0.5, 0.5, q.y));
  vec3 lit = mix(base, terCol, side * 0.22 * depth);
  vec3 col = lit * mix(1.0, shade, 0.55 + 0.38 * depth);
  col *= 0.94 + 0.10 * vnoise(p * 78.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'pap-washi-dunes',
      engine: 'paper',
      variant: 9,
      label: 'Washi Dunes',
      subtitle: 'Torn fibrous washi layers & warm oblique shadows',
      defaultSeed: 0x92400e,
      defaultPalette: 'sogan',
      defaultComplexity: 0.56,
      defaultRefraction: 0.66,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.26,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
    },
    chunks: ['noise'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? surf : mix(surf, terCont, 0.28);

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float norm = fi / 4.0;
    float tear = (fbm2(vec2(p.x * (10.0 + comp * 8.0) + fi * 5.2, fi * 2.1)) - 0.5) * 0.045;
    float dune = 0.26 - fi * 0.145 + sin(p.x * 2.4 + fi * 1.4 + uSeedB.z + loopSin(1.0, fi) * 0.25) * 0.09 + tear;
    float d = p.y - dune;
    float deckle = exp(-abs(d) * 70.0) * 0.35;
    float sh = exp(-max(d, 0.0) * 14.0) * step(0.0, d);
    col = mix(col, col * (isD > 0.5 ? 0.55 : 0.80), sh * 0.48 * depth);
    vec3 paperCol = isD > 0.5
      ? mix(priCont, surfLow, norm * 0.65)
      : mix(surf, priCont, 0.2 + norm * 0.55);
    col = mix(col, paperCol + deckle * (isD > 0.5 ? terCol : vec3(1.0)), 1.0 - smoothstep(-aa * 2.0, aa * 2.0, d));
  }
  col *= 0.92 + 0.14 * fbm2(p * 32.0);
  return clamp(col, 0.0, 1.0);
`,
  },
];
