import { WallpaperStyleModule } from '../../types';

export const COSMOS_SKY_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'cel-equator-stars',
      engine: 'celestial',
      variant: 0,
      label: 'Equator Zenith',
      subtitle: 'Milky Way dark dust rift, diffraction stars & caldera ridge',
      defaultSeed: 0x1e3a8a,
      defaultPalette: 'indigo',
      defaultComplexity: 0.64,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#A5C4F3', '#2B4EA2', '#091021'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float varM = uGenomeB.w;
  float tilt = -0.52 + uSeedA.x * 0.34 * varM;
  vec2 mp = rot2(tilt) * (p - vec2(uSeedB.x * 0.25 * varM, 0.0));

  // Deep equatorial night zenith gradient
  vec3 skyBot = isD > 0.5 ? mix(surf, priCont, 0.34) : mix(priCont, surf, 0.35);
  vec3 skyTop = isD > 0.5 ? surfLow * 0.62 : mix(surf, priCont, 0.15);
  vec3 col = mix(skyBot, skyTop, smoothstep(-0.55, 0.58, p.y));

  // Sweeping Milky Way core with dark cosmic dust rift & ionized amber/cyan knots
  vec2 drift = loopOrbit(0.06, 0.4);
  float nCloud = fbm2(mp * vec2(2.1, 3.8) + drift + vec2(uSeedB.z * 0.7, 0.0));
  float nFine  = ridgedFbm(mp * vec2(3.6, 5.2) - drift * 0.7 + vec2(nCloud * 1.3));
  float coreBand = exp(-abs(mp.y + (nCloud - 0.5) * 0.24) * 4.4);
  float dustRift = smoothstep(0.32, 0.72, fbm2(mp * vec2(4.2, 7.5) + vec2(1.4, -0.8) + drift * 0.5));
  float coreGlow = coreBand * (0.45 + 0.55 * nFine) * (1.0 - 0.62 * dustRift * exp(-abs(mp.y) * 9.0));

  vec3 galacticCol = mix(priCol, terCol, smoothstep(0.28, 0.76, nFine));
  col += galacticCol * coreGlow * (0.62 + 0.42 * depth) * (isD > 0.5 ? 1.1 : 0.72);
  col += mix(terCol, vec3(1.0, 0.92, 0.78), 0.5) * pow(coreGlow, 2.2) * 0.55;

  // Multi-scale crisp starfield + 4-point optical diffraction supergiants
  for (int l = 0; l < 3; l++) {
    float fl = float(l);
    float grid = (11.0 + fl * 11.0 + comp * 9.0);
    vec2 g = (p + vec2(uSeedB.x, uSeedB.y) * 0.4 * varM) * grid;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash21(id + fl * 41.3 + floor(uSeedB.z * 11.0));
    float thresh = l == 0 ? 0.925 : (l == 1 ? 0.87 : 0.80);
    if (h > thresh) {
      vec2 spos = (vec2(hash21(id + 3.1), hash21(id + 9.7)) - 0.5) * 0.65;
      float tw = 0.74 + 0.26 * loopSin(1.0 + fl, h * TAU);
      vec2 sd = f - spos;
      float sVal = l == 0 ? starSpike(sd, 0.048) * 1.25 : exp(-length(sd) * (18.0 + fl * 6.0));
      vec3 sTint = mix(vec3(0.84, 0.93, 1.0), mix(vec3(1.0, 0.92, 0.76), terCol, 0.35), hash21(id + 14.2));
      col += sTint * sVal * tw * (isD > 0.5 ? 1.0 : 0.58);
    }
  }

  // Subtle Nusantara volcanic caldera silhouette anchoring the bottom frame
  float ridgeH = -0.43 + 0.065 * fbm2(vec2(p.x * 4.5 + uSeedB.z, 1.7))
               + 0.045 * exp(-pow((p.x - (0.14 - uSeedB.x * 0.4 * varM)) * 4.2, 2.0));
  float mRidge = smoothstep(ridgeH + 0.008, ridgeH - 0.004, p.y);
  vec3 ridgeCol = isD > 0.5 ? surfLow * 0.24 : mix(surfLow, priCol * 0.28, 0.45);
  col = mix(col, ridgeCol, mRidge * 0.92);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cel-eclipse-ring',
      engine: 'celestial',
      variant: 1,
      label: 'Diamond Eclipse',
      subtitle: 'Magnetic coronal helmet streamers, earthshine moon & flare',
      defaultSeed: 0xc2410c,
      defaultPalette: 'merapi',
      defaultComplexity: 0.58,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#FDBA74', '#DC4C19', '#190C08'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float varM = uGenomeB.w;
  vec2 cOff = vec2(uSeedB.x * 0.14, uSeedB.y * 0.12) * varM;
  vec2 q = p - cOff;
  float r = length(q);
  float a = atan(q.y, q.x);
  float axisTilt = -0.35 + uSeedA.x * 0.65 * varM;
  float aRot = a - axisTilt;

  vec3 col = isD > 0.5 ? surfLow * 0.46 : mix(surf, priCont, 0.3);

  // Curved magnetic solar corona helmet streamers & polar plumes (not a flat glow!)
  float radDist = max(r - 0.195, 0.0);
  float equatorialBelt = pow(abs(cos(aRot)), 1.6);
  float polarPlumes = pow(abs(sin(aRot)), 3.2) * (0.55 + 0.45 * sin(aRot * (14.0 + comp * 12.0) + uSeedB.z));
  float streamerNoise = ridgedFbm(vec2(aRot * 3.5 + sin(radDist * 4.0) * 0.35, radDist * 5.0 - uLoop.x * 0.0) + loopOrbit(0.14, 0.0));
  float coronaReach = mix(7.5, 3.2, equatorialBelt * 0.85) * (1.15 - depth * 0.35);
  float corona = exp(-radDist * coronaReach) * (0.52 + 0.68 * streamerNoise + polarPlumes * 0.42);

  // Iridescent inner chromosphere rim (ruby-gold inner edge -> pearl-amber outer plumes)
  float innerRim = exp(-abs(r - 0.206) * 44.0);
  vec3 coronaCol = mix(priCol, mix(terCol, vec3(1.0, 0.94, 0.84), 0.55), smoothstep(0.18, 0.0, radDist));
  col += coronaCol * corona * (0.85 + 0.35 * depth);
  col += mix(vec3(1.0, 0.88, 0.72), terCol, 0.35) * innerRim * 1.15;

  // Blazing Diamond-Ring Baily bead + horizontal anamorphic optical streak
  float dAng = 0.68 + uSeedA.y * 0.7 * varM + loopSin(1.0, 0.0) * 0.28;
  vec2 flarePos = vec2(cos(dAng), sin(dAng)) * 0.205;
  vec2 fd = rot2(-dAng + 1.5708) * (q - flarePos);
  float diamond = starSpike(q - flarePos, 0.028) * 1.15;
  float anamorphic = exp(-abs(fd.y) * 48.0) * exp(-abs(fd.x) * 4.5);
  col += vec3(1.0, 0.97, 0.90) * diamond * (0.88 + 0.35 * depth);
  col += mix(terCol, vec3(0.92, 0.97, 1.0), 0.55) * anamorphic * 0.68;

  // Obsidian occulting lunar disc with subtle lunar maria earthshine texture
  float moonMask = 1.0 - smoothstep(0.194, 0.204, r);
  float earthshine = 0.04 + 0.06 * fbm2(q * 16.0 + vec2(uSeedB.z, uSeedB.w));
  float limbBounce = smoothstep(0.13, 0.198, r) * max(0.0, dot(normalize(q + 0.0001), normalize(flarePos)));
  vec3 moonCol = (isD > 0.5 ? surfLow * 0.16 : vec3(0.04, 0.05, 0.08)) + priCol * (earthshine + limbBounce * 0.18);
  col = mix(col, moonCol, moonMask);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cel-saturn-horizon',
      engine: 'celestial',
      variant: 2,
      label: 'Cassini Rings',
      subtitle: '3D banded gas giant, curved ring shadows & icy divisions',
      defaultSeed: 0x8b5a2b,
      defaultPalette: 'sogan',
      defaultComplexity: 0.62,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.14,
      swatches: ['#E8C391', '#A1622C', '#18100A'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float varM = uGenomeB.w;

  // Monumental off-center Cassini photography framing
  vec2 pCenter = vec2(-0.08 + uSeedB.x * 0.22 * varM, 0.02 + uSeedB.y * 0.16 * varM);
  float tilt = -0.34 + uSeedA.x * 0.36 * varM + loopSin(1.0, 0.0) * 0.04;
  vec2 q = rot2(tilt) * (p - pCenter);
  float pRad = 0.235;

  // Deep star-dusted cosmic backdrop
  vec3 col = isD > 0.5 ? mix(surfLow * 0.52, surf * 0.75, smoothstep(-0.6, 0.6, p.y)) : mix(surf, priCont, 0.25);
  vec2 sg = floor(p * 34.0);
  float sh = hash21(sg + floor(uSeedB.z * 7.0));
  if (sh > 0.965) {
    float sDot = exp(-length(fract(p * 34.0) - 0.5) * 18.0);
    col += vec3(0.95, 0.96, 1.0) * sDot * (isD > 0.5 ? 0.55 : 0.22);
  }

  // 3D ray-sphere normal + banded zonal gas-giant atmosphere
  float dSq = dot(q, q);
  float inPlanet = 1.0 - smoothstep(pRad - 0.004, pRad + 0.004, sqrt(dSq));
  vec3 n3 = vec3(q / pRad, sqrt(max(0.0, 1.0 - dSq / (pRad * pRad))));
  vec3 lDir = normalize(vec3(0.68, 0.42, 0.60));
  float ndl = max(dot(n3, lDir), 0.0);

  // Swirling zonal storm bands & subtle Great Spot vortex
  float turb = fbm2(vec2(n3.x * 3.8 + uSeedB.z + loopCos(1.0, 0.0) * 0.14, n3.y * 8.5));
  float bands = 0.5 + 0.5 * sin(n3.y * (18.0 + comp * 14.0) + turb * 3.2);
  vec3 pBase = mix(priCont, mix(priCol, terCol, 0.58), bands);
  // Real curved shadow cast by the rings onto the planet's southern hemisphere
  float castShadow = smoothstep(-0.08, -0.02, n3.y) * (1.0 - smoothstep(0.01, 0.11, n3.y));
  float planetLit = smoothstep(0.02, 0.88, ndl) * (1.0 - 0.58 * castShadow);
  float rimScatter = pow(1.0 - max(n3.z, 0.0), 3.2) * smoothstep(-0.15, 0.5, dot(n3, lDir));
  vec3 planetCol = pBase * (0.08 + 0.92 * planetLit) + mix(terCol, vec3(0.92, 0.96, 1.0), 0.45) * rimScatter * (0.75 + 0.35 * depth);

  // Perspective icy ring plane with Cassini & Encke divisions + planet shadow eclipse on back ring
  vec2 rq = vec2(q.x, q.y * 3.15);
  float rRing = length(rq);
  float outerMask = smoothstep(pRad * 1.24, pRad * 1.30, rRing) * (1.0 - smoothstep(pRad * 2.48, pRad * 2.58, rRing));
  float cassiniGap = 1.0 - smoothstep(0.018, 0.004, abs(rRing - pRad * 1.94));
  float enckeGap   = 1.0 - 0.72 * smoothstep(0.010, 0.003, abs(rRing - pRad * 2.34));
  float ringlets = 0.58 + 0.42 * sin(rRing * (150.0 + comp * 90.0) + sin(rRing * 32.0) * 1.4);
  float ringAlpha = outerMask * cassiniGap * enckeGap * (0.48 + 0.52 * ringlets) * (0.68 + 0.28 * depth);
  // Planet shadow falling across back-left ring arc
  float inPlanetShadow = smoothstep(-0.04, 0.18, -q.x) * smoothstep(0.0, 0.08, q.y) * smoothstep(pRad * 1.15, pRad * 0.82, abs(q.y * 3.15));
  vec3 ringCol = mix(mix(priCol, vec3(0.96, 0.92, 0.85), 0.42), terCol, 0.35 * sin(rRing * 42.0) + 0.35) * (1.0 - 0.78 * inPlanetShadow);

  // Depth-sorted compositing: back ring -> planet -> front ring + atmospheric halo
  if (q.y > 0.0) {
    col = mix(col, ringCol, ringAlpha * 0.82);
    col = mix(col, planetCol, inPlanet);
  } else {
    col = mix(col, planetCol, inPlanet);
    col = mix(col, ringCol, ringAlpha * 0.92);
  }
  float atmoHalo = exp(-max(sqrt(dSq) - pRad, 0.0) * 28.0) * smoothstep(-0.2, 0.4, q.x * 0.75 + q.y * 0.55);
  col += mix(terCol, vec3(0.96, 0.94, 0.88), 0.45) * atmoHalo * 0.48;
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cel-monsoon-rain',
      engine: 'celestial',
      variant: 3,
      label: 'Monsoon Glass',
      subtitle: 'Refracted night rain droplets on glass & warm city bokeh',
      defaultSeed: 0x0e7490,
      defaultPalette: 'banda',
      defaultComplexity: 0.62,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.15,
      swatches: ['#7CE8E2', '#0891B2', '#06191F'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float varM = uGenomeB.w;

  // Rain-beaded window glass refraction offset (seamless looping vertical tracks)
  vec2 dropUv = p * vec2(12.0 + comp * 8.0, 3.6 + comp * 2.2);
  float colId = floor(dropUv.x);
  float speed = 1.0 + floor(hash21(vec2(colId, 4.3 + floor(uSeedB.z * 5.0))) * 2.0);
  float colShift = hash21(vec2(colId, 9.1));
  vec2 cell = vec2(fract(dropUv.x) - 0.5, fract(dropUv.y + colShift + uLoop.x * speed * uExtra.w) - 0.5);
  float wiggle = sin((dropUv.y + colShift) * 6.283 + colId * 2.7) * 0.16;
  vec2 dropD = vec2(cell.x - wiggle, cell.y * 2.1);
  float mainDrop = smoothstep(0.24, 0.06, length(dropD));
  float trail = smoothstep(0.11, 0.02, abs(cell.x - wiggle)) * smoothstep(-0.48, 0.12, cell.y) * (1.0 - smoothstep(0.05, 0.25, cell.y));
  vec2 refractOff = dropD * (mainDrop * 0.18 + trail * 0.05) * (0.45 + 0.55 * depth);

  vec2 rp = p + refractOff;
  vec3 col = mix(isD > 0.5 ? surfLow * 0.65 : priCont, isD > 0.5 ? priCont * 0.62 : surf, smoothstep(-0.58, 0.55, rp.y));
  // Distant tropical streetlamp haze behind wet window
  float haze = fbm2(rp * 3.2 + vec2(uSeedB.x, uSeedB.y)) * smoothstep(-0.4, 0.45, -rp.y + 0.15);
  col += mix(priCol, terCol, 0.45) * haze * (isD > 0.5 ? 0.24 : 0.14);

  // Optical bokeh orbs framed tightly so portrait & desktop cards both showcase luminous bokeh rings
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    vec2 c = vec2(
      hash21(vec2(fi + 1.3, 3.2 + floor(uSeedB.z * 9.0))) - 0.5,
      hash21(vec2(fi + 2.7, 7.8 + floor(uSeedB.w * 9.0))) - 0.5
    ) * vec2(0.48, 0.76);
    c += loopOrbit(0.022, fi * 0.9);
    float rad = 0.045 + 0.072 * hash21(vec2(fi, 1.5 + varM * 3.0));
    float d = length(rp - c);
    float disc = 1.0 - smoothstep(rad * 0.78, rad, d);
    float rim = smoothstep(rad * 0.68, rad * 0.88, d) * (1.0 - smoothstep(rad * 0.92, rad * 1.04, d));
    vec3 bCol = mod(fi, 3.0) < 0.5 ? priCol : (mod(fi, 3.0) < 1.5 ? terCol : mix(terCol, vec3(1.0, 0.86, 0.62), 0.68));
    col += bCol * (disc * 0.28 + rim * 0.36) * (0.68 + 0.42 * depth);
  }

  // Crisp specular glint on each glass water bead
  float beadSpec = smoothstep(0.15, 0.02, length(dropD - vec2(-0.04, 0.05))) * mainDrop;
  col += mix(vec3(0.95, 0.99, 1.0), terCol, 0.28) * (beadSpec * 0.82 + trail * 0.10);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'cel-nebula-clouds',
      engine: 'celestial',
      variant: 4,
      label: 'Event Horizon',
      subtitle: 'Relativistic gravitational lensing, photon ring & warped disk',
      defaultSeed: 0x9333ea,
      defaultPalette: 'plum',
      defaultComplexity: 0.66,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.05,
      defaultGrain: 0.14,
      swatches: ['#E9D5FF', '#A855F7', '#170B24'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float varM = uGenomeB.w;
  float tilt = -0.22 + uSeedA.x * 0.48 * varM;
  vec2 q = rot2(tilt) * p;
  float r = length(q);
  float a = atan(q.y, q.x);
  float rs = 0.175;

  // Deep relativistic starfield warped near the Einstein radius
  vec3 col = isD > 0.5 ? surfLow * 0.36 : mix(surf, priCont, 0.26);
  float einstein = 1.0 + 0.042 / max(r * r, 0.025);
  vec2 wStar = q * einstein;
  float nNeb = fbm2(wStar * 2.4 + vec2(uSeedB.z, uSeedB.w) + loopOrbit(0.08, 0.0));
  col += mix(priCont, priCol, nNeb) * nNeb * (isD > 0.5 ? 0.26 : 0.18);

  // Upper & lower gravitationally-lensed accretion halo arching around the black hole shadow
  float haloR = abs(r - rs * 1.38);
  float haloWave = ridgedFbm(vec2(a * 2.0 + loopSin(1.0, 0.0) * 0.4, r * 7.5 + uSeedB.z));
  float lensedArch = exp(-haloR * 13.5) * (0.45 + 0.75 * haloWave) * smoothstep(0.02, 0.32, abs(q.y) + 0.12);

  // Foreground tilted relativistic accretion disk with Doppler beaming (brighter left approach)
  vec2 diskCoord = vec2(q.x, q.y * 4.4);
  float dR = length(diskCoord);
  float diskBand = smoothstep(rs * 0.92, rs * 1.18, dR) * exp(-max(dR - rs * 1.15, 0.0) * 3.8);
  float spiral = ridgedFbm(vec2(atan(diskCoord.y, diskCoord.x) * (2.0 + floor(comp * 2.0)) + dR * 10.0 - uLoop.y * uExtra.w, dR * 8.0));
  float doppler = mix(0.68, 1.48, smoothstep(-0.35, 0.35, -q.x * sign(uSeedC.z + 0.01)));
  float diskEnergy = diskBand * (0.45 + 0.85 * spiral) * doppler;

  vec3 hotCore = mix(terCol, vec3(1.0, 0.95, 0.86), 0.65);
  vec3 plasma  = mix(priCol, hotCore, clamp(diskEnergy * 0.78, 0.0, 1.0));
  col += mix(priCol, hotCore, 0.48) * lensedArch * (0.78 + 0.35 * depth);

  // Pitch-black event horizon shadow (back disk behind shadow, front disk crosses in front!)
  float shadowMask = 1.0 - smoothstep(rs * 0.95, rs * 1.03, r);
  col = mix(col, isD > 0.5 ? vec3(0.012, 0.010, 0.018) : mix(surfLow * 0.14, vec3(0.03, 0.02, 0.05), 0.75), shadowMask);

  // Razor-thin blazing photon ring right at the Schwarzschild shadow rim
  float photonRing = exp(-abs(r - rs * 1.02) * 58.0);
  col += hotCore * photonRing * (1.1 + 0.35 * depth);

  // Front accretion disk crossing smoothly across the event horizon equator
  float frontDisk = smoothstep(0.04, -0.05, q.y) * diskEnergy;
  col += plasma * (frontDisk * 1.05 + diskEnergy * (1.0 - shadowMask) * 0.65) * (0.75 + 0.35 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
];
