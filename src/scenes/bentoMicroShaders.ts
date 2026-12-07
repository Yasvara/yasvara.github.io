import { createProgram, RECT_QUAD_VS } from '../engine/glUtils';
import { M3Palette } from '../engine/m3Color';
import { Rect } from '../engine/layout';

const BENTO_MICRO_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vLocalPx;
in vec2 vSizePx;

uniform float uTime;
uniform float uMode;     // 0=Swara, 1=Raba, 2=Tempel, 3=Ketik, 4=Connectivity
uniform float uPulse;    // 0..1 interactive trigger boost
uniform vec4 uSurfaceLow;
uniform vec4 uPrimary;
uniform vec4 uPrimaryContainer;
uniform vec4 uTertiary;
uniform vec4 uError;
uniform vec4 uOutlineVar;

out vec4 fragColor;

float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  vec2 halfSize = vSizePx * 0.5;
  vec2 local = vLocalPx - halfSize;
  float boxD = sdBox(local, halfSize - vec2(0.5), 18.0);
  float aa = max(fwidth(boxD), 0.75);
  float mask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, boxD);
  if (mask <= 0.002) discard;

  float aspect = vSizePx.x / max(1.0, vSizePx.y);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  p.y = -p.y;
  vec3 col = uSurfaceLow.rgb;

  if (uMode < 0.5) {
    // 0: Swara — harmonic audio spectrum bars + routing sine curve
    int bars = 18;
    float bw = aspect / float(bars);
    float idx = floor((p.x + aspect * 0.5) / bw);
    float localX = ((p.x + aspect * 0.5) - (idx + 0.5) * bw);
    float amp = 0.14 + 0.24 * abs(sin(idx * 0.55 + uTime * 2.1)) * (0.65 + 0.35 * cos(idx * 0.31 - uTime * 1.3));
    amp *= (1.0 + uPulse * 0.35);
    float bar = 1.0 - smoothstep(-0.004, 0.004, sdBox(vec2(localX, p.y), vec2(bw * 0.26, amp), bw * 0.22));
    col = mix(col, mix(uPrimaryContainer.rgb, uPrimary.rgb, amp * 2.2), bar);
    float swWave = 0.18 * sin(p.x * 5.2 - uTime * 2.4);
    float swSlope = 0.18 * 5.2 * cos(p.x * 5.2 - uTime * 2.4);
    float swDist = abs(p.y - swWave) / sqrt(1.0 + swSlope * swSlope);
    float curve = 1.0 - smoothstep(0.005, 0.012, swDist);
    col = mix(col, uTertiary.rgb, curve * 0.85);
  } else if (uMode < 1.5) {
    // 1: Raba — crisp damped haptic impulse wave with gradient-corrected stroke width
    float t = fract(uTime * 0.52);
    float x0 = mix(-aspect * 0.28, aspect * 0.28, t);
    float dx = p.x - x0;
    float env = exp(-dx * dx * 14.4) * (1.0 + uPulse * 0.65);
    float amp = 0.28 * env;
    float s = sin(dx * 40.0);
    float c = cos(dx * 40.0);
    float wave = s * amp;
    float dWaveDx = amp * (40.0 * c - 28.8 * dx * s);
    float dist = abs(p.y - wave) / sqrt(1.0 + dWaveDx * dWaveDx);
    float aaW = max(fwidth(dist), 0.004);
    float line = 1.0 - smoothstep(0.007 - aaW, 0.007 + aaW, dist);
    float base = 1.0 - smoothstep(0.002, 0.006, abs(p.y));
    col = mix(col, uOutlineVar.rgb, base * 0.5);
    col = mix(col, uPrimary.rgb, line);
    float burst = exp(-pow(length(p - vec2(x0, 0.0)) * 9.0, 2.0));
    col = mix(col, uTertiary.rgb, burst * 0.30);
  } else if (uMode < 2.5) {
    // 2: Tempel — concentric NFC electromagnetic coupling field + card silhouette
    float d = length(p);
    for (int i = 0; i < 4; i++) {
      float r = mod(uTime * 0.26 + float(i) * 0.22, 0.88) * 0.65;
      float ring = 1.0 - smoothstep(0.004, 0.012, abs(d - r));
      col = mix(col, uPrimary.rgb, ring * (1.0 - r / 0.58) * 0.85);
    }
    float card = 1.0 - smoothstep(-0.003, 0.003, sdBox(p, vec2(0.24, 0.15), 0.032));
    col = mix(col, uPrimaryContainer.rgb, card * 0.92);
    float chip = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(-0.11, 0.01), vec2(0.045, 0.035), 0.01));
    col = mix(col, uPrimary.rgb, chip);
  } else if (uMode < 3.5) {
    // 3: Ketik — guarded Gboard flag matrix (safe flags vs hard-denied debug/log/metrics)
    for (int r = 0; r < 3; r++) {
      for (int c = 0; c < 6; c++) {
        vec2 cellC = vec2((float(c) - 2.5) * 0.25, (1.0 - float(r)) * 0.24);
        float cell = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - cellC, vec2(0.088, 0.072), 0.022));
        bool denied = (c == 4 || c == 5) && (r != 1);
        float flagLevel = 0.55 + 0.45 * sin(uTime * 1.4 + float(c * 2 + r));
        vec3 cellCol = denied ? uError.rgb : mix(uPrimaryContainer.rgb, uPrimary.rgb, flagLevel * 0.7);
        col = mix(col, cellCol, cell * (denied ? 0.72 : 0.88));
      }
    }
  } else {
    // 4: Connectivity — Hotspot channel width & serving cell RF spectrum (zero location permission)
    float channelBand = 1.0 - smoothstep(-0.004, 0.004, sdBox(p - vec2(0.0, -0.02), vec2(0.55, 0.28), 0.04));
    col = mix(col, uPrimaryContainer.rgb, channelBand * 0.45);
    // Dual carrier channel envelopes (20/40/80 MHz)
    float env1 = exp(-pow((p.x + 0.26) * 4.5, 2.0)) * 0.34;
    float env2 = exp(-pow((p.x - 0.18) * 3.0, 2.0)) * (0.30 + 0.06 * sin(uTime * 1.8));
    float env = max(env1, env2) - 0.24;
    float fill = 1.0 - smoothstep(-0.006, 0.006, p.y - env);
    float baseline = smoothstep(-0.26, -0.25, p.y);
    col = mix(col, uPrimary.rgb, fill * baseline * 0.55);
    float ridge = 1.0 - smoothstep(0.004, 0.012, abs(p.y - env));
    col = mix(col, uPrimary.rgb, ridge * 0.95);
    // Serving cell discrete signal bars on right
    for (int i = 0; i < 4; i++) {
      float bh = 0.05 + float(i) * 0.042;
      float bx = aspect * 0.34 + float(i) * 0.065;
      float bar = 1.0 - smoothstep(-0.002, 0.002, sdBox(p - vec2(bx, -0.22 + bh), vec2(0.020, bh), 0.008));
      col = mix(col, uTertiary.rgb, bar * 0.9);
    }
  }

  fragColor = vec4(col, mask);
}
`;

export class BentoMicroShaderRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly loc: Record<string, WebGLUniformLocation | null>;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, RECT_QUAD_VS, BENTO_MICRO_FS, 'bento-micro');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create BentoMicro VAO');
    this.vao = vao;

    this.loc = {
      uViewport: gl.getUniformLocation(this.program, 'uViewport'),
      uRect: gl.getUniformLocation(this.program, 'uRect'),
      uTime: gl.getUniformLocation(this.program, 'uTime'),
      uMode: gl.getUniformLocation(this.program, 'uMode'),
      uPulse: gl.getUniformLocation(this.program, 'uPulse'),
      uSurfaceLow: gl.getUniformLocation(this.program, 'uSurfaceLow'),
      uPrimary: gl.getUniformLocation(this.program, 'uPrimary'),
      uPrimaryContainer: gl.getUniformLocation(this.program, 'uPrimaryContainer'),
      uTertiary: gl.getUniformLocation(this.program, 'uTertiary'),
      uError: gl.getUniformLocation(this.program, 'uError'),
      uOutlineVar: gl.getUniformLocation(this.program, 'uOutlineVar'),
    };
  }

  public render(
    rect: Rect,
    viewportW: number,
    viewportH: number,
    timeSec: number,
    modeIndex: number,
    pulse: number,
    p: M3Palette,
  ): number {
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.loc.uViewport, viewportW, viewportH);
    gl.uniform4f(this.loc.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.uniform1f(this.loc.uTime, timeSec);
    gl.uniform1f(this.loc.uMode, modeIndex);
    gl.uniform1f(this.loc.uPulse, pulse);
    gl.uniform4fv(this.loc.uSurfaceLow, p.surfaceContainerLow);
    gl.uniform4fv(this.loc.uPrimary, p.primary);
    gl.uniform4fv(this.loc.uPrimaryContainer, p.primaryContainer);
    gl.uniform4fv(this.loc.uTertiary, p.tertiary);
    gl.uniform4fv(this.loc.uError, p.error);
    gl.uniform4fv(this.loc.uOutlineVar, p.outlineVariant);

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
