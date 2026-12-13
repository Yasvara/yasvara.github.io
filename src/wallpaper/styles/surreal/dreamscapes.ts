import { WallpaperStyleModule } from '../../types';

/**
 * Surreal & Organic Pack A (variants 0..4):
 * Dream Portal, Raja Ampat Reef, Bromo Sandsea, Liquid Mercury, Escher Stairway.
 */
export const SURREAL_DREAMSCAPES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'sur-dream-portal',
      engine: 'surreal',
      variant: 0,
      label: 'Dream Portal',
      subtitle: 'Luminous suspended doorway over twilight mirror sea & floating monolith',
      defaultSeed: 0x8b5cf6,
      defaultPalette: 'plum',
      defaultComplexity: 0.64,
      defaultRefraction: 0.85,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.13,
      swatches: ['#C4B5FD', '#F472B6', '#100A1F'],
    },
    chunks: ['noise', 'sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float horiz = -0.10 + uSeedB.y * 0.08;
  float isWater = step(p.y, horiz);

  vec2 sp = p;
  if (isWater > 0.5) {
    float dist = max(horiz - p.y, 0.004);
    float ripple = sin(dist * (90.0 + comp * 50.0) + p.x * 14.0 + loopCos(1.0, 0.0) * 2.0) * 0.012 * (0.4 + dist * 2.2);
    sp = vec2(p.x + ripple, horiz + dist * 0.92);
  }

  // Dreamlike gradient sky with soft glowing horizon mist
  float skyT = clamp((sp.y - horiz) * 1.45, 0.0, 1.0);
  vec3 sky = mix(mix(terCol, priCol, 0.45), isD > 0.5 ? surfLow * 0.5 : surf, pow(skyT, 0.65));
  float mist = fbm2(vec2(sp.x * 2.8 + uSeedB.z, sp.y * 5.2)) * smoothstep(0.55, 0.0, skyT);
  sky += mix(priCol, vec3(1.0, 0.94, 0.98), 0.55) * mist * 0.35;

  // Floating luminous doorway portal + glowing inner alternate sky
  vec2 doorC = vec2(uSeedB.x * 0.14, horiz + 0.20);
  vec2 dq = sp - doorC;
  float frameOut = sdRoundBox(dq, vec2(0.115, 0.195), 0.014);
  float frameIn  = sdRoundBox(dq, vec2(0.095, 0.175), 0.008);
  float inDoor   = 1.0 - smoothstep(-0.003, 0.003, frameIn);
  float onFrame  = (1.0 - smoothstep(-0.003, 0.003, frameOut)) * (1.0 - inDoor);
  float doorGlow = exp(-max(frameOut, 0.0) * (10.0 - depth * 4.0));

  // Inner dimension sun & luminous clouds inside doorway
  vec3 innerWorld = mix(terCol, vec3(1.0, 0.96, 0.88), clamp((dq.y + 0.18) * 2.4, 0.0, 1.0));
  innerWorld += vec3(1.0, 0.97, 0.9) * exp(-length(dq - vec2(0.0, 0.04)) * 11.0) * 0.7;

  vec3 col = sky + mix(terCol, vec3(1.0, 0.94, 0.9), 0.6) * doorGlow * (0.58 + 0.38 * depth);
  col = mix(col, innerWorld, inDoor);
  col = mix(col, mix(vec3(1.0, 0.98, 0.95), priCol, 0.18), onFrame);

  // Subtle floating twin stepped stones flanking portal
  float s1 = 1.0 - smoothstep(-0.003, 0.003, sdRoundBox(sp - (doorC + vec2(-0.22, -0.02 + loopSin(1.0, 0.0) * 0.02)), vec2(0.026, 0.065), 0.006));
  float s2 = 1.0 - smoothstep(-0.003, 0.003, sdRoundBox(sp - (doorC + vec2(0.21, 0.04 - loopSin(1.0, 0.0) * 0.02)), vec2(0.022, 0.048), 0.006));
  col = mix(col, isD > 0.5 ? surfLow * 0.35 : priCont * 0.55, max(s1, s2));

  if (isWater > 0.5) {
    // Deep mirror water reflection tint & crisp shoreline shimmer
    col = mix(col * 0.72, isD > 0.5 ? surfLow * 0.38 : priCont * 0.65, 0.25);
    float shore = exp(-abs(p.y - horiz) * 95.0);
    col += mix(terCol, vec3(1.0), 0.65) * shore * 0.45;
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'sur-coral-reef',
      engine: 'surreal',
      variant: 1,
      label: 'Raja Ampat Reef',
      subtitle: 'Underwater caustic sun shafts & bioluminescent coral silhouettes',
      defaultSeed: 0x0d9488,
      defaultPalette: 'banda',
      defaultComplexity: 0.68,
      defaultRefraction: 0.88,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#2DD4BF', '#0EA5E9', '#041C24'],
      isNusantara: true,
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  // Deep turquoise tropical ocean depth gradient
  float depthT = clamp(p.y + 0.55, 0.0, 1.0);
  vec3 col = mix(isD > 0.5 ? surfLow * 0.38 : priCont * 0.65, mix(priCol, terCol, 0.32), pow(depthT, 1.15));

  // Diagonal volumetric underwater god-rays piercing from surface
  vec2 rayUv = rot2(-0.28 + uSeedA.x * 0.25) * p;
  float rays = fbm2(vec2(rayUv.x * (6.5 + comp * 4.0) + uSeedB.z + loopCos(1.0, 0.0) * 0.15, rayUv.y * 0.8));
  float rayBeam = pow(smoothstep(0.32, 0.88, rays), 1.8) * smoothstep(-0.45, 0.55, p.y);
  col += mix(terCol, vec3(0.88, 0.99, 1.0), 0.62) * rayBeam * (0.62 + 0.42 * depth);

  // Shimmering surface Voronoi caustic web near top of water column
  vec2 caustUv = vec2(p.x * 5.2, p.y * 3.8) + loopOrbit(0.14, uSeedB.w);
  vec2 cv = voronoi2(caustUv, uSeedB.z * TAU + uLoop.y * uExtra.w);
  float causticNet = smoothstep(0.18, 0.01, cv.y - cv.x) * smoothstep(-0.2, 0.58, p.y);
  col += mix(vec3(0.9, 1.0, 1.0), priCol, 0.25) * causticNet * (0.48 + 0.35 * depth);

  // Layered underwater coral-canyon ridges & fan corals at bottom
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float yBase = -0.22 - fi * 0.11;
    float ridge = yBase + 0.12 * fbm2(vec2(p.x * (2.6 + fi * 1.4) + uSeedB.x * 3.0 + fi * 5.1, fi * 2.3));
    // Coral branch silhouettes
    float branch = 0.035 * sin(p.x * (26.0 + fi * 12.0 + comp * 14.0) + fi * 2.0) * smoothstep(0.45, 0.8, fbm2(vec2(p.x * 6.0 + fi * 4.0, 1.0)));
    float mask = 1.0 - smoothstep(-0.008, 0.008, p.y - (ridge + branch));
    vec3 reefCol = mix(isD > 0.5 ? surfLow * 0.22 : priCont * 0.42, mix(priCol, terCol, 0.55), (2.0 - fi) * 0.24);
    float rimLight = smoothstep(0.025, 0.0, abs(p.y - (ridge + branch))) * (0.5 + 0.5 * rays);
    col = mix(col, reefCol + terCol * rimLight * 0.65, mask);
  }

  // Drifting bioluminescent plankton motes
  vec2 pg = floor(p * 24.0);
  float ph = hash21(pg + floor(uSeedB.z * 7.0));
  if (ph > 0.91) {
    vec2 pf = fract(p * 24.0) - 0.5 - loopOrbit(0.08, ph * TAU);
    col += mix(terCol, vec3(0.95, 1.0, 0.96), 0.5) * exp(-length(pf) * 14.0) * 0.55;
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'sur-dune-mirage',
      engine: 'surreal',
      variant: 2,
      label: 'Bromo Sandsea',
      subtitle: 'Sculpted volcanic dunes with sharp shadow terminators & crescent sky',
      defaultSeed: 0xc2410c,
      defaultPalette: 'terra',
      defaultComplexity: 0.62,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#FB923C', '#9A3412', '#1C110B'],
      isNusantara: true,
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  // Twilight desert sky + crisp crescent moon
  vec3 col = mix(mix(terCol, priCol, 0.52), isD > 0.5 ? surfLow * 0.48 : surf, smoothstep(-0.1, 0.65, p.y));

  vec2 moonPos = vec2(-0.18 + uSeedB.x * 0.36, 0.34 + uSeedB.y * 0.1);
  float mOuter = 1.0 - smoothstep(0.056, 0.060, length(p - moonPos));
  float mCut   = 1.0 - smoothstep(0.050, 0.055, length(p - (moonPos + vec2(0.022, 0.014))));
  float crescent = max(mOuter - mCut, 0.0);
  col += mix(vec3(1.0, 0.96, 0.88), terCol, 0.25) * (crescent * 0.95 + exp(-length(p - moonPos) * 10.0) * 0.24);

  // 5 sculpted sweeping volcanic sand dunes with razor-crisp sunlit vs shadow faces
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float yOff = 0.06 - fi * 0.135;
    float freq = 1.8 + fi * 0.48 + comp * 0.55;
    float ph = uSeedB.z * 4.0 + fi * 1.9;
    float crest = yOff + 0.105 * sin(p.x * freq + ph) + 0.035 * cos(p.x * freq * 2.1 - ph * 0.7);
    float slope = cos(p.x * freq + ph) * freq;

    if (p.y < crest + 0.008) {
      float mask = 1.0 - smoothstep(-0.005, 0.005, p.y - crest);
      // Sharp desert terminator separating blazing sunlit face from velvety shadowed face
      float litSide = smoothstep(-0.35, 0.45, slope * sign(uSeedC.z + 0.01));
      // Fine wind-sculpted sand ripples
      float ripples = 0.5 + 0.5 * sin((p.x * 24.0 + p.y * 42.0) * (0.8 + comp * 0.5) + fbm2(p * 6.0) * 2.4);
      vec3 sunlit = mix(priCol, terCol, 0.42 + fi * 0.08) * (0.82 + 0.22 * ripples);
      vec3 shadow = mix(isD > 0.5 ? surfLow * 0.34 : priCont * 0.55, surfLow * 0.55, fi * 0.16);
      vec3 duneCol = mix(shadow, sunlit, litSide);
      // Warm rim gleam along the knife-edge dune crest
      float rim = exp(-abs(p.y - crest) * 65.0) * (0.45 + 0.55 * depth);
      duneCol += mix(terCol, vec3(1.0, 0.92, 0.76), 0.65) * rim * 0.55;
      // Subtle atmospheric perspective haze on distant ridges
      duneCol = mix(duneCol, mix(terCol, priCol, 0.45), (4.0 - fi) * 0.08);
      col = mix(col, duneCol, mask);
    }
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'sur-liquid-mercury',
      engine: 'surreal',
      variant: 3,
      label: 'Liquid Mercury',
      subtitle: 'Raymarched chrome metaballs with studio softbox & horizon reflections',
      defaultSeed: 0x64748b,
      defaultPalette: 'mono',
      defaultComplexity: 0.66,
      defaultRefraction: 0.92,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.10,
      swatches: ['#F8FAFC', '#94A3B8', '#090C12'],
    },
    chunks: ['sdf3d', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 ro = vec3(0.0, 0.0, -2.85);
  vec3 rd = normalize(vec3(p * 1.15, 1.65));

  // Smooth studio backdrop gradient
  vec3 bg = mix(isD > 0.5 ? surfLow * 0.4 : surf, isD > 0.5 ? surfCont * 0.7 : priCont * 0.5, smoothstep(-0.55, 0.6, p.y));

  // Orbiting 4 chrome metaballs with seed-driven layout & seamless loop motion
  vec3 c0 = vec3(sin(uSeedB.z * 3.0) * 0.24 + loopCos(1.0, 0.0) * 0.12, cos(uSeedB.w * 3.0) * 0.20 + loopSin(1.0, 0.0) * 0.10, 0.0);
  vec3 c1 = vec3(-c0.x * 0.9 + 0.18, -c0.y * 0.8 + 0.26, 0.12);
  vec3 c2 = vec3(0.28 * cos(uSeedA.x * TAU) - loopSin(1.0, 1.2) * 0.1, -0.26, -0.14);
  vec3 c3 = vec3(-0.28 * sin(uSeedA.y * TAU), 0.18 * cos(uSeedA.x * 3.0), 0.16);
  float blendK = 0.28 + (1.0 - comp) * 0.18;

  float tHit = 0.0;
  float hit = 0.0;
  vec3 pos = ro;
  for (int i = 0; i < 42; i++) {
    pos = ro + rd * tHit;
    float d0 = sdSphere3(pos - c0, 0.42);
    float d1 = sdSphere3(pos - c1, 0.34);
    float d2 = sdSphere3(pos - c2, 0.30);
    float d3 = sdSphere3(pos - c3, 0.25);
    float d = smin(smin(d0, d1, blendK), smin(d2, d3, blendK), blendK);
    if (d < 0.003) { hit = 1.0; break; }
    tHit += d * 0.88;
    if (tHit > 7.0) break;
  }

  vec3 col = bg;
  if (hit > 0.5) {
    // High-precision analytical gradient normal for razor-sharp chrome reflections
    vec2 e = vec2(0.003, 0.0);
    vec3 g;
    vec3 px = pos + e.xyy;
    float dx = smin(smin(sdSphere3(px - c0, 0.42), sdSphere3(px - c1, 0.34), blendK), smin(sdSphere3(px - c2, 0.30), sdSphere3(px - c3, 0.25), blendK), blendK);
    vec3 py = pos + e.yxy;
    float dy = smin(smin(sdSphere3(py - c0, 0.42), sdSphere3(py - c1, 0.34), blendK), smin(sdSphere3(py - c2, 0.30), sdSphere3(py - c3, 0.25), blendK), blendK);
    vec3 pz = pos + e.yyx;
    float dz = smin(smin(sdSphere3(pz - c0, 0.42), sdSphere3(pz - c1, 0.34), blendK), smin(sdSphere3(pz - c2, 0.30), sdSphere3(pz - c3, 0.25), blendK), blendK);
    float d0 = smin(smin(sdSphere3(pos - c0, 0.42), sdSphere3(pos - c1, 0.34), blendK), smin(sdSphere3(pos - c2, 0.30), sdSphere3(pos - c3, 0.25), blendK), blendK);
    vec3 nrm = normalize(vec3(dx - d0, dy - d0, dz - d0));

    vec3 refl = reflect(rd, nrm);
    float fres = fresnelSchlick(max(dot(-rd, nrm), 0.0), 0.72);
    vec3 env = studioEnv(refl, surfLow, priCol, terCol, isD);
    // Crisp curved studio horizon line across liquid mercury
    float horizonBand = smoothstep(0.06, 0.0, abs(refl.y - 0.08));
    env += mix(vec3(1.0), spectralTint(fres + refl.x * 0.4), 0.35 * depth) * horizonBand * 0.95;
    col = mix(env * 0.85, env * 1.18, fres);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'sur-prism-stairway',
      engine: 'surreal',
      variant: 4,
      label: 'Escher Stairway',
      subtitle: 'Isometric impossible architectural stairs with graphic duotone sunlight',
      defaultSeed: 0x0284c7,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.65,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#38BDF8', '#FDE047', '#0F172A'],
    },
    chunks: ['sdf2d'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  float scale = 4.2 + comp * 4.5;
  vec2 ip = rot2(uSeedA.x * 0.45) * p * scale + vec2(uSeedB.x, uSeedB.y) * 2.4 + loopOrbit(0.2, 0.0);

  // True isometric triangular/rhombic cube-stair lattice
  const float s3 = 1.7320508;
  vec2 uvIso = vec2(ip.x + ip.y * 0.57735, ip.y * 1.1547);
  vec2 cell = floor(uvIso);
  vec2 f = fract(uvIso);

  // Determine 3 visible faces of isometric architectural blocks (Top / Sunlit Left / Shadow Right)
  float diag = f.x + f.y;
  float faceId = diag < 1.0 ? 0.0 : (f.x > f.y ? 1.0 : 2.0);
  float stairStep = fract((cell.x - cell.y) * 0.25 + hash21(floor(cell * 0.5) + floor(uSeedB.z * 7.0)));
  float cutArch = smoothstep(0.32, 0.29, length(f - vec2(0.5, 0.5))) * step(0.62, hash21(cell + 3.1));

  // Crisp architectural duotone shading
  vec3 topCol = mix(isD > 0.5 ? priCol : surf, terCol, 0.35 + 0.3 * stairStep);
  vec3 leftCol = mix(isD > 0.5 ? priCont * 0.85 : priCont, priCol, 0.45);
  vec3 rightCol = isD > 0.5 ? surfLow * 0.42 : mix(priCont * 0.72, surfCont, 0.45);

  vec3 col = faceId < 0.5 ? topCol : (faceId < 1.5 ? leftCol : rightCol);
  // Subtle recessed light-well portals carved into select isometric faces
  col = mix(col, mix(terCol, vec3(1.0, 0.96, 0.86), 0.55), cutArch * (0.65 + 0.35 * depth));

  // Crisp architectural ink edges between isometric planes
  float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  edge = min(edge, abs(diag - 1.0) * 0.7);
  float line = 1.0 - smoothstep(0.015, 0.045, edge);
  col = mix(col, isD > 0.5 ? vec3(0.95, 0.98, 1.0) : surfLow * 0.28, line * 0.26);
  return clamp(col, 0.0, 1.0);
`,
  },
];
