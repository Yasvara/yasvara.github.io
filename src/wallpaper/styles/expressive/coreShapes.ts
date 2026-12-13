import { WallpaperStyleModule } from '../../types';

export const EXPRESSIVE_CORE_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'exp-capsule-stack',
      engine: 'expressive',
      variant: 0,
      label: 'Capsule Stack',
      subtitle: 'Diagonal M3 pills, dot counters & floating squircle',
      defaultSeed: 0x2a8f54,
      defaultPalette: 'site',
      defaultComplexity: 0.56,
      defaultRefraction: 0.52,
      defaultScale: 0.50,
      defaultAngle: 0.08,
      defaultGrain: 0.16,
      swatches: ['#C8E6C9', '#2E7D32', '#1B5E20'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  vec2 off = vec2(uSeedB.x, uSeedB.y) * 0.42;
  vec3 inkCol = isD > 0.5 ? mix(priCol, vec3(0.95, 0.97, 0.98), 0.45) : mix(priCol * 0.28, vec3(0.06, 0.09, 0.14), 0.52);

  vec2 q = rot2(-0.56 + uSeedA.x * 0.28) * (p - off * 0.25);
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.45) : mix(surf, priCont, 0.22);

  float spacing = 0.29 - comp * 0.05;
  for (int i = -2; i <= 2; i++) {
    float fi = float(i);
    float laneY = fi * spacing + sin(uSeedB.z + fi * 1.3 + loopSin(1.0, fi) * 0.4) * 0.04;
    float shiftX = sin(fi * 2.1 + uSeedB.w) * 0.28 + loopCos(1.0, fi * 1.1) * 0.05;
    float capW = 0.42 + 0.18 * fract(sin(fi * 17.3 + uSeedC.x * 9.0) * 43758.5);
    float capH = 0.115 + 0.025 * comp;
    vec2 cp = q - vec2(shiftX, laneY);
    float dCap = sdRoundBox(cp, vec2(capW, capH), capH);

    float dSh = sdRoundBox(cp - vec2(0.02, -0.032), vec2(capW, capH), capH);
    float mSh = 1.0 - smoothstep(-0.01, 0.075 + depth * 0.045, dSh);
    col = mix(col, col * (isD > 0.5 ? 0.55 : 0.84), mSh * 0.45 * depth);

    float toneSel = mod(fi + 5.0, 4.0);
    vec3 cFill = toneSel < 0.5 ? priCol : toneSel < 1.5 ? priCont : toneSel < 2.5 ? (isD > 0.5 ? terCont : secCont) : (isD > 0.5 ? surfCont : mix(terCol, priCont, 0.42));
    float grad = smoothstep(-capW, capW, cp.x);
    cFill = mix(cFill, mix(cFill, isD > 0.5 ? vec3(1.0) : surf, 0.24), grad * 0.45);
    float mCap = 1.0 - smoothstep(-aa, aa, dCap);
    col = mix(col, cFill, mCap);

    if (abs(fi) < 1.5) {
      vec2 dotP = cp - vec2(capW - capH * 1.15, 0.0);
      float dDot = sdCircle(dotP, capH * 0.52);
      float mDot = 1.0 - smoothstep(-aa, aa, dDot);
      vec3 dotCol = toneSel < 0.5 ? (isD > 0.5 ? surf : priCont) : (isD > 0.5 ? priCol : inkCol);
      col = mix(col, dotCol, mDot * 0.92);
    }
  }

  vec2 sqP = rot2(0.32 + loopSin(1.0, 0.0) * 0.18) * (p - vec2(0.26 + uSeedB.x * 0.14, 0.30 + uSeedB.y * 0.12));
  float dSq = sdSquircle(sqP, 0.16 + comp * 0.04, 3.6);
  float mSq = 1.0 - smoothstep(-aa, aa, dSq);
  col = mix(col, isD > 0.5 ? terCol : mix(terCol, priCol, 0.25), mSq * 0.94);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'exp-nusantara-flora',
      engine: 'expressive',
      variant: 1,
      label: 'Nusantara Flora',
      subtitle: 'Tropical botanical fronds & liquid Material blobs',
      defaultSeed: 0x1e64b8,
      defaultPalette: 'pandan',
      defaultComplexity: 0.62,
      defaultRefraction: 0.48,
      defaultScale: 0.48,
      defaultAngle: 0.04,
      defaultGrain: 0.14,
      swatches: ['#A7F3B5', '#22964B', '#0A1910'],
      isNusantara: true,
    },
    chunks: ['sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  vec2 off = vec2(uSeedB.x, uSeedB.y) * 0.36;
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.30);
  vec2 q = rot2(uSeedA.x * 0.22) * (p - off * 0.18);

  vec2 b1 = vec2(-0.30, 0.38) + loopOrbit(0.04, 0.0);
  vec2 b2 = vec2(0.36, -0.06) + loopOrbit(0.04, 2.1);
  vec2 b3 = vec2(-0.18, -0.44) + loopOrbit(0.035, 4.2);
  float wobble = 0.05 * sin(q.y * 4.2 + uSeedB.z + t * 0.6) + 0.03 * cos(q.x * 3.6 - uSeedB.w);
  float dBlobA = smin(sdCircle(q - b1, 0.42 + comp * 0.08), sdCircle(q - b2, 0.46 + comp * 0.08), 0.28) + wobble;
  float dBlobB = sdCircle(q - b3, 0.44 + comp * 0.07) - wobble * 0.8;

  col = mix(col, isD > 0.5 ? priCont : secCont, (1.0 - smoothstep(-aa, aa, dBlobA)) * 0.88);
  col = mix(col, isD > 0.5 ? terCont : priCont, (1.0 - smoothstep(-aa, aa, dBlobB)) * 0.84);

  // Botanical frond spine + paired leaflets
  vec2 fq = rot2(-0.28 + loopSin(1.0, 0.0) * 0.08) * q;
  float stem = sdSegment(fq, vec2(0.0, -0.46), vec2(0.0, 0.44)) - 0.012;
  float dLeaves = stem;
  for (int i = -3; i <= 3; i++) {
    float fi = float(i);
    float ly = fi * 0.115;
    float sz = 0.145 - abs(fi) * 0.014;
    vec2 lpL = rot2(0.68) * (fq - vec2(-0.095, ly));
    vec2 lpR = rot2(-0.68) * (fq - vec2(0.095, ly + 0.04));
    dLeaves = min(dLeaves, sdVesica(lpL, sz, sz * 0.56));
    dLeaves = min(dLeaves, sdVesica(lpR, sz, sz * 0.56));
  }
  float shadow = 1.0 - smoothstep(-0.01, 0.07, dLeaves - 0.015);
  col = mix(col, col * (isD > 0.5 ? 0.55 : 0.82), shadow * 0.35 * depth);
  col = mix(col, isD > 0.5 ? priCol : mix(priCol, surf, 0.12), 1.0 - smoothstep(-aa, aa, dLeaves));
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'exp-shape-tokens',
      engine: 'expressive',
      variant: 2,
      label: 'Shape Tokens',
      subtitle: 'Scallops, clovers & expressive M3 squircles',
      defaultSeed: 0x7a42d4,
      defaultPalette: 'plum',
      defaultComplexity: 0.58,
      defaultRefraction: 0.44,
      defaultScale: 0.52,
      defaultAngle: 0.06,
      defaultGrain: 0.18,
      swatches: ['#E1BEE7', '#7B1FA2', '#38006B'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.45) : mix(surf, priCont, 0.24);

  vec2 p1 = rot2(uLoop.y * 0.16 * uExtra.w + uSeedA.x) * (p - vec2(-0.18, 0.18));
  float dScallop = sdScallop(p1, 0.28 + comp * 0.05, 10.0, 0.036);
  vec2 p2 = rot2(-uLoop.y * 0.16 * uExtra.w + uSeedA.y) * (p - vec2(0.24, -0.14));
  float dClover = sdScallop(p2, 0.25 + comp * 0.04, 4.0, 0.065);
  vec2 p3 = rot2(0.42 + loopSin(1.0, 1.2) * 0.22) * (p - vec2(-0.14, -0.28));
  float dSq = sdSquircle(p3, 0.19, 3.8);

  col = mix(col, col * (isD > 0.5 ? 0.55 : 0.84), (1.0 - smoothstep(-0.01, 0.08, dScallop)) * 0.35 * depth);
  col = mix(col, isD > 0.5 ? priCont : secCont, 1.0 - smoothstep(-aa, aa, dScallop));
  col = mix(col, col * (isD > 0.5 ? 0.55 : 0.84), (1.0 - smoothstep(-0.01, 0.08, dClover)) * 0.35 * depth);
  col = mix(col, priCol, 1.0 - smoothstep(-aa, aa, dClover));
  col = mix(col, isD > 0.5 ? terCol : mix(terCol, priCont, 0.32), 1.0 - smoothstep(-aa, aa, dSq));
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'exp-metaball-ink',
      engine: 'expressive',
      variant: 3,
      label: 'Metaball Ink',
      subtitle: 'Organic bridges, ink drops & graphic rings',
      defaultSeed: 0x3b3b42,
      defaultPalette: 'mono',
      defaultComplexity: 0.64,
      defaultRefraction: 0.60,
      defaultScale: 0.50,
      defaultAngle: 0.02,
      defaultGrain: 0.22,
      swatches: ['#E4E6E8', '#52565E', '#181A1F'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  vec3 col = isD > 0.5 ? surf : mix(surf, surfLow, 0.55);

  float d = 10.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float ang = fi * 1.0472 + uSeedB.z + uLoop.y * uExtra.w * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0) * 0.5;
    float rad = 0.16 + 0.16 * hash21(vec2(fi, uSeedC.x));
    vec2 c = vec2(cos(ang), sin(ang)) * rad + vec2(uSeedB.x, uSeedB.y) * 0.25;
    float r = 0.11 + 0.06 * hash21(vec2(fi + 3.0, uSeedC.y)) + comp * 0.03;
    d = smin(d, sdCircle(p - c, r), 0.16 + depth * 0.09);
  }
  float mFill = 1.0 - smoothstep(-aa, aa, d);
  float mRing1 = 1.0 - smoothstep(0.0, aa * 2.4, abs(d - 0.065));
  float mRing2 = 1.0 - smoothstep(0.0, aa * 2.0, abs(d - 0.135));

  col = mix(col, isD > 0.5 ? priCol : mix(priCol, vec3(0.06, 0.07, 0.09), 0.55), mFill);
  col = mix(col, terCol, mRing1 * 0.72);
  col = mix(col, outVar, mRing2 * 0.45);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'exp-pixel-sweep',
      engine: 'expressive',
      variant: 4,
      label: 'Pixel Sweep',
      subtitle: 'Sweeping radial pastel fans & tonal wedges',
      defaultSeed: 0x84c270,
      defaultPalette: 'mint',
      defaultComplexity: 0.50,
      defaultRefraction: 0.56,
      defaultScale: 0.50,
      defaultAngle: 0.12,
      defaultGrain: 0.12,
      swatches: ['#B9F6CA', '#00897B', '#004D40'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 c = vec2(-0.18 + uSeedB.x * 0.2, -0.22 + uSeedB.y * 0.2) + loopOrbit(0.03, 0.0);
  vec2 q = p - c;
  float a = atan(q.y, q.x) + uSeedA.x * 0.35 + loopSin(1.0, 0.0) * 0.22;
  float r = length(q);
  float sectors = 5.0 + floor(comp * 5.0);
  float sectorId = floor((a + PI) / TAU * sectors);
  float localA = fract((a + PI) / TAU * sectors);

  float shade = smoothstep(0.0, 0.95, localA);
  vec3 t0 = isD > 0.5 ? surfLow : surf;
  vec3 t1 = isD > 0.5 ? priCont : secCont;
  vec3 t2 = priCol;
  vec3 t3 = terCol;
  float m = mod(sectorId, 4.0);
  vec3 fanCol = m < 0.5 ? mix(t0, t1, shade) : m < 1.5 ? mix(t1, t2, shade) : m < 2.5 ? mix(t2, t3, shade) : mix(t3, t1, shade);

  float arcGlow = smoothstep(0.35, 0.92, r) * (0.18 + 0.16 * depth);
  vec3 col = mix(fanCol, mix(fanCol, isD > 0.5 ? surf : vec3(1.0), 0.32), arcGlow);
  return clamp(col, 0.0, 1.0);
`,
  },
];
