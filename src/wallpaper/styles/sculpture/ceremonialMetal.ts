import { WallpaperStyleModule } from '../../types';

export const SCULPTURE_CEREMONIAL_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'scl-keris-pamor',
      engine: 'sculpture',
      variant: 5,
      label: 'Keris Pamor',
      subtitle: 'Meteoritic nickel-steel Javanese damascus waves & sheen',
      defaultSeed: 0x334155,
      defaultPalette: 'mono',
      defaultComplexity: 0.66,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#D4D4D8', '#71717A', '#111113'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float luk = sin(p.y * (5.5 + comp * 3.0) + loopSin(1.0, 0.0) * 0.35) * 0.095;
  vec2 q = vec2(p.x - luk, p.y);
  float bladeDist = abs(q.x) * (1.0 + smoothstep(-0.45, 0.45, q.y) * 1.4);

  vec2 w = vec2(fbm2(q * 7.0 + uSeedB.xy), fbm2(q * 7.0 + vec2(4.1, 2.3)));
  float damascus = sin((bladeDist * 42.0 + w.x * 6.5) * (1.0 + comp * 0.4));
  float nickelVein = smoothstep(0.55, 0.94, abs(damascus));

  vec3 steel = isD > 0.5 ? mix(surf, surfCont, 0.55) : mix(surfCont, priCont, 0.42);
  vec3 silver = isD > 0.5 ? mix(priCol, vec3(0.95, 0.97, 1.0), 0.65) : mix(surf, vec3(0.98, 0.99, 1.0), 0.72);
  float ridge = exp(-abs(q.x) * 16.0);
  float glint = 0.75 + 0.25 * sin(q.y * 8.0 + uLoop.y * uExtra.w);

  vec3 col = mix(steel, silver * glint, nickelVein * (0.65 + 0.28 * depth));
  col += silver * ridge * 0.38 * depth;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'scl-gong-gamelan',
      engine: 'sculpture',
      variant: 6,
      label: 'Bronze Gong',
      subtitle: 'Hand-hammered Javanese brass boss & warm lathe rings',
      defaultSeed: 0xa1622c,
      defaultPalette: 'sogan',
      defaultComplexity: 0.58,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float r = length(p);
  float a = atan(p.y, p.x);

  float boss = smoothstep(0.24, 0.04, r);
  float lathe = 0.5 + 0.5 * sin(r * (85.0 + comp * 55.0));
  float hammer = vnoise(vec2(a * 16.0, r * 24.0));
  float aniso = pow(abs(sin(a * 2.0 + 0.7 + loopSin(1.0, 0.0) * 0.4)), 2.6);

  vec3 darkBronze = isD > 0.5 ? mix(surf, priCont, 0.45) : mix(priCol, surfLow, 0.35);
  vec3 goldBronze = mix(terCol, vec3(1.0, 0.92, 0.68), 0.55);
  vec3 col = mix(darkBronze, goldBronze, clamp(aniso * 0.65 + boss * 0.55, 0.0, 1.0));
  col *= 0.86 + 0.14 * lathe + 0.08 * hammer;
  float rimRing = exp(-abs(r - 0.38) * 32.0);
  col += goldBronze * rimRing * 0.42 * depth;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'scl-jade-carving',
      engine: 'sculpture',
      variant: 7,
      label: 'Nephrite Jade',
      subtitle: 'Subsurface backlit emerald jade relief & silky polish',
      defaultSeed: 0x15803d,
      defaultPalette: 'pandan',
      defaultComplexity: 0.58,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#A7F3B5', '#22964B', '#0A1910'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p * (2.2 + comp * 1.4) + loopOrbit(0.08, 0.0);
  float h = fbm2(q);
  float hx = fbm2(q + vec2(0.04, 0.0)) - h;
  float hy = fbm2(q + vec2(0.0, 0.04)) - h;
  vec3 n = normalize(vec3(-hx * 10.0, -hy * 10.0, 1.0));
  float sss = pow(clamp(h, 0.0, 1.0), 1.6) * (0.45 + 0.55 * depth);

  vec3 deepJade = isD > 0.5 ? surf : mix(priCol, surfLow, 0.35);
  vec3 brightJade = mix(priCol, terCol, 0.55);
  vec3 col = mix(deepJade, brightJade, sss);
  float spec = pow(max(dot(n, normalize(vec3(0.45, 0.75, 0.65))), 0.0), 28.0);
  col += mix(terCol, vec3(0.95, 1.0, 0.96), 0.6) * spec * 0.55;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'scl-anodized-wave',
      engine: 'sculpture',
      variant: 8,
      label: 'Titanium Flutes',
      subtitle: 'CNC-milled metallic ridges & anisotropic light sweep',
      defaultSeed: 0x0e7490,
      defaultPalette: 'banda',
      defaultComplexity: 0.62,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#7CE8E2', '#0891B2', '#06191F'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float ribs = 14.0 + comp * 18.0;
  float phase = p.y * ribs + sin(p.x * 4.0 + loopSin(1.0, 0.0) * 0.8) * 2.2;
  float slope = cos(phase);
  vec3 n = normalize(vec3(0.15, slope * 0.75 * depth, 1.0));
  vec3 lightDir = normalize(vec3(0.35 + loopCos(1.0, 0.0) * 0.45, 0.65, 0.7));
  float diff = clamp(dot(n, lightDir), 0.0, 1.0);
  float spec = pow(max(dot(reflect(-lightDir, n), vec3(0.0, 0.0, 1.0)), 0.0), 22.0);

  vec3 col = mix(isD > 0.5 ? surf : priCont, priCol, 0.25 + 0.68 * diff);
  col += mix(terCol, vec3(0.96, 0.99, 1.0), 0.55) * spec * 0.65;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'scl-basalt-columns',
      engine: 'sculpture',
      variant: 9,
      label: 'Basalt Hexagons',
      subtitle: 'Volcanic hexagonal prism pillars & moody side illumination',
      defaultSeed: 0x52525b,
      defaultPalette: 'mono',
      defaultComplexity: 0.64,
      defaultRefraction: 0.72,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#D4D4D8', '#71717A', '#111113'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float scale = 4.5 + comp * 4.5;
  vec2 q = p * scale;
  vec2 s = vec2(1.0, 1.7320508);
  vec2 a = mod(q, s) - s * 0.5;
  vec2 b = mod(q - s * 0.5, s) - s * 0.5;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  vec2 id = q - gv;

  float hexD = max(abs(gv.x), dot(abs(gv), normalize(s)));
  float edge = smoothstep(0.46, 0.50, hexD);
  float h = hash21(floor(id * 2.0 + 0.5));
  float pulse = 0.5 + 0.5 * loopSin(1.0, h * TAU);
  float elev = mix(h, pulse, 0.35);

  vec3 darkRock = isD > 0.5 ? surf : mix(priCol, surfLow, 0.45);
  vec3 litTop = isD > 0.5 ? mix(priCont, priCol, elev) : mix(surf, priCont, elev);
  vec3 col = mix(darkRock, litTop, 0.35 + 0.65 * elev);
  col = mix(col, isD > 0.5 ? surf * 0.4 : priCol * 0.45, edge * (0.65 + 0.3 * depth));
  return clamp(col, 0.0, 1.0);
`,
  },
];
