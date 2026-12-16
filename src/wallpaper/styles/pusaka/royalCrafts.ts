import { WallpaperStyleModule } from '../../types';

export const PUSAKA_CRAFT_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'pus-keris-naga-emas',
      engine: 'pusaka',
      variant: 5,
      label: 'Keris Naga Emas',
      subtitle: '9-Luk Meteoritic Pamor Steel & 24K Kinatah Gold',
      defaultSeed: 0x2e4c6b,
      defaultPalette: 'songket',
      defaultComplexity: 0.84,
      defaultRefraction: 0.86,
      defaultScale: 0.5,
      defaultAngle: 0.18,
      defaultGrain: 0.1,
      swatches: ['#0c1218', '#7d92a6', '#f2c44d'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  vec2 uv = p * rot2(uExtra.x * 0.6 - 0.35);
  float ySpan = clamp((uv.y + 0.58) / 1.16, 0.0, 1.0);

  // Ceremonial 9-luk sinusoidal undulating Keris blade spine
  float lukCount = 4.5; // 9 alternating curves along blade length
  float lukAmp = 0.062 * sin(ySpan * PI) * (0.75 + 0.35 * uControls.x);
  float spineX = sin(ySpan * TAU * lukCount + uSeedB.z * 0.5) * lukAmp;
  float dx = uv.x - spineX;

  // Tapered blade width with flaring asymmetric ganja / sor-soran guard at base
  float bladeHalfW = mix(0.115, 0.008, pow(ySpan, 0.82)) * (1.0 + 0.12 * cos(ySpan * TAU * lukCount));
  float ganjaFlare = exp(-pow((uv.y + 0.44) * 14.0, 2.0)) * 0.085 * smoothstep(-0.18, 0.15, uv.x);
  float halfW = bladeHalfW + ganjaFlare;
  float inY = smoothstep(-0.56, -0.52, uv.y) * smoothstep(0.6, 0.55, uv.y);
  float bladeMask = (1.0 - smoothstep(halfW - 0.008, halfW + 0.006, abs(dx))) * inY;
  float bevel = clamp(1.0 - abs(dx) / max(halfW, 0.005), 0.0, 1.0);

  // Meteoritic nickel-iron Pamor Damascus fold patterns (Pamor Beras Wutah & Uler Lulut)
  vec2 pamorP = vec2(dx * 16.0, uv.y * 9.0);
  float warp = fbm2(pamorP * 1.4 + uSeedB.xy * 2.0);
  float foldBands = ridgedFbm(pamorP * vec2(1.8, 1.2) + vec2(warp * 2.4, sin(uv.y * 22.0) * 0.4));
  float pamorSilver = smoothstep(0.42, 0.78, sin(foldBands * (14.0 + uControls.x * 10.0) + warp * 5.0) * 0.5 + 0.5);

  // Inlaid 24K Kinatah gold dragon-vine ornamentation along central ridge & base
  float kinatahZone = smoothstep(0.42, -0.15, uv.y) * exp(-abs(dx) * 28.0);
  float kinatahVine = smoothstep(0.54, 0.76, sin(uv.y * 52.0 + sin(dx * 65.0) * 2.0) * 0.5 + 0.5 + 0.35 * vnoise(uv * 32.0));
  float kinatahMask = clamp(kinatahZone * kinatahVine * 1.4 + exp(-abs(dx) * 90.0) * smoothstep(0.15, -0.45, uv.y) * 0.75, 0.0, 1.0) * bladeMask;

  // Anisotropic metallic normal & moving studio light reflection
  float lightPhase = uGenomeB.x + uLoop.y * uExtra.w;
  vec3 N = normalize(vec3(sign(dx) * (1.0 - bevel * 0.72) + (foldBands - 0.5) * 0.22, (warp - 0.5) * 0.14, 0.65 + bevel * 0.45));
  vec3 L = normalize(vec3(cos(lightPhase) * 0.75, sin(lightPhase) * 0.45, 0.82));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 48.0);
  float fres = fresnelSchlick(max(dot(N, V), 0.0), 0.25);

  // Velvet dark emerald/indigo pusaka cloth backdrop with subtle sacred aura
  float cloth = fbm2(uv * 11.0 + uSeedB.xy * 3.0);
  vec3 bg = mix(surfLow, priCont, 0.24 + cloth * 0.22) * (isD > 0.5 ? 0.52 : 0.88);
  float bladeAura = exp(-abs(dx) * 5.5) * inY * (0.35 + 0.35 * uControls.y);
  bg += mix(priCol, terCol, 0.55) * bladeAura * 0.42;

  // Forged meteoritic iron (dark warangan) + silvery nickel pamor + 24K gold kinatah
  vec3 ironSteel = mix(vec3(0.07, 0.08, 0.11), vec3(0.24, 0.28, 0.36), max(dot(N, L), 0.0));
  vec3 nickelPamor = mix(vec3(0.58, 0.65, 0.74), vec3(0.92, 0.95, 1.0), 0.4 + 0.6 * spec);
  vec3 bladeCol = mix(ironSteel, nickelPamor, pamorSilver * (0.62 + 0.28 * uControls.y));
  bladeCol += spectralTint(bevel * 0.5 + fres * 0.8) * fres * 0.18;
  vec3 gold24k = mix(vec3(0.76, 0.5, 0.14), vec3(1.0, 0.88, 0.42), clamp(0.45 + spec * 0.9, 0.0, 1.0));
  bladeCol = mix(bladeCol, gold24k, kinatahMask);
  bladeCol += vec3(1.0, 0.96, 0.88) * spec * 0.65;

  vec3 col = mix(bg, bladeCol, bladeMask);
  col += vec3(1.0, 0.92, 0.68) * starSpike(uv - vec2(spineX, -0.34), 0.032) * 0.48;
  return col;
`,
  },
  {
    spec: {
      id: 'pus-sriwijaya-filigree',
      engine: 'pusaka',
      variant: 6,
      label: 'Emas Sriwijaya',
      subtitle: 'Antique 22K Palembang Gold Granulation & Jewels',
      defaultSeed: 0xa76c14,
      defaultPalette: 'sogan',
      defaultComplexity: 0.84,
      defaultRefraction: 0.8,
      defaultScale: 0.5,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#221308', '#d49a2a', '#ffe38f'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics', 'batik'],
    glslBody: `
  vec2 uv = p * rot2(uExtra.x * 0.5 + uLoop.y * uExtra.w * 0.12);
  float r = length(uv);
  float a = atan(uv.y, uv.x);

  // 12-fold Sriwijaya royal gold lotus mandala symmetry
  float folds = 12.0;
  float seg = TAU / folds;
  float fa = abs(mod(a + seg * 0.5, seg) - seg * 0.5);
  vec2 fp = vec2(cos(fa), sin(fa)) * r;

  // Concentric braided twisted-wire gold filigree rings
  float ringFreq = 16.0 + uControls.x * 8.0;
  float wireRing1 = 1.0 - smoothstep(0.008, 0.017, abs(r - 0.18));
  float wireRing2 = 1.0 - smoothstep(0.009, 0.019, abs(r - 0.34));
  float wireRing3 = 1.0 - smoothstep(0.01, 0.022, abs(r - 0.5));
  float twistMod = 0.5 + 0.5 * sin(a * 96.0 + r * 40.0);

  // Sculpted Palembang lotus petal arches & micro-granulation gold beads (butiran emas)
  float petalCurve = 0.25 + 0.09 * cos(fa * 6.0) + 0.03 * cos(fa * 12.0);
  float petalWire = 1.0 - smoothstep(0.007, 0.016, abs(r - petalCurve));
  float outerArch = 0.42 + 0.08 * cos(fa * 6.0 - 0.4);
  float outerWire = 1.0 - smoothstep(0.008, 0.018, abs(r - outerArch));

  // Stamped gold granulation micro-beads along concentric circles
  float beadA = mod(a, TAU / 36.0) - PI / 36.0;
  float bead1 = 1.0 - smoothstep(0.008, 0.014, length(vec2(r - 0.21, beadA * 0.21)));
  float bead2 = 1.0 - smoothstep(0.009, 0.015, length(vec2(r - 0.375, beadA * 0.375)));
  float bead3 = 1.0 - smoothstep(0.01, 0.017, length(vec2(r - 0.535, beadA * 0.535)));
  float fineFiligree = smoothstep(0.45, 0.78, sin(fp.x * 48.0 + sin(fp.y * 54.0) * 1.5)) * smoothstep(0.58, 0.16, r) * smoothstep(0.08, 0.15, r);

  // Faceted Burmese ruby center & 12 emerald cabochon jewels set in gold bezels
  float centerRuby = 1.0 - smoothstep(0.082, 0.092, r);
  float rubyBezel = 1.0 - smoothstep(0.008, 0.018, abs(r - 0.095));
  vec2 gemPos = vec2(0.41, 0.0);
  float gemD = length(fp - gemPos);
  float outerGem = 1.0 - smoothstep(0.026, 0.032, gemD);
  float outerBezel = 1.0 - smoothstep(0.006, 0.013, abs(gemD - 0.034));

  float goldRelief = clamp(
    (wireRing1 + wireRing2 + wireRing3) * (0.65 + 0.35 * twistMod) +
    petalWire * 0.9 + outerWire * 0.85 +
    (bead1 + bead2 + bead3) * 0.95 +
    rubyBezel + outerBezel + fineFiligree * 0.48,
    0.0, 1.0
  );

  // Hammered antique gold leaf base & specular studio sweep
  float hammer = fbm2(uv * 22.0 + uSeedB.xy * 2.0);
  float sweepAngle = uGenomeB.x + uLoop.y * uExtra.w;
  float glint = pow(max(cos(a - sweepAngle) * 0.5 + 0.5, 0.0), 6.0) * (0.55 + 0.45 * twistMod);

  vec3 antiqueBase = mix(surfLow, vec3(0.24, 0.13, 0.05), 0.65) * (0.75 + 0.35 * hammer);
  vec3 gold22k = mix(vec3(0.68, 0.43, 0.11), mix(vec3(1.0, 0.84, 0.38), terCol, 0.25), clamp(0.4 + glint * 0.75 + hammer * 0.25, 0.0, 1.0));
  vec3 col = mix(antiqueBase, gold22k, goldRelief);
  col += vec3(1.0, 0.95, 0.75) * pow(glint, 3.0) * goldRelief * (0.45 + 0.55 * uControls.y);

  // Faceted ruby & emerald optical reflections
  float rubyFacet = 0.5 + 0.5 * cos(a * 6.0 + r * 35.0 + sweepAngle);
  vec3 rubyCol = mix(vec3(0.45, 0.03, 0.08), vec3(0.98, 0.22, 0.28), rubyFacet * 0.75) + vec3(1.0, 0.85, 0.85) * pow(max(1.0 - length(uv - vec2(-0.025, 0.028)) * 14.0, 0.0), 4.0);
  vec3 emeraldCol = mix(vec3(0.03, 0.28, 0.18), vec3(0.18, 0.82, 0.54), 0.5 + 0.5 * sin(gemD * 80.0 + sweepAngle));

  col = mix(col, rubyCol, centerRuby);
  col = mix(col, emeraldCol, outerGem);
  col += vec3(1.0, 0.92, 0.65) * starSpike(uv, 0.038) * 0.42;
  return col;
`,
  },
  {
    spec: {
      id: 'pus-gamelan-chladni-gold',
      engine: 'pusaka',
      variant: 7,
      label: 'Gamelan Chladni',
      subtitle: 'Pelog Standing-Wave Bronze Gong & Golden Nodes',
      defaultSeed: 0x6c4a18,
      defaultPalette: 'sogan',
      defaultComplexity: 0.78,
      defaultRefraction: 0.82,
      defaultScale: 0.5,
      defaultAngle: 0.0,
      defaultGrain: 0.11,
      swatches: ['#1c1108', '#b87b28', '#ffde7a'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  vec2 uv = p * rot2(uExtra.x * 0.4);
  float r = length(uv);
  float a = atan(uv.y, uv.x);
  float phase = uLoop.y * uExtra.w;

  // Pelog/Slendro acoustic Chladni standing-wave eigenmodes on a circular Gong Ageng
  float m1 = 3.0 + floor(uControls.x * 4.0);
  float n1 = 5.0 + floor(uSeedC.y * 4.0);
  float radialMode = cos(r * (14.0 + uControls.x * 12.0) - phase * 2.0);
  float chladniA = cos(m1 * uv.x * 7.5 + phase) * cos(n1 * uv.y * 7.5) - cos(n1 * uv.x * 7.5) * cos(m1 * uv.y * 7.5 - phase);
  float chladniB = cos(a * (6.0 + floor(uControls.x * 6.0)) + sin(r * 10.0)) * radialMode;
  float standingWave = mix(chladniA * 0.55, chladniB, 0.52);

  // Fine glowing golden sand / nodal acoustic interference ridges where amplitude crosses zero
  float nodalLine = exp(-abs(standingWave) * (16.0 + uControls.y * 14.0)) * smoothstep(0.66, 0.14, r) * smoothstep(0.11, 0.17, r);
  float harmonicRing = pow(0.5 + 0.5 * cos(r * 42.0 - phase * 2.0), 6.0) * exp(-r * 2.4);

  // Hammered liquid-bronze Gong Ageng geometry: raised central boss (pencon) + lathe rings
  float bossDome = smoothstep(0.165, 0.0, r);
  float bossRim = exp(-abs(r - 0.16) * 58.0);
  float gongRim = 1.0 - smoothstep(0.56, 0.59, r);
  float hammerDimples = voronoi2(uv * 24.0, 0.0).x;
  float latheGrooves = 0.5 + 0.5 * sin(r * 190.0 + sin(a * 6.0) * 1.4);

  // Sculpted normal for specular bronze reflections
  vec2 normXY = uv / max(r, 0.001);
  float slope = bossDome * 0.9 - bossRim * 0.45 + standingWave * 0.16 * (1.0 - bossDome);
  vec3 N = normalize(vec3(normXY * slope + vec2(hammerDimples - 0.35) * 0.18, 0.82));
  vec3 L = normalize(vec3(cos(uGenomeB.x + phase), sin(uGenomeB.x + phase), 0.78));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 42.0);
  float fres = fresnelSchlick(max(dot(N, V), 0.0), 0.22);

  // Anisotropic brushed bronze shimmer (iconic radial cone highlight of spun metal)
  float aniso = pow(abs(sin(a * 2.0 - uGenomeB.x * 2.0 - phase)), 4.0) * (0.45 + 0.55 * latheGrooves);

  vec3 darkPatina = mix(surfLow, vec3(0.14, 0.08, 0.03), 0.72);
  vec3 bronzeMid = mix(vec3(0.56, 0.34, 0.11), priCol, 0.24);
  vec3 brightGold = mix(vec3(1.0, 0.86, 0.44), terCol, 0.28);

  vec3 gongCol = mix(darkPatina, bronzeMid, clamp(0.35 + diff * 0.55 + aniso * 0.35, 0.0, 1.0));
  gongCol = mix(gongCol, brightGold, clamp(bossDome * (0.42 + 0.58 * spec) + bossRim * 0.45, 0.0, 1.0));
  gongCol += brightGold * (nodalLine * (0.82 + 0.55 * uControls.y) + harmonicRing * 0.35);
  gongCol += vec3(1.0, 0.94, 0.76) * spec * (0.55 + 0.5 * aniso);
  gongCol += spectralTint(r * 1.4 + fres) * fres * 0.14;

  // Outer carved teakwood gamelan stand shadow frame
  vec3 outerBg = mix(surfLow * 0.55, darkPatina, 0.5) + brightGold * exp(-abs(r - 0.58) * 18.0) * 0.28;
  vec3 col = mix(outerBg, gongCol, gongRim);
  return col;
`,
  },
  {
    spec: {
      id: 'pus-kotagede-silver',
      engine: 'pusaka',
      variant: 8,
      label: 'Perak Kotagede',
      subtitle: 'Oxidized Sterling Filigree & Botanical Lung-Lungan',
      defaultSeed: 0x475162,
      defaultPalette: 'mono',
      defaultComplexity: 0.85,
      defaultRefraction: 0.78,
      defaultScale: 0.5,
      defaultAngle: 0.1,
      defaultGrain: 0.12,
      swatches: ['#101318', '#8c96a4', '#eef3fa'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics', 'batik'],
    glslBody: `
  vec2 uv = (p + uSeedB.xy * 0.08) * rot2(uExtra.x * 0.5);
  float scaleS = 2.6 + uControls.x * 1.8;

  // Dihedral Kotagede silver plate tiling with scrolling lung-lungan botanical vines
  vec2 tile = fract(uv * scaleS) - 0.5;
  vec2 sym = abs(tile);
  float tr = length(sym);
  float ta = atan(sym.y, sym.x);

  // Raised twisted sterling-silver filigree tendrils & lotus curls
  float scrollA = sin(sym.x * 18.0 + sin(sym.y * 16.0 + uSeedB.z) * 1.6) * cos(sym.y * 18.0 - cos(sym.x * 14.0) * 1.4);
  float wireA = exp(-abs(scrollA) * 9.5);
  // Central medallion rosette inside each Kotagede filigree tile
  float petalD = abs(tr - (0.24 + 0.065 * cos(ta * 8.0)));
  float rosetteWire = 1.0 - smoothstep(0.012, 0.028, petalD);
  float cornerCurl = 1.0 - smoothstep(0.014, 0.032, abs(length(sym - vec2(0.5)) - (0.22 + 0.04 * cos(ta * 6.0))));
  // Micro-beaded silver granulation dots (isen perak)
  float silverBeads = batikIsenDots(sym, 14.0, 0.18, 0.035) * smoothstep(0.32, 0.18, tr);
  // Fine twisted wire rope texture along the raised silver strokes
  float ropeTwist = 0.55 + 0.45 * sin((sym.x + sym.y) * 140.0);

  float silverRelief = clamp(max(max(rosetteWire, cornerCurl), max(wireA * 0.82, silverBeads * 0.75)) * ropeTwist, 0.0, 1.0);

  // Sulfur-oxidized blackened silver recess contrast
  float recessGrain = fbm2(uv * 28.0 + uSeedB.xy * 4.0);
  vec3 oxidizedDark = mix(surfLow, vec3(0.06, 0.07, 0.09), 0.76) * (0.75 + 0.35 * recessGrain);

  // Specular sterling-silver studio sheen sweeping gracefully across the relief
  float sweep = uGenomeB.x + uLoop.y * uExtra.w;
  vec2 lightDir = vec2(cos(sweep), sin(sweep));
  float keyLight = clamp(dot(uv, lightDir) * 0.9 + 0.55, 0.0, 1.0);
  float microSpec = pow(clamp(keyLight * ropeTwist, 0.0, 1.0), 5.0);
  float rimSpark = pow(silverRelief, 3.0) * (0.55 + 0.45 * sin((uv.x * lightDir.x + uv.y * lightDir.y) * 12.0 + sweep));

  vec3 sterlingBase = mix(vec3(0.56, 0.6, 0.66), mix(vec3(0.92, 0.95, 0.99), priCol, 0.14), clamp(0.35 + keyLight * 0.65, 0.0, 1.0));
  vec3 col = mix(oxidizedDark, sterlingBase, silverRelief);
  col += vec3(0.98, 0.99, 1.0) * (microSpec * 0.48 + rimSpark * 0.36) * (0.55 + 0.55 * uControls.y);

  // Delicate outer silver border frame glint
  float centerMedallion = 1.0 - smoothstep(0.008, 0.018, abs(length(uv) - 0.38));
  col = mix(col, vec3(0.95, 0.97, 1.0), centerMedallion * 0.55 * keyLight);
  return col;
`,
  },
  {
    spec: {
      id: 'pus-istana-bale-kambang',
      engine: 'pusaka',
      variant: 9,
      label: 'Taman Sari Vault',
      subtitle: 'Sumur Gumuling Underground Arches & Sunlit Oculus',
      defaultSeed: 0x3a6d68,
      defaultPalette: 'banda',
      defaultComplexity: 0.78,
      defaultRefraction: 0.84,
      defaultScale: 0.5,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#152022', '#c89b6e', '#58c7c4'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  vec2 uv = p;
  float r = length(uv);
  float a = atan(uv.y, uv.x);
  float phase = uLoop.y * uExtra.w;

  // Looking upward/inward through Yogyakarta's subterranean Sumur Gumuling circular mosque
  // Radial log-polar stone arch tunnel converging into the sunlit sky oculus
  float logR = -log(max(r, 0.045));
  float archRings = fract(logR * (1.85 + uControls.x * 0.85) + phase * 0.12);
  float archCols = 8.0;
  float colAng = mod(a + PI / archCols, TAU / archCols) - PI / archCols;

  // Classic Taman Sari ochre-limestone horseshoe arches
  float archCurve = 0.36 + 0.28 * cos(clamp(colAng * archCols * 0.75, -PI * 0.5, PI * 0.5));
  float isStonePillar = smoothstep(0.24, 0.28, abs(colAng * archCols) / PI);
  float isArchSpandrel = smoothstep(archCurve - 0.04, archCurve + 0.04, archRings);
  float vaultWall = clamp(max(isStonePillar, isArchSpandrel), 0.0, 1.0) * smoothstep(0.16, 0.22, r);

  // Intersecting iconic 4-way suspended stone staircases meeting beneath the central oculus
  float stairA = abs(mod(a + PI * 0.25, PI * 0.5) - PI * 0.25);
  float stairBand = (1.0 - smoothstep(0.055, 0.072, stairA * max(r, 0.12))) * smoothstep(0.14, 0.19, r) * smoothstep(0.62, 0.55, r);
  float stepRungs = 0.5 + 0.5 * sin(r * 95.0);

  // Weathered Javanese ochre-stucco limestone texture
  float plaster = fbm2(vec2(a * 4.0, logR * 5.0) + uSeedB.xy * 2.0);
  vec3 limestoneLit = mix(vec3(0.84, 0.68, 0.49), terCol, 0.26);
  vec3 limestoneDark = mix(surfLow, vec3(0.24, 0.17, 0.12), 0.7);
  float depthFade = clamp(exp(-logR * 0.38), 0.15, 1.0);

  // Bright sky oculus at the heart + turquoise subterranean water-pool caustics reflection
  float oculus = 1.0 - smoothstep(0.15, 0.185, r);
  float caustic = pow(1.0 - voronoi2(uv * 11.0 + vec2(sin(phase), cos(phase)) * 0.4, phase).x, 3.0);
  vec3 poolTurquoise = mix(vec3(0.08, 0.46, 0.52), priCol, 0.35) + vec3(0.55, 0.96, 0.94) * caustic * 0.55;
  vec3 oculusSky = mix(vec3(0.75, 0.92, 0.98), vec3(1.0, 0.96, 0.84), smoothstep(0.16, 0.0, r));

  // Volumetric golden god-rays pouring radially from the oculus across the subterranean vaults
  float rayPattern = 0.5 + 0.5 * sin(a * 8.0 + sin(a * 16.0) * 0.5 + phase * 0.5);
  float godRays = pow(rayPattern, 3.0) * exp(-max(r - 0.14, 0.0) * 3.1) * (0.55 + 0.65 * uControls.y);

  // Assemble recessed corridor shadow -> turquoise water -> sunlit limestone arches -> staircases
  vec3 col = mix(limestoneDark * 0.55, poolTurquoise * (0.55 + 0.45 * depthFade), smoothstep(0.55, 0.18, r));
  vec3 stoneShade = mix(limestoneDark, limestoneLit, clamp((1.0 - archRings * 0.55) * (0.65 + 0.35 * plaster) * (0.45 + 0.55 * depthFade), 0.0, 1.0));
  col = mix(col, stoneShade, vaultWall);
  vec3 stairCol = mix(limestoneDark, limestoneLit * 1.08, 0.45 + 0.45 * stepRungs);
  col = mix(col, stairCol, stairBand * 0.92);
  col = mix(col, oculusSky, oculus);
  col += vec3(1.0, 0.9, 0.68) * godRays * 0.72;
  // Subtle turquoise caustic bounce onto lower limestone arches
  col += vec3(0.28, 0.86, 0.84) * caustic * vaultWall * smoothstep(0.18, 0.48, r) * 0.18 * uControls.y;
  return col;
`,
  },
];
