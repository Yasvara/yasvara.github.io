import { WallpaperStyleModule } from '../../types';

export const WAYANG_SACRED_DANCES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'way-reog-ponorogo-peacock',
      engine: 'wayang',
      variant: 5,
      label: 'Reog Dadak Merak',
      subtitle: 'Ponorogo colossal arched peacock fan, iridescent ocelli & royal crown',
      defaultSeed: 0x1d4ed8,
      defaultPalette: 'indigo',
      defaultComplexity: 0.76,
      defaultRefraction: 0.88,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#2DD4BF', '#2563EB', '#070F22'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;

  // Polar coordinate origin centered at the theatrical Singo Barong crest base
  vec2 origin = vec2(0.0, -0.34);
  vec2 q = p - origin;
  float r = length(q);
  float a = atan(q.y, q.x);

  vec3 stageBg = isD > 0.5 ? mix(surf, vec3(0.03, 0.05, 0.12), 0.74) : mix(surf, priCont, 0.32);
  vec3 col = stageBg;

  // Massive semicircular Dadak Merak peacock fan (polar rings of iridescent feather eyes)
  float fanMask = smoothstep(0.08, 0.12, r) * (1.0 - smoothstep(0.74, 0.79, r)) * smoothstep(-0.18, 0.08, q.y + 0.05);
  float radialRays = 18.0 + floor(comp * 10.0);
  float rings = 5.0 + floor(comp * 2.0);
  float breath = loopSin(1.0, 0.0) * 0.025;

  float uA = (a + breath) * radialRays / PI;
  float uR = r * rings;
  float ringIdx = floor(uR);
  vec2 fCell = vec2(fract(uA + ringIdx * 0.5) - 0.5, fract(uR) - 0.5);

  // Fine iridescent peacock barbule filaments radiating through the fan
  float barbs = 0.5 + 0.5 * sin(a * (140.0 + comp * 60.0) + sin(r * 35.0) * 1.4);
  vec3 deepEmerald = mix(vec3(0.04, 0.36, 0.32), priCol, 0.35);
  vec3 peacockBlue = vec3(0.08, 0.42, 0.94);
  vec3 goldBronze = mix(terCol, vec3(0.98, 0.80, 0.32), 0.62);
  vec3 fanCol = mix(deepEmerald, peacockBlue, 0.35 + 0.45 * barbs);

  // Iconic multi-ring Peacock Eye (Ocellus) inside every polar feather cell
  vec2 ep = fCell * vec2(1.0, 1.35);
  float dOuter = length(ep) - 0.36;
  float dGold = length(ep - vec2(0.0, 0.03)) - 0.25;
  float dTurq = length(ep - vec2(0.0, 0.05)) - 0.16;
  float dCore = length(ep - vec2(0.0, 0.07)) - 0.085;

  float mOuter = 1.0 - smoothstep(-0.04, 0.04, dOuter);
  float mGold = 1.0 - smoothstep(-0.04, 0.04, dGold);
  float mTurq = 1.0 - smoothstep(-0.04, 0.04, dTurq);
  float mCore = 1.0 - smoothstep(-0.04, 0.04, dCore);

  vec3 eyeCol = fanCol;
  eyeCol = mix(eyeCol, mix(goldBronze, deepEmerald, 0.35), mOuter * 0.85);
  eyeCol = mix(eyeCol, goldBronze * (0.9 + 0.25 * barbs), mGold * 0.92);
  eyeCol = mix(eyeCol, vec3(0.14, 0.92, 0.86), mTurq * 0.94);
  eyeCol = mix(eyeCol, vec3(0.06, 0.12, 0.42), mCore * 0.96);

  // Iridescent sheen sweeping across the peacock feathers
  float sweep = pow(0.5 + 0.5 * sin(a * 3.0 + r * 5.0 + uLoop.y * uExtra.w), 3.0);
  eyeCol += spectralTint(r * 0.8 + a * 0.25) * sweep * 0.24 * depth;
  col = mix(col, eyeCol, fanMask);

  // Central gilded Singo Barong crown crest at the focal base
  float dCrest = sdScallop(q - vec2(0.0, 0.05), 0.15, 9.0, 0.032);
  float mCrest = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dCrest);
  float mCrestRim = 1.0 - smoothstep(0.0, 0.012 + aa * 2.0, abs(dCrest));
  col = mix(col, mix(vec3(0.55, 0.12, 0.08), goldBronze, 0.52), mCrest);
  col = mix(col, vec3(1.0, 0.94, 0.72), mCrestRim * 0.95);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'way-saman-aceh-kinetic',
      engine: 'wayang',
      variant: 6,
      label: 'Tari Saman Aceh',
      subtitle: 'Gayo kerawang kinetic chevron waves & synchronized thousand-hand rhythm',
      defaultSeed: 0xd97706,
      defaultPalette: 'merapi',
      defaultComplexity: 0.74,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#FDE047', '#DC2626', '#160B08'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p;

  // Synchronized kinetic phase-shifted dancer rows (Tari Saman wave propagation!)
  float rows = 6.0 + floor(comp * 4.0);
  float ry = q.y * rows + uSeedB.y;
  float rowId = floor(ry);
  float fy = fract(ry) - 0.5;
  float wave = sin(q.x * 7.5 + rowId * 0.9 - uLoop.y * 2.0 * uExtra.w) * 0.16;
  float fyW = fy - wave;

  // Kerawang Gayo Aceh embroidered diamond & triangular mountain motifs
  float cols = 5.0 + comp * 3.0;
  float rx = q.x * cols + mod(rowId, 2.0) * 0.5;
  float fx = fract(rx) - 0.5;
  vec2 cell = vec2(fx, fyW);

  float dDia = sdRhombus(cell, vec2(0.32, 0.24));
  float dInner = sdRhombus(cell, vec2(0.15, 0.11));
  float dChev = abs(abs(fx) * 0.85 - abs(fyW) - 0.08) - 0.032;

  float mDia = 1.0 - smoothstep(-aa * 7.0, aa * 7.0, dDia);
  float mDiaRim = 1.0 - smoothstep(0.0, 0.024 + aa * 7.0, abs(dDia));
  float mInner = 1.0 - smoothstep(-aa * 7.0, aa * 7.0, dInner);
  float mChev = 1.0 - smoothstep(-aa * 7.0, aa * 7.0, dChev);

  // Traditional Gayo Aceh palette harmonized with active M3 palette (obsidian, vermilion, emerald, gold)
  float pulse = 0.5 + 0.5 * sin(q.x * 6.0 - rowId * 0.8 - uLoop.y * uExtra.w);
  vec3 obsidian = isD > 0.5 ? mix(surf, vec3(0.06, 0.05, 0.05), 0.72) : mix(surf, priCont, 0.28);
  vec3 acehRed = mix(priCol, vec3(0.84, 0.16, 0.14), 0.45);
  vec3 gayoGreen = vec3(0.10, 0.56, 0.34);
  vec3 goldStitch = mix(terCol, vec3(1.0, 0.86, 0.34), 0.58);

  vec3 col = obsidian;
  col = mix(col, mod(abs(rowId), 2.0) < 0.5 ? acehRed : gayoGreen, mDia * 0.90);
  col = mix(col, goldStitch * (0.85 + 0.30 * pulse), mDiaRim * 0.94);
  col = mix(col, goldStitch, mChev * 0.72 * depth);
  col = mix(col, vec3(0.98, 0.96, 0.90), mInner * 0.94);
  col *= 0.90 + 0.16 * batikWaxGrain(q, 52.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'way-rangda-eclipse',
      engine: 'wayang',
      variant: 7,
      label: 'Rangda Blood Eclipse',
      subtitle: 'Mystic Balinese solar eclipse, flaring sacred kala flames & mantra rings',
      defaultSeed: 0x9f1239,
      defaultPalette: 'songket',
      defaultComplexity: 0.74,
      defaultRefraction: 0.90,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.15,
      swatches: ['#FB7185', '#F59E0B', '#0B0409'],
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

  // Dark mystic crimson-violet midnight void
  vec3 voidBg = isD > 0.5 ? mix(surf, vec3(0.04, 0.015, 0.04), 0.78) : mix(surf, priCont, 0.32);
  vec3 bloodRed = mix(priCol, vec3(0.92, 0.14, 0.24), 0.58);
  vec3 flameGold = mix(terCol, vec3(1.0, 0.82, 0.38), 0.60);
  vec3 col = voidBg;

  // Flaring sacred Balinese Kala fire tongues erupting radially from the eclipse
  float flameN = fbm2(vec2(a * 4.5 + loopSin(1.0, 0.0) * 0.3, r * 5.0 - loopCos(1.0, 0.0) * 0.4) + uSeedB.xy);
  float fireTongues = sin(a * (12.0 + floor(comp * 8.0)) + flameN * 4.2) * 0.5 + 0.5;
  float corona = exp(-abs(r - 0.21) * (10.5 - 3.5 * fireTongues)) * (0.65 + 0.65 * fireTongues);
  col += bloodRed * corona * (0.95 + 0.45 * depth);
  col += flameGold * pow(corona, 2.2) * 0.85;

  // Concentric sacred Balinese Kajang geometric mantra rings
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float rr = 0.29 + fi * 0.085;
    float spin = (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0) * uLoop.y * 0.2 * uExtra.w;
    float seg = sin((a + spin) * (16.0 + fi * 8.0));
    float ringLine = (1.0 - smoothstep(0.0, 0.005 + aa * 2.0, abs(r - rr))) * (0.45 + 0.55 * step(-0.2, seg));
    float tickMarks = (1.0 - smoothstep(0.0, 0.016, abs(r - rr))) * smoothstep(0.75, 0.95, abs(seg));
    col += mix(flameGold, bloodRed, fi * 0.28) * (ringLine * 0.52 + tickMarks * 0.45) * depth;
  }

  // Obsidian eclipsed moon disc with razor-sharp glowing diamond ring
  float mMoon = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, r - 0.195);
  float diamondRim = exp(-abs(r - 0.198) * 68.0);
  col = mix(col, voidBg * 0.25, mMoon);
  col += vec3(1.0, 0.95, 0.86) * diamondRim * 0.95;
  col += vec3(1.0, 0.94, 0.82) * starSpike(q - vec2(0.14, 0.14), 0.022) * (0.75 + 0.35 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'way-wayang-kulit-kelir',
      engine: 'wayang',
      variant: 8,
      label: 'Kelir Mahabharata',
      subtitle: 'Multi-plane shadow theater, tatah sungging filigree & flickering blencong',
      defaultSeed: 0xa16207,
      defaultPalette: 'sogan',
      defaultComplexity: 0.74,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.22,
      swatches: ['#FDE68A', '#B45309', '#160D06'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p;

  // Flickering brass blencong coconut-oil lamp illuminating warm cotton kelir screen
  float flicker = 0.92 + 0.08 * loopSin(2.0, 0.3) + 0.04 * loopCos(3.0, 1.1);
  float lampD = length(q - vec2(0.0, 0.12));
  vec3 lampWarm = isD > 0.5 ? mix(terCol, vec3(1.0, 0.88, 0.56), 0.62) : mix(surf, terCont, 0.45);
  vec3 screenEdge = isD > 0.5 ? mix(surf, priCont, 0.38) : mix(priCont, terCol, 0.30);
  vec3 col = mix(screenEdge, lampWarm * flicker, exp(-lampD * 1.65));

  // Drifting sacred kemenyan incense smoke wisps across the backlit screen
  float smoke = fbm2(vec2(q.x * 4.5 + loopSin(1.0, 0.0) * 0.25, q.y * 3.5 - loopCos(1.0, 0.0) * 0.3) + uSeedB.xy);
  col = mix(col, mix(lampWarm, vec3(1.0, 0.96, 0.85), 0.45), smoothstep(0.45, 0.85, smoke) * 0.22 * depth);

  // Dual symmetric flanking cosmic arches + ornate central Arjuna/Bima filigree crest
  vec2 sym = vec2(abs(q.x), q.y);
  float archR = length(vec2(sym.x - 0.36, q.y + 0.12));
  float dArch = archR - (0.32 + 0.03 * sin(atan(q.y + 0.12, sym.x - 0.36) * 14.0));
  float dCrest = sdScallop(q - vec2(0.0, -0.06), 0.22, 10.0, 0.042);
  float dSpire = sdEquilateralTri(q - vec2(0.0, 0.22), 0.13);
  float dPuppet = smin(min(dCrest, dSpire), dArch, 0.05);

  // Ultra-fine tatah sungging leather chisel perforations letting golden lamp light shine through!
  float laceFreq = 26.0 + comp * 18.0;
  float perfA = abs(sin(sym.x * laceFreq + q.y * 12.0)) * abs(cos(q.y * laceFreq - sym.x * 14.0));
  float perfDots = batikIsenDots(sym * 3.8, 5.0, 0.22, aa);
  float perforation = max(smoothstep(0.56, 0.74, perfA), perfDots * 0.85) * smoothstep(0.018, 0.055, -dPuppet);

  // Soft depth-of-field shadow cast behind leather puppet + crisp gilded silhouette
  vec3 leatherDark = isD > 0.5 ? vec3(0.05, 0.03, 0.015) : vec3(0.14, 0.08, 0.04);
  float softCast = 1.0 - smoothstep(-0.01, 0.11, dPuppet - 0.015);
  float mPuppet = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, dPuppet);
  float mGoldRim = 1.0 - smoothstep(0.0, 0.010 + aa * 2.0, abs(dPuppet));

  col = mix(col, leatherDark, softCast * 0.28 * depth);
  col = mix(col, leatherDark, mPuppet * (1.0 - perforation * 0.78));
  col = mix(col, mix(terCol, vec3(1.0, 0.90, 0.56), 0.65), mGoldRim * 0.72);
  col *= 0.93 + 0.11 * batikWaxGrain(q, 52.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'way-legong-prada-fan',
      engine: 'wayang',
      variant: 9,
      label: 'Legong Keraton Fan',
      subtitle: 'Pleated Balinese gold-leaf fans, anisotropic satin sheen & kamboja blooms',
      defaultSeed: 0xb91c47,
      defaultPalette: 'songket',
      defaultComplexity: 0.72,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#FDE047', '#E11D48', '#1A0810'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;

  vec3 col = isD > 0.5 ? mix(surf, surfLow, 0.58) : mix(surf, priCont, 0.28);

  // 3 overlapping pleated Balinese Legong dancer prada fans with anisotropic silk-gold folding
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 pivot = i == 0 ? vec2(-0.26, -0.34) : (i == 1 ? vec2(0.28, -0.18) : vec2(-0.02, -0.44));
    float sway = loopSin(1.0, fi * 1.4) * 0.075;
    vec2 fp = rot2(sway + (fi - 1.0) * 0.22) * (p - pivot);
    float r = length(fp);
    float a = atan(fp.y, fp.x);

    float fanOpen = 1.08;
    float inAngle = smoothstep(-fanOpen, -fanOpen + 0.04, a - PI * 0.5) * (1.0 - smoothstep(fanOpen - 0.04, fanOpen, a - PI * 0.5));
    float dFan = max(r - 0.52, 0.08 - r);
    float mFan = (1.0 - smoothstep(-aa * 2.0, aa * 2.0, dFan)) * inAngle;
    float mRim = (1.0 - smoothstep(0.0, 0.012 + aa * 2.0, abs(r - 0.52))) * inAngle;

    // Crisp accordion pleats with 3D directional lighting & prada gold floral band
    float pleatPhase = a * (26.0 + floor(comp * 16.0));
    float pleatSlope = cos(pleatPhase);
    float pleatLit = 0.55 + 0.45 * pleatSlope;
    float pradaBand = smoothstep(0.32, 0.34, r) * (1.0 - smoothstep(0.47, 0.49, r));
    float kamboja = 1.0 - smoothstep(-0.02, 0.02, sdScallop(vec2(fract(a * 5.0) - 0.5, (r - 0.40) * 5.5), 0.16, 5.0, 0.055));

    vec3 silkA = i == 1 ? mix(priCol, vec3(0.45, 0.08, 0.48), 0.45) : priCol;
    vec3 goldPrada = mix(terCol, vec3(1.0, 0.90, 0.52), 0.62);
    float spec = pow(max(pleatSlope, 0.0), 8.0) * (0.55 + 0.45 * sin(r * 10.0 + uLoop.y * uExtra.w));

    vec3 fanCol = silkA * (0.62 + 0.52 * pleatLit);
    fanCol = mix(fanCol, goldPrada * (0.75 + 0.40 * pleatLit), pradaBand * (0.42 + 0.50 * kamboja));
    fanCol += vec3(1.0, 0.96, 0.80) * spec * (0.35 + 0.40 * depth);

    col = mix(col, fanCol, mFan);
    col = mix(col, goldPrada, mRim * 0.92);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
];
