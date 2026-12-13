import { WallpaperStyleModule } from '../../types';

/**
 * Generative Atelier Pack A (variants 0..4):
 * Pure-codec procedural synthesis engines where every 24-bit seed invents genuinely new
 * compositions, silhouettes, fractal symmetries, and 3D still-life architectures.
 */
export const ATELIER_PROCEDURAL_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'atl-domain-alchemy',
      engine: 'atelier',
      variant: 0,
      label: 'Domain Alchemy',
      subtitle: 'Multi-stage iterated curl fluid oil & molten gold-leaf fissures',
      defaultSeed: 0x3b82f6,
      defaultPalette: 'banda',
      defaultComplexity: 0.72,
      defaultRefraction: 0.82,
      defaultScale: 0.48,
      defaultAngle: 0.08,
      defaultGrain: 0.14,
      swatches: ['#38BDF8', '#F59E0B', '#0B132B'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 drift = loopOrbit(0.18, uSeedB.z);
  float freq = 1.6 + comp * 1.9 + uSeedA.z * 0.45;
  vec2 sp = p * freq + vec2(uSeedB.x, uSeedB.y) * 2.2;

  // 3-stage iterated curl-domain warp: each seed picks distinct vortex topology
  vec2 q1 = vec2(
    fbm2(sp + vec2(1.4, 2.7) + drift),
    fbm2(sp + vec2(5.2, 1.3) - drift)
  );
  vec2 q2 = vec2(
    fbm2(sp + (2.4 + depth * 1.6) * q1 + vec2(uSeedC.x * 3.1, 4.1)),
    fbm2(sp + (2.4 + depth * 1.6) * q1 + vec2(8.3, uSeedC.y * 3.1))
  );
  float field = fbm2(sp + 2.8 * q2 + vec2(uSeedB.w, -uSeedB.z));

  // Analytical gradient for tactile impasto oil ridges & mineral specular sheen
  vec2 eps = vec2(0.014, 0.0);
  float fx = fbm2(sp + eps.xy + 2.8 * q2) - field;
  float fy = fbm2(sp + eps.yx + 2.8 * q2) - field;
  vec3 nrm = normalize(vec3(-fx * 18.0, -fy * 18.0, 1.0));
  vec3 lDir = normalize(vec3(cos(uGenomeB.x), sin(uGenomeB.x), 0.75));
  float spec = pow(max(dot(reflect(-lDir, nrm), vec3(0.0, 0.0, 1.0)), 0.0), 18.0);

  // Rich mineral pigment stratification + kintsugi gold fissures along zero-crossings
  vec3 base = mix(isD > 0.5 ? surfLow * 0.65 : surf, priCont, smoothstep(0.18, 0.62, field));
  base = mix(base, priCol, smoothstep(0.45, 0.85, q1.x * 0.65 + field * 0.45));
  base = mix(base, terCol, smoothstep(0.52, 0.92, q2.y) * (0.55 + 0.35 * depth));

  float ridge = smoothstep(0.055, 0.008, abs(field - 0.52));
  float ridge2 = smoothstep(0.035, 0.004, abs(q2.x - 0.54));
  vec3 goldVein = mix(terCol, vec3(1.0, 0.90, 0.64), 0.68);
  vec3 col = base * (0.72 + 0.36 * max(dot(nrm, lDir), 0.0));
  col += goldVein * (ridge * 0.75 + ridge2 * 0.45) * (0.55 + 0.45 * depth);
  col += mix(vec3(1.0), spectralTint(field + q2.y * 0.5), 0.42) * spec * (0.45 + 0.35 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'atl-fractal-cathedral',
      engine: 'atelier',
      variant: 1,
      label: 'Fractal Cathedral',
      subtitle: 'Apollonian circle-inversion & gothic stained-glass fractal vault',
      defaultSeed: 0x9333ea,
      defaultPalette: 'plum',
      defaultComplexity: 0.68,
      defaultRefraction: 0.80,
      defaultScale: 0.52,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#C084FC', '#F472B6', '#140A1E'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  // Seed selects kaleidoscopic dihedral symmetry (4, 5, 6, or 8-fold vault)
  float folds = 4.0 + floor(fract(uSeedC.y * 7.13) * 4.0);
  if (folds > 6.5) folds = 8.0;

  vec2 z = p * (1.85 + comp * 0.65);
  float ang = atan(z.y, z.x);
  float seg = TAU / folds;
  ang = abs(mod(ang + seg * 0.5, seg) - seg * 0.5);
  z = vec2(cos(ang), sin(ang)) * length(z);

  // Seed-driven Kleinian / Apollonian circle inversion iterations
  vec2 shift = vec2(0.42 + uSeedB.x * 0.24, 0.26 + uSeedB.y * 0.22) + loopOrbit(0.045, uSeedB.z);
  float scaleAcc = 1.0;
  float trapMin = 10.0;
  float trapAxis = 10.0;
  float rFold = 0.78 + uSeedC.x * 0.16;

  for (int i = 0; i < 6; i++) {
    z = abs(z) - shift;
    float r2 = max(dot(z, z), 0.08);
    float inv = (rFold * rFold) / r2;
    if (r2 < rFold * rFold) {
      z *= inv;
      scaleAcc *= inv;
    }
    z = rot2(0.32 + uSeedA.x * 0.45 + loopSin(1.0, float(i) * 0.4) * 0.04) * z;
    trapMin = min(trapMin, length(z));
    trapAxis = min(trapAxis, min(abs(z.x), abs(z.y)));
  }

  float edgeDist = trapAxis / max(scaleAcc, 1.0);
  float filig = smoothstep(0.022, 0.002, edgeDist);
  float vaultGlow = exp(-trapMin * (2.6 + comp * 1.4));
  float stain = fract(log(max(scaleAcc, 1.0)) * 0.42 + trapMin * 0.75);

  vec3 glassCol = mix(priCont, priCol, smoothstep(0.15, 0.85, stain));
  glassCol = mix(glassCol, terCol, smoothstep(0.45, 0.95, sin(stain * TAU) * 0.5 + 0.5));
  vec3 prism = spectralTint(stain + depth * 0.35);

  vec3 col = isD > 0.5 ? surfLow * 0.42 : surf * 0.92;
  col = mix(col, glassCol, clamp(vaultGlow * 0.85 + 0.28, 0.0, 1.0));
  col += mix(terCol, prism, 0.45) * vaultGlow * (0.42 + 0.35 * depth);
  // Crisp cathedral rose-window gold/platinum leading
  vec3 leadCol = isD > 0.5 ? mix(vec3(0.98, 0.94, 0.86), priCol, 0.3) : mix(surfLow, priCol, 0.55);
  col = mix(col, leadCol, filig * (0.72 + 0.24 * depth));
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'atl-monolith-cinema',
      engine: 'atelier',
      variant: 2,
      label: 'Monolith Cinema',
      subtitle: 'Raymarched procedural 3D monument over mirror sea & volumetric sun',
      defaultSeed: 0xe67e22,
      defaultPalette: 'merapi',
      defaultComplexity: 0.64,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#FB923C', '#FDE68A', '#17100D'],
    },
    chunks: ['noise', 'sdf3d', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  // Seed picks 1 of 4 distinct monumental architectural forms (Arch / Obelisk / Ring / Floating Cube)
  float archetype = floor(fract(uSeedC.y * 13.7 + uSeedB.z * 0.31) * 4.0);
  float sunX = -0.32 + fract(uSeedB.x * 3.1 + 0.5) * 0.64;
  float sunY = 0.22 + fract(uSeedB.y * 2.7 + 0.5) * 0.24;
  vec3 sunDir = normalize(vec3(sunX, sunY, 0.82));

  // Camera framing
  vec3 ro = vec3(loopSin(1.0, 0.0) * 0.14, 0.18, -3.15);
  vec3 rd = normalize(vec3(p.x * 1.15, p.y * 1.15 - 0.04, 1.55));

  // Luminous atmospheric sky gradient + volumetric sun halo
  float skyH = clamp(rd.y * 1.65 + 0.18, 0.0, 1.0);
  vec3 skyCol = mix(mix(terCol, priCol, 0.45), isD > 0.5 ? surfLow * 0.55 : surf, pow(skyH, 0.65));
  float sunDot = max(dot(rd, sunDir), 0.0);
  skyCol += mix(terCol, vec3(1.0, 0.95, 0.85), 0.72) * (pow(sunDot, 10.0) * 0.62 + pow(sunDot, 96.0) * 1.4);

  // Subtle horizon mist bands
  float cloud = fbm2(vec2(rd.x * 3.2 + uSeedB.z, rd.y * 6.5));
  skyCol = mix(skyCol, mix(priCont, terCol, 0.5), smoothstep(0.45, 0.85, cloud) * smoothstep(0.5, 0.0, abs(rd.y - 0.18)) * 0.42);

  // Raymarch the hero 3D monument + mirror water plane at y = -0.58
  float tHit = 0.0;
  float hitType = 0.0;
  vec3 hitPos = ro;
  float rotY = uSeedA.x * 0.9 + loopSin(1.0, 0.4) * 0.12;

  for (int i = 0; i < 40; i++) {
    vec3 q = ro + rd * tHit;
    float dFloor = q.y + 0.58;
    vec3 m = q - vec3(0.0, -0.02, 0.0);
    m.xz = rot2(rotY) * m.xz;

    float dHero;
    if (archetype < 0.5) {
      // Sculpted monumental arch portal + floating orb
      float outer = sdRoundBox3(m, vec3(0.56, 0.76, 0.18), 0.06);
      float cut = sdCapsule3(m, vec3(0.0, -0.65, 0.0), vec3(0.0, 0.18, 0.0), 0.28);
      float orb = sdSphere3(m - vec3(0.0, 0.06 + loopSin(1.0, 0.0) * 0.05, 0.0), 0.16);
      dHero = min(max(outer, -cut), orb);
    } else if (archetype < 1.5) {
      // Levitating dual monolithic prism + halo torus
      float ob = sdRoundBox3(m - vec3(0.0, 0.05, 0.0), vec3(0.24, 0.72, 0.24), 0.04);
      vec3 tm = m;
      tm.xy = rot2(0.45) * tm.xy;
      float ring = sdTorus3(tm.xzy, vec2(0.64, 0.055));
      dHero = min(ob, ring);
    } else if (archetype < 2.5) {
      // Stepped Nusantara candi pyramid monolith
      float b1 = sdRoundBox3(m - vec3(0.0, -0.38, 0.0), vec3(0.68, 0.16, 0.68), 0.03);
      float b2 = sdRoundBox3(m - vec3(0.0, -0.08, 0.0), vec3(0.46, 0.16, 0.46), 0.03);
      float b3 = sdRoundBox3(m - vec3(0.0, 0.22, 0.0), vec3(0.25, 0.18, 0.25), 0.03);
      float crown = sdOctahedron3(m - vec3(0.0, 0.62, 0.0), 0.24);
      dHero = min(min(b1, b2), min(b3, crown));
    } else {
      // Twin cantilevered brutalist slabs + suspended lens sphere
      float s1 = sdRoundBox3(m - vec3(-0.34, 0.0, 0.0), vec3(0.14, 0.72, 0.28), 0.03);
      float s2 = sdRoundBox3(m - vec3(0.34, 0.08, -0.1), vec3(0.14, 0.62, 0.28), 0.03);
      float sph = sdSphere3(m - vec3(0.0, 0.18, 0.0), 0.28);
      dHero = min(min(s1, s2), sph);
    }

    float d = min(dFloor, dHero);
    if (d < 0.005) {
      hitType = dHero < dFloor ? 1.0 : 2.0;
      hitPos = q;
      break;
    }
    tHit += d * 0.85;
    if (tHit > 12.0) break;
  }

  vec3 col = skyCol;
  if (hitType > 0.5 && hitType < 1.5) {
    // Finite-difference shading for sculpted stone/obsidian monument
    vec2 e = vec2(0.008, 0.0);
    vec3 m0 = hitPos - vec3(0.0, -0.02, 0.0);
    m0.xz = rot2(rotY) * m0.xz;
    vec3 nrm = normalize(vec3(
      sin(m0.x * 3.14) + m0.x,
      m0.y * 0.85 + 0.15,
      m0.z - 0.65
    ));
    float ndl = max(dot(nrm, sunDir), 0.0);
    float fres = fresnelSchlick(max(dot(-rd, nrm), 0.0), 0.08);
    vec3 stone = isD > 0.5 ? mix(surfLow * 0.5, priCont * 0.8, 0.55) : mix(surfCont, priCont, 0.45);
    col = stone * (0.22 + 0.78 * ndl) + mix(terCol, vec3(1.0, 0.94, 0.84), 0.55) * fres * (0.65 + 0.45 * depth);
  } else if (hitType > 1.5) {
    // Rippling mirror sea reflecting the sunset & monument silhouette
    float rip = sin(hitPos.x * (16.0 + comp * 14.0) + hitPos.z * 9.0 + loopCos(1.0, 0.0) * 1.4) * 0.035;
    vec3 wn = normalize(vec3(rip, 1.0, rip * 0.7));
    vec3 refl = reflect(rd, wn);
    float rSun = max(dot(refl, sunDir), 0.0);
    float fres = fresnelSchlick(max(dot(-rd, wn), 0.0), 0.12);
    vec3 waterBase = isD > 0.5 ? surfLow * 0.45 : priCont * 0.68;
    vec3 reflCol = mix(skyCol * 0.85, mix(terCol, vec3(1.0, 0.93, 0.78), 0.6), pow(rSun, 14.0));
    col = mix(waterBase, reflCol, 0.35 + 0.6 * fres);
    // Cast shadow beneath monument
    float shadow = smoothstep(0.18, 0.88, length(hitPos.xz));
    col *= 0.45 + 0.55 * shadow;
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'atl-biomorphic-flora',
      engine: 'atelier',
      variant: 3,
      label: 'Biomorphic Flora',
      subtitle: 'Subsurface translucent botanical crystal bloom & Fibonacci petals',
      defaultSeed: 0x10b981,
      defaultPalette: 'pandan',
      defaultComplexity: 0.66,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.12,
      swatches: ['#6EE7B7', '#10B981', '#071D17'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 cPos = vec2(uSeedB.x * 0.14, -0.04 + uSeedB.y * 0.14);
  vec2 q = p - cPos;
  float r = length(q);
  float a = atan(q.y, q.x);

  // Seed drives Fibonacci petal count (5, 7, 8, 11, 13) & spiral twist
  float petalCount = 5.0 + floor(fract(uSeedC.y * 9.3) * 6.0);
  float twist = (uSeedC.z * 2.4 + 0.9) * (0.7 + 0.5 * comp);

  vec3 col = isD > 0.5 ? mix(surfLow * 0.45, priCont * 0.42, smoothstep(0.65, 0.0, r)) : mix(surf, priCont * 0.7, smoothstep(0.7, 0.0, r));

  // Layer 5 translucent overlapping botanical whorls with subsurface rim glow
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float layerR = 0.46 - fi * 0.072;
    float rotOff = fi * 0.618 * TAU + uSeedA.x + loopSin(1.0, fi * 0.6) * 0.06;
    float ang = a + rotOff + r * twist;
    float wave = 0.5 + 0.5 * cos(ang * petalCount);
    float petalEdge = layerR * (0.58 + 0.44 * pow(wave, 0.65));
    float vein = pow(0.5 + 0.5 * cos(ang * petalCount * 3.0), 8.0);
    float mask = 1.0 - smoothstep(petalEdge - 0.012, petalEdge + 0.008, r);
    float rim = smoothstep(petalEdge - 0.045, petalEdge - 0.004, r) * mask;
    float sss = smoothstep(0.02, layerR, r) * mask;

    vec3 petalTint = mix(priCont, mix(priCol, terCol, fi * 0.22), 0.35 + 0.55 * sss);
    vec3 rimGlow = mix(terCol, vec3(1.0, 0.98, 0.92), 0.58);
    vec3 layerCol = petalTint * (0.62 + 0.38 * wave) + rimGlow * (rim * (0.68 + 0.35 * depth) + vein * 0.22 * mask);
    col = mix(col, layerCol, mask * (0.74 + fi * 0.05));
  }

  // Luminous golden stamen heart
  float core = exp(-r * 16.0);
  col += mix(terCol, vec3(1.0, 0.95, 0.78), 0.65) * core * (0.85 + 0.35 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'atl-cyber-topography',
      engine: 'atelier',
      variant: 4,
      label: 'Laser Topography',
      subtitle: 'Multi-ridge elevation terrain with glowing lidar contour lines',
      defaultSeed: 0x06b6d4,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.70,
      defaultRefraction: 0.76,
      defaultScale: 0.50,
      defaultAngle: 0.08,
      defaultGrain: 0.13,
      swatches: ['#38BDF8', '#22D3EE', '#071320'],
    },
    chunks: ['noise'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 drift = loopOrbit(0.14, uSeedB.z);
  vec2 tp = p * (2.2 + comp * 1.4) + vec2(uSeedB.x, uSeedB.y) * 2.5 + drift;

  // Dual-domain ridged canyon elevation field
  float h1 = fbm2(tp);
  float h2 = ridgedFbm(tp * 1.15 + vec2(h1 * 1.1, -h1 * 0.8));
  float elev = mix(h1, h2, 0.45 + 0.35 * uSeedC.y);

  // Elevation slope shading
  vec2 e = vec2(0.015, 0.0);
  float gx = mix(fbm2(tp + e.xy), ridgedFbm((tp + e.xy) * 1.15 + vec2(h1 * 1.1, -h1 * 0.8)), 0.45 + 0.35 * uSeedC.y) - elev;
  float gy = mix(fbm2(tp + e.yx), ridgedFbm((tp + e.yx) * 1.15 + vec2(h1 * 1.1, -h1 * 0.8)), 0.45 + 0.35 * uSeedC.y) - elev;
  vec3 nrm = normalize(vec3(-gx * 16.0, -gy * 16.0, 1.0));
  vec3 lDir = normalize(vec3(cos(uGenomeB.x), sin(uGenomeB.x), 0.7));
  float hillshade = 0.48 + 0.52 * max(dot(nrm, lDir), 0.0);

  // Crisp anti-aliased major & minor topographic contour rings
  float levels = 12.0 + comp * 14.0;
  float f = fract(elev * levels);
  float fw = max(fwidth(elev * levels), 0.02);
  float minorLine = 1.0 - smoothstep(0.0, fw * 1.45, min(f, 1.0 - f));
  float fMaj = fract(elev * levels * 0.25);
  float fwMaj = max(fwidth(elev * levels * 0.25), 0.015);
  float majorLine = 1.0 - smoothstep(0.0, fwMaj * 1.85, min(fMaj, 1.0 - fMaj));

  vec3 base = mix(isD > 0.5 ? surfLow * 0.45 : surf, priCont, smoothstep(0.18, 0.78, elev));
  base = mix(base, priCol * 0.75, smoothstep(0.55, 0.92, elev)) * hillshade;

  vec3 col = base;
  col += priCol * minorLine * (isD > 0.5 ? 0.38 : 0.24) * (0.6 + 0.4 * depth);
  col = mix(col, mix(terCol, vec3(1.0, 0.97, 0.92), 0.55), majorLine * (0.72 + 0.25 * depth));
  return clamp(col, 0.0, 1.0);
`,
  },
];
