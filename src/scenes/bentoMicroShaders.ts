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
uniform float uAlpha;    // 0..1 opacity for shared-element background fly-away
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
    // 0: Nada — Flat Material 3 10-band FastMixer equalizer capsules (zero glow)
    int bars = 10;
    float span = min(aspect * 0.76, 2.2);
    float bw = span / float(bars);
    for (int i = 0; i < 10; i++) {
      float fi = float(i);
      float bx = -span * 0.5 + (fi + 0.5) * bw;
      float amp = 0.11 + 0.21 * abs(sin(fi * 0.65 + uTime * 1.9)) * (0.7 + 0.3 * cos(fi * 0.4 - uTime * 1.1));
      amp *= (1.0 + uPulse * 0.25);
      // Track pill
      float track = 1.0 - smoothstep(-0.004, 0.004, sdBox(p - vec2(bx, 0.0), vec2(bw * 0.28, 0.34), bw * 0.28));
      col = mix(col, uPrimaryContainer.rgb, track);
      // Active flat capsule
      float cap = 1.0 - smoothstep(-0.004, 0.004, sdBox(p - vec2(bx, 0.0), vec2(bw * 0.28, amp), bw * 0.28));
      col = mix(col, uPrimary.rgb, cap);
    }
  } else if (uMode < 1.5) {
    // 1: Hentak — Flat Material 3 Expressive directional tactile scallop & stepped pulse pills
    float beat = 0.5 + 0.5 * sin(uTime * 2.4) + uPulse * 0.3;
    float ang = atan(p.y, p.x);
    float outerR = 0.34 + 0.025 * beat + 0.032 * cos(8.0 * ang + uTime * 0.4);
    float outerScallop = 1.0 - smoothstep(-0.004, 0.004, length(p) - outerR);
    col = mix(col, uPrimaryContainer.rgb, outerScallop);

    // Directional left/right tactile capsules (Hexagon CDSP stereo haptic channels)
    float sideOff = 0.44 + 0.05 * beat;
    float leftCap = 1.0 - smoothstep(-0.004, 0.004, sdBox(p - vec2(-sideOff, 0.0), vec2(0.055, 0.16 + 0.04 * beat), 0.055));
    float rightCap = 1.0 - smoothstep(-0.004, 0.004, sdBox(p - vec2(sideOff, 0.0), vec2(0.055, 0.16 + 0.04 * beat), 0.055));
    col = mix(col, uTertiary.rgb, max(leftCap, rightCap));

    // Inner flat M3 squircle motor core
    float core = 1.0 - smoothstep(-0.004, 0.004, sdBox(p, vec2(0.145 + 0.018 * beat), 0.068));
    col = mix(col, uPrimary.rgb, core);
  } else if (uMode < 2.5) {
    // 2: Pentas — Flat Material 3 in-game sidebar card + Pantau NEON telemetry pills
    float panel = 1.0 - smoothstep(-0.004, 0.004, sdBox(p - vec2(-0.34, 0.0), vec2(0.24, 0.34), 0.06));
    col = mix(col, uPrimaryContainer.rgb, panel);
    for (int i = 0; i < 3; i++) {
      float ty = 0.16 - float(i) * 0.16;
      float sw = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(-0.34, ty), vec2(0.15, 0.042), 0.042));
      col = mix(col, i == 0 ? uPrimary.rgb : uSurfaceLow.rgb, sw);
    }
    // Right: Pantau live frame-time flat capsule strip
    float hud = 1.0 - smoothstep(-0.004, 0.004, sdBox(p - vec2(0.26, 0.0), vec2(0.28, 0.28), 0.055));
    col = mix(col, uPrimaryContainer.rgb, hud * 0.72);
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float bx = 0.08 + fi * 0.09;
      float bh = 0.09 + 0.06 * sin(uTime * 2.0 + fi * 0.9);
      float bar = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(bx, -0.14 + bh), vec2(0.026, bh), 0.020));
      col = mix(col, i == 4 ? uTertiary.rgb : uPrimary.rgb, bar);
    }
  } else if (uMode < 3.5) {
    // 3: MiThermalEngine — Flat Material 3 segmented thermal & charging pill gauge
    float load = 0.5 + 0.5 * sin(uTime * 1.15);
    int segs = 7;
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float sx = (fi - 3.0) * 0.175;
      float seg = 1.0 - smoothstep(-0.004, 0.004, sdBox(p - vec2(sx, 0.0), vec2(0.065, 0.22), 0.042));
      float frac = fi / 6.0;
      bool lit = frac <= (0.42 + load * 0.42);
      vec3 cCol = !lit ? uPrimaryContainer.rgb : (i >= 5 ? uTertiary.rgb : uPrimary.rgb);
      col = mix(col, cCol, seg);
    }
  } else {
    // 4: Rekam — Flat Material 3 hardware recorder viewfinder + flat record pill + audio pills
    float vf = 1.0 - smoothstep(-0.004, 0.004, sdBox(p - vec2(-0.10, 0.0), vec2(0.42, 0.30), 0.068));
    col = mix(col, uPrimaryContainer.rgb, vf);
    // Flat recording status pill top-left inside viewfinder
    float recPill = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(-0.34, 0.16), vec2(0.11, 0.048), 0.048));
    col = mix(col, uSurfaceLow.rgb, recPill);
    float recDot = 1.0 - smoothstep(-0.003, 0.003, length(p - vec2(-0.40, 0.16)) - 0.024);
    col = mix(col, uError.rgb, recDot);
    float recBar = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(-0.31, 0.16), vec2(0.045, 0.012), 0.012));
    col = mix(col, uPrimary.rgb, recBar);
    // Right audio level pills
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float bh = 0.10 + 0.12 * abs(sin(uTime * 2.2 + fi * 1.1));
      float bar = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(0.46 + fi * 0.095, 0.0), vec2(0.032, bh), 0.032));
      col = mix(col, uPrimary.rgb, bar);
    }
  }

  fragColor = vec4(col, mask * clamp(uAlpha, 0.0, 1.0));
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
      uAlpha: gl.getUniformLocation(this.program, 'uAlpha'),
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
    alpha = 1,
  ): number {
    if (alpha <= 0.01) return 0;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.loc.uViewport, viewportW, viewportH);
    gl.uniform4f(this.loc.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.uniform1f(this.loc.uTime, timeSec);
    gl.uniform1f(this.loc.uMode, modeIndex);
    gl.uniform1f(this.loc.uPulse, pulse);
    gl.uniform1f(this.loc.uAlpha, alpha);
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
