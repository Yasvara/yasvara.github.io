import { createProgram } from '../engine/glUtils';
import type { HeroDoodleBounds } from '../engine/heroDoodle';
import type { M3Palette } from '../engine/m3Color';

const DOODLE_VS = `#version 300 es
precision highp float;

uniform vec2 uViewport;
uniform vec4 uRect; // x, y, w, h in CSS pixels

out vec2 vLocalPx;
out vec2 vUv;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  vUv = corner;
  vLocalPx = corner * uRect.zw;
  vec2 screenPx = uRect.xy + vLocalPx;
  vec2 ndc = vec2(
    (screenPx.x / max(uViewport.x, 1.0)) * 2.0 - 1.0,
    1.0 - (screenPx.y / max(uViewport.y, 1.0)) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const DOODLE_FS = `#version 300 es
precision highp float;

in vec2 vLocalPx;
in vec2 vUv;

uniform vec2 uSize;      // w, h in CSS px
uniform vec4 uAnchors;   // wordmarkLeftPx, wordmarkRightPx, wordmarkMidYPx, wordmarkBottomPx
uniform vec4 uMotion;    // (spinAngle, wavePhase, morphValue 0..3, hover 0..1)
uniform vec4 uPulse;     // (pulseAge, originX 0..1, originY 0..1, fontSizePx)
uniform vec2 uCursor;    // damped cursor norm (-1..1, -1..1)
uniform float uIsDark;

uniform vec4 uPrimary;
uniform vec4 uPrimaryContainer;
uniform vec4 uSecondary;
uniform vec4 uSecondaryContainer;
uniform vec4 uTertiary;
uniform vec4 uTertiaryContainer;

out vec4 fragColor;

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// Analytical quadratic Bezier distance for M3 Expressive kinetic motion arcs & flourishes
float sdBezier(vec2 pos, vec2 A, vec2 B, vec2 C) {
  vec2 a = B - A;
  vec2 b = A - 2.0 * B + C;
  vec2 c = a * 2.0;
  vec2 d = A - pos;
  float kk = 1.0 / max(dot(b, b), 1e-6);
  float kx = kk * dot(a, b);
  float ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0;
  float kz = kk * dot(d, a);
  float res = 0.0;
  float p = ky - kx * kx;
  float p3 = p * p * p;
  float q = kx * (2.0 * kx * kx - 3.0 * ky) + kz;
  float h = q * q + 4.0 * p3;
  if (h >= 0.0) {
    h = sqrt(h);
    vec2 x = (vec2(h, -h) - q) * 0.5;
    vec2 uv = sign(x) * pow(abs(x), vec2(1.0 / 3.0));
    float t = clamp(uv.x + uv.y - kx, 0.0, 1.0);
    vec2 g = d + (c + b * t) * t;
    res = dot(g, g);
  } else {
    float z = sqrt(-p);
    float v = acos(clamp(q / (p * z * 2.0), -1.0, 1.0)) / 3.0;
    float m = cos(v);
    float n = sin(v) * 1.732050808;
    vec3 t = clamp(vec3(m + m, -n - m, n - m) * z - kx, 0.0, 1.0);
    vec2 g0 = d + (c + b * t.x) * t.x;
    vec2 g1 = d + (c + b * t.y) * t.y;
    res = min(dot(g0, g0), dot(g1, g1));
  }
  return sqrt(res);
}

// 4-state continuous Material 3 Expressive sculptural shape morpher:
// 0 = 8-lobe Scallop Cookie, 1 = 4-petal Clover, 2 = 12-lobe Sunny Burst, 3 = Soft Arch Squircle
float sdM3ExpressiveMorph(vec2 p, float r, float morph) {
  vec2 q = p / max(r, 1.0);
  float ang = atan(q.y, q.x);
  float len = length(q);

  float dScallop = (len - (0.87 + 0.115 * cos(8.0 * ang))) * r;
  float dClover  = (len - (0.82 + 0.180 * cos(4.0 * ang))) * r;
  float dSunny   = (len - (0.89 + 0.095 * cos(12.0 * ang))) * r;
  vec2 aq = abs(q);
  float dSquircle = (pow(pow(aq.x, 3.6) + pow(aq.y, 3.6), 1.0 / 3.6) - 0.92) * r;

  float m = mod(morph, 4.0);
  if (m < 1.0) return mix(dScallop, dClover, smoothstep(0.0, 1.0, m));
  if (m < 2.0) return mix(dClover, dSunny, smoothstep(0.0, 1.0, m - 1.0));
  if (m < 3.0) return mix(dSunny, dSquircle, smoothstep(0.0, 1.0, m - 2.0));
  return mix(dSquircle, dScallop, smoothstep(0.0, 1.0, m - 3.0));
}

// Crisp concave 4-point Material 3 Expressive Sparkle Star
float sdStar4(vec2 p, float r) {
  vec2 q = abs(p) / max(r, 1.0);
  // Concave astroid-like star profile
  float d = (pow(q.x, 0.56) + pow(q.y, 0.56) - 1.0) * r * 0.62;
  return max(d, length(p) - r * 1.04);
}

// Blend premultiplied-style over
vec4 overCol(vec4 dst, vec3 srcRgb, float srcA) {
  float a = clamp(srcA, 0.0, 1.0);
  float outA = a + dst.a * (1.0 - a);
  if (outA < 0.0001) return vec4(0.0);
  vec3 outRgb = (srcRgb * a + dst.rgb * dst.a * (1.0 - a)) / outA;
  return vec4(outRgb, outA);
}

void main() {
  vec2 px = vLocalPx;
  float leftPx = uAnchors.x;
  float rightPx = uAnchors.y;
  float midY = uAnchors.z;
  float botY = uAnchors.w;
  float wordW = max(60.0, rightPx - leftPx);
  float fs = uPulse.w; // fontSize in CSS px (68 desktop / 52 tablet / 40 mobile)

  float spin = uMotion.x;
  float wavePhase = uMotion.y;
  float morph = uMotion.z;
  float hover = uMotion.w;
  float pulseAge = uPulse.x;
  float pulseEnv = pulseAge < 1.4 ? exp(-pulseAge * 3.1) : 0.0;

  vec2 magNear = uCursor * (fs * 0.085);
  vec2 magFar  = -uCursor * (fs * 0.055);
  float darkBoost = mix(1.0, 1.15, uIsDark);

  vec4 outCol = vec4(0.0);

  // =========================================================================
  // 1) BEHIND THE 'Y' MONOGRAM: MORPHING SCALLOP/CLOVER/SUNNY HALO + ORBITAL RING + SATELLITES
  // =========================================================================
  vec2 yCenter = vec2(leftPx + fs * 0.30, midY - fs * 0.02) + magFar;
  float yScale = 1.0 + hover * 0.09 + pulseEnv * 0.14;
  float haloR = fs * 0.53 * yScale;
  vec2 yp = rot2(spin * 0.45) * (px - yCenter);
  float dHalo = sdM3ExpressiveMorph(yp, haloR, morph);

  // Soft sculptural fill + crisp contour line
  float haloFill = 1.0 - smoothstep(-0.85, 0.85, dHalo);
  float haloStroke = 1.0 - smoothstep(0.0, 1.35, abs(dHalo + 0.8));
  outCol = overCol(outCol, uPrimaryContainer.rgb, haloFill * (uIsDark > 0.5 ? 0.46 : 0.62));
  outCol = overCol(outCol, uPrimary.rgb, haloStroke * (0.26 + hover * 0.24));

  // Crisp dashed outer orbital ring around Y
  vec2 yOrbP = rot2(-spin * 0.35) * (px - yCenter);
  float orbR = fs * 0.66 * yScale;
  float dOrbRing = abs(length(yOrbP) - orbR) - 0.85;
  float orbAng = atan(yOrbP.y, yOrbP.x);
  float dashMask = smoothstep(-0.08, 0.12, cos(10.0 * orbAng));
  float orbAlpha = (1.0 - smoothstep(-0.75, 0.75, dOrbRing)) * dashMask * (0.24 + hover * 0.22);
  outCol = overCol(outCol, uPrimary.rgb, orbAlpha);

  // Twin orbiting capsule satellites on the orbital track
  vec2 sat1Pos = yCenter + vec2(cos(spin * 0.9 - 2.35), sin(spin * 0.9 - 2.35)) * orbR;
  vec2 sat2Pos = yCenter + vec2(cos(spin * 0.9 + 0.85), sin(spin * 0.9 + 0.85)) * orbR;
  float dSat1 = length(px - sat1Pos) - fs * 0.056;
  float dSat2 = sdRoundedBox(rot2(spin * 0.9 + 0.85) * (px - sat2Pos), vec2(fs * 0.085, fs * 0.038), fs * 0.036);
  outCol = overCol(outCol, uTertiary.rgb, (1.0 - smoothstep(-0.8, 0.8, dSat1)) * 0.85);
  outCol = overCol(outCol, uSecondary.rgb, (1.0 - smoothstep(-0.8, 0.8, dSat2)) * 0.78);

  // =========================================================================
  // 2) TOP-LEFT / ABOVE 'svara': 4-POINT SPARKLE STAR + TILTED PILL + KINETIC ARC
  // =========================================================================
  vec2 starPos = vec2(leftPx + wordW * 0.31, midY - fs * 0.60) + magNear * 0.85;
  float starR = fs * (0.145 + hover * 0.025 + pulseEnv * 0.045);
  float dStar = sdStar4(rot2(-spin * 0.7 + sin(wavePhase * 0.5) * 0.2) * (px - starPos), starR);
  outCol = overCol(outCol, uTertiary.rgb, (1.0 - smoothstep(-0.85, 0.85, dStar)) * 0.90);

  // Tilted expressive lozenge pill next to the sparkle
  vec2 pillPos = vec2(leftPx + wordW * 0.43, midY - fs * 0.64) + magNear * 0.6;
  vec2 pillP = rot2(-0.32 + sin(wavePhase * 0.45) * 0.12) * (px - pillPos);
  float dMiniPill = sdRoundedBox(pillP, vec2(fs * 0.155, fs * 0.062), fs * 0.06);
  float miniPillFill = 1.0 - smoothstep(-0.8, 0.8, dMiniPill);
  float miniPillStroke = 1.0 - smoothstep(0.0, 1.25, abs(dMiniPill));
  outCol = overCol(outCol, uTertiaryContainer.rgb, miniPillFill * 0.88);
  outCol = overCol(outCol, uTertiary.rgb, miniPillStroke * 0.55);

  // Delicate curved kinetic swoosh arc bridging the upper accent toward AOSP
  vec2 arcA = vec2(leftPx + wordW * 0.49, midY - fs * 0.63) + magFar * 0.4;
  vec2 arcB = vec2(leftPx + wordW * 0.61, midY - fs * 0.75) + magNear * 0.4;
  vec2 arcC = vec2(leftPx + wordW * 0.73, midY - fs * 0.58) + magFar * 0.4;
  float dTopArc = sdBezier(px, arcA, arcB, arcC) - fs * 0.022;
  outCol = overCol(outCol, uSecondary.rgb, (1.0 - smoothstep(-0.85, 0.85, dTopArc)) * (0.42 + hover * 0.28));

  // =========================================================================
  // 3) TOP-RIGHT CROWN OF 'AOSP': SIGNATURE SCULPTURAL CLOVER/COOKIE + BURST RAYS
  // =========================================================================
  vec2 crownPos = vec2(rightPx + fs * 0.25, midY - fs * 0.34) + magNear * 1.1;
  float crownR = fs * (0.31 + hover * 0.045 + pulseEnv * 0.08);
  vec2 cp = rot2(-spin * 0.65 + 0.35) * (px - crownPos);
  float dCrownOuter = sdM3ExpressiveMorph(cp, crownR, morph + 1.0);
  // Carved inner diamond/circle aperture (true Material 3 Expressive negative-space craft!)
  float dCrownHole = sdStar4(rot2(spin * 0.9) * (px - crownPos), crownR * 0.42);
  float dCrown = max(dCrownOuter, -dCrownHole);
  float crownFill = 1.0 - smoothstep(-0.85, 0.85, dCrown);
  float crownStroke = 1.0 - smoothstep(0.0, 1.4, abs(dCrownOuter + 0.6));
  outCol = overCol(outCol, uTertiaryContainer.rgb, crownFill * (uIsDark > 0.5 ? 0.82 : 0.94));
  outCol = overCol(outCol, uTertiary.rgb, crownStroke * (0.58 + hover * 0.30));

  // Inner floating core dot inside the crown aperture
  float dCrownCore = length(px - crownPos) - fs * 0.048;
  outCol = overCol(outCol, uPrimary.rgb, (1.0 - smoothstep(-0.75, 0.75, dCrownCore)) * 0.88);

  // Satellite soft gem petal below-right of the crown
  vec2 gemPos = vec2(rightPx + fs * 0.54, midY + fs * 0.09) + magFar * 0.9;
  float gemR = fs * (0.145 + hover * 0.02);
  float dGem = sdM3ExpressiveMorph(rot2(spin * 0.8) * (px - gemPos), gemR, morph + 2.0);
  outCol = overCol(outCol, uPrimaryContainer.rgb, (1.0 - smoothstep(-0.8, 0.8, dGem)) * 0.92);
  outCol = overCol(outCol, uPrimary.rgb, (1.0 - smoothstep(0.0, 1.3, abs(dGem))) * 0.58);

  // 3 Kinetic Material 3 Expressive Radiating Burst Ticks off the crown shoulder
  float tickBaseR = crownR + fs * 0.11;
  float tickLen = fs * (0.14 + hover * 0.05 + pulseEnv * 0.08);
  for (int i = 0; i < 3; i++) {
    float ang = -1.02 + float(i) * 0.48 + sin(wavePhase * 0.4 + float(i)) * 0.05;
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 ta = crownPos + dir * tickBaseR;
    vec2 tb = crownPos + dir * (tickBaseR + tickLen * (i == 1 ? 1.25 : 0.92));
    float dTick = sdSegment(px, ta, tb) - fs * 0.026;
    vec3 tickCol = (i == 1) ? uPrimary.rgb : uTertiary.rgb;
    outCol = overCol(outCol, tickCol, (1.0 - smoothstep(-0.8, 0.8, dTick)) * (0.68 + hover * 0.25));
  }

  // =========================================================================
  // 4) UNDER 'AOSP': LIVING ANDROID 16/17 SINUSOIDAL WAVY SQUIGGLE + GLIDING CAPSULE
  // =========================================================================
  float waveX0 = leftPx + wordW * 0.57;
  float waveX1 = rightPx + fs * 0.04;
  float waveY0 = min(uSize.y - fs * 0.11, botY + fs * 0.07);
  float waveAmp = fs * (0.046 + hover * 0.018 + pulseEnv * 0.025);
  float waveFreq = 0.22 * (68.0 / max(fs, 24.0));
  float waveThick = fs * 0.046;

  // Clamped X for accurate analytical rounded endpoints on the sine squiggle
  float cx = clamp(px.x, waveX0, waveX1);
  float wy = waveY0 + waveAmp * sin((cx - waveX0) * waveFreq - wavePhase);
  float slope = waveAmp * waveFreq * cos((cx - waveX0) * waveFreq - wavePhase);
  float dWaveCenter = abs(px.y - wy) / sqrt(1.0 + slope * slope);
  float dWave = (px.x >= waveX0 && px.x <= waveX1)
    ? (dWaveCenter - waveThick)
    : (length(px - vec2(cx, wy)) - waveThick);

  float waveT = clamp((px.x - waveX0) / max(1.0, waveX1 - waveX0), 0.0, 1.0);
  vec3 waveCol = mix(uPrimary.rgb, uTertiary.rgb, smoothstep(0.05, 0.95, waveT));
  float waveMask = 1.0 - smoothstep(-0.85, 0.85, dWave);
  outCol = overCol(outCol, waveCol, waveMask * clamp(0.84 * darkBoost, 0.0, 0.96));

  // Sliding M3 Expressive capsule bead gliding along the live sine wave
  float beadT = 0.5 + 0.42 * sin(wavePhase * 0.34);
  float beadX = mix(waveX0 + fs * 0.12, waveX1 - fs * 0.12, beadT);
  float beadY = waveY0 + waveAmp * sin((beadX - waveX0) * waveFreq - wavePhase);
  float beadAng = atan(waveAmp * waveFreq * cos((beadX - waveX0) * waveFreq - wavePhase), 1.0);
  float dBead = sdRoundedBox(rot2(-beadAng) * (px - vec2(beadX, beadY)), vec2(fs * 0.095, fs * 0.055), fs * 0.052);
  outCol = overCol(outCol, uTertiaryContainer.rgb, (1.0 - smoothstep(-0.8, 0.8, dBead)) * 0.98);
  outCol = overCol(outCol, uPrimary.rgb, (1.0 - smoothstep(0.0, 1.35, abs(dBead))) * 0.92);

  // =========================================================================
  // 5) UNDER 'asva': REFINED MICRO-FLOURISH TRAIL + GRADUATED DOTS
  // =========================================================================
  vec2 trA = vec2(leftPx + wordW * 0.14, waveY0 + fs * 0.02);
  vec2 trB = vec2(leftPx + wordW * 0.28, waveY0 + fs * 0.08);
  vec2 trC = vec2(leftPx + wordW * 0.44, waveY0 - fs * 0.01);
  float dTrail = sdBezier(px, trA, trB, trC) - fs * 0.020;
  outCol = overCol(outCol, uSecondary.rgb, (1.0 - smoothstep(-0.85, 0.85, dTrail)) * (0.36 + hover * 0.24));

  vec2 dot1 = vec2(leftPx + wordW * 0.485, waveY0 + fs * 0.005);
  vec2 dot2 = vec2(leftPx + wordW * 0.525, waveY0 + fs * 0.005);
  outCol = overCol(outCol, uPrimary.rgb, (1.0 - smoothstep(-0.8, 0.8, length(px - dot1) - fs * 0.032)) * 0.55);
  outCol = overCol(outCol, uTertiary.rgb, (1.0 - smoothstep(-0.8, 0.8, length(px - dot2) - fs * 0.024)) * 0.65);

  // =========================================================================
  // 6) INTERACTIVE CLICK SHOCKWAVE: UNCLIPPED DUAL M3 EXPRESSIVE RINGS + SPARKLE BURST
  // =========================================================================
  if (pulseAge < 1.40) {
    float pProg = clamp(pulseAge / 1.40, 0.0, 1.0);
    float easeP = 1.0 - pow(1.0 - pProg, 3.0);
    vec2 pOrigin = vec2(uPulse.y * uSize.x, uPulse.z * uSize.y);
    float maxRingR = fs * 2.15;
    float fade = (1.0 - pProg) * (1.0 - pProg);

    // Outer 8-lobe scalloped shockwave ring (unclipped across full hero bleed!)
    float ringR1 = mix(fs * 0.16, maxRingR, easeP);
    float dPulse1 = sdM3ExpressiveMorph(rot2(spin * 1.15) * (px - pOrigin), ringR1, morph);
    float ringW1 = mix(fs * 0.052, fs * 0.012, easeP);
    float mask1 = (1.0 - smoothstep(-0.9, 0.9, abs(dPulse1) - ringW1)) * fade;
    outCol = overCol(outCol, mix(uPrimary.rgb, uTertiary.rgb, pProg), mask1 * 0.78);

    // Delayed inner echo ring (morph + 1.0 for playful M3 Expressive duality)
    float p2 = clamp((pulseAge - 0.10) / 1.25, 0.0, 1.0);
    if (p2 > 0.0) {
      float ease2 = 1.0 - pow(1.0 - p2, 3.0);
      float ringR2 = mix(fs * 0.10, maxRingR * 0.72, ease2);
      float dPulse2 = sdM3ExpressiveMorph(rot2(-spin * 0.9) * (px - pOrigin), ringR2, morph + 1.0);
      float ringW2 = mix(fs * 0.032, fs * 0.009, ease2);
      float mask2 = (1.0 - smoothstep(-0.9, 0.9, abs(dPulse2) - ringW2)) * (1.0 - p2) * (1.0 - p2);
      outCol = overCol(outCol, mix(uTertiary.rgb, uSecondary.rgb, p2), mask2 * 0.56);
    }

    // 6 kinetic sparkle confetti dots bursting outward from click point
    for (int j = 0; j < 6; j++) {
      float a = float(j) * 1.0471975 + morph * 0.45 + 0.25;
      float dist = mix(fs * 0.18, maxRingR * (0.86 + 0.18 * sin(float(j) * 2.1)), easeP);
      vec2 spPos = pOrigin + vec2(cos(a), sin(a)) * dist;
      float spR = mix(fs * 0.062, fs * 0.014, pProg);
      float dSp = (j % 2 == 0) ? sdStar4(rot2(spin * 2.0 + a) * (px - spPos), spR * 1.45) : (length(px - spPos) - spR);
      vec3 spCol = (j % 2 == 0) ? uTertiary.rgb : uPrimary.rgb;
      outCol = overCol(outCol, spCol, (1.0 - smoothstep(-0.85, 0.85, dSp)) * fade * 0.92);
    }
  }

  if (outCol.a <= 0.003) discard;
  fragColor = outCol;
}
`;

export class HeroTitleDoodleRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly uViewportLoc: WebGLUniformLocation | null;
  private readonly uRectLoc: WebGLUniformLocation | null;
  private readonly uSizeLoc: WebGLUniformLocation | null;
  private readonly uAnchorsLoc: WebGLUniformLocation | null;
  private readonly uMotionLoc: WebGLUniformLocation | null;
  private readonly uPulseLoc: WebGLUniformLocation | null;
  private readonly uCursorLoc: WebGLUniformLocation | null;
  private readonly uIsDarkLoc: WebGLUniformLocation | null;
  private readonly uPrimaryLoc: WebGLUniformLocation | null;
  private readonly uPrimaryContainerLoc: WebGLUniformLocation | null;
  private readonly uSecondaryLoc: WebGLUniformLocation | null;
  private readonly uSecondaryContainerLoc: WebGLUniformLocation | null;
  private readonly uTertiaryLoc: WebGLUniformLocation | null;
  private readonly uTertiaryContainerLoc: WebGLUniformLocation | null;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, DOODLE_VS, DOODLE_FS, 'hero-doodle');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create HeroTitleDoodleRenderer VAO');
    this.vao = vao;

    this.uViewportLoc = gl.getUniformLocation(this.program, 'uViewport');
    this.uRectLoc = gl.getUniformLocation(this.program, 'uRect');
    this.uSizeLoc = gl.getUniformLocation(this.program, 'uSize');
    this.uAnchorsLoc = gl.getUniformLocation(this.program, 'uAnchors');
    this.uMotionLoc = gl.getUniformLocation(this.program, 'uMotion');
    this.uPulseLoc = gl.getUniformLocation(this.program, 'uPulse');
    this.uCursorLoc = gl.getUniformLocation(this.program, 'uCursor');
    this.uIsDarkLoc = gl.getUniformLocation(this.program, 'uIsDark');
    this.uPrimaryLoc = gl.getUniformLocation(this.program, 'uPrimary');
    this.uPrimaryContainerLoc = gl.getUniformLocation(this.program, 'uPrimaryContainer');
    this.uSecondaryLoc = gl.getUniformLocation(this.program, 'uSecondary');
    this.uSecondaryContainerLoc = gl.getUniformLocation(this.program, 'uSecondaryContainer');
    this.uTertiaryLoc = gl.getUniformLocation(this.program, 'uTertiary');
    this.uTertiaryContainerLoc = gl.getUniformLocation(this.program, 'uTertiaryContainer');
  }

  public render(
    bounds: HeroDoodleBounds,
    fontSize: number,
    viewportW: number,
    viewportH: number,
    spinAngle: number,
    wavePhase: number,
    morphValue: number,
    hoverAmount: number,
    pulseAge: number,
    pulseOriginX: number,
    pulseOriginY: number,
    cursorNormX: number,
    cursorNormY: number,
    palette: M3Palette,
  ): number {
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uViewportLoc, viewportW, viewportH);
    gl.uniform4f(this.uRectLoc, bounds.x, bounds.y, bounds.w, bounds.h);
    gl.uniform2f(this.uSizeLoc, bounds.w, bounds.h);
    gl.uniform4f(
      this.uAnchorsLoc,
      bounds.wordmarkLeftNorm * bounds.w,
      bounds.wordmarkRightNorm * bounds.w,
      bounds.wordmarkMidYNorm * bounds.h,
      bounds.wordmarkBottomNorm * bounds.h,
    );
    gl.uniform4f(this.uMotionLoc, spinAngle, wavePhase, morphValue, hoverAmount);
    gl.uniform4f(this.uPulseLoc, pulseAge, pulseOriginX, pulseOriginY, fontSize);
    gl.uniform2f(this.uCursorLoc, cursorNormX, cursorNormY);
    gl.uniform1f(this.uIsDarkLoc, palette.mode === 'dark' ? 1.0 : 0.0);

    gl.uniform4fv(this.uPrimaryLoc, palette.primary);
    gl.uniform4fv(this.uPrimaryContainerLoc, palette.primaryContainer);
    gl.uniform4fv(this.uSecondaryLoc, palette.secondary);
    gl.uniform4fv(this.uSecondaryContainerLoc, palette.secondaryContainer);
    gl.uniform4fv(this.uTertiaryLoc, palette.tertiary);
    gl.uniform4fv(this.uTertiaryContainerLoc, palette.tertiaryContainer);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    return 1;
  }

  public dispose(): void {
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
