import { WallpaperStyleModule } from '../../types';

export const EXPRESSIVE_GRAPHIC_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'exp-monolith-slab',
      engine: 'expressive',
      variant: 5,
      label: 'Monolith Slab',
      subtitle: 'Cantilevered tonal slabs & solar eclipse orb',
      defaultSeed: 0xd65e32,
      defaultPalette: 'terra',
      defaultComplexity: 0.54,
      defaultRefraction: 0.62,
      defaultScale: 0.52,
      defaultAngle: 0.05,
      defaultGrain: 0.18,
      swatches: ['#FFCCBC', '#D84315', '#4E1806'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.25);

  vec2 sunC = vec2(0.16, 0.24) + loopOrbit(0.03, 0.0);
  float dSun = sdCircle(p - sunC, 0.22 + comp * 0.04);
  col += mix(terCol, vec3(1.0, 0.9, 0.78), 0.35) * exp(-max(dSun, 0.0) * 6.0) * 0.45 * depth;
  col = mix(col, terCol, 1.0 - smoothstep(-aa, aa, dSun));

  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 sp = rot2(-0.18 + fi * 0.14 + uSeedA.x * 0.1) * (p - vec2(-0.12 + fi * 0.14, -0.26 + fi * 0.14));
    float dSlab = sdRoundBox(sp, vec2(0.46 - fi * 0.06, 0.095 + fi * 0.015), 0.03);
    float mSh = 1.0 - smoothstep(-0.01, 0.08, sdRoundBox(sp - vec2(0.02, -0.03), vec2(0.46 - fi * 0.06, 0.095 + fi * 0.015), 0.03));
    col = mix(col, col * (isD > 0.5 ? 0.48 : 0.80), mSh * 0.5 * depth);
    vec3 sCol = i == 0 ? (isD > 0.5 ? surfCont : priCont) : i == 1 ? priCol : (isD > 0.5 ? priCont : secCont);
    col = mix(col, sCol, 1.0 - smoothstep(-aa, aa, dSlab));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'exp-kinetic-ribbons',
      engine: 'expressive',
      variant: 6,
      label: 'Kinetic Ribbons',
      subtitle: 'Interlocking M3 expressive S-ribbons & tonal depth',
      defaultSeed: 0x2563eb,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.58,
      defaultRefraction: 0.64,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.14,
      swatches: ['#93C5FD', '#3B82F6', '#0A1328'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.45) : mix(surf, priCont, 0.24);

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float wave = sin(p.y * (3.6 + comp * 2.2) + fi * 1.4 + uSeedB.z + loopSin(1.0, fi) * 0.6) * 0.18;
    float cx = -0.32 + fi * 0.21 + wave;
    float w = 0.075 + 0.015 * sin(p.y * 4.0 + fi);
    float d = abs(p.x - cx) - w;
    float sh = 1.0 - smoothstep(-0.01, 0.06, abs(p.x - cx - 0.025) - w);
    col = mix(col, col * (isD > 0.5 ? 0.55 : 0.82), sh * 0.4 * depth);
    vec3 rCol = i == 0 ? priCont : i == 1 ? priCol : i == 2 ? (isD > 0.5 ? terCont : secCont) : terCol;
    float grad = 0.5 + 0.5 * sin(p.y * 3.0 + fi);
    col = mix(col, mix(rCol, isD > 0.5 ? vec3(0.98) : surf, grad * 0.2), 1.0 - smoothstep(-aa, aa, d));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'exp-bento-grid',
      engine: 'expressive',
      variant: 7,
      label: 'Bento Modular',
      subtitle: 'Rounded Android 17 widget cards & tonal accents',
      defaultSeed: 0x0d9488,
      defaultPalette: 'mint',
      defaultComplexity: 0.56,
      defaultRefraction: 0.52,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#99F6E4', '#14B8A6', '#091918'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(uSeedA.x * 0.12) * p;
  float scale = 2.6 + comp * 2.0;
  vec2 g = q * scale + uSeedB.xy;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash21(id);
  float rad = h > 0.65 ? 0.40 : 0.16;
  float d = sdRoundBox(f, vec2(0.41), rad);
  float inner = sdCircle(f - loopOrbit(0.08, h * TAU), 0.14);

  vec3 col = isD > 0.5 ? surf : mix(surf, surfLow, 0.5);
  vec3 tileCol = h < 0.28 ? priCol : h < 0.58 ? priCont : h < 0.82 ? (isD > 0.5 ? surfCont : secCont) : terCol;
  col = mix(col, tileCol, 1.0 - smoothstep(-aa * scale, aa * scale, d));
  if (h > 0.45 && h < 0.82) {
    col = mix(col, isD > 0.5 ? surf : priCol, (1.0 - smoothstep(-aa * scale, aa * scale, inner)) * 0.72 * depth);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'exp-duo-pill-arc',
      engine: 'expressive',
      variant: 8,
      label: 'Tonal Orbitals',
      subtitle: 'Nested geometric arcs, stadium pills & micro dots',
      defaultSeed: 0x9333ea,
      defaultPalette: 'plum',
      defaultComplexity: 0.58,
      defaultRefraction: 0.56,
      defaultScale: 0.50,
      defaultAngle: 0.06,
      defaultGrain: 0.15,
      swatches: ['#E9D5FF', '#A855F7', '#170B24'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.45) : mix(surf, priCont, 0.25);

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float rad = 0.14 + fi * 0.115;
    vec2 rp = rot2(uLoop.y * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0) * 0.25 * uExtra.w + fi * 1.2 + uSeedB.z) * p;
    float ang = atan(rp.y, rp.x);
    float arcMask = smoothstep(-0.2, 0.0, sin(ang * (1.0 + floor(comp * 2.0)) + fi));
    float dRing = abs(length(rp) - rad) - (0.022 + 0.008 * depth);
    float mRing = (1.0 - smoothstep(-aa, aa, dRing)) * arcMask;
    vec3 rCol = i == 0 ? terCol : i == 1 ? priCol : i == 2 ? priCont : secCont;
    col = mix(col, rCol, mRing * 0.92);

    vec2 orb = vec2(cos(uLoop.y * uExtra.w + fi * 1.6), sin(uLoop.y * uExtra.w + fi * 1.6)) * rad;
    float dDot = sdCircle(p - orb, 0.032);
    col = mix(col, isD > 0.5 ? vec3(0.97) : priCol, (1.0 - smoothstep(-aa, aa, dDot)) * 0.9);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'exp-confetti-burst',
      engine: 'expressive',
      variant: 9,
      label: 'Tactile Tokens',
      subtitle: 'Floating Material 3 capsules, stars & pills',
      defaultSeed: 0xea580c,
      defaultPalette: 'terra',
      defaultComplexity: 0.60,
      defaultRefraction: 0.58,
      defaultScale: 0.50,
      defaultAngle: 0.05,
      defaultGrain: 0.16,
      swatches: ['#FDBA74', '#EA580C', '#1E0F0A'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.55) : mix(surf, priCont, 0.22);

  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    vec2 center = vec2(hash21(vec2(fi, 1.7)) - 0.5, hash21(vec2(fi, 8.3)) - 0.5) * vec2(0.75, 0.85);
    center += loopOrbit(0.035, fi * 0.8);
    vec2 qp = rot2(fi * 0.9 + uSeedA.x + loopSin(1.0, fi) * 0.25) * (p - center);
    float d;
    if (mod(fi, 3.0) < 0.5) {
      d = sdRoundBox(qp, vec2(0.11 + comp * 0.03, 0.045), 0.045);
    } else if (mod(fi, 3.0) < 1.5) {
      d = sdScallop(qp, 0.075 + comp * 0.02, 6.0, 0.018);
    } else {
      d = sdSquircle(qp, 0.08 + comp * 0.02, 3.5);
    }
    float sh = 1.0 - smoothstep(-0.01, 0.06, d - 0.008);
    col = mix(col, col * (isD > 0.5 ? 0.55 : 0.84), sh * 0.32 * depth);
    vec3 tCol = mod(fi, 4.0) < 0.5 ? priCol : mod(fi, 4.0) < 1.5 ? terCol : mod(fi, 4.0) < 2.5 ? priCont : secCont;
    col = mix(col, tCol, 1.0 - smoothstep(-aa, aa, d));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
];
