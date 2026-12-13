import { compileDnaStyleModule } from '../../dna/dnaCompiler';
import { WallpaperStyleModule, WallpaperThemeSpec } from '../../types';

const NUSANTARA_DNA_SPEC: WallpaperThemeSpec = {
  id: 'gen-nusantara-dna',
  engine: 'genesis',
  variant: 7,
  label: 'Nusantara DNA',
  subtitle: 'Runtime GLSL compiler fusing gold kintsugi, jade & volcanic silk',
  defaultSeed: 0xd97706,
  defaultPalette: 'songket',
  defaultComplexity: 0.70,
  defaultRefraction: 0.86,
  defaultScale: 0.50,
  defaultAngle: 0.0,
  defaultGrain: 0.14,
  swatches: ['#F59E0B', '#10B981', '#17100A'],
  isNusantara: true,
};

export const GENESIS_PHYSICS_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'gen-fluid-vortex',
      engine: 'genesis',
      variant: 5,
      label: 'Navier Fluid Ink',
      subtitle: 'Live GPU curl-advected fluid ink & molten gold mineral vorticity',
      defaultSeed: 0x3b82f6,
      defaultPalette: 'banda',
      defaultComplexity: 0.68,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.13,
      swatches: ['#38BDF8', '#F59E0B', '#061121'],
    },
    chunks: ['optics'],
    glslBody: `
  float depth = uControls.y;
  vec2 simUv = fract(p * (0.68 + uControls.x * 0.48) + 0.5 + loopOrbit(0.035, uSeedB.z));
  vec3 f0 = texture(uSimTex, simUv).rgb;
  vec2 e = vec2(0.005, 0.0);
  float gx = texture(uSimTex, fract(simUv + e.xy)).r - texture(uSimTex, fract(simUv - e.xy)).r;
  float gy = texture(uSimTex, fract(simUv + e.yx)).r - texture(uSimTex, fract(simUv - e.yx)).r;
  vec3 nrm = normalize(vec3(-gx * 14.0, -gy * 14.0, 0.9));

  vec3 lDir = normalize(vec3(cos(uGenomeB.x), sin(uGenomeB.x), 0.8));
  float ndl = max(dot(nrm, lDir), 0.0);
  float spec = pow(max(dot(reflect(-lDir, nrm), vec3(0.0, 0.0, 1.0)), 0.0), 22.0);

  vec3 col = mix(isD > 0.5 ? surfLow * 0.34 : surf, priCont, smoothstep(0.12, 0.88, f0.r));
  col = mix(col, priCol, smoothstep(0.22, 0.85, f0.g) * 0.85);
  col = col * (0.65 + 0.45 * ndl);
  vec3 gold = mix(terCol, vec3(1.0, 0.92, 0.66), 0.65);
  col += gold * smoothstep(0.32, 0.86, f0.b) * (0.65 + 0.42 * depth);
  col += mix(vec3(1.0), spectralTint(f0.r + f0.g * 0.5), 0.42) * spec * (0.55 + 0.45 * depth);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gen-wave-caustics',
      engine: 'genesis',
      variant: 6,
      label: 'Physical Caustics',
      subtitle: 'Live GPU 2D wave-equation optical water ripples & refracted prism light',
      defaultSeed: 0x0ea5e9,
      defaultPalette: 'mint',
      defaultComplexity: 0.66,
      defaultRefraction: 0.90,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.10,
      swatches: ['#38BDF8', '#5EEAD4', '#041720'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 simUv = fract(p * (0.56 + comp * 0.32) + 0.5 + loopOrbit(0.03, uSeedB.w));
  vec3 w0 = texture(uSimTex, simUv).rgb;
  vec2 e = vec2(0.012, 0.0);
  float hx = texture(uSimTex, fract(simUv + e.xy)).r - texture(uSimTex, fract(simUv - e.xy)).r;
  float hy = texture(uSimTex, fract(simUv + e.yx)).r - texture(uSimTex, fract(simUv - e.yx)).r;
  vec2 simSlope = vec2(hx, hy) * 5.2;

  // Resolution-independent multi-layer Snell water caustic web advected by live GPU wave field
  vec2 q = rot2(uSeedA.x * 0.65) * p * (2.5 + comp * 1.8) + simSlope * (0.45 + 0.35 * depth);
  float ph = uLoop.y;
  vec2 ca = q;
  float cSum = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i) + 1.0;
    ca = rot2(0.78 + uSeedA.y * 0.22) * ca * 1.24 + vec2(
      sin(ca.y * 1.45 + ph + uSeedB.z * fi) * 0.42,
      cos(ca.x * 1.38 - ph + uSeedB.w * fi) * 0.42
    );
    float ridge = abs(sin(ca.x + cos(ca.y * 1.15)));
    cSum += exp(-ridge * (6.2 + depth * 3.8)) / (fi * 0.72);
  }
  float causticWeb = pow(clamp(cSum * 0.62, 0.0, 1.0), 1.45);
  float chromaticShift = pow(clamp(cSum * 0.56 + w0.b * 0.28, 0.0, 1.0), 2.1);

  vec3 nrm = normalize(vec3(-simSlope.x * 1.8 - sin(ca.x) * 0.22, -simSlope.y * 1.8 - cos(ca.y) * 0.22, 1.0));
  vec3 rd = normalize(vec3(p * 0.45, -1.0));
  vec3 refl = reflect(rd, nrm);
  vec3 deepWater = isD > 0.5 ? mix(surfLow * 0.26, priCont * 0.44, 0.38 + 0.35 * w0.r) : mix(surf * 0.94, priCont * 0.72, 0.35 + 0.3 * w0.r);
  vec3 env = studioEnv(refl, deepWater, priCol, terCol, isD);
  vec3 col = mix(deepWater, env, 0.34 + 0.28 * depth);

  vec3 causticCol = mix(priCol, mix(terCol, vec3(0.94, 0.99, 1.0), 0.58), 0.52);
  vec3 prismEdge = mix(causticCol, spectralTint(w0.r * 0.9 + causticWeb * 0.35 + 0.12), 0.28 * depth);
  col += prismEdge * causticWeb * (isD > 0.5 ? (0.85 + 0.42 * depth) : (0.52 + 0.28 * depth));
  col += vec3(0.96, 0.99, 1.0) * pow(chromaticShift, 2.2) * (isD > 0.5 ? 0.55 : 0.32);

  float glint = pow(max(dot(nrm, normalize(vec3(0.35, 0.58, 0.88))), 0.0), 42.0);
  col += mix(vec3(1.0), terCol, 0.2) * glint * 0.48;
  return clamp(col, 0.0, 1.0);
`,
  },
  compileDnaStyleModule(NUSANTARA_DNA_SPEC.defaultSeed, 7, NUSANTARA_DNA_SPEC).module,
  {
    spec: {
      id: 'gen-cinema-monolith',
      engine: 'genesis',
      variant: 8,
      label: 'Cinema Portal 3D',
      subtitle: 'Raymarched levitating sanctuary ring over mirror sea & golden sun',
      defaultSeed: 0xe11d48,
      defaultPalette: 'terra',
      defaultComplexity: 0.66,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.13,
      swatches: ['#FB7185', '#FBBF24', '#160B10'],
    },
    chunks: ['noise', 'sdf3d', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 ro = vec3(loopSin(1.0, 0.0) * 0.14, 0.22, -3.35);
  vec3 rd = normalize(vec3(p.x * 1.15, p.y * 1.15 - 0.05, 1.58));
  vec3 sunDir = normalize(vec3((uSeedB.x - 0.5) * 0.5, 0.24, 0.92));

  float skyH = clamp(rd.y * 1.75 + 0.18, 0.0, 1.0);
  vec3 skyCol = mix(mix(terCol, priCol, 0.48), isD > 0.5 ? surfLow * 0.4 : surf, pow(skyH, 0.68));
  float sDot = max(dot(rd, sunDir), 0.0);
  vec3 sunGlow = mix(terCol, vec3(1.0, 0.95, 0.84), 0.75);
  skyCol += sunGlow * (pow(sDot, 8.0) * 0.58 + pow(sDot, 110.0) * 1.5);

  float tHit = 0.0;
  float hitKind = 0.0;
  vec3 hitPos = ro;
  float yaw = uSeedA.x * 1.2 + loopSin(1.0, 0.2) * 0.1;
  int maxSteps = uQuality > 0.5 ? 42 : 26;

  for (int i = 0; i < 42; i++) {
    if (i >= maxSteps) break;
    vec3 q = ro + rd * tHit;
    float dWater = q.y + 0.56;
    vec3 m = q - vec3(0.0, 0.10, 0.0);
    m.xz = rot2(yaw) * m.xz;
    float ring = sdTorus3(m.xzy, vec2(0.72, 0.085));
    float innerCore = sdOctahedron3(m - vec3(0.0, loopSin(1.0, 0.0) * 0.05, 0.0), 0.30);
    float plinth = sdRoundBox3(m - vec3(0.0, -0.58, 0.0), vec3(0.54, 0.12, 0.54), 0.03);
    float dObj = min(min(ring, innerCore), plinth);
    float d = min(dWater, dObj);
    if (d < 0.004) {
      hitKind = dObj < dWater ? 1.0 : 2.0;
      hitPos = q;
      break;
    }
    tHit += d * 0.85;
    if (tHit > 12.0) break;
  }

  vec3 col = skyCol;
  if (hitKind > 0.5 && hitKind < 1.5) {
    vec3 nrm = normalize(vec3(hitPos.x, hitPos.y + 0.1, hitPos.z - 0.55));
    float ndl = max(dot(nrm, sunDir), 0.0);
    float fres = fresnelSchlick(max(dot(-rd, nrm), 0.0), 0.14);
    vec3 obsidian = isD > 0.5 ? surfLow * 0.38 : priCont * 0.58;
    col = obsidian * (0.28 + 0.72 * ndl) + sunGlow * fres * (0.85 + 0.45 * depth);
  } else if (hitKind > 1.5) {
    float rip = sin(hitPos.x * (18.0 + comp * 14.0) + hitPos.z * 11.0 + loopCos(1.0, 0.0) * 1.5) * 0.03;
    vec3 wn = normalize(vec3(rip, 1.0, rip * 0.6));
    vec3 refl = reflect(rd, wn);
    float rSun = max(dot(refl, sunDir), 0.0);
    float fres = fresnelSchlick(max(dot(-rd, wn), 0.0), 0.14);
    vec3 reflCol = mix(skyCol * 0.85, sunGlow, pow(rSun, 14.0));
    col = mix(isD > 0.5 ? surfLow * 0.35 : priCont * 0.62, reflCol, 0.42 + 0.55 * fres);
    col *= 0.48 + 0.52 * smoothstep(0.2, 1.05, length(hitPos.xz));
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gen-quantum-prism',
      engine: 'genesis',
      variant: 9,
      label: 'Quantum Dispersion',
      subtitle: '6-band optical crystal prism beams & spectral interference stars',
      defaultSeed: 0x6366f1,
      defaultPalette: 'indigo',
      defaultComplexity: 0.70,
      defaultRefraction: 0.94,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.10,
      swatches: ['#818CF8', '#38BDF8', '#060714'],
    },
    chunks: ['sdf2d', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2((uSeedA.x - 0.5) * 0.6 + loopSin(1.0, 0.0) * 0.06) * p;

  vec3 col = isD > 0.5 ? surfLow * 0.28 : surf * 0.92;

  float dPrism = sdEquilateralTri(q - vec2(0.0, -0.02), 0.24);
  float inPrism = 1.0 - smoothstep(-0.004, 0.004, dPrism);
  float prismRim = exp(-abs(dPrism) * 48.0);

  float inBeam = exp(-abs(q.y + q.x * 0.28) * 62.0) * smoothstep(0.04, -0.14, q.x);
  col += mix(vec3(1.0, 0.98, 0.95), priCol, 0.15) * inBeam * (0.95 + 0.35 * depth);

  for (int i = 0; i < 6; i++) {
    float fi = float(i) / 5.0;
    float spread = (fi - 0.5) * (0.48 + 0.28 * depth);
    float fanMask = smoothstep(-0.04, 0.12, q.x);
    float dist = abs(q.y - q.x * spread);
    float beamW = 0.016 + max(q.x, 0.0) * (0.06 + comp * 0.05);
    float band = exp(-pow(dist / beamW, 2.0)) * fanMask;
    vec3 specCol = spectralTint(fi * 0.78 + 0.06);
    col += specCol * band * (isD > 0.5 ? 0.68 : 0.42);
  }

  vec3 prismFill = mix(priCont * 0.7, spectralTint(q.x * 2.4 + q.y * 1.8 + 0.3), 0.45 * depth);
  col = mix(col, prismFill + vec3(0.95, 0.98, 1.0) * exp(-length(q) * 6.0) * 0.35, inPrism * 0.72);
  col += mix(vec3(1.0), terCol, 0.35) * prismRim * (0.85 + 0.35 * depth);
  col += vec3(1.0) * starSpike(q - vec2(-0.11, 0.03), 0.018) * 0.75;
  return clamp(col, 0.0, 1.0);
`,
  },
];
