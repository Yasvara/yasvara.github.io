import { WallpaperStyleModule } from '../../types';

export const REGIONAL_BATIK_MASTERPIECES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'btk-parang-barong-prada',
      engine: 'batik',
      variant: 10,
      label: 'Parang Barong Prada',
      subtitle: 'Royal Sultanate embossed 24K gold-leaf blades & carved sawut relief',
      defaultSeed: 0xa16207,
      defaultPalette: 'sogan',
      defaultComplexity: 0.72,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#FDE68A', '#B45309', '#1A0F07'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(-0.7854 + uSeedA.x * 0.10) * (p + loopOrbit(0.028, 0.2));
  float freq = 3.8 + comp * 3.4;
  vec2 g = q * freq + uSeedB.xy * 1.8;
  float lane = floor(g.y);
  vec2 f = vec2(fract(g.x + lane * 0.5) - 0.5, fract(g.y) - 0.5);

  // Sculpted S-curve royal Barong blade heightfield with double-scroll hooks & mlinjon jewels
  float ph = g.x * TAU + loopSin(1.0, 0.3) * 0.35;
  float spineY = sin(ph) * 0.22 + sin(ph * 2.0) * 0.055;
  float dy = f.y - spineY;
  float dBlade = abs(dy) - (0.145 + 0.045 * cos(ph));
  float dScrollA = sdCircle(f - vec2(0.16, spineY + 0.13), 0.115);
  float dScrollB = sdCircle(f - vec2(-0.16, spineY - 0.13), 0.115);
  float dForm = smin(dBlade, min(dScrollA, dScrollB), 0.06);

  // Embossed 3D relief height & analytical normal for brushed prada gold leaf
  float hForm = smoothstep(0.04, -0.10, dForm);
  float sawut = sin(dy * 58.0 + sin(ph) * 2.2) * 0.5 + 0.5;
  float mlinjon = sdRhombus(f - vec2(0.0, 0.48 * sign(f.y + 0.0001)), vec2(0.18, 0.10));
  float mlinjonInner = sdRhombus(f - vec2(0.0, 0.48 * sign(f.y + 0.0001)), vec2(0.08, 0.045));
  float hJewel = smoothstep(0.03, -0.05, mlinjon);

  vec2 nGrad = vec2(cos(ph) * 0.45, dy * 6.5) * hForm + (f - vec2(0.0, 0.48 * sign(f.y + 0.0001))) * 4.0 * hJewel;
  vec3 nrm = normalize(vec3(-nGrad.x, -nGrad.y, 1.0));
  vec3 lDir = normalize(vec3(cos(uGenomeB.x + loopSin(1.0, 0.0) * 0.35), sin(uGenomeB.x), 0.85));
  float diff = clamp(dot(nrm, lDir), 0.0, 1.0);
  float spec = pow(max(dot(reflect(-lDir, nrm), vec3(0.0, 0.0, 1.0)), 0.0), 32.0);
  float rimPrada = 1.0 - smoothstep(0.0, 0.022 + aa * freq * 1.4, abs(dForm));
  float innerGold = 1.0 - smoothstep(0.0, 0.015 + aa * freq, abs(dForm + 0.055));

  float cecek = batikIsenDots(g, 5.0, 0.14, aa);
  float crack = batikCrackle(q * 10.0 + uSeedB.xy * 2.0);
  float silk = batikWaxGrain(q, 48.0);

  vec3 obsidianSogan = isD > 0.5 ? mix(surf, surfLow, 0.65) : mix(surf, priCont, 0.25);
  vec3 soganBody = isD > 0.5 ? mix(priCont, priCol, 0.52) : mix(priCol, surfLow, 0.18);
  vec3 gold24k = mix(terCol, vec3(1.0, 0.90, 0.58), 0.58);
  vec3 goldSpec = vec3(1.0, 0.97, 0.86);

  vec3 col = obsidianSogan * (0.90 + 0.14 * silk);
  col = mix(col, soganBody * (0.72 + 0.40 * diff) * (0.88 + 0.16 * sawut), hForm);
  col = mix(col, gold24k * (0.75 + 0.45 * diff), max(rimPrada * 0.94, innerGold * 0.68));
  col = mix(col, mix(gold24k, priCol, 0.35), hJewel * 0.92);
  col = mix(col, goldSpec, (1.0 - smoothstep(-aa * freq, aa * freq, mlinjonInner)) * 0.88);
  col = mix(col, gold24k, cecek * (1.0 - hForm) * 0.38 * depth);
  col = mix(col, mix(col, gold24k, 0.42), crack * 0.24 * depth);
  col += goldSpec * spec * (0.35 + 0.55 * depth) * (max(rimPrada, hJewel) + hForm * 0.35);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-sidomukti-keraton',
      engine: 'batik',
      variant: 11,
      label: 'Sidomukti Keraton',
      subtitle: 'Bridal Yogyakarta diamond lattice, meru shrines & butterfly wings',
      defaultSeed: 0x854d0e,
      defaultPalette: 'sogan',
      defaultComplexity: 0.68,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.20,
      swatches: ['#F5D0A9', '#92400E', '#1E1108'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.02, 0.7);
  float scale = 3.2 + comp * 2.8;
  vec2 g = rot2(0.7854) * q * scale + uSeedB.xy * 1.4;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float parity = mod(abs(id.x + id.y), 2.0);

  // Outer serrated bridal sash borders (uceng-uceng / wajik frame)
  float dFrame = sdRoundBox(f, vec2(0.42), 0.03);
  float mFrameRim = 1.0 - smoothstep(0.0, 0.032 + aa * scale, abs(dFrame));
  float borderDots = batikIsenDots(g, 8.0, 0.16, aa) * (1.0 - smoothstep(0.02, 0.08, abs(dFrame)));

  // Alternate cells: Butterfly (Kupu-kupu) vs Sacred Meru Temple Shrine
  vec2 uf = rot2(-0.7854) * f;
  vec2 af = vec2(abs(uf.x), uf.y);
  float wingTop = sdVesica(rot2(0.55) * (af - vec2(0.14, 0.08)), 0.19, 0.085);
  float wingBot = sdVesica(rot2(-0.45) * (af - vec2(0.11, -0.09)), 0.13, 0.06);
  float body = sdRoundBox(uf, vec2(0.025, 0.15), 0.02);
  float dKupu = min(min(wingTop, wingBot), body);

  // Meru 3-tier royal pavilion roof inside odd cells
  float t1 = sdEquilateralTri(uf - vec2(0.0, 0.10), 0.14);
  float t2 = sdEquilateralTri(uf - vec2(0.0, -0.02), 0.19);
  float t3 = sdRoundBox(uf - vec2(0.0, -0.15), vec2(0.16, 0.055), 0.015);
  float dMeru = min(min(t1, t2), t3);

  float dMotif = parity < 0.5 ? dKupu : dMeru;
  float breath = 1.0 + 0.04 * loopSin(1.0, (id.x + id.y) * 0.6);
  dMotif /= breath;

  float mMotif = 1.0 - smoothstep(-aa * scale, aa * scale, dMotif);
  float mMotifRim = 1.0 - smoothstep(0.0, 0.018 + aa * scale, abs(dMotif));
  float innerVeins = 0.5 + 0.5 * sin(length(uf) * 46.0 - atan(uf.y, uf.x) * 6.0);
  float isenField = batikIsenDots(g, 5.0, 0.12, aa);
  float crack = batikCrackle(q * 9.0 + uSeedB.xy);
  float wax = batikWaxGrain(q, 44.0);

  vec3 darkSogan = isD > 0.5 ? mix(surf, surfLow, 0.55) : mix(surf, priCont, 0.22);
  vec3 soganWarm = isD > 0.5 ? mix(priCont, priCol, 0.58) : mix(priCol, surf, 0.20);
  vec3 ivoryWax = isD > 0.5 ? mix(terCol, vec3(0.98, 0.93, 0.80), 0.45) : mix(surf, terCont, 0.25);
  vec3 goldAccent = mix(terCol, vec3(1.0, 0.88, 0.56), 0.48);

  vec3 col = darkSogan;
  col = mix(col, mix(darkSogan, soganWarm, 0.45), isenField * 0.48 * depth);
  col = mix(col, soganWarm * (0.86 + 0.22 * innerVeins), mMotif * 0.92);
  col = mix(col, ivoryWax, mMotifRim * 0.85);
  col = mix(col, goldAccent, mFrameRim * 0.88);
  col = mix(col, ivoryWax, borderDots * 0.78 * depth);
  col = mix(col, mix(col, goldAccent, 0.38), crack * 0.22 * depth);
  col *= 0.92 + 0.14 * wax;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-sido-luhur-sawut',
      engine: 'batik',
      variant: 12,
      label: 'Sido Luhur Sawut',
      subtitle: 'Intricate ceplok rosettes, fine parallel hair-strokes & wax patina',
      defaultSeed: 0x713f12,
      defaultPalette: 'sogan',
      defaultComplexity: 0.70,
      defaultRefraction: 0.68,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.22,
      swatches: ['#E8C391', '#854D0E', '#18100A'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(uSeedA.x * 0.12) * (p + loopOrbit(0.022, 1.2));
  float grid = 3.6 + comp * 3.0;
  vec2 g = q * grid + uSeedB.xy * 1.5;
  vec2 f = fract(g) - 0.5;
  vec2 f2 = fract(g + 0.5) - 0.5;

  // Dual interlocking octagram ceplok rosettes
  float dOctA = min(sdRoundBox(f, vec2(0.26), 0.03), sdRoundBox(rot2(0.7854) * f, vec2(0.26), 0.03));
  float dScallop = sdScallop(f, 0.19, 8.0, 0.045 * (1.0 + 0.16 * loopSin(1.0, 0.0)));
  float dSub = sdScallop(f2, 0.15, 4.0, 0.045);

  // Fine radial sawut (parallel batik hair-strokes)
  float ang = atan(f.y, f.x);
  float rad = length(f);
  float sawut = smoothstep(0.35, 0.85, sin(ang * (24.0 + floor(comp * 16.0)) + rad * 14.0));
  float mOct = 1.0 - smoothstep(-aa * grid, aa * grid, dOctA);
  float mOctRim = 1.0 - smoothstep(0.0, 0.018 + aa * grid, abs(dOctA));
  float mPetal = 1.0 - smoothstep(-aa * grid, aa * grid, dScallop);
  float mSub = 1.0 - smoothstep(-aa * grid, aa * grid, dSub);
  float mSubRim = 1.0 - smoothstep(0.0, 0.016 + aa * grid, abs(dSub));
  float core = 1.0 - smoothstep(-aa * grid, aa * grid, sdCircle(f, 0.055));

  float waxCrack = batikCrackle(q * 12.0 + uSeedB.xy * 2.0);
  float weave = batikWaxGrain(q, 52.0);

  vec3 bg = isD > 0.5 ? mix(surf, surfLow, 0.55) : mix(surf, priCont, 0.24);
  vec3 sogan = isD > 0.5 ? mix(priCont, priCol, 0.60) : mix(priCol, surf, 0.16);
  vec3 cream = isD > 0.5 ? mix(terCol, vec3(0.98, 0.93, 0.82), 0.42) : mix(surf, terCont, 0.30);
  vec3 gold = mix(terCol, vec3(0.99, 0.88, 0.58), 0.45);

  vec3 col = bg;
  col = mix(col, sogan * (0.82 + 0.24 * sawut), mOct * 0.90);
  col = mix(col, mix(sogan, gold, 0.45), mPetal * (0.55 + 0.35 * sawut));
  col = mix(col, cream, mOctRim * 0.86);
  col = mix(col, mix(priCol, terCol, 0.42), mSub * 0.82);
  col = mix(col, gold, mSubRim * 0.80);
  col = mix(col, gold, core * 0.95);
  col = mix(col, mix(col, cream, 0.36), waxCrack * 0.26 * depth);
  col *= 0.91 + 0.15 * weave;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-tujuh-rupa-pekalongan',
      engine: 'batik',
      variant: 13,
      label: 'Pekalongan Tujuh Rupa',
      subtitle: 'Coastal botanical peonies, curling vines & translucent dye layers',
      defaultSeed: 0x0d9488,
      defaultPalette: 'banda',
      defaultComplexity: 0.72,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.02,
      defaultGrain: 0.16,
      swatches: ['#F472B6', '#2DD4BF', '#06191F'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.025, 0.4);

  // Flowing coastal botanical vine field (domain-warped silk dye watercolor wash)
  vec2 w = vec2(fbm2(q * 2.8 + uSeedB.xy), fbm2(q * 2.8 + vec2(4.7, 2.1)));
  vec2 qw = q + (w - 0.5) * (0.16 + comp * 0.10);
  float vine = abs(sin(qw.x * 7.5 + sin(qw.y * 5.2 + loopSin(1.0, 0.0) * 0.4) * 1.4));
  float mVine = smoothstep(0.14, 0.02, vine);

  // Multi-tiered botanical peony rosettes arranged in organic staggered grid
  float scale = 2.8 + comp * 2.2;
  vec2 g = q * scale + vec2(0.0, uSeedB.y);
  float row = floor(g.y);
  g.x += mod(row, 2.0) * 0.5;
  vec2 cid = floor(g);
  vec2 f = fract(g) - 0.5;
  float rotOff = hash21(cid) * TAU + loopSin(1.0, hash21(cid + 5.1) * TAU) * 0.12;
  vec2 fr = rot2(rotOff) * f;

  float outerPetal = sdScallop(fr, 0.27, 6.0, 0.075);
  float midPetal = sdScallop(rot2(0.52) * fr, 0.18, 6.0, 0.055);
  float innerPetal = sdScallop(fr, 0.10, 8.0, 0.025);
  float stamen = sdCircle(fr, 0.045);

  // Coastal dye harmonies (jade, lotus coral, coastal indigo, gilded pollen)
  vec3 bgDye = mix(isD > 0.5 ? surf : mix(surf, priCont, 0.28), mix(priCont, terCont, 0.45), fbm2(q * 3.4 + w));
  vec3 coralHue = mix(vec3(0.95, 0.44, 0.58), priCol, 0.42);
  vec3 jadeHue = mix(terCol, vec3(0.20, 0.82, 0.72), 0.45);
  vec3 goldPollen = vec3(1.0, 0.90, 0.58);
  vec3 inkLine = isD > 0.5 ? vec3(0.98, 0.96, 0.90) : vec3(0.09, 0.12, 0.16);

  vec3 col = bgDye;
  col = mix(col, jadeHue, mVine * 0.52 * depth);
  col = mix(col, mix(coralHue, jadeHue, hash21(cid + 9.3) * 0.6), (1.0 - smoothstep(-aa * scale, aa * scale, outerPetal)) * 0.88);
  col = mix(col, mix(coralHue, vec3(1.0, 0.86, 0.90), 0.35), (1.0 - smoothstep(-aa * scale, aa * scale, midPetal)) * 0.90);
  col = mix(col, mix(priCol, goldPollen, 0.45), (1.0 - smoothstep(-aa * scale, aa * scale, innerPetal)) * 0.92);
  col = mix(col, inkLine, (1.0 - smoothstep(0.0, 0.015 + aa * scale, abs(outerPetal))) * 0.65);
  col = mix(col, inkLine, (1.0 - smoothstep(0.0, 0.012 + aa * scale, abs(midPetal))) * 0.55);
  col = mix(col, goldPollen, (1.0 - smoothstep(-aa * scale, aa * scale, stamen)) * 0.96);

  float isen = batikIsenDots(q * 6.0, 4.0, 0.14, aa);
  col = mix(col, goldPollen, isen * smoothstep(0.0, 0.08, outerPetal) * 0.32 * depth);
  col *= 0.93 + 0.12 * batikWaxGrain(q, 42.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-gentongan-madura',
      engine: 'batik',
      variant: 14,
      label: 'Gentongan Madura',
      subtitle: 'Earthen-jar indigo & vermilion flame tendrils with clay crackle',
      defaultSeed: 0xb91c1c,
      defaultPalette: 'merapi',
      defaultComplexity: 0.70,
      defaultRefraction: 0.76,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.24,
      swatches: ['#FB923C', '#DC2626', '#14090A'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.03, 0.9);

  // Bold Madurese flame-spiral tendrils (ukel & lidah api) via multi-octave curl warp
  vec2 cw = vec2(
    sin(q.y * (6.0 + comp * 4.0) + fbm2(q * 4.2 + uSeedB.xy) * 3.8 + loopSin(1.0, 0.0) * 0.5),
    cos(q.x * (5.5 + comp * 4.0) - fbm2(q * 4.2 + vec2(5.1, 1.9)) * 3.8)
  );
  vec2 pq = q + cw * (0.14 + 0.08 * depth);
  float flameBand = sin(pq.x * 11.0 + pq.y * 7.0 + sin(pq.y * 14.0) * 0.8);
  float mFlame = smoothstep(-0.15, 0.18, flameBand);
  float mFlameEdge = 1.0 - smoothstep(0.0, 0.16, abs(flameBand));

  // Bold geometric coastal scallops overlaid
  float grid = 3.2 + comp * 2.4;
  vec2 gf = fract(q * grid + uSeedB.xy) - 0.5;
  float dMed = sdScallop(gf, 0.26, 5.0, 0.065);
  float mMed = 1.0 - smoothstep(-aa * grid, aa * grid, dMed);
  float mMedRim = 1.0 - smoothstep(0.0, 0.025 + aa * grid, abs(dMed));
  float dDot = sdCircle(gf, 0.08);
  float mDot = 1.0 - smoothstep(-aa * grid, aa * grid, dDot);

  // Authentic fermented gentongan earthen-jar crackle (remukan)
  float crack = batikCrackle(q * (13.0 + comp * 6.0) + uSeedB.xy * 2.0);
  float waxTex = batikWaxGrain(q, 38.0);

  vec3 maduraIndigo = isD > 0.5 ? mix(surf, vec3(0.06, 0.09, 0.20), 0.55) : mix(surfLow, priCont, 0.35);
  vec3 vermilion = isD > 0.5 ? mix(priCol, vec3(0.92, 0.24, 0.14), 0.45) : priCol;
  vec3 turmericGold = mix(terCol, vec3(1.0, 0.82, 0.36), 0.52);

  vec3 col = mix(maduraIndigo, vermilion, mFlame * 0.88);
  col = mix(col, turmericGold, mFlameEdge * 0.72 * depth);
  col = mix(col, mix(maduraIndigo, vermilion, 0.25), mMed * 0.72);
  col = mix(col, turmericGold, mMedRim * 0.90);
  col = mix(col, mix(turmericGold, vec3(1.0, 0.96, 0.84), 0.4), mDot * 0.92);
  col = mix(col, mix(turmericGold, vermilion, 0.35), crack * (0.40 + 0.28 * depth));
  col *= 0.90 + 0.16 * waxTex;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-lasem-phoenix',
      engine: 'batik',
      variant: 15,
      label: 'Lasem Tiga Negeri',
      subtitle: 'Peranakan crimson-blood silk, twin phoenix plumes & cloud medallions',
      defaultSeed: 0x9f1239,
      defaultPalette: 'songket',
      defaultComplexity: 0.72,
      defaultRefraction: 0.80,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#F6C96E', '#BE123C', '#1C0910'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.02, 1.5);
  vec2 sym = vec2(abs(q.x), q.y);

  // Sweeping Peranakan Phoenix (Burung Hong) tail plumes fanning symmetrically
  float plumeSum = 0.0;
  float goldRim = 0.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float ang = 0.22 + fi * 0.24 + loopSin(1.0, fi * 0.5) * 0.04;
    vec2 rp = rot2(-ang) * (sym - vec2(0.04, -0.34));
    float arch = sin(rp.y * 5.2 + fi * 0.7) * 0.095;
    float dFeather = abs(rp.x - arch) - (0.042 * (1.0 - clamp(rp.y, 0.0, 0.85) * 0.65));
    float inLen = smoothstep(-0.02, 0.04, rp.y) * (1.0 - smoothstep(0.55 + fi * 0.06, 0.68 + fi * 0.06, rp.y));
    float eye = sdCircle(rp - vec2(arch, 0.44 + fi * 0.05), 0.036);
    plumeSum = max(plumeSum, (1.0 - smoothstep(-aa * 2.0, aa * 2.0, dFeather)) * inLen);
    goldRim = max(goldRim, (1.0 - smoothstep(0.0, 0.012 + aa * 2.0, abs(dFeather))) * inLen);
    goldRim = max(goldRim, 1.0 - smoothstep(-aa * 2.0, aa * 2.0, abs(eye) - 0.008));
  }

  // Swirling Tiga Negeri cloud lattice backdrop (getih pitik red + indigo + sogan gold)
  float clouds = fbm2(q * (4.2 + comp * 3.0) + uSeedB.xy);
  float cloudContour = 1.0 - smoothstep(0.0, 0.07, abs(fract(clouds * 5.0) - 0.5));
  float medD = sdScallop(q - vec2(0.0, 0.16), 0.16, 8.0, 0.04);
  float mMed = 1.0 - smoothstep(-aa * 2.0, aa * 2.0, medD);
  float mMedRim = 1.0 - smoothstep(0.0, 0.014 + aa * 2.0, abs(medD));

  vec3 getihRed = isD > 0.5 ? mix(surf, priCol, 0.55) : mix(priCol, surf, 0.22);
  vec3 indigoSky = isD > 0.5 ? mix(surfLow, vec3(0.08, 0.14, 0.30), 0.62) : mix(surf, priCont, 0.42);
  vec3 goldThread = mix(terCol, vec3(1.0, 0.90, 0.62), 0.55);

  vec3 col = mix(getihRed, indigoSky, smoothstep(0.35, 0.68, clouds));
  col = mix(col, goldThread, cloudContour * 0.35 * depth);
  col = mix(col, mix(priCol, terCol, 0.35), plumeSum * 0.88);
  col = mix(col, mix(indigoSky, goldThread, 0.35), mMed * 0.82);
  col = mix(col, goldThread, max(goldRim * 0.92, mMedRim * 0.90));
  col *= 0.92 + 0.14 * batikWaxGrain(q, 48.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-tenun-sumba-kuda',
      engine: 'batik',
      variant: 16,
      label: 'Tenun Ikat Sumba',
      subtitle: 'East NTT royal narrative bands, patola stars & hand-spun slub weave',
      defaultSeed: 0x7c2d12,
      defaultPalette: 'merapi',
      defaultComplexity: 0.68,
      defaultRefraction: 0.72,
      defaultScale: 0.52,
      defaultAngle: 0.0,
      defaultGrain: 0.26,
      swatches: ['#FDBA74', '#9A3412', '#170D0A'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + vec2(loopSin(1.0, 0.0) * 0.02, 0.0);

  // Horizontal Sumba hinggi textile registers with hand-tied ikat feathering
  float bandFreq = 4.2 + comp * 2.6;
  float yBand = q.y * bandFreq + uSeedB.y * 1.5;
  float bandIdx = floor(yBand);
  float fy = fract(yBand) - 0.5;
  float bandType = mod(abs(bandIdx), 3.0);

  // Authentic warp-ikat dye bleed feathering along vertical warp threads
  float ikatBlur = (vnoise(vec2(floor(q.x * 95.0) * 0.37, q.y * 8.0)) - 0.5) * 0.055;
  float xRep = fract(q.x * (3.6 + comp * 2.2) + bandIdx * 0.5) - 0.5;
  vec2 cell = vec2(xRep, fy + ikatBlur);

  // Register 0: Patola 8-pointed royal diamond star; Register 1: Stepped Kaliuda zigzag; Register 2: Ancestral tree motif
  float patola = min(sdRhombus(cell, vec2(0.32, 0.32)), sdRoundBox(cell, vec2(0.18, 0.18), 0.02));
  float patolaCore = sdRhombus(cell, vec2(0.11, 0.11));
  float kaliuda = abs(abs(xRep) * 1.4 - abs(fy + ikatBlur) - 0.08) - 0.055;
  float tree = min(
    sdRoundBox(cell, vec2(0.035, 0.36), 0.01),
    min(sdSegment(vec2(abs(cell.x), cell.y), vec2(0.0, 0.04), vec2(0.24, 0.24)) - 0.035,
        sdSegment(vec2(abs(cell.x), cell.y), vec2(0.0, -0.14), vec2(0.20, 0.02)) - 0.032)
  );

  float dPat = bandType < 0.5 ? patola : (bandType < 1.5 ? kaliuda : tree);
  float mPat = 1.0 - smoothstep(-aa * 6.0, aa * 6.0, dPat);
  float mCore = bandType < 0.5 ? (1.0 - smoothstep(-aa * 6.0, aa * 6.0, patolaCore)) : 0.0;
  float bandBorder = 1.0 - smoothstep(0.0, 0.045, abs(abs(fy) - 0.46));

  // Hand-spun organic cotton slub threads
  float slub = vnoise(vec2(q.x * 110.0, q.y * 24.0));
  float warp = 0.5 + 0.5 * sin(q.x * 210.0 + slub * 1.6);
  float weft = 0.5 + 0.5 * sin(q.y * 170.0);

  vec3 indigoDark = isD > 0.5 ? mix(surf, vec3(0.06, 0.09, 0.15), 0.58) : mix(surfLow, priCont, 0.38);
  vec3 kombuRed = isD > 0.5 ? mix(priCol, vec3(0.68, 0.18, 0.10), 0.45) : priCol;
  vec3 rawCotton = isD > 0.5 ? mix(terCol, vec3(0.96, 0.90, 0.78), 0.55) : mix(surf, terCont, 0.35);

  vec3 col = bandType < 1.5 ? indigoDark : kombuRed;
  col = mix(col, rawCotton, mPat * 0.88);
  col = mix(col, kombuRed, mCore * 0.90);
  col = mix(col, mix(terCol, rawCotton, 0.45), bandBorder * (0.72 + 0.25 * depth));
  col *= 0.86 + 0.16 * mix(warp, weft, 0.45) + 0.06 * slub;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-tapis-lampung-gold',
      engine: 'batik',
      variant: 17,
      label: 'Tapis Lampung',
      subtitle: 'Couched metallic gold-thread mountain embroidery & ceremonial ships',
      defaultSeed: 0xb45309,
      defaultPalette: 'songket',
      defaultComplexity: 0.72,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#FDE047', '#9F1239', '#19080E'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + vec2(0.0, loopSin(1.0, 0.0) * 0.018);

  // Horizontal couched-gold embroidery tiers (tapis pucuk rebung & jung ships)
  float tiers = 4.5 + comp * 3.0;
  float ty = q.y * tiers + uSeedB.y;
  float rowId = floor(ty);
  float fy = fract(ty) - 0.5;
  float fx = fract(q.x * (3.2 + comp * 2.4) + rowId * 0.5) - 0.5;

  // Stepped geometric mountain peaks + nested diamond bullion stitches
  float peak = abs(fx) * 1.1 + fy - 0.14;
  float mPeak = 1.0 - smoothstep(-aa * 6.0, aa * 6.0, peak);
  float peakBands = smoothstep(0.35, 0.65, sin(peak * 42.0));
  float dia = sdRhombus(vec2(fx, fy - 0.16), vec2(0.16, 0.16));
  float mDia = 1.0 - smoothstep(-aa * 6.0, aa * 6.0, dia);
  float goldStripe = 1.0 - smoothstep(0.0, 0.055, abs(abs(fy) - 0.44));

  // Couched gold-thread anisotropic directional shimmer
  float stitch = 0.5 + 0.5 * sin(q.x * 260.0 + rowId * 2.1);
  float silkWarp = 0.5 + 0.5 * sin(q.y * 180.0);
  float aniso = pow(0.5 + 0.5 * sin(q.x * 6.0 - q.y * 4.5 + uLoop.y * uExtra.w + uGenomeB.x), 3.0);

  vec3 maroonSilk = isD > 0.5 ? mix(surf, priCont, 0.58) : mix(priCol, surf, 0.25);
  vec3 deepIndigo = isD > 0.5 ? mix(surfLow, vec3(0.07, 0.06, 0.12), 0.5) : mix(surf, priCont, 0.35);
  vec3 goldThread = mix(terCol, vec3(1.0, 0.90, 0.52), 0.55 + 0.35 * aniso);
  vec3 goldGlint = vec3(1.0, 0.98, 0.86);

  vec3 col = mod(abs(rowId), 2.0) < 0.5 ? maroonSilk : deepIndigo;
  col *= 0.88 + 0.16 * silkWarp;
  float goldMask = max(max(mPeak * (0.45 + 0.55 * peakBands), mDia * 0.94), goldStripe * 0.92);
  col = mix(col, goldThread * (0.76 + 0.34 * stitch), goldMask);
  col += goldGlint * aniso * stitch * goldMask * (0.35 + 0.45 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-sasirangan-banjar',
      engine: 'batik',
      variant: 18,
      label: 'Sasirangan Banjar',
      subtitle: 'South Kalimantan stitched tie-dye waves, gigi haruan & silk bleed',
      defaultSeed: 0x059669,
      defaultPalette: 'pandan',
      defaultComplexity: 0.66,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.06,
      defaultGrain: 0.16,
      swatches: ['#6EE7B7', '#10B981', '#071B14'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics', 'batik'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(0.28 + uSeedA.x * 0.15) * (p + loopOrbit(0.025, 0.5));

  // Organic stitched tie-dye fluid diffusion warp
  float n1 = fbm2(q * (3.5 + comp * 2.5) + uSeedB.xy);
  float n2 = fbm2(q * 8.5 - uSeedB.xy * 1.4);
  vec2 qw = q + vec2(n1 - 0.5, n2 - 0.5) * (0.14 + 0.08 * depth);

  // Gigi Haruan (serrated snakehead teeth) & Iris Pudak wavy stitched pleats
  float waveFreq = 5.5 + comp * 4.5;
  float saw = abs(fract(qw.y * 7.0 + loopSin(1.0, 0.0) * 0.25) - 0.5) * 2.0;
  float ribbonCoord = qw.x * waveFreq + saw * 0.85 + sin(qw.y * 4.0) * 0.65;
  float pleat = abs(fract(ribbonCoord) - 0.5) * 2.0;

  // Stitched resist seam with soft capillary watercolor halo
  float seam = exp(-pleat * (14.0 + depth * 8.0));
  float halo = smoothstep(0.06, 0.42, pleat) * (1.0 - smoothstep(0.42, 0.88, pleat));
  float stitchDots = smoothstep(0.55, 0.92, sin(qw.y * 95.0)) * seam;

  vec3 riverDeep = isD > 0.5 ? mix(surf, priCont, 0.48) : mix(surf, priCont, 0.28);
  vec3 emeraldSilk = isD > 0.5 ? mix(priCol, terCol, 0.45) : mix(priCol, secCont, 0.35);
  vec3 saffronBleed = mix(terCol, vec3(1.0, 0.92, 0.62), 0.52);

  vec3 col = mix(riverDeep, emeraldSilk, halo * 0.92);
  col = mix(col, saffronBleed, smoothstep(0.68, 0.96, pleat) * 0.72 * depth);
  col = mix(col, vec3(0.98, 0.97, 0.90), seam * (0.68 + 0.28 * stitchDots));
  col *= 0.91 + 0.14 * batikWaxGrain(q, 54.0);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-tenun-dayak-pua',
      engine: 'batik',
      variant: 19,
      label: 'Pua Kumbu Dayak',
      subtitle: 'Kalimantan sacred interlocking fern spirals & serpent eye weave',
      defaultSeed: 0x9a3412,
      defaultPalette: 'sogan',
      defaultComplexity: 0.74,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.22,
      swatches: ['#F59E0B', '#9A3412', '#170C08'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.02, 1.1);
  float scale = 3.0 + comp * 2.4;
  vec2 g = q * scale + uSeedB.xy;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  // Bilateral mirror symmetry per Dayak sacred panel
  vec2 mf = vec2(abs(f.x), abs(f.y));

  // Keluk Paku (coiling jungle fern spiral) + Naga diamond eye
  float r = length(mf - vec2(0.24, 0.24));
  float a = atan(mf.y - 0.24, mf.x - 0.24);
  float spiral = abs(fract(r * 4.5 - a / TAU + loopSin(1.0, (id.x + id.y) * 0.5) * 0.08) - 0.5);
  float mSpiral = (1.0 - smoothstep(0.12, 0.22, spiral)) * smoothstep(0.28, 0.14, r);

  float dEye = sdVesica(f, 0.24, 0.13);
  float dPupil = sdRhombus(f, vec2(0.09, 0.09));
  float dBorder = sdRhombus(f, vec2(0.46, 0.46));

  float mEye = 1.0 - smoothstep(-aa * scale, aa * scale, dEye);
  float mEyeRim = 1.0 - smoothstep(0.0, 0.022 + aa * scale, abs(dEye));
  float mPupil = 1.0 - smoothstep(-aa * scale, aa * scale, dPupil);
  float mBorder = 1.0 - smoothstep(0.0, 0.024 + aa * scale, abs(dBorder));

  float weave = 0.5 + 0.5 * sin(q.x * 190.0) * sin(q.y * 190.0);
  vec3 engkuduRed = isD > 0.5 ? mix(surf, priCont, 0.55) : mix(priCol, surf, 0.24);
  vec3 charcoal = isD > 0.5 ? surfLow : mix(surfLow, priCont, 0.35);
  vec3 ivoryBone = isD > 0.5 ? mix(terCol, vec3(0.97, 0.92, 0.80), 0.52) : mix(surf, terCont, 0.35);

  vec3 col = mix(charcoal, engkuduRed, 0.58);
  col = mix(col, ivoryBone, mSpiral * (0.72 + 0.22 * depth));
  col = mix(col, mix(charcoal, priCol, 0.42), mEye * 0.90);
  col = mix(col, ivoryBone, max(mEyeRim * 0.92, mBorder * 0.85));
  col = mix(col, mix(terCol, vec3(1.0, 0.86, 0.48), 0.5), mPupil * 0.96);
  col *= 0.89 + 0.16 * weave;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-karawo-gorontalo',
      engine: 'batik',
      variant: 20,
      label: 'Karawo Sulam',
      subtitle: 'Gorontalo drawn-thread openwork mesh & pearlescent star embroidery',
      defaultSeed: 0x1d4ed8,
      defaultPalette: 'indigo',
      defaultComplexity: 0.72,
      defaultRefraction: 0.82,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#93C5FD', '#2563EB', '#091021'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.018, 0.4);

  // Drawn-thread micro-mesh grid (filigree openwork lattice)
  float meshFreq = 32.0 + comp * 24.0;
  vec2 mf = fract(q * meshFreq) - 0.5;
  float threadX = 1.0 - smoothstep(0.08, 0.16, abs(mf.x));
  float threadY = 1.0 - smoothstep(0.08, 0.16, abs(mf.y));
  float mesh = max(threadX, threadY);
  float meshVoid = 1.0 - mesh;

  // Pixel-aligned cross-stitch embroidery motif (Gorontalo floral star & diamond trellis)
  float cellFreq = 3.5 + comp * 2.5;
  vec2 snapped = (floor(q * meshFreq) + 0.5) / meshFreq;
  vec2 g = snapped * cellFreq + uSeedB.xy;
  vec2 f = fract(g) - 0.5;

  float dStar = min(sdRhombus(f, vec2(0.32, 0.13)), sdRhombus(f, vec2(0.13, 0.32)));
  float dDiag = min(sdRhombus(rot2(0.7854) * f, vec2(0.28, 0.09)), sdRhombus(rot2(0.7854) * f, vec2(0.09, 0.28)));
  float dEmb = min(dStar, dDiag);
  float mEmb = 1.0 - smoothstep(-0.02, 0.02, dEmb);
  float mFrame = 1.0 - smoothstep(0.0, 0.035, abs(sdRoundBox(f, vec2(0.45), 0.02)));

  float sheen = 0.65 + 0.35 * sin((q.x + q.y) * 7.0 + uLoop.y * uExtra.w);
  vec3 silkBack = isD > 0.5 ? mix(surf, surfLow, 0.58) : mix(surf, priCont, 0.26);
  vec3 backlitVoid = isD > 0.5 ? mix(priCont, terCol, 0.35) * 0.45 : mix(surfLow, priCont, 0.48);
  vec3 satinThread = isD > 0.5 ? mix(priCol, vec3(0.92, 0.96, 1.0), 0.45 * sheen) : mix(priCol, surf, 0.12);
  vec3 pearlGold = mix(terCol, vec3(1.0, 0.96, 0.86), 0.55 * sheen);

  vec3 col = mix(silkBack, backlitVoid, meshVoid * (0.45 + 0.35 * depth));
  col = mix(col, satinThread * (0.85 + 0.28 * mesh), mEmb * 0.94);
  col = mix(col, pearlGold * (0.82 + 0.30 * mesh), mFrame * 0.88);
  col += pearlGold * pow(sheen, 3.0) * mEmb * mesh * 0.32 * depth;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'btk-kain-besurek',
      engine: 'batik',
      variant: 21,
      label: 'Besurek Bengkulu',
      subtitle: 'Calligraphic silk ribbons, Rafflesia rosettes & gilded stipple trim',
      defaultSeed: 0xbe123c,
      defaultPalette: 'songket',
      defaultComplexity: 0.70,
      defaultRefraction: 0.76,
      defaultScale: 0.50,
      defaultAngle: 0.02,
      defaultGrain: 0.18,
      swatches: ['#FDE68A', '#BE123C', '#1C0910'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics', 'batik'],
    glslBody: `
  float aa = 2.0 / max(min(uResolution.x, uResolution.y), 1.0);
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = p + loopOrbit(0.02, 0.8);

  // Flowing calligraphic stroke ribbons (khat besurek arabesques)
  float bandY = q.y * (5.0 + comp * 3.0) + uSeedB.y;
  float bandId = floor(bandY);
  float fy = fract(bandY) - 0.5;
  float xFlow = q.x * 8.0 + bandId * 1.9 + loopSin(1.0, bandId * 0.6) * 0.35;
  float strokeCurve = sin(xFlow) * 0.16 + sin(xFlow * 2.0 + 0.9) * 0.07 + cos(xFlow * 3.0) * 0.035;
  float nibWidth = 0.038 + 0.024 * abs(cos(xFlow * 1.5));
  float dCallig = abs(fy - strokeCurve) - nibWidth;
  float mCallig = 1.0 - smoothstep(-aa * 6.0, aa * 6.0, dCallig);
  float mCalligGlow = exp(-max(dCallig, 0.0) * 26.0);

  // Stylized 5-petal Rafflesia Arnoldii medallions nestled between calligraphic bands
  float rScale = 2.6 + comp * 1.8;
  vec2 rg = q * rScale + vec2(0.5, 0.25);
  vec2 rf = fract(rg) - 0.5;
  float dRaff = sdScallop(rf, 0.17, 5.0, 0.06);
  float dRaffCore = sdCircle(rf, 0.075);
  float mRaff = 1.0 - smoothstep(-aa * rScale, aa * rScale, dRaff);
  float mRaffRim = 1.0 - smoothstep(0.0, 0.015 + aa * rScale, abs(dRaff));
  float mCore = 1.0 - smoothstep(-aa * rScale, aa * rScale, dRaffCore);
  float spots = batikIsenDots(rf * 3.0, 4.0, 0.18, aa) * mRaff * (1.0 - mCore);

  vec3 velvetGround = isD > 0.5 ? mix(surf, priCont, 0.45) : mix(surf, priCont, 0.32);
  vec3 crimson = isD > 0.5 ? mix(priCol, surfLow, 0.18) : priCol;
  vec3 goldInk = mix(terCol, vec3(1.0, 0.92, 0.62), 0.56);

  vec3 col = velvetGround;
  col = mix(col, crimson, mRaff * 0.88);
  col = mix(col, goldInk, spots * 0.68);
  col = mix(col, mix(surfLow, crimson, 0.35), mCore * 0.92);
  col = mix(col, goldInk, mRaffRim * 0.85);
  col += goldInk * mCalligGlow * 0.24 * depth;
  col = mix(col, goldInk, mCallig * 0.92);
  col *= 0.91 + 0.15 * batikWaxGrain(q, 46.0);
  return clamp(col, 0.0, 1.0);
`,
  },
];
