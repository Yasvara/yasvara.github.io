import { WallpaperStyleModule } from '../../types';

export const BLOWN_OPTICS_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'gls-borofloat-fold',
      engine: 'glass',
      variant: 0,
      label: 'Borofloat Fold',
      subtitle: 'Twisted borosilicate glass ribbons & spectral Fresnel',
      defaultSeed: 0x9f4c2a,
      defaultPalette: 'site',
      defaultComplexity: 0.58,
      defaultRefraction: 0.78,
      defaultScale: 0.52,
      defaultAngle: 0.05,
      defaultGrain: 0.12,
      swatches: ['#D7EFE6', '#2E8B78', '#102C26'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  vec2 q = rot2(uSeedA.x * 0.25) * p;
  float twist = sin(q.y * (3.2 + comp * 2.5) + uSeedB.z + loopSin(1.0, 0.0) * 0.8) * 0.35;
  float h = sin((q.x + twist) * (5.0 + comp * 3.0)) * cos(q.y * 2.6 - uSeedB.w);
  float dhx = cos((q.x + twist) * (5.0 + comp * 3.0)) * (5.0 + comp * 3.0);
  float dhy = -sin(q.y * 2.6 - uSeedB.w) * 2.6;
  vec3 n = normalize(vec3(-dhx * 0.14 * refr, -dhy * 0.14 * refr, 1.0));
  vec3 rd = normalize(vec3(p, -1.6));
  vec3 ref = reflect(rd, n);
  float fr = fresnelSchlick(max(dot(-rd, n), 0.0), 0.06);

  vec3 env = studioEnv(ref, surf, priCol, terCol, isD);
  vec3 disp = spectralTint(h * 0.35 + fr * 0.65 + uSeedC.y) * refr * 0.38;
  vec3 bg = mix(isD > 0.5 ? surf * 0.45 : priCont, isD > 0.5 ? priCont * 0.78 : surf, smoothstep(-0.6, 0.6, q.y + h * 0.25));
  float ridgeShade = 0.72 + 0.36 * clamp(dot(n, normalize(vec3(-0.45, 0.68, 0.58))), 0.0, 1.0);
  vec3 col = mix(bg, (env + disp) * ridgeShade, 0.46 + 0.50 * fr);
  float spec = pow(max(dot(ref, normalize(vec3(0.4, 0.7, 0.6))), 0.0), 40.0);
  col += vec3(0.96, 0.99, 1.0) * spec * (0.68 + 0.42 * refr);
  float vig = smoothstep(1.02, 0.22, length(p));
  col *= mix(0.68, 1.05, vig);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gls-prism-crown',
      engine: 'glass',
      variant: 1,
      label: 'Prism Crown',
      subtitle: 'Faceted crystal geometry & Cauchy rainbow dispersion',
      defaultSeed: 0x3b7fe8,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.64,
      defaultRefraction: 0.86,
      defaultScale: 0.54,
      defaultAngle: 0.10,
      defaultGrain: 0.10,
      swatches: ['#B3E5FC', '#1976D2', '#0B1D42'],
    },
    chunks: ['noise', 'optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  vec2 q = rot2(uSeedA.x * 0.2) * p;
  float facets = 5.0 + comp * 5.0;
  vec2 v = voronoi2(q * facets + uSeedB.xy * 2.0, uLoop.y * uExtra.w * 0.5);
  float facetEdge = smoothstep(0.08, 0.0, v.y - v.x);
  float angle = v.x * 6.28 + uSeedB.z;
  vec3 n = normalize(vec3(cos(angle) * 0.65 * refr, sin(angle) * 0.65 * refr, 1.0));
  vec3 rd = normalize(vec3(p, -1.5));
  vec3 ref = reflect(rd, n);
  float fr = fresnelSchlick(max(dot(-rd, n), 0.0), 0.08);

  vec3 env = studioEnv(ref, surf, priCol, terCol, isD);
  vec3 cauchy = spectralTint(v.x * 1.4 + dot(p, vec2(0.8, 0.6)) + loopSin(1.0, 0.0) * 0.18);
  float facetLit = 0.58 + 0.58 * clamp(dot(n, normalize(vec3(-0.5, 0.72, 0.56))), 0.0, 1.0);
  vec3 col = mix(env * facetLit, cauchy * (0.72 + 0.36 * facetLit), 0.24 + 0.38 * refr * fr);
  col += mix(vec3(1.0), cauchy, 0.42) * facetEdge * (0.68 + 0.42 * refr);
  float vig = smoothstep(1.02, 0.20, length(p));
  col *= mix(0.68, 1.06, vig);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gls-optic-torus',
      engine: 'glass',
      variant: 2,
      label: 'Optic Torus',
      subtitle: 'Raymarched liquid glass torus & refractive lens core',
      defaultSeed: 0x8c3dd6,
      defaultPalette: 'plum',
      defaultComplexity: 0.52,
      defaultRefraction: 0.82,
      defaultScale: 0.50,
      defaultAngle: 0.07,
      defaultGrain: 0.12,
      swatches: ['#F3E5F5', '#8E24AA', '#28093B'],
    },
    chunks: ['sdf3d', 'optics'],
    glslBody: `
  float refr = uControls.y;
  vec3 ro = vec3(0.0, 0.0, 2.3);
  vec3 rd = normalize(vec3(p, -1.45));
  float tHit = 0.0;
  bool hit = false;
  mat2 rx = rot2(0.55 + loopSin(1.0, 0.0) * 0.25);
  mat2 ry = rot2(uSeedA.x + uLoop.y * uExtra.w);
  int steps = uQuality > 0.5 ? 48 : 30;
  for (int i = 0; i < 48; i++) {
    if (i >= steps) break;
    vec3 pos = ro + rd * tHit;
    pos.yz = rx * pos.yz;
    pos.xz = ry * pos.xz;
    float d = sdTorus3(pos, vec2(0.56, 0.22 + uControls.x * 0.06));
    if (d < 0.002) { hit = true; break; }
    tHit += d;
    if (tHit > 4.5) break;
  }
  vec3 col = studioEnv(rd, surf, priCol, terCol, isD);
  if (hit) {
    vec3 pos = ro + rd * tHit;
    vec2 e = vec2(0.003, 0.0);
    vec3 q = pos; q.yz = rx * q.yz; q.xz = ry * q.xz;
    float d0 = sdTorus3(q, vec2(0.56, 0.22 + uControls.x * 0.06));
    vec3 qx = pos + e.xyy; qx.yz = rx * qx.yz; qx.xz = ry * qx.xz;
    vec3 qy = pos + e.yxy; qy.yz = rx * qy.yz; qy.xz = ry * qy.xz;
    vec3 qz = pos + e.yyx; qz.yz = rx * qz.yz; qz.xz = ry * qz.xz;
    vec3 n = normalize(vec3(
      sdTorus3(qx, vec2(0.56, 0.22 + uControls.x * 0.06)) - d0,
      sdTorus3(qy, vec2(0.56, 0.22 + uControls.x * 0.06)) - d0,
      sdTorus3(qz, vec2(0.56, 0.22 + uControls.x * 0.06)) - d0
    ));
    float fr = fresnelSchlick(max(dot(-rd, n), 0.0), 0.06);
    vec3 rfl = studioEnv(reflect(rd, n), surf, priCol, terCol, isD);
    vec3 rfr = studioEnv(refract(rd, n, 1.0 / (1.28 + refr * 0.3)), surf, priCol, terCol, isD);
    vec3 irid = spectralTint(fr * 1.4 + pos.y * 0.8) * refr * 0.35;
    col = mix(rfr, rfl, fr) + irid;
    col += vec3(1.0) * pow(max(dot(reflect(rd, n), normalize(vec3(0.4, 0.8, 0.5))), 0.0), 36.0) * 0.85;
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gls-fluted-kaca',
      engine: 'glass',
      variant: 3,
      label: 'Fluted Kaca',
      subtitle: 'Architectural vertical reeded glass & refracted glow',
      defaultSeed: 0x52a898,
      defaultPalette: 'mint',
      defaultComplexity: 0.55,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#B2DFDB', '#00897B', '#092B28'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  float flutes = 16.0 + comp * 22.0;
  float fCell = fract(p.x * flutes) - 0.5;
  float lensDx = sin(fCell * PI) * 0.085 * refr;
  vec2 rp = vec2(p.x + lensDx, p.y);

  vec2 c1 = vec2(-0.22, 0.20) + loopOrbit(0.10, 0.0);
  vec2 c2 = vec2(0.24, -0.18) + loopOrbit(0.10, 3.14);
  float g1 = exp(-dot(rp - c1, rp - c1) * 5.2);
  float g2 = exp(-dot(rp - c2, rp - c2) * 4.5);

  vec3 base = isD > 0.5 ? mix(surf, surfLow, 0.5) : mix(surf, priCont, 0.25);
  vec3 col = base;
  col = mix(col, priCol, clamp(g1 * 1.15, 0.0, 1.0));
  col = mix(col, terCol, clamp(g2 * 0.95, 0.0, 1.0));

  float ribEdge = smoothstep(0.36, 0.50, abs(fCell));
  float ribSpec = pow(max(0.0, 1.0 - abs(fCell + 0.22) * 3.8), 3.0);
  col += (isD > 0.5 ? vec3(0.95, 0.99, 1.0) : vec3(1.0)) * ribSpec * 0.26 * refr;
  col *= 1.0 - ribEdge * (isD > 0.5 ? 0.30 : 0.14);
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'gls-dichroic-lens',
      engine: 'glass',
      variant: 4,
      label: 'Dichroic Lens',
      subtitle: 'Concentric optical Fresnel rings & spectral halo',
      defaultSeed: 0x3e6ee8,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.56,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.04,
      defaultGrain: 0.12,
      swatches: ['#BBDEFB', '#2563EB', '#0C1C45'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float refr = uControls.y;
  vec2 c = vec2(uSeedB.x * 0.18, uSeedB.y * 0.18) + loopOrbit(0.03, 0.0);
  vec2 q = p - c;
  float r = length(q);
  float rings = 7.0 + comp * 9.0;
  float wave = sin(r * rings * TAU - uLoop.y * uExtra.w);
  vec3 n = normalize(vec3(normalize(q + 0.0001) * wave * 0.55 * refr, 1.0));
  vec3 rd = normalize(vec3(p, -1.6));
  float fr = fresnelSchlick(max(dot(-rd, n), 0.0), 0.08);

  vec3 env = studioEnv(reflect(rd, n), surf, priCol, terCol, isD);
  vec3 dichro = spectralTint(r * 1.35 + fr * 0.8 + loopSin(1.0, 0.0) * 0.12);
  vec3 col = mix(env, dichro, 0.22 + 0.42 * fr * refr);
  float ringSpec = smoothstep(0.84, 0.99, abs(wave));
  col += mix(vec3(1.0), dichro, 0.35) * ringSpec * 0.34 * refr;
  return clamp(col, 0.0, 1.0);
`,
  },
];
