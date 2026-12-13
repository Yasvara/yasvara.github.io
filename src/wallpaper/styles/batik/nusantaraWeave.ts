import { WallpaperStyleModule } from '../../types';

export const NUSANTARA_WEAVE_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'btk-sekar-jagad',
      engine: 'batik',
      variant: 5,
      label: 'Sekar Jagad',
      subtitle: 'Patchwork archipelago islands & floral mosaics',
      defaultSeed: 0x7c4a2d,
      defaultPalette: 'sogan',
      defaultComplexity: 0.64,
      defaultRefraction: 0.62,
      defaultScale: 0.50,
      defaultAngle: 0.03,
      defaultGrain: 0.20,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.03, 0.3);
  float scale = 3.2 + comp * 2.8;
  vec2 g = q * scale + uSeedB.xy * 2.0;

  // Voronoi patchwork cells (peta dunia / sekar jagad)
  vec2 n = floor(g);
  vec2 f = fract(g);
  float md1 = 8.0, md2 = 8.0;
  vec2 bestId = vec2(0.0);
  vec2 bestR = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 pt = vec2(hash21(n + o), hash21(n + o + 19.7));
      pt = 0.5 + 0.36 * sin(uSeedB.z + TAU * pt + uLoop.y * uExtra.w);
      vec2 r = o + pt - f;
      float d = dot(r, r);
      if (d < md1) {
        md2 = md1; md1 = d; bestId = n + o; bestR = r;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }
  float edge = sqrt(md2) - sqrt(md1);
  float seam = 1.0 - smoothstep(0.025, 0.055 + aa * scale, edge);
  float cid = hash21(bestId * 1.37);

  vec3 fillCol = cid < 0.33
    ? (isD > 0.5 ? mix(surfLow, priCont, 0.65) : mix(surf, priCont, 0.55))
    : cid < 0.66
      ? (isD > 0.5 ? mix(priCont, terCont, 0.55) : mix(secCont, priCont, 0.45))
      : (isD > 0.5 ? mix(surfCont, priCol, 0.45) : mix(terCont, surf, 0.35));

  float motif = cid < 0.5
    ? batikIsenDots(bestR * 2.5, 4.0, 0.20, aa)
    : 1.0 - smoothstep(-aa * scale, aa * scale, sdScallop(bestR, 0.16, 6.0, 0.05));

  vec3 inkCol = isD > 0.5 ? mix(terCol, vec3(0.98, 0.93, 0.82), 0.35) : mix(priCol, vec3(0.14, 0.08, 0.04), 0.5);
  vec3 col = mix(fillCol, inkCol, motif * 0.42 * depth);
  col = mix(col, inkCol, seam * 0.85);
  col *= 0.93 + 0.12 * batikWaxGrain(q, 38.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-ulos-batak',
      engine: 'batik',
      variant: 6,
      label: 'Ulos Batak',
      subtitle: 'Lake Toba sacred woven stripes & geometric ikat',
      defaultSeed: 0x8c1d28,
      defaultPalette: 'songket',
      defaultComplexity: 0.58,
      defaultRefraction: 0.66,
      defaultScale: 0.52,
      defaultAngle: 0.0,
      defaultGrain: 0.22,
      swatches: ['#F6C96E', '#B91C47', '#1C0910'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + vec2(loopSin(1.0, 0.0) * 0.025, 0.0);

  float bandCoord = q.x * (3.6 + comp * 2.4) + uSeedB.x;
  float bandId = floor(bandCoord);
  float bx = fract(bandCoord) - 0.5;

  float stripeType = mod(abs(bandId), 3.0);
  float motifY = fract(q.y * (7.0 + comp * 5.0) + uSeedB.y * 2.0) - 0.5;
  float stepDiamond = abs(abs(bx) * 2.0 + abs(motifY) - 0.42) - 0.06;
  float mIkat = 1.0 - smoothstep(-aa * 8.0, aa * 8.0, stepDiamond);

  float fineLines = smoothstep(0.38, 0.44, abs(bx)) * (0.5 + 0.5 * sin(q.y * 90.0));
  float weft = 0.5 + 0.5 * sin(q.y * 190.0 + sin(q.x * 40.0) * 0.5);

  vec3 deepIndigo = isD > 0.5 ? mix(surf, vec3(0.06, 0.07, 0.11), 0.5) : mix(surfLow, priCont, 0.35);
  vec3 ulosRed = isD > 0.5 ? mix(priCol, surfLow, 0.2) : priCol;
  vec3 goldTrim = isD > 0.5 ? mix(terCol, vec3(0.98, 0.92, 0.78), 0.42) : mix(terCol, vec3(0.95, 0.88, 0.72), 0.3);

  vec3 col = stripeType < 0.5 ? ulosRed : stripeType < 1.5 ? deepIndigo : mix(deepIndigo, priCont, 0.55);
  col = mix(col, goldTrim, mIkat * (stripeType < 1.5 ? 0.82 : 0.45));
  col = mix(col, goldTrim, fineLines * 0.75 * depth);
  col *= 0.90 + 0.16 * weft;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-endek-bali',
      engine: 'batik',
      variant: 7,
      label: 'Endek Bali',
      subtitle: 'Balinese weft-ikat feathered waves & temple gold',
      defaultSeed: 0x0e7490,
      defaultPalette: 'banda',
      defaultComplexity: 0.62,
      defaultRefraction: 0.70,
      defaultScale: 0.50,
      defaultAngle: 0.05,
      defaultGrain: 0.20,
      swatches: ['#7CE8E2', '#0891B2', '#06191F'],
      isNusantara: true,
    },
    chunks: ['noise', 'batik'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + vec2(0.0, loopSin(1.0, 0.5) * 0.03);
  float rows = 9.0 + comp * 8.0;
  float feather = (vnoise(vec2(q.x * 16.0, floor(q.y * rows) * 1.7)) - 0.5) * 0.22;
  float xWarp = q.x * (5.5 + comp * 3.5) + sin(q.y * 8.0 + uSeedB.z + loopSin(1.0, 0.0) * 0.6) * 0.65;
  float zig = abs(fract(xWarp + feather) - 0.5) * 2.0;

  float band = smoothstep(0.18, 0.52, zig);
  float accentBand = smoothstep(0.68, 0.88, zig);
  float thread = 0.5 + 0.5 * sin(q.y * 170.0) * sin(q.x * 85.0);

  vec3 base = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.28);
  vec3 mid = isD > 0.5 ? mix(priCont, priCol, 0.65) : mix(priCol, secCont, 0.35);
  vec3 bright = isD > 0.5 ? mix(terCol, vec3(0.95, 0.98, 0.96), 0.3) : mix(terCol, priCont, 0.25);

  vec3 col = mix(base, mid, band);
  col = mix(col, bright, accentBand * (0.65 + 0.3 * depth));
  col *= 0.90 + 0.16 * thread;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-gringsing-double',
      engine: 'batik',
      variant: 8,
      label: 'Gringsing Ikat',
      subtitle: 'Tenganan double-ikat sacred medallions & scales',
      defaultSeed: 0x78350f,
      defaultPalette: 'merapi',
      defaultComplexity: 0.64,
      defaultRefraction: 0.66,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.22,
      swatches: ['#FDBA74', '#DC4C19', '#190C08'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.02, 2.0);
  float grid = 3.8 + comp * 3.2;
  vec2 g = q * grid + uSeedB.xy;
  vec2 f = fract(g) - 0.5;
  vec2 fHalf = fract(g + 0.5) - 0.5;

  float dMed = sdScallop(f, 0.28, 4.0, 0.055 * (1.0 + 0.18 * loopSin(1.0, 0.0)));
  float dCross = min(sdRoundBox(f, vec2(0.16, 0.045), 0.02), sdRoundBox(f, vec2(0.045, 0.16), 0.02));
  float dSub = sdCircle(fHalf, 0.13);

  float mMed = 1.0 - smoothstep(-aa * grid, aa * grid, dMed);
  float mRim = 1.0 - smoothstep(0.0, aa * grid * 2.2, abs(dMed));
  float mCross = 1.0 - smoothstep(-aa * grid, aa * grid, dCross);
  float mSub = 1.0 - smoothstep(-aa * grid, aa * grid, dSub);

  float weave = batikWaxGrain(q, 52.0);
  vec3 bg = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.25);
  vec3 terra = isD > 0.5 ? mix(priCol, surfCont, 0.25) : priCol;
  vec3 bone = isD > 0.5 ? mix(terCol, vec3(0.97, 0.92, 0.84), 0.45) : mix(surf, terCont, 0.35);

  vec3 col = bg;
  col = mix(col, terra, mMed * 0.88);
  col = mix(col, bone, mRim * 0.78);
  col = mix(col, bone, mCross * 0.90);
  col = mix(col, mix(terCol, terra, 0.45), mSub * 0.75 * depth);
  col *= 0.91 + 0.15 * weave;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-lurik-yogya',
      engine: 'batik',
      variant: 9,
      label: 'Lurik Yogya',
      subtitle: 'Hand-loomed minimalist Yogyakarta cotton stripes',
      defaultSeed: 0x5c4632,
      defaultPalette: 'sogan',
      defaultComplexity: 0.52,
      defaultRefraction: 0.58,
      defaultScale: 0.54,
      defaultAngle: 0.02,
      defaultGrain: 0.24,
      swatches: ['#E8C391', '#8B5A2B', '#18100A'],
      isNusantara: true,
    },
    chunks: ['noise', 'batik'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(uSeedA.x * 0.08) * p;
  float u = q.x * (5.5 + comp * 5.0) + uSeedB.x * 2.0 + loopSin(1.0, 0.0) * 0.08;
  float cell = fract(u);

  float barA = smoothstep(0.08, 0.10, cell) - smoothstep(0.24, 0.26, cell);
  float barB = smoothstep(0.32, 0.34, cell) - smoothstep(0.39, 0.41, cell);
  float barC = smoothstep(0.45, 0.47, cell) - smoothstep(0.50, 0.52, cell);
  float barD = smoothstep(0.64, 0.66, cell) - smoothstep(0.86, 0.88, cell);

  float slub = vnoise(vec2(q.x * 65.0, q.y * 8.0));
  float cotton = 0.5 + 0.5 * sin(q.y * 210.0 + slub * 1.5);
  float warp = 0.5 + 0.5 * sin(q.x * 180.0);

  vec3 ground = isD > 0.5 ? mix(surf, surfLow, 0.45) : mix(surf, priCont, 0.22);
  vec3 soganMid = isD > 0.5 ? mix(priCont, priCol, 0.58) : mix(priCol, surf, 0.18);
  vec3 accent = isD > 0.5 ? mix(terCol, vec3(0.97, 0.92, 0.82), 0.35) : mix(terCol, priCol, 0.32);

  vec3 col = ground;
  col = mix(col, soganMid, (barA + barD) * 0.88);
  col = mix(col, accent, (barB + barC) * (0.72 + 0.22 * depth));
  col *= 0.88 + 0.14 * mix(cotton, warp, 0.45) + 0.06 * slub;
  return clamp(col, 0.0, 1.0);
`,
  },
];
