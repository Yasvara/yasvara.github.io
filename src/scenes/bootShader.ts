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

  // Phase 1 (0..0.55): Flat Material 3 Expressive 8-scallop rotates and morphs into clean squircle
  float converge = smoothstep(0.0, 0.56, uProgress);
  float reveal = smoothstep(0.64, 1.0, uProgress);

  float rot = mix(-0.35, 0.0, converge);
  float c = cos(rot), s = sin(rot);
  vec2 rp = mat2(c, -s, s, c) * p;

  float baseR = mix(0.10, 0.155, converge);
  float dOuter = sdExpressiveGem(rp, baseR, converge);
  float dPad = sdExpressiveGem(rp, baseR * 1.48, 1.0 - converge * 0.65);

  float aa = max(fwidth(dOuter), 0.0022);
  vec3 col = uSurface.rgb;
  col = mix(col, uPrimaryContainer.rgb, (1.0 - smoothstep(-aa, aa, dPad)) * (1.0 - reveal));
  col = mix(col, uPrimary.rgb, 1.0 - smoothstep(-aa, aa, dOuter));

  // Crisp flat circular reveal cutout
  float revealRadius = mix(0.0, length(vec2(aspect * 0.55, 0.55)) * 1.25, reveal * reveal);
  float cutout = smoothstep(revealRadius - 0.012, revealRadius + 0.012, length(p));
  float alpha = mix(1.0, cutout, smoothstep(0.62, 0.68, uProgress)) * (1.0 - smoothstep(0.92, 1.0, uProgress));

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
