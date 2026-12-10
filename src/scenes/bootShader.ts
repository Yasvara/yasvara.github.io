import { createProgram, FULLSCREEN_QUAD_VS } from '../engine/glUtils';
import { M3Palette } from '../engine/m3Color';

const BOOT_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform vec2 uViewport;
uniform float uProgress; // 0..1 over ~900ms
uniform vec4 uSurface;
uniform vec4 uPrimary;
uniform vec4 uPrimaryContainer;
uniform vec4 uTertiary;
uniform vec4 uOnSurface;

out vec4 fragColor;

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / max(k, 0.0001);
  return min(a, b) - h * h * k * 0.25;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

// Analytical quadratic Bezier distance with optional parametric end-trim tMax in [0, 1]
float sdBezierTrim(vec2 pos, vec2 A, vec2 B, vec2 C, float tMax) {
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
    float t = clamp(uv.x + uv.y - kx, 0.0, tMax);
    vec2 g = d + (c + b * t) * t;
    res = dot(g, g);
  } else {
    float z = sqrt(-p);
    float v = acos(clamp(q / (p * z * 2.0), -1.0, 1.0)) / 3.0;
    float m = cos(v);
    float n = sin(v) * 1.732050808;
    vec3 t = clamp(vec3(m + m, -n - m, n - m) * z - kx, 0.0, tMax);
    vec2 g0 = d + (c + b * t.x) * t.x;
    vec2 g1 = d + (c + b * t.y) * t.y;
    res = min(dot(g0, g0), dot(g1, g1));
  }
  return sqrt(res);
}

float easeOutCubic(float x) {
  float t = clamp(x, 0.0, 1.0);
  float inv = 1.0 - t;
  return 1.0 - inv * inv * inv;
}

float sdYasvaraFull(vec2 p) {
  vec2 q = vec2(abs(p.x), p.y);
  float r = 0.160;
  float dStem = sdSegment(q, vec2(0.0, -0.780), vec2(0.0, -0.110)) - r;
  vec2 A = vec2(0.000, -0.090);
  vec2 B = vec2(0.240, -0.090);
  vec2 C = vec2(0.440,  0.300);
  vec2 D = vec2(0.560,  0.540);
  vec2 E = vec2(0.680,  0.780);
  float dArm = min(sdBezierTrim(q, A, B, C, 1.0), sdBezierTrim(q, C, D, E, 1.0)) - r;
  return smin(dArm, dStem, 0.105);
}

float sdYasvaraBootLogo(vec2 p, float drawT) {
  vec2 q = vec2(abs(p.x), p.y);
  float r = 0.160;

  // Stem extends smoothly downward from the Y-junction (-0.110 -> -0.780) while
  // both curved Bezier arms unfurl symmetrically upward so the Y form is clear from frame 1.
  float stemT = easeOutCubic(min(1.0, drawT / 0.72));
  float stemBot = mix(-0.340, -0.780, stemT);
  float dStem = sdSegment(q, vec2(0.0, stemBot), vec2(0.0, -0.110)) - r;

  vec2 A = vec2(0.000, -0.090);
  vec2 B = vec2(0.240, -0.090);
  vec2 C = vec2(0.440,  0.300);
  vec2 D = vec2(0.560,  0.540);
  vec2 E = vec2(0.680,  0.780);

  float armProgress = clamp(drawT, 0.0, 1.0);
  float lowerT = easeOutCubic(min(1.0, armProgress / 0.56));
  float dArm = sdBezierTrim(q, A, B, C, lowerT) - r;
  if (armProgress > 0.42) {
    float upperT = easeOutCubic((armProgress - 0.42) / 0.58);
    float dUpper = sdBezierTrim(q, C, D, E, upperT) - r;
    dArm = min(dArm, dUpper);
  }

  return smin(dArm, dStem, 0.105);
}

void main() {
  float aspect = uViewport.x / max(1.0, uViewport.y);
  // FULLSCREEN_QUAD_VS has vUv.y = 0 at bottom and 1 at top -> vUv.y - 0.5 is +y up
  vec2 p = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);

  // Phase 1 (0.00..0.46): Pure-math Yasvara Y unfurls smoothly from center junction to full flared tips
  float drawT = mix(0.46, 1.0, easeOutCubic(uProgress / 0.46));
  // Subtle M3 Expressive settle breath once arms finish drawing
  float settle = smoothstep(0.42, 0.68, uProgress);
  float exitT = smoothstep(0.72, 1.0, uProgress);

  float logoScale = 0.175 * (0.92 + 0.08 * easeOutCubic(drawT)) * (1.0 + 0.045 * sin(settle * 3.14159265)) * (1.0 + 0.20 * exitT);
  vec2 lp = p / max(logoScale, 0.001);

  float dFull = sdYasvaraFull(lp) * logoScale;
  float dLogo = sdYasvaraBootLogo(lp, drawT) * logoScale;
  float aa = max(fwidth(dLogo), 0.0018);

  // Clean Material 3 Expressive surface with soft atmospheric radial bloom
  float bgBloom = exp(-dot(p, p) * 2.2);
  vec3 col = mix(uSurface.rgb, uPrimaryContainer.rgb, bgBloom * 0.18 * (1.0 - exitT));

  // Delicate architectural ring pulse as the Y mark completes
  float ringProgress = smoothstep(0.36, 0.88, uProgress);
  float ringR = mix(0.13, 0.30, easeOutCubic(ringProgress));
  float ringDist = abs(length(p) - ringR) - 0.0020;
  float ringAlpha = (1.0 - smoothstep(-0.0020, 0.0020, ringDist)) * sin(ringProgress * 3.14159265) * 0.32;
  col = mix(col, uPrimary.rgb, ringAlpha);

  // Subtle full-silhouette guide behind active stroke during unfurl
  float fadeOut = 1.0 - smoothstep(0.72, 0.94, uProgress);
  float ghostAlpha = (1.0 - smoothstep(-aa, aa, dFull)) * 0.14 * fadeOut;
  col = mix(col, uPrimary.rgb, ghostAlpha);

  // Crisp pure-math Yasvara Y mark
  float logoAlpha = (1.0 - smoothstep(-aa, aa, dLogo)) * fadeOut;
  col = mix(col, uPrimary.rgb, logoAlpha);

  // Smooth circular reveal curtain opening to live page
  float revealRadius = mix(0.0, length(vec2(aspect * 0.55, 0.55)) * 1.28, exitT * exitT);
  float cutout = smoothstep(revealRadius - 0.025, revealRadius + 0.025, length(p));
  float alpha = mix(1.0, cutout, smoothstep(0.70, 0.76, uProgress)) * (1.0 - smoothstep(0.92, 1.0, uProgress));

  if (alpha <= 0.002) discard;
  fragColor = vec4(col, alpha);
}
`;

export class BootRevealRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;

  private readonly uViewport: WebGLUniformLocation | null;
  private readonly uProgress: WebGLUniformLocation | null;
  private readonly uSurface: WebGLUniformLocation | null;
  private readonly uPrimary: WebGLUniformLocation | null;
  private readonly uPrimaryContainer: WebGLUniformLocation | null;
  private readonly uTertiary: WebGLUniformLocation | null;
  private readonly uOnSurface: WebGLUniformLocation | null;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, FULLSCREEN_QUAD_VS, BOOT_FS, 'boot-reveal');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create boot VAO');
    this.vao = vao;

    this.uViewport = gl.getUniformLocation(this.program, 'uViewport');
    this.uProgress = gl.getUniformLocation(this.program, 'uProgress');
    this.uSurface = gl.getUniformLocation(this.program, 'uSurface');
    this.uPrimary = gl.getUniformLocation(this.program, 'uPrimary');
    this.uPrimaryContainer = gl.getUniformLocation(this.program, 'uPrimaryContainer');
    this.uTertiary = gl.getUniformLocation(this.program, 'uTertiary');
    this.uOnSurface = gl.getUniformLocation(this.program, 'uOnSurface');
  }

  public render(viewportW: number, viewportH: number, progress: number, p: M3Palette): number {
    if (progress >= 1.0) return 0;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uViewport, viewportW, viewportH);
    gl.uniform1f(this.uProgress, progress);
    gl.uniform4fv(this.uSurface, p.surface);
    gl.uniform4fv(this.uPrimary, p.primary);
    gl.uniform4fv(this.uPrimaryContainer, p.primaryContainer);
    gl.uniform4fv(this.uTertiary, p.tertiary);
    gl.uniform4fv(this.uOnSurface, p.onSurface);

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
