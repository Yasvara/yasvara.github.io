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

float sdExpressiveGem(vec2 p, float r, float morph) {
  vec2 q = p / max(r, 0.0001);
  float a = atan(q.y, q.x);
  float len = length(q);
  vec2 aq = abs(q);
  float squircle = (pow(pow(aq.x, 3.4) + pow(aq.y, 3.4), 1.0 / 3.4) - 0.92) * r;
  float gem = (len - (0.86 + 0.12 * cos(4.0 * a + 0.7854))) * r;
  return mix(gem, squircle, morph);
}

void main() {
  float aspect = uViewport.x / max(1.0, uViewport.y);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

  // Phase 1 (0..0.55): Swara harmonic contours converge via smin into emblem
  float converge = smoothstep(0.0, 0.56, uProgress);
  // Phase 2 (0.55..0.72): Single crisp tactile pulse
  float pulsePhase = smoothstep(0.54, 0.72, uProgress);
  float pulse = sin(pulsePhase * 3.14159265) * 0.025;
  // Phase 3 (0.70..1.0): Spring-expand emblem outward to reveal Act 1
  float reveal = smoothstep(0.68, 1.0, uProgress);

  float spread = mix(0.46, 0.0, converge * converge);
  float baseR = mix(0.085, 0.145, converge) + pulse;

  // Converging Swara harmonic lobes using smooth-min
  float d = 1e5;
  for (int i = 0; i < 4; i++) {
    float ang = float(i) * 1.570796 + mix(0.65, 0.0, converge);
    vec2 off = vec2(cos(ang), sin(ang)) * spread;
    float lobe = sdExpressiveGem(p - off, baseR, converge);
    d = smin(d, lobe, mix(0.14, 0.03, converge));
  }

  // Subtle concentric tonal Swara contour lines
  float contourDist = abs(fract(d * 9.0 - uProgress * 1.2) - 0.5) / 9.0;
  float contourLine = (1.0 - smoothstep(0.001, 0.004, contourDist)) * (1.0 - smoothstep(0.0, 0.42, abs(d))) * (1.0 - reveal);

  vec3 bg = uSurface.rgb;
  bg = mix(bg, uPrimaryContainer.rgb, contourLine * 0.42);

  float aa = max(fwidth(d), 0.0025);
  float emblemMask = 1.0 - smoothstep(-aa, aa, d);

  // Inner geometric Yasvara chevron cutout
  vec2 qp = p / max(baseR, 0.001);
  float innerRing = length(qp) - 0.42;
  float innerMask = (1.0 - smoothstep(-0.02, 0.02, innerRing)) * converge;

  vec3 col = mix(bg, uPrimary.rgb, emblemMask);
  col = mix(col, uSurface.rgb, innerMask * 0.92);

  // Expand circular cutout during reveal phase
  float revealRadius = mix(0.0, length(vec2(aspect * 0.55, 0.55)) * 1.25, reveal * reveal);
  float cutout = smoothstep(revealRadius - 0.04, revealRadius + 0.04, length(p));
  float alpha = mix(1.0, cutout, smoothstep(0.66, 0.74, uProgress)) * (1.0 - smoothstep(0.92, 1.0, uProgress));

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
