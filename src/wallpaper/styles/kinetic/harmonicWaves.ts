import { WallpaperStyleModule } from '../../types';

export const KINETIC_HARMONIC_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'kin-gamelan-resonance',
      engine: 'kinetic',
      variant: 0,
      label: 'Gamelan Waves',
      subtitle: 'Interfering bronze gong standing-wave ripples',
      defaultSeed: 0xb45309,
      defaultPalette: 'sogan',
      defaultComplexity: 0.62,
      defaultRefraction: 0.76,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
      isNusantara: true,
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float freq = 22.0 + comp * 24.0;
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float ang = fi * 1.5708 + uSeedA.x * 0.4;
    vec2 src = vec2(cos(ang), sin(ang)) * 0.28;
    float d = length(p - src);
    sum += sin(d * freq - uLoop.y * 2.0 * uExtra.w + fi * 0.8) / (1.0 + d * 2.5);
  }
  float crest = smoothstep(0.2, 1.35, abs(sum));
  vec3 bronze = mix(isD > 0.5 ? surf : priCont, priCol, 0.5 + 0.5 * clamp(sum * 0.55, -1.0, 1.0));
  vec3 goldRing = mix(terCol, vec3(1.0, 0.92, 0.70), 0.55);
  vec3 col = mix(bronze, goldRing, pow(crest, 2.0) * (0.55 + 0.4 * depth));
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'kin-tari-saman',
      engine: 'kinetic',
      variant: 1,
      label: 'Tari Saman',
      subtitle: 'Acehnese rhythmic choreography wave bars & gold trim',
      defaultSeed: 0x9f1239,
      defaultPalette: 'songket',
      defaultComplexity: 0.60,
      defaultRefraction: 0.70,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#F6C96E', '#B91C47', '#1C0910'],
      isNusantara: true,
    },
    chunks: ['sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? surf : mix(surf, priCont, 0.25);

  float cols = 9.0 + floor(comp * 8.0);
  float cx = floor(p.x * cols);
  float fx = fract(p.x * cols) - 0.5;
  float phase = cx * 0.55 + uLoop.y * uExtra.w;
  float h = 0.22 + 0.16 * sin(phase) + 0.06 * cos(phase * 2.0);
  float yShift = 0.10 * cos(phase);

  float dBar = sdRoundBox(vec2(fx / cols, p.y - yShift), vec2(0.36 / cols, h), 0.30 / cols);
  float mBar = 1.0 - smoothstep(-aa, aa, dBar);
  float beat = 0.5 + 0.5 * sin(phase);
  vec3 barCol = mix(priCol, terCol, beat * (0.65 + 0.3 * depth));
  col = mix(col, barCol, mBar * 0.94);

  float accentDot = 1.0 - smoothstep(-aa, aa, sdCircle(vec2(fx / cols, p.y - (yShift + h + 0.045)), 0.014));
  col = mix(col, isD > 0.5 ? vec3(0.98, 0.92, 0.74) : priCol, accentDot * 0.9);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'kin-moire-lattice',
      engine: 'kinetic',
      variant: 2,
      label: 'Moiré Interference',
      subtitle: 'Dual rotating optical gratings & shimmering beats',
      defaultSeed: 0x3b82f6,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.64,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#93C5FD', '#3B82F6', '#0A1328'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float freq = 26.0 + comp * 24.0;
  vec2 q1 = rot2(0.18 + loopSin(1.0, 0.0) * 0.16) * p;
  vec2 q2 = rot2(-0.18 - loopSin(1.0, 0.0) * 0.16) * (p - vec2(0.08, 0.04));

  float g1 = 0.5 + 0.5 * sin(length(q1) * freq + q1.x * 8.0);
  float g2 = 0.5 + 0.5 * sin(length(q2) * freq - q2.y * 8.0);
  float beat = g1 * g2;

  vec3 col = mix(isD > 0.5 ? surf : priCont, priCol, smoothstep(0.15, 0.85, beat));
  col = mix(col, terCol, pow(beat, 3.0) * (0.55 + 0.35 * depth));
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'kin-lissajous-silk',
      engine: 'kinetic',
      variant: 3,
      label: 'Lissajous Loom',
      subtitle: 'Harmonic parametric phase ribbons & luminous trails',
      defaultSeed: 0x9333ea,
      defaultPalette: 'plum',
      defaultComplexity: 0.58,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#E9D5FF', '#A855F7', '#170B24'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.25);

  float fA = 3.0 + floor(comp * 2.0);
  float fB = 2.0 + floor(comp * 3.0);
  float minD = 10.0;
  for (int i = 0; i < 24; i++) {
    float s = float(i) / 24.0 * TAU;
    vec2 pt = vec2(sin(s * fA + uLoop.y * uExtra.w), sin(s * fB + 0.7854)) * 0.36;
    minD = min(minD, length(p - pt));
  }
  float glow = exp(-minD * (14.0 - depth * 5.0));
  float core = exp(-minD * 45.0);
  col += priCol * glow * 0.85 + mix(terCol, vec3(1.0), 0.55) * core * 0.72;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'kin-sound-contours',
      engine: 'kinetic',
      variant: 4,
      label: 'Chladni Plates',
      subtitle: 'Acoustic nodal resonance geometry & fine metallic dust',
      defaultSeed: 0x14b8a6,
      defaultPalette: 'mint',
      defaultComplexity: 0.62,
      defaultRefraction: 0.72,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#99F6E4', '#14B8A6', '#091918'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float m = 3.0 + floor(comp * 4.0);
  float n = 5.0 + floor(uSeedC.x * 4.0);
  vec2 q = (p + 0.5) * PI;
  float morph = loopSin(1.0, 0.0) * 0.45;
  float val = cos(n * q.x) * cos(m * q.y) - cos(m * q.x + morph) * cos(n * q.y - morph);
  float nodal = exp(-abs(val) * (9.0 + depth * 12.0));
  float subWave = 0.5 + 0.5 * sin(val * 12.0);

  vec3 col = mix(isD > 0.5 ? surf : priCont, isD > 0.5 ? surfLow : surf, subWave * 0.4);
  col = mix(col, priCol, smoothstep(0.18, 0.85, nodal) * 0.85);
  col += mix(terCol, vec3(0.98), 0.55) * pow(nodal, 2.5) * (0.6 + 0.35 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
];
