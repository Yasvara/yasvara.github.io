import { compileDnaStyleModule } from '../../dna/dnaCompiler';
import { WallpaperStyleModule, WallpaperThemeSpec } from '../../types';

const INFINITE_DNA_SPEC: WallpaperThemeSpec = {
  id: 'gen-infinite-dna',
  engine: 'genesis',
  variant: 0,
  label: 'Infinite DNA',
  subtitle: 'Runtime GLSL graph compiler: 82,944 topologies × 16.7M seeds',
  defaultSeed: 0x7c3aed,
  defaultPalette: 'cobalt',
  defaultComplexity: 0.72,
  defaultRefraction: 0.88,
  defaultScale: 0.50,
  defaultAngle: 0.0,
  defaultGrain: 0.12,
  swatches: ['#818CF8', '#2DD4BF', '#070A16'],
};

const HYPERBOLIC_DNA_SPEC: WallpaperThemeSpec = {
  id: 'gen-fractal-manifold',
  engine: 'genesis',
  variant: 3,
  label: 'Hyperbolic Manifold',
  subtitle: 'Runtime-compiled Mobius & Apollonian fractal glass synthesizer',
  defaultSeed: 0x06b6d4,
  defaultPalette: 'banda',
  defaultComplexity: 0.74,
  defaultRefraction: 0.90,
  defaultScale: 0.50,
  defaultAngle: 0.0,
  defaultGrain: 0.11,
  swatches: ['#22D3EE', '#A78BFA', '#06111C'],
};

export const GENESIS_SYNTHESIS_STYLES: readonly WallpaperStyleModule[] = [
  compileDnaStyleModule(INFINITE_DNA_SPEC.defaultSeed, 0, INFINITE_DNA_SPEC).module,
  {
    spec: {
      id: 'gen-csg-sculpture',
      engine: 'genesis',
      variant: 1,
      label: '3D CSG Dispersive',
      subtitle: 'Raymarched Boolean 3D crystal with 6-band spectral dispersion & AO',
      defaultSeed: 0xec4899,
      defaultPalette: 'plum',
      defaultComplexity: 0.68,
      defaultRefraction: 0.92,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#F472B6', '#38BDF8', '#0D0816'],
    },
    chunks: ['noise', 'sdf3d', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec3 ro = vec3(loopSin(1.0, 0.0) * 0.18, loopCos(1.0, 0.4) * 0.12, -3.15);
  vec3 rd = normalize(vec3(p * 1.12, 1.72));
  float yaw = uSeedA.x * 2.4 + loopSin(1.0, 0.0) * 0.25;
  float pitch = uSeedA.y * 1.4 + loopCos(1.0, 0.5) * 0.18;

  float rayT = 0.0;
  float hit = 0.0;
  vec3 hp = ro;
  int maxSteps = uQuality > 0.5 ? 48 : 26;
  for (int i = 0; i < 48; i++) {
    if (i >= maxSteps) break;
    vec3 q = ro + rd * rayT;
    q.xz = rot2(yaw) * q.xz;
    q.yz = rot2(pitch) * q.yz;
    float outer = sdTorus3(q, vec2(0.72, 0.24 + 0.08 * comp));
    float core = sdOctahedron3(q, 0.84);
    float carve = sdSphere3(q - vec3(0.24, 0.14, -0.18), 0.52);
    float shell = smin(outer, max(-carve, core), 0.22);
    float rib = sin(q.x * (7.0 + comp * 5.0) + q.y * 5.0) * 0.025;
    float d = shell + rib;
    if (d < 0.0035) { hit = 1.0; hp = q; break; }
    rayT += d * 0.82;
    if (rayT > 6.5) break;
  }

  vec3 bg = studioEnv(rd, isD > 0.5 ? surfLow * 0.34 : surf, priCol, terCol, isD);
  vec3 col = bg * (isD > 0.5 ? 0.65 : 0.94);

  if (hit > 0.5) {
    vec3 q = hp;
    q.xz = rot2(yaw) * q.xz;
    q.yz = rot2(pitch) * q.yz;
    vec2 e = vec2(0.005, 0.0);
    vec3 n = normalize(vec3(
      sdTorus3(q + e.xyy, vec2(0.72, 0.24 + 0.08 * comp)) - sdTorus3(q - e.xyy, vec2(0.72, 0.24 + 0.08 * comp)),
      sdTorus3(q + e.yxy, vec2(0.72, 0.24 + 0.08 * comp)) - sdTorus3(q - e.yxy, vec2(0.72, 0.24 + 0.08 * comp)),
      sdTorus3(q + e.yyx, vec2(0.72, 0.24 + 0.08 * comp)) - sdTorus3(q - e.yyx, vec2(0.72, 0.24 + 0.08 * comp))
    ) + normalize(q) * 0.45);
    float fres = fresnelSchlick(max(dot(-rd, n), 0.0), 0.10);
    vec3 refl = reflect(rd, n);
    vec3 refrR = refract(rd, n, 0.66);
    vec3 refrG = refract(rd, n, 0.70);
    vec3 refrB = refract(rd, n, 0.74);
    vec3 disp = vec3(
      studioEnv(refrR, surfLow * 0.35, priCol, terCol, isD).r,
      studioEnv(refrG, surfLow * 0.35, priCol, terCol, isD).g,
      studioEnv(refrB, surfLow * 0.35, priCol, terCol, isD).b
    );
    vec3 envR = studioEnv(refl, isD > 0.5 ? surfLow * 0.35 : surf, priCol, terCol, isD);
    float spec = pow(max(dot(refl, normalize(vec3(0.45, 0.72, 0.52))), 0.0), 34.0);
    col = mix(disp, envR, clamp(0.28 + fres * (0.62 + 0.25 * depth), 0.0, 1.0));
    col += spectralTint(fres * 1.4 + dot(n, vec3(0.3, 0.5, 0.2))) * fres * 0.46;
    col += vec3(1.0, 0.98, 0.95) * spec * 0.85;
  } else {
    float aura = exp(-length(p) * 2.2);
    col += mix(priCol, terCol, 0.5) * aura * (isD > 0.5 ? 0.32 : 0.16);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gen-volumetric-world',
      engine: 'genesis',
      variant: 2,
      label: 'Volumetric Worlds',
      subtitle: 'Ray-marched 3D clouds, Henyey-Greenstein sun scattering & alpine peaks',
      defaultSeed: 0xf97316,
      defaultPalette: 'merapi',
      defaultComplexity: 0.70,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.13,
      swatches: ['#FB923C', '#38BDF8', '#120C14'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 sunUv = vec2((uSeedB.x - 0.5) * 0.55, 0.22 + (uSeedB.y - 0.5) * 0.12);
  vec3 rd = normalize(vec3(p, 1.35));
  vec3 sunDir = normalize(vec3(sunUv, 1.35));

  float skyGrad = clamp(p.y * 0.9 + 0.52, 0.0, 1.0);
  vec3 horizonCol = mix(terCol, vec3(1.0, 0.82, 0.58), 0.45);
  vec3 zenithCol = isD > 0.5 ? mix(surfLow * 0.32, priCont * 0.42, 0.55) : mix(surf, priCont, 0.42);
  vec3 col = mix(horizonCol, zenithCol, pow(skyGrad, 0.75));

  float sunCos = max(dot(rd, sunDir), 0.0);
  float hg = (1.0 - 0.58 * 0.58) / (4.0 * PI * pow(max(1.0 + 0.58 * 0.58 - 2.0 * 0.58 * sunCos, 0.08), 1.5));
  col += mix(terCol, vec3(1.0, 0.96, 0.86), 0.75) * (hg * 0.22 + pow(sunCos, 96.0) * 1.45);

  float trans = 1.0;
  vec3 cloudLight = vec3(0.0);
  int steps = uQuality > 0.5 ? 10 : 6;
  for (int i = 0; i < 10; i++) {
    if (i >= steps) break;
    float fi = float(i) / float(steps);
    float z = 1.0 + fi * 2.8;
    vec2 cp = p * z * (1.2 + comp * 0.7) + vec2(uSeedB.x * 4.0 + loopSin(1.0, 0.0) * 0.14, fi * 0.7 - 0.18);
    float baseD = fbm2(cp) - (0.34 + abs(p.y - 0.06) * 0.55);
    float d = smoothstep(0.0, 0.34, baseD);
    if (d > 0.01) {
      float lit = smoothstep(0.0, 0.38, fbm2(cp + sunUv * 0.35) - baseD + 0.24);
      vec3 cShade = mix(zenithCol * 0.62, horizonCol * 1.18, clamp(lit + hg * 0.18, 0.0, 1.0));
      cloudLight += trans * cShade * d * 0.44;
      trans *= (1.0 - d * 0.38);
    }
  }
  col = col * trans + cloudLight;

  for (int m = 0; m < 3; m++) {
    float fm = float(m);
    float hLine = -0.14 - fm * 0.14 + ridgedFbm(vec2(p.x * (1.6 + fm * 0.9) + uSeedB.x * 6.0 + fm * 2.1, fm * 3.7)) * (0.24 - fm * 0.04);
    float mask = smoothstep(0.008, -0.008, p.y - hLine);
    vec3 mCol = mix(horizonCol * 0.52, isD > 0.5 ? surfLow * 0.22 : priCont * 0.45, 0.35 + fm * 0.3);
    mCol += horizonCol * exp(-abs(p.y - hLine) * 32.0) * 0.22 * depth;
    col = mix(col, mCol, mask);
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  compileDnaStyleModule(HYPERBOLIC_DNA_SPEC.defaultSeed, 3, HYPERBOLIC_DNA_SPEC).module,
  {
    spec: {
      id: 'gen-turing-coral',
      engine: 'genesis',
      variant: 4,
      label: 'Turing Morphogenesis',
      subtitle: 'Live GPU ping-pong Gray-Scott reaction-diffusion coral & malachite',
      defaultSeed: 0x10b981,
      defaultPalette: 'pandan',
      defaultComplexity: 0.72,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#34D399', '#FBBF24', '#061510'],
    },
    chunks: ['optics'],
    glslBody: `
  float depth = uControls.y;
  vec2 simUv = fract(p * (0.85 + uControls.x * 0.65) + 0.5 + loopOrbit(0.025, uSeedB.z));
  vec3 s0 = texture(uSimTex, simUv).rgb;
  vec2 e = vec2(0.004, 0.0);
  float gx = texture(uSimTex, fract(simUv + e.xy)).g - texture(uSimTex, fract(simUv - e.xy)).g;
  float gy = texture(uSimTex, fract(simUv + e.yx)).g - texture(uSimTex, fract(simUv - e.yx)).g;
  vec3 nrm = normalize(vec3(-gx * 18.0, -gy * 18.0, 0.85));

  vec3 lDir = normalize(vec3(cos(uGenomeB.x), sin(uGenomeB.x), 0.85));
  float ndl = max(dot(nrm, lDir), 0.0);
  float spec = pow(max(dot(reflect(-lDir, nrm), vec3(0.0, 0.0, 1.0)), 0.0), 28.0);

  float v = smoothstep(0.08, 0.52, s0.g);
  float ridge = smoothstep(0.05, 0.45, s0.b);
  vec3 baseCol = isD > 0.5 ? surfLow * 0.34 : surf * 0.95;
  vec3 coralCol = mix(priCont, priCol, 0.65);
  vec3 col = mix(baseCol, coralCol, v);
  col = col * (0.58 + 0.52 * ndl);
  col += mix(terCol, vec3(1.0, 0.94, 0.78), 0.48) * ridge * (0.55 + 0.45 * depth);
  col += mix(vec3(1.0), terCol, 0.3) * spec * 0.68;
  return clamp(col, 0.0, 1.0);
`,
  },
];
