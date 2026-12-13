import { WallpaperStyleModule } from '../../types';

/**
 * Generative Atelier Pack B (variants 5..9):
 * Flagship studio ribbon synthesis, crystalline mineral geodes, sumi-gold calligraphy,
 * volumetric deep-nebula forge, and N-fold optical kaleidoscope jewels.
 */
export const ATELIER_ABSTRACT_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'atl-chromatic-silk',
      engine: 'atelier',
      variant: 5,
      label: 'Chromatic Silk',
      subtitle: 'Swooping iridescent 3D velvet ribbons with pearl specular highlights',
      defaultSeed: 0xec4899,
      defaultPalette: 'songket',
      defaultComplexity: 0.65,
      defaultRefraction: 0.88,
      defaultScale: 0.50,
      defaultAngle: 0.06,
      defaultGrain: 0.11,
      swatches: ['#F472B6', '#FBBF24', '#160B18'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 col = isD > 0.5
    ? mix(surfLow * 0.42, priCont * 0.38, smoothstep(-0.6, 0.65, p.y))
    : mix(surf, priCont * 0.48, smoothstep(-0.6, 0.65, p.y));

  // Compose 6 sculpted overlapping S-curve silk ribbons driven by seed harmonics
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float phase = uSeedB.z * 2.5 + fi * 1.18 + loopCos(1.0, fi * 0.5) * 0.16;
    float tilt = (uSeedA.x - 0.5) * 0.7 + (fi - 2.5) * 0.14;
    vec2 rp = rot2(tilt) * p;

    float wave = sin(rp.x * (2.6 + comp * 1.8 + fi * 0.25) + phase) * (0.16 + 0.06 * sin(fi * 2.1 + uSeedB.w));
    float width = 0.075 + 0.045 * cos(rp.x * 2.1 + fi * 1.7 + uSeedC.x * 3.0);
    float d = rp.y - (wave + (fi - 2.5) * 0.085);
    float normY = d / max(width, 0.02);

    if (abs(normY) < 1.35) {
      float body = 1.0 - smoothstep(0.72, 1.06, abs(normY));
      float shade = sqrt(max(0.0, 1.0 - clamp(normY * normY, 0.0, 1.0)));
      float fold = 0.5 + 0.5 * sin(rp.x * 6.0 + normY * 2.2 + phase);
      float spec = pow(max(0.0, 1.0 - abs(normY - 0.32)), 10.0) * (0.55 + 0.45 * fold);
      float rim = pow(1.0 - shade, 2.8) * body;

      vec3 ribbonBase = mix(priCol, terCol, fract(fi * 0.23 + uSeedC.y));
      vec3 irid = spectralTint(fi * 0.16 + rp.x * 0.45 + shade * 0.3);
      vec3 lit = mix(ribbonBase * (0.28 + 0.72 * shade), irid, 0.24 * depth);
      lit += mix(vec3(1.0), irid, 0.4) * spec * (0.65 + 0.38 * depth);
      lit += mix(terCol, vec3(1.0), 0.55) * rim * 0.45;
      col = mix(col, lit, body * (0.76 + 0.18 * shade));
    }
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'atl-crystalline-geode',
      engine: 'atelier',
      variant: 6,
      label: 'Crystalline Geode',
      subtitle: 'Cleaved Voronoi mineral facets with prismatic internal caustic cores',
      defaultSeed: 0x6366f1,
      defaultPalette: 'indigo',
      defaultComplexity: 0.68,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#818CF8', '#38BDF8', '#0D0E24'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float cellScale = 3.2 + comp * 3.8;
  vec2 gp = p * cellScale + vec2(uSeedB.x, uSeedB.y) * 3.0;
  float phaseA = uSeedB.z * TAU + uLoop.y * uExtra.w;

  // Dual-scale Voronoi crystal facet network
  vec2 v1 = voronoi2(gp, phaseA);
  vec2 v2 = voronoi2(gp * 1.9 + vec2(3.7, -2.1), -phaseA);
  float edge1 = v1.y - v1.x;
  float edge2 = v2.y - v2.x;

  // Facet bevel gradient for metallic-glass crystal reflection
  vec2 eps = vec2(0.03, 0.0);
  float ex = (voronoi2(gp + eps.xy, phaseA).x - v1.x);
  float ey = (voronoi2(gp + eps.yx, phaseA).x - v1.x);
  vec3 nrm = normalize(vec3(-ex * 9.0, -ey * 9.0, 0.85));
  vec3 lDir = normalize(vec3(cos(uGenomeB.x), sin(uGenomeB.x), 0.72));
  float ndl = max(dot(nrm, lDir), 0.0);
  float spec = pow(max(dot(reflect(-lDir, nrm), vec3(0.0, 0.0, 1.0)), 0.0), 22.0);

  vec3 facetCol = mix(isD > 0.5 ? surfLow * 0.45 : surf, priCont, smoothstep(0.05, 0.75, v1.x));
  facetCol = mix(facetCol, priCol, smoothstep(0.15, 0.72, ndl));
  facetCol = mix(facetCol, terCol, smoothstep(0.2, 0.85, v2.x) * 0.42);

  // Chromatic cleavage seams & glowing crystalline core
  float seam = smoothstep(0.085, 0.008, edge1);
  float microSeam = smoothstep(0.06, 0.006, edge2);
  vec3 col = facetCol * (0.45 + 0.65 * ndl);
  col += mix(priCol, spectralTint(v1.x + depth * 0.4), 0.48) * spec * (0.62 + 0.45 * depth);
  col += mix(terCol, vec3(1.0, 0.96, 0.90), 0.55) * (seam * 0.68 + microSeam * 0.25) * (0.55 + 0.45 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'atl-ink-calligraphy',
      engine: 'atelier',
      variant: 7,
      label: 'Sumi & Gold Ink',
      subtitle: 'Algorithmic dry-brush calligraphic sweeps & scattered kintsugi leaf',
      defaultSeed: 0xd97706,
      defaultPalette: 'sogan',
      defaultComplexity: 0.62,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.18,
      swatches: ['#F59E0B', '#78350F', '#18120C'],
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  // Washi / handmade paper fiber ground
  float fiber = fbm2(p * 18.0 + vec2(uSeedB.x * 5.0, uSeedB.y * 5.0));
  vec3 paper = isD > 0.5
    ? mix(surfLow * 0.55, surf * 0.75, fiber)
    : mix(surf, surfCont * 0.92, fiber * 0.65);

  vec3 col = paper;
  vec3 inkTone = isD > 0.5 ? mix(priCol, terCol, 0.35) : mix(surfLow * 0.22, priCont * 0.45, 0.5);

  // 4 sweeping calligraphic dry-brush arcs generated uniquely from seed
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float ang = uSeedA.x * TAU + fi * 1.42 + loopSin(1.0, fi) * 0.05;
    vec2 sp = rot2(ang) * (p - vec2(sin(fi * 2.3 + uSeedB.z) * 0.18, cos(fi * 1.9 + uSeedB.w) * 0.22));
    float arc = sp.y - sin(sp.x * (3.2 + fi * 0.9) + uSeedB.z) * (0.12 + 0.04 * fi);
    float bristle = fbm2(vec2(sp.x * (10.0 + comp * 8.0), sp.y * 42.0 + fi * 7.0));
    float strokeW = (0.045 + 0.035 * cos(sp.x * 2.8)) * (1.0 - smoothstep(0.32, 0.55, abs(sp.x)));
    float ink = smoothstep(strokeW + 0.015, strokeW * 0.25, abs(arc)) * smoothstep(0.22, 0.62, bristle);
    vec3 strokeCol = mod(fi, 2.0) < 0.5 ? inkTone : mix(priCol, terCol, 0.48);
    col = mix(col, strokeCol, ink * (0.78 - fi * 0.08));
  }

  // Scattered kintsugi gold-leaf flakes drifting across the canvas
  vec2 kg = floor(p * (9.0 + comp * 5.0));
  vec2 kf = fract(p * (9.0 + comp * 5.0)) - 0.5;
  float kh = hash21(kg + floor(uSeedB.z * 11.0));
  if (kh > 0.82) {
    float flake = smoothstep(0.22, 0.05, length(kf * vec2(1.4, 0.85)) + (fbm2(p * 24.0) - 0.5) * 0.16);
    vec3 gold = mix(terCol, vec3(1.0, 0.88, 0.54), 0.72);
    col = mix(col, gold, flake * (0.65 + 0.35 * depth));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'atl-nebula-forge',
      engine: 'atelier',
      variant: 8,
      label: 'Deep Nebula Forge',
      subtitle: 'Volumetric emission pillars, absorption dust lanes & binary star cluster',
      defaultSeed: 0x2563eb,
      defaultPalette: 'banda',
      defaultComplexity: 0.72,
      defaultRefraction: 0.85,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.14,
      swatches: ['#60A5FA', '#F472B6', '#050914'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 drift = loopOrbit(0.08, uSeedB.z);
  vec2 np = rot2(uSeedA.x * 1.4) * p;

  // Volumetric 3-step nebula emission + dark dust absorption
  vec3 col = isD > 0.5 ? surfLow * 0.32 : surf * 0.86;
  vec2 w = vec2(fbm2(np * 2.2 + vec2(uSeedB.x, uSeedB.y) + drift), fbm2(np * 2.2 + vec2(4.2, -3.1) - drift));
  float emitA = fbm2(np * (2.6 + comp * 1.5) + w * 1.85);
  float emitB = ridgedFbm(np * (2.1 + comp * 1.2) - w * 1.45 + vec2(2.3, 5.1));
  float dustLane = smoothstep(0.46, 0.78, fbm2(np * 3.8 + w * 2.2 + vec2(7.1, 1.4)));

  col += priCol * pow(emitA, 2.2) * (isD > 0.5 ? 1.15 : 0.65);
  col += terCol * pow(emitB, 2.0) * (isD > 0.5 ? 0.95 : 0.55) * (0.65 + 0.45 * depth);
  col += mix(priCol, vec3(1.0, 0.85, 0.92), 0.5) * smoothstep(0.55, 0.92, emitA * emitB * 1.6) * 0.72;
  // Carving dark molecular pillar silhouettes
  col *= 1.0 - dustLane * (isD > 0.5 ? 0.62 : 0.25);

  // Crisp binary hero stars with optical 4-point diffraction spikes
  vec2 s1 = vec2(-0.14 + uSeedB.x * 0.18, 0.12 + uSeedB.y * 0.18);
  vec2 s2 = vec2(0.16 - uSeedB.y * 0.18, -0.10 - uSeedB.x * 0.16);
  col += mix(vec3(1.0), priCol, 0.25) * starSpike(p - s1, 0.016) * (0.75 + 0.35 * depth);
  col += mix(vec3(1.0, 0.94, 0.82), terCol, 0.3) * starSpike(p - s2, 0.012) * 0.68;

  // Fine background star dust
  vec2 sg = floor(p * 36.0);
  float sh = hash21(sg + floor(uSeedB.z * 9.0));
  if (sh > 0.94) {
    float dStar = exp(-length(fract(p * 36.0) - 0.5) * 16.0);
    col += vec3(0.95, 0.97, 1.0) * dStar * (isD > 0.5 ? 0.75 : 0.3);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'atl-kaleido-jewel',
      engine: 'atelier',
      variant: 9,
      label: 'Kaleido Jewel',
      subtitle: 'N-fold dihedral optical kaleidoscope & spectral gem dispersion',
      defaultSeed: 0x14b8a6,
      defaultPalette: 'mint',
      defaultComplexity: 0.70,
      defaultRefraction: 0.90,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.10,
      swatches: ['#5EEAD4', '#38BDF8', '#071B1A'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  // Seed picks 5, 6, 8, 10, or 12-fold optical mirror kaleidoscope
  float kIdx = floor(fract(uSeedC.y * 11.7) * 5.0);
  float nFold = kIdx < 0.5 ? 5.0 : (kIdx < 1.5 ? 6.0 : (kIdx < 2.5 ? 8.0 : (kIdx < 3.5 ? 10.0 : 12.0)));

  vec2 q = rot2(uSeedA.x + loopSin(1.0, 0.0) * 0.14) * p;
  float r = length(q);
  float a = atan(q.y, q.x);
  float sector = TAU / nFold;
  a = abs(mod(a + sector * 0.5, sector) - sector * 0.5);
  vec2 kp = vec2(cos(a), sin(a)) * r;

  // Jewel-cut prismatic facets inside the mirror wedge
  vec2 fp = kp * (3.6 + comp * 2.8) + vec2(uSeedB.x, uSeedB.y) * 1.8;
  float f1 = sin(fp.x * 2.6 + cos(fp.y * 2.4 + uSeedB.z * 3.0));
  float f2 = cos(length(fp - vec2(0.8, 0.3)) * 4.2 - uSeedB.w * 3.0);
  float facet = abs(f1 * f2);
  float bevel = smoothstep(0.14, 0.01, abs(f1 - f2));

  vec3 prism = spectralTint(facet * 0.85 + r * 0.9 + depth * 0.35);
  vec3 jewel = mix(priCont, priCol, smoothstep(0.1, 0.85, facet));
  jewel = mix(jewel, terCol, smoothstep(0.35, 0.92, abs(f2)) * 0.55);
  jewel = mix(jewel, prism, 0.28 + 0.34 * depth);

  vec3 col = mix(isD > 0.5 ? surfLow * 0.4 : surf, jewel, 0.72 + 0.24 * exp(-r * 1.4));
  col += mix(vec3(1.0), prism, 0.45) * bevel * (0.55 + 0.45 * depth);
  // Central diamond starburst
  col += mix(vec3(1.0), terCol, 0.3) * starSpike(q, 0.025) * 0.62;
  return clamp(col, 0.0, 1.0);
`,
  },
];
