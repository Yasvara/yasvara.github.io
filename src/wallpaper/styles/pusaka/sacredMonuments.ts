import { WallpaperStyleModule } from '../../types';

export const PUSAKA_MONUMENT_STYLES: readonly WallpaperStyleModule[] = [
  {
    spec: {
      id: 'pus-surya-majapahit',
      engine: 'pusaka',
      variant: 0,
      label: 'Surya Majapahit 3D',
      subtitle: '8-Point Imperial Terracotta & Gold Solar Emblem',
      defaultSeed: 0x94b211,
      defaultPalette: 'sogan',
      defaultComplexity: 0.78,
      defaultRefraction: 0.72,
      defaultScale: 0.5,
      defaultAngle: 0.0,
      defaultGrain: 0.14,
      swatches: ['#2b1409', '#d99834', '#f7cf73'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  vec2 uv = (p + uSeedB.xy * 0.08) * rot2(uExtra.x * 0.45);
  float r = length(uv);
  float ang = atan(uv.y, uv.x);
  float detail = 0.55 + uControls.x * 0.65;
  float spin = uLoop.y * uExtra.w * 0.25;

  // 8-point imperial solar emblem: alternating straight lances & undulating flame rays
  float a8 = mod(ang + spin + PI / 8.0, TAU / 8.0) - PI / 8.0;
  float idx8 = floor(mod(ang + spin + PI / 8.0, TAU) / (TAU / 8.0));
  float isFlame = mod(idx8, 2.0);

  // Sculpted straight lance ray vs sinuous Majapahit flame ray
  float flameSway = sin(r * 16.0 - uLoop.y * uExtra.w * 2.0) * 0.055 * smoothstep(0.18, 0.52, r);
  float rayAngle = a8 - isFlame * flameSway;
  float rayHalfW = mix(0.155, 0.008, smoothstep(0.16, 0.56 + 0.08 * detail, r));
  float rayD = abs(rayAngle) * max(r, 0.12) - rayHalfW * max(r, 0.12) * 0.92;
  float rayLenMask = smoothstep(0.58 + 0.08 * detail, 0.46, r) * smoothstep(0.14, 0.21, r);
  float rayMask = (1.0 - smoothstep(-0.004, 0.014, rayD)) * rayLenMask;

  // Secondary intermediate 8-petal lotus fringe behind main rays
  float aSub = mod(ang - spin * 0.5 + PI / 4.0, TAU / 8.0) - PI / 8.0;
  float subR = 0.34 + 0.07 * cos(aSub * 8.0) + 0.025 * sin(r * 24.0);
  float subLotus = 1.0 - smoothstep(subR - 0.015, subR + 0.018, r);

  // Concentric central Surya Majapahit medallion & 9-deity ring
  float outerRing = 1.0 - smoothstep(0.012, 0.026, abs(r - 0.215));
  float innerRing = 1.0 - smoothstep(0.009, 0.02, abs(r - 0.145));
  float coreDisc = 1.0 - smoothstep(0.132, 0.144, r);
  float beadAngle = mod(ang + spin, TAU / 16.0) - PI / 16.0;
  vec2 beadP = vec2(r - 0.18, beadAngle * 0.18);
  float beads = 1.0 - smoothstep(0.012, 0.02, length(beadP));

  // Beveled 3D heightfield for metallic relief lighting
  float centerLotus = smoothstep(0.13, 0.02, r) * (0.55 + 0.45 * cos(ang * 8.0 + r * 18.0));
  float rayRidge = clamp(1.0 - abs(rayAngle) / max(rayHalfW, 0.01), 0.0, 1.0) * rayMask;
  float h = subLotus * 0.32 + rayMask * (0.48 + 0.42 * rayRidge) + outerRing * 0.72 + innerRing * 0.65 + beads * 0.8 + coreDisc * (0.5 + 0.35 * centerLotus);

  // Smooth analytic 3D beveled normal (zero dFdx/dFdy 2x2 quad pixelation!)
  vec2 radDir = uv / max(r, 0.001);
  vec2 tanDir = vec2(-radDir.y, radDir.x);
  float raySlope = -sign(rayAngle) * smoothstep(0.0, 1.0, 1.0 - rayRidge) * rayMask * 1.45;
  float ringSlope = (
    clamp((r - 0.215) / 0.018, -1.0, 1.0) * outerRing +
    clamp((r - 0.145) / 0.014, -1.0, 1.0) * innerRing
  ) * 1.15;
  float beadSlopeX = clamp((r - 0.18) / 0.015, -1.0, 1.0) * beads * 1.2;
  float beadSlopeT = clamp((beadAngle * 0.18) / 0.015, -1.0, 1.0) * beads * 1.2;
  float lotusSlope = -sin(ang * 8.0 + r * 18.0) * coreDisc * 0.45;

  // Terracotta temple wall substrate with carved floral mandala background
  float terracotta = fbm2(uv * 9.5 + uSeedB.xy * 3.0);
  float terracottaX = fbm2((uv + vec2(0.012, 0.0)) * 9.5 + uSeedB.xy * 3.0) - terracotta;
  float terracottaY = fbm2((uv + vec2(0.0, 0.012)) * 9.5 + uSeedB.xy * 3.0) - terracotta;
  float bgCarve = sin(r * 34.0 - cos(ang * 16.0) * 1.4) * smoothstep(0.95, 0.28, r);
  float microHammer = vnoise(uv * 48.0) * 0.06;

  vec2 nXY = radDir * (ringSlope + beadSlopeX + (1.0 - subLotus) * 0.12)
           + tanDir * (raySlope + beadSlopeT + lotusSlope)
           + vec2(terracottaX, terracottaY) * 2.2;
  vec3 N = normalize(vec3(nXY, 1.0));
  vec3 L = normalize(vec3(cos(uGenomeB.x + spin * 2.0), sin(uGenomeB.x + spin * 2.0), 0.88));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 42.0);
  float fres = fresnelSchlick(max(dot(N, V), 0.0), 0.1);

  vec3 bgClay = mix(surfLow, mix(priCont, vec3(0.46, 0.18, 0.10), 0.55), clamp(terracotta * 0.72 + bgCarve * 0.14, 0.0, 1.0));
  vec3 bronzeGold = mix(vec3(0.60, 0.36, 0.10), mix(terCol, vec3(0.99, 0.84, 0.40), 0.68), clamp(0.32 + diff * 0.74 + microHammer, 0.0, 1.0));
  vec3 royalAmber = mix(priCol, vec3(0.96, 0.72, 0.26), 0.55);

  vec3 col = bgClay * (isD > 0.5 ? 0.52 : 0.86);
  // Radial divine sun halo behind the Majapahit emblem
  float halo = exp(-r * 2.5) * (0.45 + 0.25 * cos(ang * 16.0 + spin * 2.0));
  col += royalAmber * halo * (0.42 + 0.48 * uControls.y);

  float emblemMask = clamp(max(max(rayMask, subLotus * 0.88), max(coreDisc, max(outerRing, beads))), 0.0, 1.0);
  vec3 emblemCol = bronzeGold * (0.46 + 0.74 * diff) + vec3(1.0, 0.94, 0.74) * spec * (0.72 + 0.58 * uControls.y) + terCol * fres * 0.32;
  // Crimson-terracotta recessed enamel ring between outer and inner medallions
  float enamelBand = smoothstep(0.148, 0.156, r) * smoothstep(0.212, 0.204, r) * (1.0 - beads);
  emblemCol = mix(emblemCol, mix(vec3(0.58, 0.12, 0.08), priCol, 0.35) * (0.68 + 0.4 * diff), enamelBand * 0.88);
  // Crisp outer beveled edge highlight on rays
  float rayEdgeRim = smoothstep(0.012, 0.0, abs(rayD)) * rayLenMask;
  emblemCol += vec3(1.0, 0.92, 0.65) * rayEdgeRim * 0.32;

  // Soft ambient occlusion shadow under relief
  float shadow = smoothstep(0.0, 0.18, length(uv - L.xy * 0.025)) * smoothstep(0.68, 0.2, r) * 0.26;
  col *= 1.0 - shadow * (1.0 - emblemMask);
  col = mix(col, emblemCol, emblemMask);
  col += vec3(1.0, 0.92, 0.68) * starSpike(uv, 0.045) * (0.32 + 0.32 * uControls.y);
  return col;
`,
  },
  {
    spec: {
      id: 'pus-borobudur-nirvana-3d',
      engine: 'pusaka',
      variant: 1,
      label: 'Borobudur 3D Stupa',
      subtitle: 'Raymarched Perforated Andesite Bell & Dawn Mist',
      defaultSeed: 0x3b7192,
      defaultPalette: 'sogan',
      defaultComplexity: 0.82,
      defaultRefraction: 0.76,
      defaultScale: 0.5,
      defaultAngle: 0.05,
      defaultGrain: 0.12,
      swatches: ['#1d1c24', '#c99352', '#f7d89c'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf3d', 'optics'],
    glslBody: `
  vec2 uv = p;
  float yaw = uExtra.x * 0.6 + sin(uLoop.y * uExtra.w) * 0.18 + uParallax.x * 0.35;
  float pitch = -0.1 + uParallax.y * 0.2;

  // Dawn Kedu Valley atmospheric sky backdrop
  float skyH = clamp(uv.y * 0.9 + 0.45, 0.0, 1.0);
  vec3 dawnLow = mix(vec3(0.95, 0.62, 0.32), terCol, 0.42);
  vec3 dawnMid = mix(priCont, vec3(0.45, 0.28, 0.38), 0.45);
  vec3 dawnHigh = mix(surfLow, vec3(0.08, 0.09, 0.18), isD > 0.5 ? 0.78 : 0.32);
  vec3 bg = mix(dawnLow, dawnMid, smoothstep(0.05, 0.52, skyH));
  bg = mix(bg, dawnHigh, smoothstep(0.48, 0.98, skyH));

  // Distant Merapi & Menoreh volcanic horizon ridges
  float ridge1 = -0.26 + 0.09 * fbm2(vec2(uv.x * 2.4 + 1.3, 0.5)) + 0.06 * exp(-pow((uv.x - 0.38) * 3.8, 2.0));
  float ridge2 = -0.34 + 0.06 * fbm2(vec2(uv.x * 4.2 + 5.1, 1.2));
  bg = mix(bg, mix(surfLow, dawnMid, 0.45), smoothstep(ridge1 + 0.015, ridge1 - 0.015, uv.y) * 0.62);
  bg = mix(bg, mix(surfLow, priCont, 0.25), smoothstep(ridge2 + 0.012, ridge2 - 0.012, uv.y) * 0.78);

  // Raymarch true 3D perforated Borobudur Stupa
  vec3 ro = vec3(0.0, 0.12, 2.55);
  vec3 rd = normalize(vec3(uv, -1.65));
  ro.xz = rot2(yaw) * ro.xz;
  rd.xz = rot2(yaw) * rd.xz;
  rd.yz = rot2(pitch) * rd.yz;

  float tRay = 0.0;
  float hit = 0.0;
  float innerGlow = 0.0;
  vec3 hitP = vec3(0.0);
  int maxSteps = uQuality > 0.75 ? 64 : 44;

  for (int i = 0; i < 64; i++) {
    if (i >= maxSteps) break;
    vec3 q = ro + rd * tRay;
    // Octagonal lotus plinth base
    float angQ = atan(q.z, q.x);
    float octR = length(q.xz) * cos(mod(angQ + PI / 8.0, PI / 4.0) - PI / 8.0);
    float plinth1 = max(octR - 0.74, abs(q.y + 0.58) - 0.11);
    float plinth2 = max(octR - 0.62, abs(q.y + 0.43) - 0.075);
    // Lotus cushion torus
    float lotus = sdTorus3(q - vec3(0.0, -0.32, 0.0), vec2(0.46, 0.075 + 0.012 * cos(angQ * 16.0)));
    // Bell-shaped hollow stupa dome (anda)
    float domeY = clamp((q.y + 0.3) / 0.68, 0.0, 1.0);
    float bellR = 0.49 * sqrt(max(1.0 - domeY * domeY * 0.92, 0.02)) + 0.035 * sin(domeY * PI * 2.0);
    float bellOuter = max(length(q.xz) - bellR, max(-q.y - 0.3, q.y - 0.36));
    // Diamond lattice perforations (krawangan) carved into the bell wall
    float latticeU = fract((angQ / TAU) * 12.0 + floor(domeY * 6.0) * 0.5) - 0.5;
    float latticeV = fract(domeY * 6.0) - 0.5;
    float diamondHole = abs(latticeU) + abs(latticeV) - (0.24 + 0.06 * uControls.x);
    float inBellBand = step(0.12, domeY) * step(domeY, 0.84);
    float bellShell = max(abs(length(q.xz) - bellR) - 0.042, max(-q.y - 0.3, q.y - 0.36));
    float perforatedBell = max(bellShell, -diamondHole * 0.11 * inBellBand);
    // Harmika square pedestal & Yashti pinnacle spire
    float harmika = sdRoundBox3(q - vec3(0.0, 0.43, 0.0), vec3(0.14, 0.075, 0.14), 0.015);
    float spire = sdCapsule3(q, vec3(0.0, 0.48, 0.0), vec3(0.0, 0.84, 0.0), mix(0.055, 0.012, clamp((q.y - 0.48) / 0.36, 0.0, 1.0)));
    float rings = sdTorus3(q - vec3(0.0, 0.58 + 0.07 * sin(q.y * 24.0), 0.0), vec2(0.055, 0.016));

    // Inner luminous sacred orb inside the hollow stupa
    float dCore = sdSphere3(q - vec3(0.0, 0.02, 0.0), 0.18);
    innerGlow += exp(-max(dCore, 0.0) * 8.5) * 0.032;

    float d = min(min(plinth1, plinth2), lotus);
    d = smin(d, perforatedBell, 0.02);
    d = min(d, min(harmika, min(spire, rings)));
    // Subtle carved andesite stone micro-grain
    d += (vnoise(q.xy * 18.0 + q.z * 9.0) - 0.5) * 0.004;

    if (d < 0.003) {
      hit = 1.0;
      hitP = q;
      break;
    }
    tRay += max(d * 0.72, 0.012);
    if (tRay > 5.5) break;
  }

  vec3 col = bg;
  if (hit > 0.5) {
    // Analytic-style finite difference normal on simplified bell + plinth
    vec2 e = vec2(0.006, 0.0);
    float angH = atan(hitP.z, hitP.x);
    vec3 N = normalize(vec3(hitP.x, (hitP.y + 0.1) * 0.55, hitP.z));
    float stoneTex = fbm2(vec2(angH * 3.2, hitP.y * 9.0) + hitP.xz * 4.0);
    N = normalize(N + (vec3(stoneTex, vnoise(hitP.xy * 26.0), vnoise(hitP.yz * 26.0)) - 0.5) * 0.38);

    vec3 sunDir = normalize(vec3(0.68, 0.42, 0.6));
    float diff = max(dot(N, sunDir), 0.0);
    float rim = pow(clamp(1.0 - max(dot(N, -rd), 0.0), 0.0, 1.0), 3.0);
    float ao = smoothstep(-0.68, 0.55, hitP.y) * 0.55 + 0.45;
    vec3 andesite = mix(vec3(0.18, 0.17, 0.19), vec3(0.38, 0.34, 0.31), stoneTex);
    vec3 mossTint = mix(andesite, vec3(0.24, 0.28, 0.2), smoothstep(0.6, 0.85, stoneTex) * 0.45);
    col = mossTint * (0.28 + 0.85 * diff) * ao;
    col += dawnLow * rim * (0.55 + 0.4 * uControls.y);
    // Warm golden inner light leaking onto inner perforation rims
    float innerRad = exp(-length(hitP - vec3(0.0, 0.02, 0.0)) * 3.8);
    col += vec3(1.0, 0.78, 0.36) * innerRad * 0.42;
  }

  // Volumetric golden Nirvana core rays & dawn valley mist
  col += vec3(1.0, 0.82, 0.44) * innerGlow * (0.65 + 0.75 * uControls.y);
  float mist = fbm2(vec2(uv.x * 3.2 + uLoop.x * uExtra.w, uv.y * 4.5 + 2.0));
  float mistBand = smoothstep(0.05, -0.58, uv.y) * (0.35 + 0.65 * mist);
  col = mix(col, mix(dawnLow, vec3(0.96, 0.88, 0.76), 0.55), mistBand * (isD > 0.5 ? 0.52 : 0.68));
  return col;
`,
  },
  {
    spec: {
      id: 'pus-ulun-danu-mirror',
      engine: 'pusaka',
      variant: 2,
      label: 'Ulun Danu Bratan',
      subtitle: '11-Tier Balinese Meru Pagoda & Lake Bratan Mirror',
      defaultSeed: 0x51a8d4,
      defaultPalette: 'banda',
      defaultComplexity: 0.76,
      defaultRefraction: 0.82,
      defaultScale: 0.5,
      defaultAngle: 0.0,
      defaultGrain: 0.1,
      swatches: ['#10212b', '#4ba3b8', '#f5c77e'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  vec2 uv = p;
  float horizon = -0.06;
  float isWater = step(uv.y, horizon);
  float waterDepth = max(horizon - uv.y, 0.0);

  // Lake Bratan gentle concentric ripple perturbation for mirror reflection
  vec2 reflUv = uv;
  if (isWater > 0.5) {
    float rip1 = sin(waterDepth * 68.0 - uLoop.y * uExtra.w * 2.0 + fbm2(uv * 8.0) * 3.5);
    float rip2 = cos(uv.x * 24.0 + waterDepth * 38.0 + uLoop.y * uExtra.w);
    float disp = (rip1 * 0.008 + rip2 * 0.004) * smoothstep(0.0, 0.35, waterDepth) * (0.5 + uControls.y * 0.9);
    reflUv.y = horizon + waterDepth + disp * 1.4;
    reflUv.x += disp * 2.1;
  }

  // Bedugul highland sky with soft rising golden sun halo
  float skyT = clamp((reflUv.y - horizon) / 0.88, 0.0, 1.0);
  vec3 skyBot = mix(vec3(0.96, 0.76, 0.52), terCol, 0.42);
  vec3 skyTop = mix(surfLow, priCont, isD > 0.5 ? 0.48 : 0.78);
  vec3 col = mix(skyBot, skyTop, pow(skyT, 0.65));

  vec2 sunPos = vec2(-0.24, 0.32);
  float sunD = length(reflUv - sunPos);
  col += mix(vec3(1.0, 0.9, 0.68), terCol, 0.25) * (exp(-sunD * 4.5) * 0.62 + smoothstep(0.085, 0.055, sunD) * 0.55);

  // Layered misty Bedugul volcanic mountains behind Lake Bratan
  float m1 = horizon + 0.18 + 0.16 * fbm2(vec2(reflUv.x * 2.1 + 3.2, 0.8)) - 0.12 * abs(reflUv.x + 0.15);
  float m2 = horizon + 0.09 + 0.11 * fbm2(vec2(reflUv.x * 3.6 + 7.4, 1.4));
  vec3 m1Col = mix(skyTop, priCont, 0.55) * (isD > 0.5 ? 0.58 : 0.86);
  vec3 m2Col = mix(surfLow, priCont, 0.42) * (isD > 0.5 ? 0.44 : 0.76);
  col = mix(col, m1Col, smoothstep(m1 + 0.014, m1 - 0.01, reflUv.y) * 0.72);
  col = mix(col, m2Col, smoothstep(m2 + 0.01, m2 - 0.008, reflUv.y) * 0.84);

  // Iconic 11-tier Balinese Meru Pagoda silhouette (Pura Ulun Danu Bratan)
  vec2 mp = reflUv - vec2(0.08, horizon + 0.03);
  float pagodaMask = 0.0;
  float goldEdge = 0.0;
  int tiers = int(7.0 + floor(uControls.x * 4.0));
  for (int i = 0; i < 11; i++) {
    if (i >= tiers) break;
    float fi = float(i);
    float frac = fi / max(float(tiers - 1), 1.0);
    float ty = 0.07 + fi * 0.044;
    float tw = mix(0.19, 0.042, frac);
    float th = mix(0.036, 0.022, frac);
    vec2 tp = mp - vec2(0.0, ty);
    // Upturned Balinese eaves curve
    float eaveLift = pow(abs(tp.x) / max(tw, 0.01), 2.2) * 0.016;
    float roofTop = th * (1.0 - abs(tp.x) / max(tw, 0.01) * 0.78) + eaveLift;
    float inRoof = step(abs(tp.x), tw) * smoothstep(roofTop + 0.004, roofTop - 0.004, tp.y) * smoothstep(-0.008, 0.004, tp.y - eaveLift * 0.65);
    pagodaMask = max(pagodaMask, inRoof);
    // Gilded eave rim catching morning light
    float rimHit = step(abs(tp.x), tw * 1.02) * exp(-abs(tp.y - roofTop) * 140.0) * smoothstep(0.0, tw, -tp.x + tw * 0.35);
    goldEdge = max(goldEdge, rimHit);
  }
  // Wooden spire finial (mustaka), temple base & stone island islet
  float spireD = sdSegment(mp, vec2(0.0, 0.07 + float(tiers) * 0.044 - 0.02), vec2(0.0, 0.14 + float(tiers) * 0.044));
  pagodaMask = max(pagodaMask, 1.0 - smoothstep(0.004, 0.009, spireD));
  float baseWall = 1.0 - smoothstep(-0.004, 0.006, sdRoundBox(mp - vec2(0.0, 0.03), vec2(0.11, 0.04), 0.006));
  float island = 1.0 - smoothstep(-0.006, 0.012, sdRoundBox(mp - vec2(0.0, -0.015), vec2(0.24, 0.022), 0.018));
  pagodaMask = max(pagodaMask, max(baseWall, island));

  // Secondary smaller 3-tier companion shrine on the left islet
  vec2 sp = reflUv - vec2(-0.32, horizon + 0.01);
  for (int j = 0; j < 3; j++) {
    float fj = float(j);
    vec2 tp2 = sp - vec2(0.0, 0.05 + fj * 0.036);
    float tw2 = mix(0.095, 0.045, fj / 2.0);
    float rTop2 = 0.028 * (1.0 - abs(tp2.x) / tw2 * 0.72);
    float inR2 = step(abs(tp2.x), tw2) * smoothstep(rTop2 + 0.004, rTop2 - 0.004, tp2.y) * smoothstep(-0.006, 0.004, tp2.y);
    pagodaMask = max(pagodaMask, inR2);
  }
  pagodaMask = max(pagodaMask, 1.0 - smoothstep(-0.005, 0.01, sdRoundBox(sp - vec2(0.0, 0.0), vec2(0.13, 0.02), 0.012)));

  vec3 templeSil = mix(vec3(0.06, 0.07, 0.09), surfLow, 0.35);
  col = mix(col, templeSil, pagodaMask);
  col += mix(vec3(1.0, 0.84, 0.45), terCol, 0.35) * goldEdge * 0.72;

  // Water tint, Fresnel sheen & drifting floating lotus blossoms
  if (isWater > 0.5) {
    float fresW = fresnelSchlick(clamp(waterDepth * 1.4, 0.0, 1.0), 0.14);
    vec3 lakeTint = mix(surfLow, priCont, 0.52);
    col = mix(lakeTint, col * 0.86, clamp(0.42 + fresW * 0.58, 0.0, 1.0));
    float shimmer = pow(max(sin(uv.x * 28.0 + sin(waterDepth * 52.0 - uLoop.y * uExtra.w * 2.0)), 0.0), 8.0);
    col += skyBot * shimmer * exp(-abs(uv.x - sunPos.x) * 3.2) * 0.42;
    // Horizon mist line separating water and temple
    col = mix(col, skyBot * 0.9, exp(-waterDepth * 34.0) * 0.38);
  }
  return col;
`,
  },
  {
    spec: {
      id: 'pus-rumah-gadang-spire',
      engine: 'pusaka',
      variant: 3,
      label: 'Rumah Gadang Spire',
      subtitle: 'Minangkabau Sweeping Gonjong Roofs & Ukiran Frieze',
      defaultSeed: 0x82c419,
      defaultPalette: 'songket',
      defaultComplexity: 0.76,
      defaultRefraction: 0.68,
      defaultScale: 0.5,
      defaultAngle: 0.0,
      defaultGrain: 0.13,
      swatches: ['#210b12', '#c2323d', '#f0bf54'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics', 'batik'],
    glslBody: `
  vec2 uv = p;
  float skyT = clamp(uv.y * 0.75 + 0.48, 0.0, 1.0);

  // Sumatran Bukit Barisan twilight sky (crimson-saffron to indigo)
  vec3 duskLow = mix(vec3(0.88, 0.36, 0.24), priCol, 0.42);
  vec3 duskMid = mix(priCont, vec3(0.32, 0.12, 0.24), 0.52);
  vec3 duskHigh = mix(surfLow, vec3(0.06, 0.05, 0.12), isD > 0.5 ? 0.8 : 0.25);
  vec3 col = mix(duskLow, duskMid, smoothstep(0.0, 0.52, skyT));
  col = mix(col, duskHigh, smoothstep(0.48, 0.98, skyT));

  // Subtle woven songket twilight clouds
  float cloud = fbm2(vec2(uv.x * 3.0 + uLoop.x * uExtra.w * 0.35, uv.y * 5.2 + 1.4));
  col += duskLow * smoothstep(0.54, 0.86, cloud) * smoothstep(0.15, 0.7, skyT) * 0.26;

  // Dramatic Minangkabau buffalo-horn Gonjong curved roof silhouette (4 paired swooping peaks)
  float ax = abs(uv.x);
  // Central main Gonjong saddle swooping sharply upward to outer horns at x = +/- 0.24 and +/- 0.52
  float ridgeInner = -0.14 + 0.52 * pow(clamp(ax / 0.28, 0.0, 1.0), 2.35);
  float innerDrop = step(ax, 0.295);
  float ridgeOuter = -0.18 + 0.58 * pow(clamp((ax - 0.22) / 0.34, 0.0, 1.0), 2.15);
  float outerDrop = step(0.20, ax) * step(ax, 0.58);
  // Third background flanking gonjong pair
  float ridgeFar = -0.22 + 0.44 * pow(clamp((ax - 0.46) / 0.32, 0.0, 1.0), 2.0);
  float farDrop = step(0.45, ax) * step(ax, 0.8);

  float roofY = -0.9;
  if (innerDrop > 0.5) roofY = max(roofY, ridgeInner);
  if (outerDrop > 0.5) roofY = max(roofY, ridgeOuter);
  if (farDrop > 0.5) roofY = max(roofY, ridgeFar);

  // Lower eave soffit line with gentle upward catenary sweep
  float eaveY = -0.24 + 0.08 * pow(clamp(ax / 0.65, 0.0, 1.0), 2.0);
  float roofMask = smoothstep(roofY + 0.008, roofY - 0.008, uv.y) * smoothstep(eaveY - 0.01, eaveY + 0.008, uv.y) * step(ax, 0.78);

  // Shimmering corrugated metallic-thatch & silver-gold Gonjong ridge cap
  float ridgeCap = exp(-abs(uv.y - roofY) * 95.0) * step(ax, 0.78) * smoothstep(eaveY, eaveY + 0.05, roofY);
  float fluteRibs = 0.5 + 0.5 * sin(uv.x * (90.0 + uControls.x * 60.0) + uv.y * 14.0);
  vec3 roofMat = mix(vec3(0.08, 0.06, 0.08), surfLow, 0.35) + vec3(0.12, 0.1, 0.13) * fluteRibs * 0.55;
  vec3 silverGold = mix(vec3(0.98, 0.84, 0.44), terCol, 0.38);

  // Carved Minangkabau Ukiran timber wall & glowing ceremonial windows beneath the eaves
  float wallMask = smoothstep(eaveY + 0.008, eaveY - 0.008, uv.y) * step(ax, 0.56);
  vec2 friezeUv = vec2(uv.x * 14.0, (uv.y - eaveY) * 18.0);
  float ukiranScroll = sin(friezeUv.x * 2.2 + sin(friezeUv.y * 3.1)) * cos(friezeUv.y * 2.6 - cos(friezeUv.x * 1.9));
  float ukiranGild = smoothstep(0.28, 0.65, ukiranScroll) * batikWaxGrain(uv * 3.0, 24.0);
  // Warm ceremonial window niches
  vec2 winCell = vec2(fract(uv.x * 6.0 + 0.5) - 0.5, uv.y - (eaveY - 0.14));
  float winD = sdRoundBox(winCell, vec2(0.18, 0.055), 0.018);
  float winGlow = (1.0 - smoothstep(-0.008, 0.01, winD)) * step(ax, 0.46) * step(uv.y, eaveY - 0.05);

  vec3 wallCol = mix(vec3(0.22, 0.06, 0.07), priCont, 0.45);
  wallCol = mix(wallCol, silverGold, ukiranGild * (0.45 + 0.45 * uControls.x));
  wallCol = mix(wallCol, vec3(1.0, 0.82, 0.42) * (0.9 + 0.15 * sin(uLoop.y * uExtra.w)), winGlow * 0.92);

  col = mix(col, wallCol, wallMask);
  col = mix(col, roofMat, roofMask);
  col += silverGold * ridgeCap * (0.85 + 0.55 * uControls.y);

  // Gleaming metallic horn tip flares at the soaring Gonjong spire points
  float tips = starSpike(vec2(ax - 0.28, uv.y - 0.38), 0.025) + starSpike(vec2(ax - 0.56, uv.y - 0.4), 0.022);
  col += vec3(1.0, 0.9, 0.66) * tips * 0.55;
  return col;
`,
  },
  {
    spec: {
      id: 'pus-masjid-kudus-terracotta',
      engine: 'pusaka',
      variant: 4,
      label: 'Menara Kudus',
      subtitle: 'Javanese Red-Brick Terracotta & Porcelain Medallions',
      defaultSeed: 0x742d1a,
      defaultPalette: 'terra',
      defaultComplexity: 0.8,
      defaultRefraction: 0.72,
      defaultScale: 0.5,
      defaultAngle: 0.0,
      defaultGrain: 0.16,
      swatches: ['#36140d', '#b84b2c', '#4576b5'],
      isNusantara: true,
    },
    chunks: ['noise', 'sdf2d', 'optics'],
    glslBody: `
  vec2 uv = (p + uSeedB.xy * 0.06) * rot2(uExtra.x * 0.25);
  float scaleB = 10.0 + uControls.x * 8.0;

  // Staggered Majapahit-Kudus red-brick terracotta masonry wall
  vec2 brickUv = uv * vec2(scaleB, scaleB * 2.15);
  float rowId = floor(brickUv.y);
  brickUv.x += mod(rowId, 2.0) * 0.5;
  vec2 bId = floor(brickUv);
  vec2 bF = fract(brickUv);
  float mortarX = smoothstep(0.035, 0.085, bF.x) * smoothstep(0.035, 0.085, 1.0 - bF.x);
  float mortarY = smoothstep(0.06, 0.14, bF.y) * smoothstep(0.06, 0.14, 1.0 - bF.y);
  float brickFace = mortarX * mortarY;

  float brickRand = hash21(bId + vec2(3.7, 9.1));
  float clayNoise = fbm2(uv * 16.0 + bId * 0.17);
  vec3 brickA = mix(vec3(0.58, 0.22, 0.13), priCol, 0.32);
  vec3 brickB = mix(vec3(0.76, 0.34, 0.18), terCol, 0.28);
  vec3 clayCol = mix(brickA, brickB, clamp(brickRand * 0.65 + clayNoise * 0.45, 0.0, 1.0));
  vec3 mortarCol = mix(surfLow, vec3(0.28, 0.18, 0.14), 0.65);

  // Stepped architectural candi-style cornice relief bands & recessed arch niche
  float ax = abs(uv.x);
  float cornice = smoothstep(0.028, 0.0, abs(abs(uv.y - 0.18) - 0.14)) + smoothstep(0.022, 0.0, abs(uv.y + 0.24));
  float nicheArch = sdRoundBox(uv - vec2(0.0, -0.02), vec2(0.16, 0.22), 0.14);
  float nicheInner = 1.0 - smoothstep(-0.008, 0.008, nicheArch);
  float nicheFrame = 1.0 - smoothstep(0.01, 0.028, abs(nicheArch));

  // Iconic inset antique blue-and-white ceramic porcelain plates (piring keramik Kudus)
  vec2 plateGrid = vec2(mod(uv.x + 0.22, 0.44) - 0.22, mod(uv.y + 0.22, 0.44) - 0.22);
  float plateCellMask = step(0.17, abs(uv.x)) * step(abs(uv.x), 0.66) * step(abs(uv.y), 0.52);
  float pr = length(plateGrid);
  float pa = atan(plateGrid.y, plateGrid.x);
  float plateDisc = (1.0 - smoothstep(0.092, 0.1, pr)) * plateCellMask;
  float plateRim = (1.0 - smoothstep(0.008, 0.016, abs(pr - 0.088))) * plateCellMask;
  // Hand-painted Ming-style cobalt lotus motifs on white glazed porcelain
  float cobaltMotif = smoothstep(0.25, 0.65, cos(pa * 8.0) * sin(pr * 58.0)) * smoothstep(0.084, 0.068, pr);
  float cobaltRing = 1.0 - smoothstep(0.004, 0.009, abs(pr - 0.066));
  vec3 porcelain = mix(vec3(0.94, 0.95, 0.96), vec3(0.11, 0.27, 0.62), clamp(cobaltMotif * 0.85 + cobaltRing, 0.0, 1.0));
  // Glazed ceramic specular highlight
  float glazeSpec = pow(max(1.0 - length(plateGrid - vec2(-0.028, 0.032)) * 9.5, 0.0), 4.0);
  porcelain += vec3(1.0) * glazeSpec * (0.55 + 0.45 * uControls.y);

  // Brick relief lighting & warm twilight lantern glow inside the central niche
  float lightL = 0.55 + 0.45 * sin(uGenomeB.x + uv.x * 2.0 + uv.y * 1.5);
  vec3 wall = mix(mortarCol, clayCol * (0.72 + 0.42 * lightL), brickFace);
  wall = mix(wall, clayCol * 1.24, clamp(cornice * 0.65 + nicheFrame * 0.8, 0.0, 1.0));

  // Warm swinging mosque lantern glow within the central Kudus arch
  vec2 lanternPos = vec2(sin(uLoop.y * uExtra.w) * 0.012, -0.02);
  float lDist = length(uv - lanternPos);
  vec3 lanternLight = mix(vec3(1.0, 0.72, 0.28), terCol, 0.25) * exp(-lDist * 6.8);
  vec3 nicheBg = mix(surfLow * 0.45, vec3(0.16, 0.07, 0.05), 0.6) + lanternLight * 1.35;

  vec3 col = mix(wall, nicheBg, nicheInner);
  col += lanternLight * 0.38 * (1.0 - nicheInner);
  col = mix(col, porcelain, plateDisc);
  col = mix(col, vec3(0.24, 0.14, 0.1), plateRim * 0.65);
  return col;
`,
  },
];
