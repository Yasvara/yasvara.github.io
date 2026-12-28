import { WallpaperStyleModule } from '../../types';

export const WAYANG_MYTHIC_ICONS: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'way-garuda-wisnu-3d',
      engine: 'wayang',
      variant: 0,
      label: 'Garuda Wisnu Kencana',
      subtitle: 'Monumental gilded copper-verdigris wings & blazing solar halo',
      defaultSeed: 0xb45309,
      defaultPalette: 'sogan',
      defaultComplexity: 0.74,
      defaultRefraction: 0.88,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#FDE047', '#0D9488', '#140E08'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  float aa = 1.25 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p;
  vec2 sym = vec2(abs(q.x), q.y);

  // Monumental celestial backdrop with crisp Balinese sunrise mandala halo behind Garuda
  float rSun = length(q - vec2(0.0, 0.06));
  float aSun = atan(q.y - 0.06, q.x);
  float sunRays = pow(0.5 + 0.5 * sin(aSun * 24.0 + loopSin(1.0, 0.0) * 0.22), 4.0) * exp(-rSun * 2.1);
  float haloRing1 = 1.0 - smoothstep(0.004, 0.009 + aa, abs(rSun - 0.34));
  float haloRing2 = 1.0 - smoothstep(0.002, 0.006 + aa, abs(rSun - 0.38));
  vec3 skyBot = isD > 0.5 ? vec3(0.08, 0.14, 0.16) : mix(vec3(0.14, 0.28, 0.29), priCont, 0.35);
  vec3 skyTop = isD > 0.5 ? vec3(0.03, 0.05, 0.08) : mix(vec3(0.07, 0.16, 0.19), surfLow, 0.25);
  vec3 solarGold = mix(terCol, vec3(1.0, 0.86, 0.42), 0.68);
  vec3 col = mix(skyBot, skyTop, smoothstep(-0.48, 0.52, q.y));
  col += solarGold * (exp(-rSun * 2.8) * 0.58 + sunRays * (0.28 + 0.28 * depth));
  col = mix(col, solarGold, (haloRing1 * 0.62 + haloRing2 * 0.38) * smoothstep(0.0, 0.15, q.y + 0.25));

  // Sweeping double-tier sculpted Garuda wing pinions (oxidized GWK verdigris copper + 24K gilded spines)
  float wingFill = 0.0;
  float wingGold = 0.0;
  float wingShade = 0.0;
  float wingRib = 0.0;
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    float norm = fi / 9.0;
    float ang = -0.44 + norm * 1.56 + loopSin(1.0, fi * 0.24) * 0.025;
    vec2 fp = rot2(-ang) * (sym - vec2(0.04, -0.10 + norm * 0.075));
    float arch = sin(fp.x * 4.8) * 0.042;
    float fLen = 0.32 + (1.0 - abs(norm - 0.48)) * 0.28;
    float fThick = (0.036 - norm * 0.006) * (1.0 - smoothstep(0.0, fLen, fp.x) * 0.62);
    float dF = max(abs(fp.y - arch) - fThick, max(-fp.x, fp.x - fLen));
    float mF = 1.0 - smoothstep(-aa, aa, dF);
    float mRim = 1.0 - smoothstep(0.0, 0.007 + aa, abs(dF));
    float quillLine = (1.0 - smoothstep(0.0, 0.004 + aa, abs(fp.y - arch))) * mF;
    float barbs = 0.5 + 0.5 * sin(fp.x * (85.0 + comp * 42.0) - abs(fp.y - arch) * 110.0);
    if (mF > 0.01) {
      wingFill = max(wingFill, mF);
      wingShade = mix(wingShade, (0.42 + 0.58 * (1.0 - norm * 0.42)) * (0.76 + 0.28 * barbs), mF);
      wingGold = max(wingGold, mRim);
      wingRib = max(wingRib, quillLine);
    }
  }

  // Sculpted 3-tier Balinese Gelungan royal crown, ear sumping & feathered Garuda breastplate
  float dCrown1 = sdEquilateralTri(q - vec2(0.0, 0.30), 0.068);
  float dCrown2 = sdEquilateralTri(q - vec2(0.0, 0.22), 0.098);
  float dCrown3 = sdRoundBox(q - vec2(0.0, 0.135), vec2(0.115, 0.036), 0.014);
  float dCrown = min(min(dCrown1, dCrown2), dCrown3);
  float dShield = sdRhombus(q - vec2(0.0, -0.06), vec2(0.13, 0.19));
  float dCollar = sdScallop(q - vec2(0.0, 0.02), 0.125, 10.0, 0.018);
  float dBody = min(dShield, max(dCollar, q.y - 0.08));
  float dGaruda = min(dCrown, dBody);
  float dJewel = sdRhombus(q - vec2(0.0, 0.045), vec2(0.036, 0.058));

  float mGaruda = 1.0 - smoothstep(-aa, aa, dGaruda);
  float mGarudaRim = 1.0 - smoothstep(0.0, 0.008 + aa, abs(dGaruda));
  float mJewel = 1.0 - smoothstep(-aa, aa, dJewel);
  float armorEngrave = 0.5 + 0.5 * sin(sym.x * 78.0 + sin(q.y * 52.0) * 1.4);

  // Authentic oxidized GWK copper-verdigris patina contrasted with gleaming 24K gold leaf
  float patinaTex = fbm2(q * 13.0 + uSeedB.xy);
  vec3 verdigris = mix(vec3(0.06, 0.56, 0.50), priCol, 0.24);
  vec3 bronzeDeep = vec3(0.11, 0.075, 0.045);
  vec3 copperCol = mix(bronzeDeep, verdigris, smoothstep(0.28, 0.76, patinaTex) * 0.80);
  float keyLight = clamp(0.62 - q.x * 0.48 + q.y * 0.42, 0.28, 1.22);
  float garudaRelief = smoothstep(0.0, 0.055, -dGaruda);
  vec3 gold24 = mix(vec3(0.76, 0.50, 0.14), vec3(1.0, 0.92, 0.56), clamp(0.32 + 0.68 * armorEngrave * keyLight, 0.0, 1.0));

  // Soft cast drop shadow beneath wings & central sculpture for crisp figure-ground depth
  float dropShadow = smoothstep(0.065, 0.0, dGaruda) * (1.0 - mGaruda);
  col = mix(col, copperCol * (0.48 + 0.74 * wingShade * keyLight), wingFill);
  col = mix(col, gold24, clamp(wingGold * 0.90 + wingRib * 0.66, 0.0, 1.0));
  col *= 1.0 - dropShadow * 0.46;
  vec3 bodyLit = mix(copperCol * (0.58 + 0.52 * garudaRelief), gold24, (0.36 + 0.34 * armorEngrave) * keyLight);
  col = mix(col, bodyLit, mGaruda);
  col = mix(col, vec3(1.0, 0.97, 0.82), mGarudaRim * (0.72 + 0.28 * keyLight));
  col = mix(col, mix(vec3(0.90, 0.14, 0.22), vec3(1.0, 0.72, 0.34), smoothstep(0.05, 0.0, length(q - vec2(0.0, 0.045)))), mJewel);
  col += vec3(1.0, 0.95, 0.78) * starSpike(q - vec2(0.0, 0.045), 0.015) * (0.62 + 0.35 * depth);
  float vig = smoothstep(0.95, 0.22, length(q * vec2(0.92, 1.0)));
  col *= mix(0.64, 1.04, vig);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'way-kecak-trance-fire',
      engine: 'wayang',
      variant: 1,
      label: 'Tari Kecak Uluwatu',
      subtitle: 'Concentric rhythmic trance rings, blazing fire cauldron & ember spirals',
      defaultSeed: 0xc2410c,
      defaultPalette: 'merapi',
      defaultComplexity: 0.72,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#FDE047', '#EA580C', '#180908'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p;
  float r = length(q);
  float a = atan(q.y, q.x);

  // Uluwatu dramatic twilight crimson-violet amphitheater ground
  vec3 twilightBg = isD > 0.5 ? mix(surf, vec3(0.10, 0.04, 0.12), 0.65) : mix(surf, priCont, 0.35);
  vec3 fireOrange = mix(priCol, vec3(1.0, 0.44, 0.10), 0.58);
  vec3 fireGold = mix(terCol, vec3(1.0, 0.90, 0.48), 0.62);
  vec3 col = mix(twilightBg, fireOrange * 0.42, exp(-r * 2.2));

  // 4 concentric hypnotic circles of rhythmic Kecak chanters (poleng-checked sarong rings)
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float ringR = 0.17 + fk * 0.095;
    float count = 14.0 + fk * 8.0 + floor(comp * 6.0) * 2.0;
    float seg = TAU / count;
    float wavePhase = loopSin(1.0, fk * 1.1) * 0.15;
    float rotA = a + wavePhase * (mod(fk, 2.0) < 0.5 ? 1.0 : -1.0);
    float localA = mod(rotA + seg * 0.5, seg) - seg * 0.5;
    float armLift = 0.5 + 0.5 * sin(a * 6.0 + fk * 1.4 - uLoop.y * 2.0 * uExtra.w);

    vec2 cp = vec2(cos(localA), sin(localA)) * r - vec2(ringR, 0.0);
    float dChanter = sdCircle(cp, 0.024 - fk * 0.002 + armLift * 0.006);
    float dArc = abs(r - ringR) - 0.004;
    float mChanter = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dChanter);
    float mArc = 1.0 - smoothstep(0.0, aa * 2.5, dArc);

    // Poleng black-and-white sacred checker glint + warm firelight rim on inner edge
    float poleng = step(0.0, sin(rotA * count * 1.0) * sin(r * 90.0));
    vec3 rimFire = mix(fireOrange, fireGold, armLift) * exp(-fk * 0.35);
    col = mix(col, rimFire * 0.55, mArc * 0.48 * depth);
    col = mix(col, mix(twilightBg * 0.45, rimFire, 0.25 + 0.55 * (1.0 - fk * 0.22) + 0.2 * poleng), mChanter * 0.92);
  }

  // Blazing central 5-wick Kecak bamboo fire cauldron (damar kurung) with swirling flames
  float swirlA = a + r * 7.0 - uLoop.y * uExtra.w;
  float flameN = fbm2(vec2(cos(swirlA) * 3.5, sin(swirlA) * 3.5) + r * 5.5 + uSeedB.xy);
  float flameD = r - (0.075 + 0.055 * flameN + 0.015 * loopSin(2.0, a * 5.0));
  float coreFire = exp(-max(flameD, 0.0) * 14.0);
  float innerHot = exp(-r * 16.0);
  col += fireOrange * coreFire * (0.95 + 0.45 * depth);
  col += fireGold * pow(coreFire, 2.0) * 0.92;
  col += vec3(1.0, 0.98, 0.88) * innerHot * 1.15;

  // Spiraling sparks drifting outward into the night
  vec2 spP = rot2(r * 2.4 - uLoop.y * 0.25 * uExtra.w) * q;
  vec2 sg = fract(spP * 11.0) - 0.5;
  float spark = exp(-length(sg) * 28.0) * step(0.74, hash21(floor(spP * 11.0))) * smoothstep(0.08, 0.42, r);
  col += fireGold * spark * 1.1;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'way-barong-ket-gold',
      engine: 'wayang',
      variant: 2,
      label: 'Barong Ket Bali',
      subtitle: 'Bilateral royal gilded leather filigree, fierce golden eyes & mirror jewels',
      defaultSeed: 0x9f1239,
      defaultPalette: 'songket',
      defaultComplexity: 0.76,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#FDE047', '#DC2626', '#1A070C'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p;
  vec2 sym = vec2(abs(q.x), q.y);

  // Crimson temple lacquer backdrop with subtle gilded leather relief scroll
  vec3 lacquer = isD > 0.5 ? mix(surf, vec3(0.28, 0.04, 0.07), 0.72) : mix(priCol, surfLow, 0.35);
  vec3 gold24 = mix(terCol, vec3(1.0, 0.88, 0.44), 0.62);
  vec3 mirrorCyan = vec3(0.75, 0.98, 1.0);
  float scrollBg = sin(sym.x * 26.0 + sin(sym.y * 18.0) * 1.4) * cos(sym.y * 22.0 - sym.x * 10.0);
  vec3 col = lacquer * (0.82 + 0.24 * smoothstep(-0.2, 0.8, scrollBg));

  // Sweeping radiant Barong mane (gelung & jenggot arcs)
  float rCenter = length(q - vec2(0.0, 0.02));
  float aCenter = atan(q.y - 0.02, q.x);
  float maneWave = sdScallop(q - vec2(0.0, 0.02), 0.34, 16.0 + floor(comp * 8.0), 0.045 * (1.0 + 0.15 * loopSin(1.0, 0.0)));
  float mMane = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, maneWave);
  float mManeRim = 1.0 - smoothstep(0.0, 0.015 + aa * 2.0, abs(maneWave));
  float maneStrands = 0.5 + 0.5 * sin(aCenter * 48.0 + sin(rCenter * 28.0) * 1.6);

  col = mix(col, mix(lacquer * 0.45, gold24 * 0.72, maneStrands * 0.55), mMane * 0.82);
  col = mix(col, gold24, mManeRim * 0.92);

  // Ornate tiered Balinese gilded crown (Gelungan Barong)
  float dCrownBase = sdScallop(q - vec2(0.0, 0.16), 0.17, 7.0, 0.035);
  float dCrownSpire = sdEquilateralTri(q - vec2(0.0, 0.31), 0.11);
  float dCrown = min(dCrownBase, dCrownSpire);
  float mCrown = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dCrown);
  float mCrownRim = 1.0 - smoothstep(0.0, 0.012 + aa * 2.0, abs(dCrown));
  float crownLace = smoothstep(0.35, 0.75, sin(sym.x * 64.0) * sin(q.y * 64.0));
  col = mix(col, gold24 * (0.76 + 0.34 * crownLace), mCrown * 0.92);
  col = mix(col, vec3(1.0, 0.96, 0.80), mCrownRim * 0.95);

  // Sculpted sacred mask face plate, fierce arched brows & luminous golden eyes
  float dFace = sdSquircle(q - vec2(0.0, -0.04), 0.21, 3.2);
  float mFace = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dFace);
  float mFaceRim = 1.0 - smoothstep(0.0, 0.014 + aa * 2.0, abs(dFace));
  col = mix(col, mix(vec3(0.55, 0.06, 0.09), priCol, 0.35), mFace * 0.95);
  col = mix(col, gold24, mFaceRim * 0.95);

  // Bilateral fierce eyes + mirror-glass (kaca) forehead jewel
  float dEyeSocket = sdCircle(sym - vec2(0.088, 0.015), 0.052);
  float dEyeIris = sdCircle(sym - vec2(0.088, 0.015), 0.032);
  float dPupil = sdCircle(sym - vec2(0.088, 0.015), 0.014);
  float dBrow = sdSegment(sym, vec2(0.025, 0.068), vec2(0.155, 0.095)) - 0.016;
  float dFang = sdEquilateralTri(vec2(sym.x - 0.072, -q.y - 0.145), 0.032);
  float dThirdEye = sdRhombus(q - vec2(0.0, 0.095), vec2(0.026, 0.044));

  col = mix(col, vec3(0.06, 0.02, 0.03), (1.0 - smoothstep(-aa * 2.0, aa * 2.0, dEyeSocket)) * 0.96);
  col = mix(col, gold24 * (1.1 + 0.25 * loopSin(1.0, 0.0)), (1.0 - smoothstep(-aa * 2.0, aa * 2.0, dEyeIris)) * 0.96);
  col = mix(col, vec3(0.05, 0.02, 0.02), (1.0 - smoothstep(-aa * 2.0, aa * 2.0, dPupil)) * 0.98);
  col = mix(col, gold24, (1.0 - smoothstep(-aa * 2.0, aa * 2.0, dBrow)) * 0.94);
  col = mix(col, vec3(0.98, 0.96, 0.90), (1.0 - smoothstep(-aa * 2.0, aa * 2.0, dFang)) * 0.96);
  col = mix(col, mirrorCyan, (1.0 - smoothstep(-aa * 2.0, aa * 2.0, dThirdEye)) * 0.96);
  col += mirrorCyan * starSpike(q - vec2(0.0, 0.095), 0.014) * (0.72 + 0.35 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'way-cenderawasih-aurora',
      engine: 'wayang',
      variant: 3,
      label: 'Cenderawasih Papua',
      subtitle: 'Bird-of-Paradise iridescent silk plumes & thin-film optical interference',
      defaultSeed: 0x059669,
      defaultPalette: 'pandan',
      defaultComplexity: 0.72,
      defaultRefraction: 0.92,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#FDE047', '#10B981', '#061510'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(-0.18 + uSeedA.x * 0.14) * p;

  // Deep Papuan rainforest canopy twilight ground (rich jade-emerald contrast in both Light & Dark!)
  float canopy = fbm2(q * 4.5 + uSeedB.xy * 2.0);
  vec3 darkCanopy = mix(vec3(0.02, 0.09, 0.08), vec3(0.06, 0.22, 0.18), canopy);
  vec3 lightCanopy = mix(vec3(0.05, 0.20, 0.17), vec3(0.12, 0.36, 0.29), canopy);
  vec3 col = isD > 0.5 ? mix(surf, darkCanopy, 0.82) : mix(lightCanopy, priCont, 0.24);

  // 7 sweeping parabolic Cenderawasih Bird-of-Paradise iridescent silk-light tail plumes
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float norm = fi / 6.0;
    float sway = loopSin(1.0, fi * 0.72) * 0.045;
    float xShift = (norm - 0.5) * 0.46;
    float curveX = xShift + sin(q.y * (3.2 + norm * 1.4) + fi * 0.6 + sway * 4.0) * (0.16 + 0.05 * comp);
    float dist = abs(q.x - curveX);

    // Fine feathery velvet barbules fanning outward from each quill
    float barbAngle = (q.x - curveX) * (32.0 + comp * 20.0) - q.y * 46.0;
    float barb = 0.52 + 0.48 * sin(barbAngle + fbm2(q * 9.0 + fi) * 2.4);
    float plumeWidth = 0.062 + 0.062 * smoothstep(-0.45, 0.42, q.y);
    float envelope = exp(-pow(dist / plumeWidth, 2.0) * 2.6) * barb;
    float quill = exp(-dist * 120.0);

    // Thin-film iridescent Papuan plumage colors (royal emerald -> saffron gold -> vermilion-crimson tip)
    float huePhase = norm * 0.45 + q.y * 0.55 + dist * 1.8 + 0.14;
    vec3 emeraldGold = mix(vec3(0.04, 0.78, 0.48), vec3(1.0, 0.76, 0.16), smoothstep(-0.32, 0.24, q.y + (norm - 0.5) * 0.22));
    emeraldGold = mix(emeraldGold, vec3(0.95, 0.32, 0.16), smoothstep(0.20, 0.48, q.y) * 0.65);
    vec3 thinFilm = mix(emeraldGold, spectralTint(huePhase), 0.30 * depth);

    col = mix(col, thinFilm * (0.85 + 0.30 * depth), clamp(envelope * 0.78, 0.0, 1.0));
    col += mix(vec3(1.0, 0.94, 0.66), thinFilm, 0.32) * quill * 0.68;
  }

  // Twin curling metallic tail wires with luminous tip stars
  for (int w = 0; w < 2; w++) {
    float fw = float(w) * 2.0 - 1.0;
    float wireX = fw * (0.14 + 0.12 * sin(q.y * 5.2 + loopSin(1.0, fw) * 0.4));
    float dWire = abs(q.x - wireX);
    col += vec3(1.0, 0.90, 0.55) * exp(-dWire * 140.0) * smoothstep(-0.48, 0.15, q.y) * 0.78;
    vec2 tipPos = vec2(fw * (0.14 + 0.12 * sin(0.32 * 5.2 + loopSin(1.0, fw) * 0.4)), 0.32);
    col += vec3(1.0, 0.96, 0.78) * starSpike(q - tipPos, 0.016) * 0.85;
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'way-naga-basuki-cosmos',
      engine: 'wayang',
      variant: 4,
      label: 'Naga Basuki Cosmos',
      subtitle: 'Cosmic Javanese-Balinese serpent dragon, 3D jade scales & nebula swirl',
      defaultSeed: 0x0d9488,
      defaultPalette: 'banda',
      defaultComplexity: 0.76,
      defaultRefraction: 0.88,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#5EEAD4', '#F59E0B', '#051318'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p;

  // Deep cosmic nebula backdrop with swirling stardust
  float r0 = length(q);
  float a0 = atan(q.y, q.x);
  float neb = fbm2(rot2(r0 * 1.8) * q * 3.5 + loopOrbit(0.06, 0.0) + uSeedB.xy);
  vec3 spaceBg = isD > 0.5 ? mix(surf, vec3(0.02, 0.06, 0.11), 0.76) : mix(surf, priCont, 0.35);
  vec3 col = mix(spaceBg, mix(priCont, terCont, 0.45), neb * 0.52);

  // Undulating S-coiled Naga Basuki dragon body sweeping diagonally across frame
  float bodyCurve = sin(q.y * 5.2 + loopSin(1.0, 0.0) * 0.45 + uSeedB.z) * 0.22;
  float dx = q.x - bodyCurve;
  float bodyHalfW = 0.165 + 0.035 * cos(q.y * 4.0);
  float dBody = abs(dx) - bodyHalfW;
  float mBody = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dBody);

  // Cylindrical 3D cross-section shading + overlapping curved dragon scales
  float cylU = clamp(dx / max(bodyHalfW, 0.001), -1.0, 1.0);
  float cylZ = sqrt(max(1.0 - cylU * cylU, 0.001));
  vec2 scaleUv = vec2(asin(cylU) * (3.2 + comp * 2.4), q.y * (14.0 + comp * 10.0) - loopSin(1.0, 0.0) * 0.4);
  float sRow = floor(scaleUv.y);
  scaleUv.x += mod(sRow, 2.0) * 0.5;
  vec2 sf = fract(scaleUv) - 0.5;
  float scaleArc = length(sf - vec2(0.0, 0.16));
  float scaleRim = 1.0 - smoothstep(0.36, 0.48, scaleArc);
  float scaleBevel = smoothstep(0.46, 0.14, scaleArc);

  vec3 nrm = normalize(vec3(cylU * 0.85 + sf.x * 0.32, sf.y * 0.35, cylZ));
  vec3 lDir = normalize(vec3(cos(uGenomeB.x), sin(uGenomeB.x), 0.82));
  float ndl = max(dot(nrm, lDir), 0.0);
  float spec = pow(max(dot(reflect(-lDir, nrm), vec3(0.0, 0.0, 1.0)), 0.0), 34.0);

  vec3 jadeScale = mix(vec3(0.06, 0.58, 0.48), priCol, 0.42);
  vec3 goldEdge = mix(terCol, vec3(1.0, 0.88, 0.48), 0.62);
  vec3 bodyCol = mix(jadeScale * 0.35, jadeScale * (0.55 + 0.65 * ndl), scaleBevel);
  bodyCol = mix(bodyCol, goldEdge, (1.0 - scaleRim) * 0.55);
  bodyCol += mix(vec3(1.0, 0.96, 0.82), goldEdge, 0.4) * spec * (0.55 + 0.45 * depth);

  // Glowing golden dorsal spine crest & mystic aura flanking Naga
  float spineGlow = exp(-abs(dx) * 32.0) * (0.65 + 0.35 * sin(q.y * 44.0));
  float aura = exp(-max(dBody, 0.0) * 14.0);
  col += mix(priCol, goldEdge, 0.55) * aura * (0.42 + 0.35 * depth);
  col = mix(col, bodyCol, mBody);
  col += goldEdge * spineGlow * mBody * 0.65;

  // Celestial stars
  vec2 stg = fract(q * 15.0) - 0.5;
  float st = starSpike(stg, 0.03) * step(0.84, hash21(floor(q * 15.0))) * (1.0 - mBody);
  col += vec3(0.95, 0.98, 1.0) * st * 0.85;
  return clamp(col, 0.0, 1.0);
`,
  },
];
