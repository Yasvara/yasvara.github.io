import { WallpaperStyleModule } from '../../types';

export const SCULPTURE_RAYMARCH_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'scl-metaball-chrome',
      engine: 'sculpture',
      variant: 0,
      label: 'Liquid Mercury',
      subtitle: 'Raymarched 3D chrome metaballs & studio reflections',
      defaultSeed: 0x64748b,
      defaultPalette: 'mono',
      defaultComplexity: 0.58,
      defaultRefraction: 0.84,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#D4D4D8', '#71717A', '#111113'],
    },
    chunks: ['sdf3d', 'optics'],
    glslBody: `
  vec3 ro = vec3(0.0, 0.0, 2.5);
  vec3 rd = normalize(vec3(p, -1.55));
  vec3 c1 = vec3(0.32 * cos(uLoop.y * uExtra.w), 0.28 * sin(uLoop.y * uExtra.w), 0.1);
  vec3 c2 = vec3(-0.32 * cos(uLoop.y * uExtra.w + 1.4), -0.22 * sin(uLoop.y * uExtra.w), -0.1);
  vec3 c3 = vec3(0.05, 0.34 * cos(uLoop.y * uExtra.w + 0.8), 0.2 * sin(uLoop.y * uExtra.w));

  float tHit = 0.0;
  bool hit = false;
  int steps = uQuality > 0.5 ? 48 : 30;
  for (int i = 0; i < 48; i++) {
    if (i >= steps) break;
    vec3 pos = ro + rd * tHit;
    float d = smin(sdSphere3(pos - c1, 0.34), sdSphere3(pos - c2, 0.32), 0.32);
    d = smin(d, sdSphere3(pos - c3, 0.28 + uControls.x * 0.06), 0.28);
    if (d < 0.002) { hit = true; break; }
    tHit += d;
    if (tHit > 4.6) break;
  }

  vec3 col = studioEnv(rd, surf, priCol, terCol, isD);
  if (hit) {
    vec3 pos = ro + rd * tHit;
    vec2 e = vec2(0.004, 0.0);
    float d0 = smin(smin(sdSphere3(pos - c1, 0.34), sdSphere3(pos - c2, 0.32), 0.32), sdSphere3(pos - c3, 0.28 + uControls.x * 0.06), 0.28);
    float dx = smin(smin(sdSphere3(pos + e.xyy - c1, 0.34), sdSphere3(pos + e.xyy - c2, 0.32), 0.32), sdSphere3(pos + e.xyy - c3, 0.28 + uControls.x * 0.06), 0.28) - d0;
    float dy = smin(smin(sdSphere3(pos + e.yxy - c1, 0.34), sdSphere3(pos + e.yxy - c2, 0.32), 0.32), sdSphere3(pos + e.yxy - c3, 0.28 + uControls.x * 0.06), 0.28) - d0;
    float dz = smin(smin(sdSphere3(pos + e.yyx - c1, 0.34), sdSphere3(pos + e.yyx - c2, 0.32), 0.32), sdSphere3(pos + e.yyx - c3, 0.28 + uControls.x * 0.06), 0.28) - d0;
    vec3 n = normalize(vec3(dx, dy, dz));
    vec3 ref = reflect(rd, n);
    float fr = fresnelSchlick(max(dot(-rd, n), 0.0), 0.25);
    col = studioEnv(ref, surf, priCol, terCol, isD) * (0.75 + 0.35 * fr);
    col += vec3(1.0) * pow(max(dot(ref, normalize(vec3(0.45, 0.8, 0.55))), 0.0), 36.0) * 0.9;
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'scl-twisted-monolith',
      engine: 'sculpture',
      variant: 1,
      label: 'Twisted Pillar',
      subtitle: 'Raymarched helical anodized sculpture & crisp rim glow',
      defaultSeed: 0x2563eb,
      defaultPalette: 'cobalt',
      defaultComplexity: 0.60,
      defaultRefraction: 0.78,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#93C5FD', '#3B82F6', '#0A1328'],
    },
    chunks: ['sdf3d', 'optics'],
    glslBody: `
  vec3 ro = vec3(0.0, 0.0, 2.35);
  vec3 rd = normalize(vec3(p, -1.5));
  float twistRate = 1.6 + uControls.x * 2.4;
  float spin = uLoop.y * uExtra.w;
  float tHit = 0.0;
  bool hit = false;
  int steps = uQuality > 0.5 ? 48 : 30;
  for (int i = 0; i < 48; i++) {
    if (i >= steps) break;
    vec3 pos = ro + rd * tHit;
    vec3 q = pos;
    q.xz = rot2(q.y * twistRate + spin) * q.xz;
    float d = sdRoundBox3(q, vec3(0.32, 0.95, 0.14), 0.06) * 0.72;
    if (d < 0.002) { hit = true; break; }
    tHit += d;
    if (tHit > 4.6) break;
  }
  vec3 col = studioEnv(rd, surf, priCol, terCol, isD);
  if (hit) {
    vec3 pos = ro + rd * tHit;
    vec2 e = vec2(0.004, 0.0);
    vec3 q0 = pos; q0.xz = rot2(q0.y * twistRate + spin) * q0.xz;
    float d0 = sdRoundBox3(q0, vec3(0.32, 0.95, 0.14), 0.06);
    vec3 qx = pos + e.xyy; qx.xz = rot2(qx.y * twistRate + spin) * qx.xz;
    vec3 qy = pos + e.yxy; qy.xz = rot2(qy.y * twistRate + spin) * qy.xz;
    vec3 qz = pos + e.yyx; qz.xz = rot2(qz.y * twistRate + spin) * qz.xz;
    vec3 n = normalize(vec3(
      sdRoundBox3(qx, vec3(0.32, 0.95, 0.14), 0.06) - d0,
      sdRoundBox3(qy, vec3(0.32, 0.95, 0.14), 0.06) - d0,
      sdRoundBox3(qz, vec3(0.32, 0.95, 0.14), 0.06) - d0
    ));
    float diff = clamp(dot(n, normalize(vec3(0.55, 0.72, 0.65))), 0.0, 1.0);
    float fr = fresnelSchlick(max(dot(-rd, n), 0.0), 0.14);
    vec3 mat = mix(isD > 0.5 ? surfLow : priCont, priCol, diff);
    col = mix(mat, studioEnv(reflect(rd, n), surf, priCol, terCol, isD), 0.35 + 0.55 * fr);
    col += terCol * fr * 0.45 * uControls.y;
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'scl-ceramic-rings',
      engine: 'sculpture',
      variant: 2,
      label: 'Ceramic Rings',
      subtitle: 'Nested matte porcelain gyroscopic tori & soft studio GI',
      defaultSeed: 0xd9532f,
      defaultPalette: 'terra',
      defaultComplexity: 0.54,
      defaultRefraction: 0.72,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.18,
      swatches: ['#FDBA74', '#EA580C', '#1E0F0A'],
    },
    chunks: ['sdf3d', 'optics'],
    glslBody: `
  vec3 ro = vec3(0.0, 0.0, 2.45);
  vec3 rd = normalize(vec3(p, -1.5));
  mat2 rA = rot2(0.55 + uLoop.y * uExtra.w);
  mat2 rB = rot2(-0.62 - uLoop.y * uExtra.w);
  float tHit = 0.0;
  bool hit = false;
  int steps = uQuality > 0.5 ? 46 : 28;
  for (int i = 0; i < 46; i++) {
    if (i >= steps) break;
    vec3 pos = ro + rd * tHit;
    vec3 q1 = pos; q1.xy = rA * q1.xy;
    vec3 q2 = pos; q2.yz = rB * q2.yz;
    float d = min(sdTorus3(q1, vec2(0.62, 0.12)), sdTorus3(q2, vec2(0.38, 0.10)));
    d = min(d, sdSphere3(pos, 0.16));
    if (d < 0.002) { hit = true; break; }
    tHit += d;
    if (tHit > 4.6) break;
  }
  vec3 col = mix(isD > 0.5 ? surf : priCont, isD > 0.5 ? surfLow : surf, smoothstep(-0.5, 0.5, p.y));
  if (hit) {
    vec3 pos = ro + rd * tHit;
    vec2 e = vec2(0.004, 0.0);
    vec3 q1 = pos; q1.xy = rA * q1.xy;
    vec3 q2 = pos; q2.yz = rB * q2.yz;
    float d0 = min(min(sdTorus3(q1, vec2(0.62, 0.12)), sdTorus3(q2, vec2(0.38, 0.10))), sdSphere3(pos, 0.16));
    vec3 px = pos + e.xyy; vec3 q1x = px; q1x.xy = rA * q1x.xy; vec3 q2x = px; q2x.yz = rB * q2x.yz;
    vec3 py = pos + e.yxy; vec3 q1y = py; q1y.xy = rA * q1y.xy; vec3 q2y = py; q2y.yz = rB * q2y.yz;
    vec3 pz = pos + e.yyx; vec3 q1z = pz; q1z.xy = rA * q1z.xy; vec3 q2z = pz; q2z.yz = rB * q2z.yz;
    vec3 n = normalize(vec3(
      min(min(sdTorus3(q1x, vec2(0.62, 0.12)), sdTorus3(q2x, vec2(0.38, 0.10))), sdSphere3(px, 0.16)) - d0,
      min(min(sdTorus3(q1y, vec2(0.62, 0.12)), sdTorus3(q2y, vec2(0.38, 0.10))), sdSphere3(py, 0.16)) - d0,
      min(min(sdTorus3(q1z, vec2(0.62, 0.12)), sdTorus3(q2z, vec2(0.38, 0.10))), sdSphere3(pz, 0.16)) - d0
    ));
    float key = clamp(dot(n, normalize(vec3(0.5, 0.8, 0.6))), 0.0, 1.0);
    float rim = fresnelSchlick(max(dot(-rd, n), 0.0), 0.05);
    col = mix(isD > 0.5 ? priCont : surfCont, mix(priCol, terCol, 0.35), 0.25 + 0.75 * key);
    col += mix(terCol, vec3(1.0), 0.5) * rim * 0.45;
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'scl-faceted-octa',
      engine: 'sculpture',
      variant: 3,
      label: 'Gem Octahedron',
      subtitle: 'Floating 3D faceted crystal jewel & iridescent facets',
      defaultSeed: 0x9333ea,
      defaultPalette: 'plum',
      defaultComplexity: 0.58,
      defaultRefraction: 0.86,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.12,
      swatches: ['#E9D5FF', '#A855F7', '#170B24'],
    },
    chunks: ['sdf3d', 'optics'],
    glslBody: `
  vec3 ro = vec3(0.0, 0.0, 2.3);
  vec3 rd = normalize(vec3(p, -1.55));
  mat2 ry = rot2(0.42 + uLoop.y * uExtra.w);
  mat2 rx = rot2(0.35 + loopSin(1.0, 0.0) * 0.2);
  float tHit = 0.0;
  bool hit = false;
  int steps = uQuality > 0.5 ? 44 : 28;
  for (int i = 0; i < 44; i++) {
    if (i >= steps) break;
    vec3 pos = ro + rd * tHit;
    pos.xz = ry * pos.xz;
    pos.yz = rx * pos.yz;
    float d = sdOctahedron3(pos, 0.78 + uControls.x * 0.12) - 0.04;
    if (d < 0.002) { hit = true; break; }
    tHit += d;
    if (tHit > 4.5) break;
  }
  vec3 col = studioEnv(rd, surf, priCol, terCol, isD);
  if (hit) {
    vec3 pos = ro + rd * tHit;
    vec2 e = vec2(0.004, 0.0);
    vec3 q = pos; q.xz = ry * q.xz; q.yz = rx * q.yz;
    float d0 = sdOctahedron3(q, 0.78 + uControls.x * 0.12);
    vec3 qx = pos + e.xyy; qx.xz = ry * qx.xz; qx.yz = rx * qx.yz;
    vec3 qy = pos + e.yxy; qy.xz = ry * qy.xz; qy.yz = rx * qy.yz;
    vec3 qz = pos + e.yyx; qz.xz = ry * qz.xz; qz.yz = rx * qz.yz;
    vec3 n = normalize(vec3(
      sdOctahedron3(qx, 0.78 + uControls.x * 0.12) - d0,
      sdOctahedron3(qy, 0.78 + uControls.x * 0.12) - d0,
      sdOctahedron3(qz, 0.78 + uControls.x * 0.12) - d0
    ));
    vec3 ref = reflect(rd, n);
    float fr = fresnelSchlick(max(dot(-rd, n), 0.0), 0.12);
    col = mix(studioEnv(ref, surf, priCol, terCol, isD), spectralTint(dot(n, vec3(0.5, 0.7, 0.3)) + fr), 0.25 + 0.35 * uControls.y);
    col += vec3(1.0) * pow(max(dot(ref, normalize(vec3(0.4, 0.8, 0.6))), 0.0), 32.0) * 0.85;
  }
  return clamp(col, 0.0, 1.0);
`,
  },
  {
    spec: {
      id: 'scl-capsule-arch',
      engine: 'sculpture',
      variant: 4,
      label: 'Sculpted Ribbon',
      subtitle: 'Smooth 3D undulating porcelain wave & warm bounce light',
      defaultSeed: 0x0d9488,
      defaultPalette: 'mint',
      defaultComplexity: 0.56,
      defaultRefraction: 0.74,
      defaultScale: 0.50,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#99F6E4', '#14B8A6', '#091918'],
    },
    chunks: ['optics'],
    glslBody: `
  float comp = uControls.x;
  float depth = uControls.y;
  vec2 q = rot2(0.32 + uSeedA.x * 0.2) * p;
  float wave = sin(q.x * (4.5 + comp * 3.5) + loopSin(1.0, 0.0) * 1.1) * cos(q.y * 3.2 - uSeedB.z);
  float dx = cos(q.x * (4.5 + comp * 3.5) + loopSin(1.0, 0.0) * 1.1) * cos(q.y * 3.2 - uSeedB.z) * (4.5 + comp * 3.5);
  float dy = -sin(q.x * (4.5 + comp * 3.5) + loopSin(1.0, 0.0) * 1.1) * sin(q.y * 3.2 - uSeedB.z) * 3.2;
  vec3 n = normalize(vec3(-dx * 0.16 * depth, -dy * 0.16 * depth, 1.0));
  float key = clamp(dot(n, normalize(vec3(0.5, 0.7, 0.6))), 0.0, 1.0);
  float rim = fresnelSchlick(max(n.z, 0.0), 0.08);

  vec3 base = mix(isD > 0.5 ? surfLow : priCont, priCol, 0.35 + 0.55 * key);
  vec3 col = mix(base, terCol, rim * 0.52) + vec3(1.0) * pow(key, 18.0) * 0.38;
  return clamp(col, 0.0, 1.0);
`,
  },
];
