import { WallpaperStyleModule } from '../../types';

export const HERITAGE_BATIK_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'btk-parang-rusak',
      engine: 'batik',
      variant: 0,
      label: 'Parang Rusak',
      subtitle: 'Royal Javanese diagonal S-blade & mlinjon',
      defaultSeed: 0x8b5a2b,
      defaultPalette: 'sogan',
      defaultComplexity: 0.62,
      defaultRefraction: 0.68,
      defaultScale: 0.52,
      defaultAngle: 0.0,
      defaultGrain: 0.22,
      swatches: ['#E8C391', '#8B5A2B', '#23140A'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(-0.7854 + uSeedA.x * 0.14) * (p + loopOrbit(0.035, 0.0));
  float freq = 5.4 + comp * 4.4;
  vec2 uv = q * freq + vec2(uSeedB.x * 2.0, uSeedB.y * 2.0);
  float lane = floor(uv.y);
  vec2 f = vec2(fract(uv.x + lane * 0.5) - 0.5, fract(uv.y) - 0.5);

  float wave = sin(uv.x * TAU + sin(uv.x * TAU) * 0.35 + loopSin(1.0, 0.4) * 0.45) * 0.24;
  float blade = abs(f.y - wave);
  float spine = abs(f.y - wave * 0.85);
  float hook = length(f - vec2(0.18, wave + 0.11 * sign(f.y - wave))) - 0.14;

  float mBlade = 1.0 - smoothstep(0.14, 0.14 + aa * freq * 1.4, min(blade, hook + 0.16));
  float mRib = 1.0 - smoothstep(0.035, 0.035 + aa * freq * 1.2, spine);
  float mlinjon = sdRhombus(f - vec2(0.0, 0.48 * sign(f.y + 0.0001)), vec2(0.16, 0.09));
  float mDiamond = 1.0 - smoothstep(-aa * freq, aa * freq, mlinjon);

  float grain = batikWaxGrain(q, 38.0 + comp * 18.0);
  float crack = batikCrackle(q * 11.0 + uSeedB.xy * 3.0);
  float isen = batikIsenDots(uv, 4.0, 0.16, aa);

  vec3 baseCol = isD > 0.5 ? mix(surf * 0.65, surfLow * 0.55, 0.65) : mix(surf, priCont, 0.30);
  vec3 waxCol = isD > 0.5 ? mix(priCont, terCol, 0.48) : mix(priCol, surf, 0.14);
  vec3 goldCol = isD > 0.5 ? mix(terCol, vec3(1.0, 0.93, 0.76), 0.48) : mix(terCol, priCol, 0.30);

  float silkLight = clamp(0.76 + (0.28 * p.y - 0.32 * p.x) + 0.14 * sin(p.x * 3.8 + p.y * 2.4), 0.52, 1.24);
  float bladeEdge = smoothstep(0.18, 0.09, blade) * (1.0 - smoothstep(0.09, 0.02, blade));
  vec3 col = baseCol;
  col = mix(col, waxCol * (0.86 + 0.24 * silkLight), mBlade * 0.90);
  col = mix(col, goldCol * (0.94 + 0.28 * silkLight), clamp(mRib * 0.84 + bladeEdge * 0.24, 0.0, 1.0));
  col = mix(col, isD > 0.5 ? priCol * 1.12 : mix(priCol, vec3(0.12, 0.07, 0.04), 0.45), mDiamond * 0.94);
  col = mix(col, goldCol, isen * (1.0 - mBlade) * 0.36 * depth);
  col = mix(col, mix(col, goldCol, 0.38), crack * 0.26 * depth);
  col *= (0.88 + 0.18 * grain) * silkLight;
  float vig = smoothstep(0.98, 0.20, length(p));
  col *= mix(0.68, 1.04, vig);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-kawung-royal',
      engine: 'batik',
      variant: 1,
      label: 'Kawung Royal',
      subtitle: 'Four-petal palm fruit & intricate isen-isen',
      defaultSeed: 0x6e4728,
      defaultPalette: 'sogan',
      defaultComplexity: 0.58,
      defaultRefraction: 0.64,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.20,
      swatches: ['#F0D6B2', '#9A6332', '#1C110A'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(uSeedA.x * 0.15) * (p + loopOrbit(0.025, 0.6));
  float grid = 4.2 + comp * 3.8;
  vec2 g = q * grid + uSeedB.xy * 1.5;
  vec2 f = fract(g) - 0.5;
  vec2 f2 = fract(g + 0.5) - 0.5;

  float breath = 1.0 + 0.045 * loopSin(1.0, length(floor(g)) * 0.5);
  float p1 = sdVesica(rot2(0.7854) * (f - vec2(0.22, 0.22)), 0.29 * breath, 0.14);
  float p2 = sdVesica(rot2(-0.7854) * (f - vec2(-0.22, 0.22)), 0.29 * breath, 0.14);
  float p3 = sdVesica(rot2(-0.7854) * (f - vec2(0.22, -0.22)), 0.29 * breath, 0.14);
  float p4 = sdVesica(rot2(0.7854) * (f - vec2(-0.22, -0.22)), 0.29 * breath, 0.14);
  float petals = min(min(p1, p2), min(p3, p4));

  float core = sdRhombus(f, vec2(0.11, 0.11));
  float outerCore = sdCircle(f2, 0.09);
  float dotRing = abs(length(f) - 0.34) - 0.012;

  float mPetal = 1.0 - smoothstep(-aa * grid, aa * grid, petals);
  float mPetalRim = 1.0 - smoothstep(0.0, aa * grid * 2.4, abs(petals));
  float mCore = 1.0 - smoothstep(-aa * grid, aa * grid, core);
  float mOuter = 1.0 - smoothstep(-aa * grid, aa * grid, outerCore);
  float mRing = 1.0 - smoothstep(0.0, aa * grid * 1.6, dotRing);

  float grain = batikWaxGrain(q, 42.0);
  float crack = batikCrackle(q * 9.0);
  vec3 bg = isD > 0.5 ? mix(surf * 0.62, surfLow * 0.52, 0.65) : mix(surf, priCont, 0.26);
  vec3 petalFill = isD > 0.5 ? mix(priCont, priCol, 0.50) : mix(priCont, surf, 0.12);
  vec3 rimInk = isD > 0.5 ? mix(terCol, vec3(1.0, 0.94, 0.80), 0.44) : mix(priCol, vec3(0.14, 0.08, 0.04), 0.45);

  float silkLight = clamp(0.78 + (0.28 * p.y - 0.30 * p.x) + 0.12 * cos(p.x * 3.2 - p.y * 2.8), 0.54, 1.24);
  float petalRelief = smoothstep(0.0, 0.12, -petals);
  vec3 col = bg;
  col = mix(col, petalFill * (0.76 + 0.36 * petalRelief), mPetal * 0.92);
  col = mix(col, rimInk * silkLight, mPetalRim * 0.80);
  col = mix(col, terCol * (0.95 + 0.24 * silkLight), mCore * 0.96);
  col = mix(col, priCol * 1.08, mOuter * 0.88);
  col = mix(col, rimInk, mRing * 0.38 * depth);
  col = mix(col, mix(col, terCol, 0.34), crack * 0.24 * depth);
  col *= (0.90 + 0.15 * grain) * silkLight;
  float vig = smoothstep(0.98, 0.20, length(p));
  col *= mix(0.68, 1.04, vig);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-mega-mendung',
      engine: 'batik',
      variant: 2,
      label: 'Mega Mendung',
      subtitle: 'Cirebon 6-tier graduated indigo rain clouds',
      defaultSeed: 0x1e3a8a,
      defaultPalette: 'indigo',
      defaultComplexity: 0.64,
      defaultRefraction: 0.72,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#A5C4F3', '#2B4EA2', '#091021'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + vec2(uSeedB.x * 0.18, uSeedB.y * 0.12);
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.35);

  // Paint 6 Cirebon graduated cloud tiers back-to-front (5 down to 0) so all strata remain crisp
  for (int i = 5; i >= 0; i--) {
    float fi = float(i);
    float norm = fi / 5.0;
    float drift = loopSin(1.0, fi * 0.65) * 0.055;
    float baseY = -0.46 + fi * 0.175 + 0.02 * sin(uSeedB.z + fi * 1.2);
    float freq = 3.2 + comp * 1.8 + fi * 0.22;
    float xw = q.x * freq + fi * 1.15 + drift * 5.0 + uSeedB.w;

    float billow = 0.095 * sin(xw) + 0.048 * sin(xw * 2.0 + 0.8) + 0.024 * cos(xw * 3.0 - 0.5);
    float curl = 0.032 * sin(xw * 4.0 + cos(xw * 2.0) * 1.4);
    float dCloud = q.y - (baseY + billow + curl);

    float tierMask = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dCloud);
    float gradBand = smoothstep(-0.18, 0.0, dCloud);
    float outline = 1.0 - smoothstep(0.0, 0.012 + aa * 2.0, abs(dCloud));
    float innerContour = 1.0 - smoothstep(0.0, 0.008 + aa * 1.5, abs(dCloud + 0.048));

    vec3 deepTone = isD > 0.5 ? mix(surf, priCont, 0.35 + norm * 0.55) : mix(priCol, surfLow, 0.22 + (1.0 - norm) * 0.35);
    vec3 lightTone = isD > 0.5 ? mix(priCol, vec3(0.92, 0.96, 1.0), 0.22 + norm * 0.42) : mix(priCont, surf, 0.35 + norm * 0.45);
    vec3 tierCol = mix(deepTone, lightTone, pow(gradBand, 1.3));
    vec3 rimCol = isD > 0.5 ? mix(terCol, vec3(0.95, 0.97, 1.0), 0.55) : mix(priCol, vec3(0.08, 0.14, 0.28), 0.35);

    col = mix(col, tierCol, tierMask);
    col = mix(col, rimCol, outline * (0.68 + 0.25 * depth));
    col = mix(col, mix(lightTone, rimCol, 0.5), innerContour * tierMask * 0.42 * depth);
  }

  float grain = batikWaxGrain(q, 34.0);
  col *= 0.94 + 0.11 * grain;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-truntum-star',
      engine: 'batik',
      variant: 3,
      label: 'Truntum Star',
      subtitle: 'Night jasmine blossoms & starry isen constellations',
      defaultSeed: 0x3b2c68,
      defaultPalette: 'indigo',
      defaultComplexity: 0.60,
      defaultRefraction: 0.62,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.20,
      swatches: ['#D6B072', '#2B4EA2', '#091021'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(0.18 + uSeedA.x * 0.14) * (p + loopOrbit(0.02, 1.1));
  float density = 4.6 + comp * 4.0;
  vec2 g = q * density + uSeedB.xy * 2.0;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;

  float spin = uLoop.y * 0.25 * uExtra.w * (hash21(id) > 0.5 ? 1.0 : -1.0);
  float twinkle = 0.5 + 0.5 * loopSin(1.0, hash21(id) * TAU);
  vec2 fr = rot2(spin + hash21(id + 3.1) * PI * 0.25) * f;

  float star8 = sdScallop(fr, 0.16, 8.0, 0.095);
  float inner = sdCircle(fr, 0.055);
  float crossDot = min(
    sdCircle(f - vec2(0.45, 0.45), 0.055),
    min(sdCircle(f - vec2(-0.45, 0.45), 0.055), min(sdCircle(f - vec2(0.45, -0.45), 0.055), sdCircle(f - vec2(-0.45, -0.45), 0.055)))
  );

  float mStar = 1.0 - smoothstep(-aa * density, aa * density, star8);
  float mInner = 1.0 - smoothstep(-aa * density, aa * density, inner);
  float mCorner = 1.0 - smoothstep(-aa * density, aa * density, crossDot);
  float isen = batikIsenDots(g, 3.0, 0.12, aa);

  vec3 bg = isD > 0.5 ? mix(surf, surfLow, 0.45) : mix(surf, priCont, 0.24);
  vec3 petalCol = isD > 0.5 ? mix(terCol, vec3(0.98, 0.94, 0.84), 0.35 + twinkle * 0.2) : mix(priCol, terCol, 0.35);
  vec3 coreCol = isD > 0.5 ? priCol : mix(terCol, vec3(0.2, 0.12, 0.05), 0.35);

  vec3 col = bg;
  col = mix(col, mix(priCont, terCol, 0.45), isen * 0.26 * depth);
  col = mix(col, petalCol, mStar * 0.92);
  col = mix(col, coreCol, mInner * 0.95);
  col = mix(col, mix(priCol, terCol, 0.5), mCorner * 0.72);
  col *= 0.93 + 0.12 * batikWaxGrain(q, 40.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-songket-palembang',
      engine: 'batik',
      variant: 4,
      label: 'Songket Gold',
      subtitle: 'Palembang crimson silk & metallic pucuk rebung',
      defaultSeed: 0x9f1239,
      defaultPalette: 'songket',
      defaultComplexity: 0.66,
      defaultRefraction: 0.78,
      defaultScale: 0.52,
      defaultAngle: 0.0,
      defaultGrain: 0.20,
      swatches: ['#F6C96E', '#B91C47', '#1C0910'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + vec2(0.0, uSeedB.y * 0.1);
  float scale = 4.0 + comp * 3.4;
  vec2 uv = q * scale;

  // Pucuk rebung bamboo-shoot chevrons + diamond brocade
  vec2 cell = vec2(fract(uv.x) - 0.5, fract(uv.y * 0.85) - 0.5);
  float diamond = sdRhombus(cell, vec2(0.36, 0.36));
  float innerDia = sdRhombus(cell, vec2(0.18, 0.18));
  float chevron = abs(abs(cell.x) * 1.15 + cell.y - 0.12) - 0.045;

  float mDia = 1.0 - smoothstep(0.0, aa * scale * 2.0, abs(diamond));
  float mInner = 1.0 - smoothstep(-aa * scale, aa * scale, innerDia);
  float mChev = 1.0 - smoothstep(-aa * scale, aa * scale, chevron);

  // Woven silk threads + shimmering metallic gold weft
  float weaveX = 0.5 + 0.5 * sin(q.x * 160.0);
  float weaveY = 0.5 + 0.5 * sin(q.y * 160.0);
  float silk = mix(weaveX, weaveY, 0.5);
  float shimmer = 0.68 + 0.32 * sin(q.x * 5.0 + q.y * 4.0 + uLoop.y * uExtra.w);

  vec3 silkBg = isD > 0.5 ? mix(surf, priCont, 0.55) : mix(surf, priCont, 0.42);
  vec3 crimson = isD > 0.5 ? mix(priCol, surfLow, 0.25) : mix(priCol, surf, 0.18);
  vec3 goldThread = mix(terCol, vec3(1.0, 0.91, 0.66), 0.45 * shimmer);

  vec3 col = mix(silkBg, crimson, 0.48 + 0.2 * silk);
  col = mix(col, goldThread, mDia * 0.88);
  col = mix(col, goldThread * (0.85 + 0.3 * shimmer), mInner * 0.92);
  col = mix(col, mix(goldThread, crimson, 0.25), mChev * 0.72 * depth);
  col *= 0.90 + 0.16 * silk;
  return clamp(col, 0.0, 1.0);
`,
  },
];
