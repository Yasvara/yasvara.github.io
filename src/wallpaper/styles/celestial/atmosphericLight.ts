import { WallpaperStyleModule } from '../../types';

export const ATMOSPHERIC_LIGHT_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'cel-senja-horizon',
      engine: 'celestial',
      variant: 5,
      label: 'Senja Nusantara',
      subtitle: 'Crepuscular golden rays, backlit clouds & archipelago sea',
      defaultSeed: 0xd9532f,
      defaultPalette: 'merapi',
      defaultComplexity: 0.58,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#FDBA74', '#DC4C19', '#190C08'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float varM = uGenomeB.w;
  float hor = -0.08 + uSeedB.y * 0.08 * varM;
  float sunX = uSeedB.x * 0.24 * varM;
  float sunY = hor + 0.13 + 0.024 * loopSin(1.0, 0.0);

  vec3 skyTop  = isD > 0.5 ? surfLow * 0.68 : mix(priCont, surf, 0.45);
  vec3 skyMid  = isD > 0.5 ? priCol : mix(priCol, terCont, 0.48);
  vec3 skyGlow = mix(terCol, vec3(1.0, 0.91, 0.70), 0.55);

  float yAbove = clamp((p.y - hor) * 1.65, 0.0, 1.0);
  vec3 sky = mix(skyGlow, mix(skyMid, skyTop, smoothstep(0.18, 0.92, yAbove)), smoothstep(0.0, 0.52, yAbove));

  // Crepuscular golden sunbeams fanning diagonally from the low setting sun
  vec2 sp = p - vec2(sunX, sunY);
  float sunD = length(sp);
  float sunAng = atan(sp.y, sp.x);
  float rays = pow(0.5 + 0.5 * sin(sunAng * (10.0 + comp * 8.0) + uSeedB.z), 3.0) * exp(-sunD * 2.4);
  sky += skyGlow * (exp(-sunD * 4.4) * 0.62 + rays * 0.34 * depth);
  sky += vec3(1.0, 0.98, 0.90) * (1.0 - smoothstep(0.064, 0.072, sunD)) * 0.95;

  // Backlit tropical cumulus cloud deck with silver-gold rim lighting
  float cloudN = fbm2(vec2(p.x * (2.6 + comp * 1.5) + loopSin(1.0, 0.0) * 0.12 + uSeedB.z, (p.y - hor) * 5.8));
  float cloudMask = smoothstep(0.46, 0.74, cloudN) * smoothstep(0.06, 0.34, yAbove) * smoothstep(0.95, 0.45, yAbove);
  float silverRim = smoothstep(0.42, 0.56, cloudN) * (1.0 - smoothstep(0.56, 0.72, cloudN)) * exp(-sunD * 1.9);
  vec3 cloudCol = mix(isD > 0.5 ? surfLow * 0.62 : priCol * 0.72, skyGlow, 0.38 * exp(-sunD * 1.6));
  sky = mix(sky, cloudCol, cloudMask * 0.72);
  sky += skyGlow * silverRim * 0.65;

  // Silhouetted distant Nusantara volcanic island chain right on the horizon
  float islandH = hor + 0.058 * exp(-pow((p.x + 0.24 - sunX * 0.3) * 5.2, 2.0))
                + 0.036 * exp(-pow((p.x - 0.28 + sunX * 0.2) * 6.8, 2.0))
                + 0.012 * vnoise(vec2(p.x * 14.0 + uSeedB.z, 2.1));
  if (p.y >= hor) {
    float isl = smoothstep(islandH + 0.005, islandH - 0.003, p.y);
    vec3 islCol = isD > 0.5 ? surfLow * 0.3 : priCol * 0.38;
    return clamp(mix(sky, islCol, isl * 0.88), 0.0, 1.0);
  }

  // Perspective-foreshortened shimmering ocean sun-path ripples
  float dist = max(hor - p.y, 0.002);
  float persp = 1.0 / (dist + 0.055);
  float rip = sin(persp * 6.5 - uLoop.y * 2.0 * uExtra.w + vnoise(vec2(p.x * 22.0, persp * 1.4)) * 3.8);
  float glints = pow(max(0.0, rip), 4.0) * exp(-abs(p.x - sunX + rip * 0.022) * (11.5 - dist * 5.5));
  float sunTrack = exp(-abs(p.x - sunX) * (7.5 - dist * 3.2)) * exp(-dist * 1.4);
  vec3 sea = mix(isD > 0.5 ? surfLow * 0.55 : priCol * 0.78, skyMid * 0.85, 0.45 * exp(-dist * 2.6));
  sea += skyGlow * (sunTrack * 0.62 + glints * 0.85) * (0.72 + 0.38 * depth);
  return clamp(sea, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cel-alpine-mist',
      engine: 'celestial',
      variant: 6,
      label: 'Highland Cloudsea',
      subtitle: 'Dieng & Bromo volcanic ridges rising above sunlit cloudsea',
      defaultSeed: 0x2563eb,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.62,
      defaultRefraction: 0.76,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.15,
      swatches: ['#93C5FD', '#3B82F6', '#0A1328'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float varM = uGenomeB.w;

  // Crisp blue-hour alpine zenith warming gently toward the horizon
  vec3 zenith = isD > 0.5 ? surfLow * 0.55 : mix(priCont, surf, 0.25);
  vec3 horCol = isD > 0.5 ? mix(priCol, terCol, 0.35) : mix(surf, terCont, 0.55);
  vec3 col = mix(horCol, zenith, smoothstep(-0.35, 0.55, p.y));

  // Subtle dawn glow peeking behind the far peaks
  vec2 dawnPos = vec2(0.18 * sign(uSeedA.x + 0.01) * varM, 0.06);
  col += mix(terCol, vec3(1.0, 0.94, 0.84), 0.55) * exp(-length(p - dawnPos) * 2.6) * (0.38 + 0.28 * depth);

  // 5 atmospheric depth planes: alternating sculpted volcanic mountain ridges & rolling mist valleys
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float layerT = fi / 4.0;
    float baseH = 0.08 - fi * 0.125;
    float freq = 2.0 + fi * 0.75 + comp * 1.4;
    float px = p.x * freq + fi * 2.7 + uSeedB.z * (0.4 + 0.4 * varM);
    float ridge = baseH + (ridgedFbm(vec2(px, fi * 1.9)) - 0.35) * (0.19 - fi * 0.018);

    float mPeak = smoothstep(ridge + 0.008, ridge - 0.004, p.y);
    vec3 peakBase = isD > 0.5
      ? mix(mix(priCol, horCol, 0.32), surfLow * 0.26, layerT * 0.85)
      : mix(mix(priCont, priCol, 0.35), priCol * 0.42, layerT * 0.82);
    // Sunlit atmospheric rim along top edge of each ridge
    float ridgeRim = exp(-abs(p.y - ridge) * 46.0) * (1.0 - layerT * 0.45);
    col = mix(col, peakBase, mPeak * 0.94);
    col += mix(terCol, vec3(1.0, 0.96, 0.90), 0.48) * ridgeRim * 0.34 * depth;

    // Billowing sea-of-clouds filling the valley right in front of each ridge
    float mistY = baseH - 0.055;
    float mistN = fbm2(vec2(p.x * (2.4 + comp * 1.2) + fi * 3.1 + loopSin(1.0, fi) * 0.22, p.y * 4.2 + fi * 1.7));
    float mistBand = exp(-pow((p.y - mistY + (mistN - 0.5) * 0.12) * 7.5, 2.0)) * (0.38 + 0.62 * mistN);
    vec3 mistCol = isD > 0.5 ? mix(priCol, vec3(0.88, 0.94, 1.0), 0.42 + layerT * 0.2) : mix(surf, vec3(1.0), 0.65);
    col = mix(col, mistCol, clamp(mistBand * 0.58 * depth, 0.0, 0.72));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cel-lunar-phases',
      engine: 'celestial',
      variant: 7,
      label: 'Orbital Astrolabe',
      subtitle: 'Engraved celestial rings, degree ticks & 3D cratered moons',
      defaultSeed: 0x52525b,
      defaultPalette: 'mono',
      defaultComplexity: 0.58,
      defaultRefraction: 0.72,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#D4D4D8', '#71717A', '#111113'],
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  float varM = uGenomeB.w;
  vec3 col = isD > 0.5 ? mix(surfLow * 0.65, surf, smoothstep(-0.6, 0.6, p.y)) : mix(surf, priCont, 0.22);

  // Precision Swiss-horology / Javanese celestial engraved astrolabe rings & degree ticks
  float r = length(p);
  float ang = atan(p.y, p.x);
  vec3 brassInk = isD > 0.5 ? mix(priCol, vec3(0.92, 0.88, 0.80), 0.45) : mix(priCol, vec3(0.24, 0.22, 0.20), 0.45);
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float ringR = 0.15 + fk * 0.095 + 0.015 * sin(uSeedB.z + fk);
    float dRing = abs(r - ringR);
    float line = 1.0 - smoothstep(0.0012, 0.0012 + aa, dRing);
    col = mix(col, brassInk, line * (0.28 + 0.16 * depth));
  }
  // Fine radial compass degree ticks along the main astrolabe dial
  float tickBand = smoothstep(0.012, 0.0, abs(r - 0.34));
  float ticks = smoothstep(0.92, 0.99, cos(ang * (36.0 + floor(comp * 24.0)) + loopSin(1.0, 0.0) * 0.2));
  col = mix(col, brassInk, tickBand * ticks * 0.42);
  // Subtle celestial meridian crosshair
  float crossLine = (1.0 - smoothstep(0.0009, 0.0009 + aa, abs(p.x))) + (1.0 - smoothstep(0.0009, 0.0009 + aa, abs(p.y)));
  col = mix(col, brassInk, clamp(crossLine, 0.0, 1.0) * 0.16);

  // 5 3D shaded lunar phases aligned along a curved orbital arc (vertical or diagonal by seed!)
  float arcTilt = uSeedA.x * 0.45 * varM;
  vec2 ap = rot2(arcTilt) * p;
  for (int i = -2; i <= 2; i++) {
    float fi = float(i);
    vec2 center = vec2(sin(fi * 0.42) * 0.045 * varM, fi * 0.165);
    vec2 mp = ap - center;
    float rad = i == 0 ? 0.088 : (abs(fi) < 1.5 ? 0.068 : 0.052);
    float dMoon = sdCircle(mp, rad);
    if (dMoon < 0.03) {
      float m = 1.0 - smoothstep(-aa, aa, dMoon);
      vec3 n3 = vec3(mp / rad, sqrt(max(0.0, 1.0 - dot(mp, mp) / (rad * rad))));
      float phaseAng = fi * 0.72 + loopSin(1.0, 0.0) * 0.42;
      vec3 lDir = normalize(vec3(sin(phaseAng), 0.12, cos(phaseAng)));
      float ndl = smoothstep(-0.04, 0.42, dot(n3, lDir));
      float craters = 0.78 + 0.34 * fbm2(mp * 32.0 + fi * 4.3 + vec2(uSeedB.z, 0.0));
      vec3 litCol = (isD > 0.5 ? mix(priCol, vec3(0.97, 0.96, 0.94), 0.72) : mix(priCol, vec3(0.18, 0.18, 0.22), 0.25)) * craters;
      vec3 darkCol = isD > 0.5 ? surfLow * 0.52 : priCont * 0.85;
      col = mix(col, mix(darkCol, litCol, ndl), m);
      col += litCol * exp(-max(dMoon, 0.0) * 34.0) * 0.24 * depth;
    }
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cel-bamboo-canopy',
      engine: 'celestial',
      variant: 8,
      label: 'Bamboo Light',
      subtitle: 'Depth-layered bamboo grove, delicate leaves & golden sunbeams',
      defaultSeed: 0x15803d,
      defaultPalette: 'pandan',
      defaultComplexity: 0.64,
      defaultRefraction: 0.76,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.15,
      swatches: ['#A7F3B5', '#22964B', '#0A1910'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  float varM = uGenomeB.w;
  vec3 col = mix(isD > 0.5 ? surfLow * 0.75 : priCont, isD > 0.5 ? priCont * 0.58 : surf, smoothstep(-0.55, 0.55, p.y));

  // Volumetric diagonal morning sunbeams cutting across the sanctuary
  float rayAngle = -0.46 + uSeedA.x * 0.18 * varM;
  float beamCoord = (rot2(rayAngle) * p).x;
  float beams = pow(0.5 + 0.5 * sin(beamCoord * 9.5 + fbm2(p * 3.0) * 1.4 + loopSin(1.0, 0.0) * 0.35), 3.0);
  vec3 sunTint = mix(terCol, vec3(0.98, 1.0, 0.86), 0.58);
  col += sunTint * beams * (0.26 + 0.22 * depth);

  // 3 depth planes of swaying bamboo culms with internode rings & angled lance-leaf silhouettes
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float plane = floor(fi / 3.0); // 0: distant mist, 1: crisp midground, 2: bold foreground
    float blurW = plane == 0.0 ? 0.014 : (plane == 1.0 ? aa * 1.2 : 0.004);
    float lean = (hash21(vec2(fi, 6.4 + floor(uSeedB.z * 5.0))) - 0.5) * 0.16;
    float sway = sin(p.y * 2.1 + fi * 1.7 + loopSin(1.0, fi) * 0.32) * (0.015 + plane * 0.008);
    float cx = -0.44 + (fi + 0.5) * 0.098 + (hash21(vec2(fi, 2.7)) - 0.5) * 0.05 + p.y * lean + sway;
    float w = 0.011 + plane * 0.009 + mod(fi, 2.0) * 0.004;

    float dStalk = abs(p.x - cx) - w;
    float mStalk = 1.0 - smoothstep(-blurW, blurW, dStalk);
    float segY = fract(p.y * (2.8 + comp * 1.6 - plane * 0.35) + fi * 0.37);
    float nodeRing = 1.0 - smoothstep(0.0, 0.014, abs(segY - 0.5));
    float cyl = sqrt(max(0.0, 1.0 - pow(clamp((p.x - cx) / max(w, 0.001), -1.0, 1.0), 2.0)));
    float rimLit = pow(max(0.0, (p.x - cx) / max(w, 0.001)), 2.0) * 0.55;

    vec3 baseCulm = mix(isD > 0.5 ? surfLow * 0.55 : priCol * 0.58, mix(priCol, terCol, 0.38), cyl * 0.8 + rimLit);
    baseCulm = mix(baseCulm, baseCulm * 0.54, nodeRing * 0.72);
    // Atmospheric mist blends distant stalks softly into golden-emerald haze
    float opacity = plane == 0.0 ? 0.38 : (plane == 1.0 ? 0.82 : 0.94);
    col = mix(col, baseCulm, mStalk * opacity);

    // Delicate bamboo lance leaves sprouting from internodes on midground stalks
    if (plane >= 1.0) {
      float side = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
      vec2 lp = rot2(side * 0.62) * vec2(p.x - (cx + side * (w + 0.042)), segY * 0.26 - 0.13);
      float leafD = length(vec2(lp.x * 1.1, lp.y * 4.6)) - 0.048;
      float mLeaf = 1.0 - smoothstep(-blurW, blurW, leafD);
      col = mix(col, mix(baseCulm, sunTint, 0.25), mLeaf * opacity * 0.68);
    }
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cel-dawn-prism',
      engine: 'celestial',
      variant: 9,
      label: 'Aurora Curtains',
      subtitle: '3D folded aurora plasma ribbons, alpine ridge & water mirror',
      defaultSeed: 0x0d9488,
      defaultPalette: 'mint',
      defaultComplexity: 0.64,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#99F6E4', '#14B8A6', '#091918'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float varM = uGenomeB.w;
  float hor = -0.18 + uSeedB.y * 0.06 * varM;
  bool isWater = p.y < hor;

  // Mirror coordinate smoothly below the calm fjord waterline with subtle ripples
  vec2 sp = p;
  if (isWater) {
    float wd = hor - p.y;
    float rip = sin(wd * 95.0 - uLoop.y * 2.0 * uExtra.w + vnoise(p * 18.0) * 3.2) * 0.016;
    sp = vec2(p.x + rip, hor + wd * 1.18);
  }

  vec3 skyBot = isD > 0.5 ? mix(surfLow * 0.65, priCont * 0.52, 0.45) : mix(priCont, surf, 0.35);
  vec3 skyTop = isD > 0.5 ? surfLow * 0.38 : mix(surf, priCont, 0.18);
  vec3 col = mix(skyBot, skyTop, smoothstep(hor, 0.58, sp.y));

  // Crisp twilight stars above the horizon
  if (!isWater) {
    vec2 sg = floor(sp * 32.0);
    float sh = hash21(sg + floor(uSeedB.z * 9.0));
    if (sh > 0.955) {
      float st = exp(-length(fract(sp * 32.0) - 0.5) * 20.0) * (0.7 + 0.3 * loopSin(1.0, sh * TAU));
      col += vec3(0.92, 0.97, 1.0) * st * (isD > 0.5 ? 0.85 : 0.32);
    }
  }

  // 4 layered 3D folded vertical aurora plasma curtains with altitude color stratification
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float waveX = sp.x * (2.6 + comp * 1.8 + fi * 0.45) + fi * 1.9 + uSeedB.z * (0.5 + 0.6 * varM);
    float curveY = hor + 0.16 + fi * 0.075
                 + sin(waveX + loopSin(1.0, fi) * 0.55) * 0.11
                 + cos(waveX * 1.7 - fi) * 0.045;
    float hAbove = sp.y - curveY;
    if (hAbove > -0.04 && hAbove < 0.48) {
      // Crisp lower edge + tall vertical ionized plasma rays fading smoothly upward
      float curtainBase = smoothstep(-0.025, 0.028, hAbove) * exp(-max(hAbove, 0.0) * (5.2 - depth * 1.4));
      float rays = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(waveX * 7.5 + fbm2(vec2(waveX * 1.8, fi)) * 5.0 + loopCos(1.0, fi) * 0.7), 2.0);
      float intensity = curtainBase * rays * (0.55 + 0.42 * depth);
      // Realistic altitude stratification: bright emerald/mint base -> cyan mid -> violet/tertiary crown
      vec3 lowGlow = mix(priCol, vec3(0.42, 0.98, 0.80), 0.38);
      vec3 highGlow = mix(terCol, vec3(0.68, 0.44, 0.98), 0.35);
      vec3 auroraCol = mix(lowGlow, highGlow, smoothstep(0.03, 0.28, hAbove));
      col += auroraCol * intensity * (isWater ? 0.56 : 0.92);
    }
  }

  // Dark fjord mountain silhouette separating sky and mirror reflection
  float peakH = hor + 0.072 * ridgedFbm(vec2(p.x * 3.8 + uSeedB.z, 2.4))
              + 0.038 * exp(-pow((p.x + 0.22 - uSeedB.x * 0.3 * varM) * 4.5, 2.0));
  if (!isWater) {
    float mPeak = smoothstep(peakH + 0.006, peakH - 0.003, p.y);
    col = mix(col, isD > 0.5 ? surfLow * 0.2 : priCol * 0.32, mPeak * 0.94);
  } else {
    // Deepen water mirror slightly for crisp glassy reflection contrast
    col = mix(col, isD > 0.5 ? surfLow * 0.34 : priCont * 0.62, 0.32);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
];
