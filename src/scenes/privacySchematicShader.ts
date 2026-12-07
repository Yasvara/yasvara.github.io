import { createProgram, RECT_QUAD_VS } from '../engine/glUtils';
import { M3Palette } from '../engine/m3Color';
import { Rect } from '../engine/layout';

/**
 * Act 3: Rust Native Core & Privacy Schematic Shader
 * 0: Akar & Kait   — Ed25519 signature barrier + mount-namespace isolated lanes
 * 1: Saring & Padat — 34 ns XOR-8 DNS sinkhole sieve + F2FS ZSTD block compaction
 * 2: Laras & Tabir  — Minimalist OKLab / Tabir sensor & draggable coordinate shield
 */
const PRIVACY_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vLocalPx;
in vec2 vSizePx;

uniform float uTime;
uniform float uChapter;    // continuous 0.0 .. 2.0
uniform vec2 uVirtualPin;  // normalized 0..1 interactive coordinate pin
uniform vec4 uSurfaceLow;
uniform vec4 uSurfaceHigh;
uniform vec4 uPrimary;
uniform vec4 uPrimaryContainer;
uniform vec4 uTertiary;
uniform vec4 uError;
uniform vec4 uOutlineVar;
uniform vec4 uOnPrimary;

out vec4 fragColor;

float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// 0: Akar & Kait — Ed25519 barrier guarding 3 isolated mount-namespace / ART lanes
vec3 renderAkarKait(vec2 p) {
  vec3 col = uSurfaceLow.rgb;

  float vault = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(0.20, 0.0), vec2(0.26, 0.34), 0.04));
  col = mix(col, uSurfaceHigh.rgb, vault);

  for (int i = 0; i < 3; i++) {
    float ly = (float(i) - 1.0) * 0.175;
    float lane = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(0.20, ly), vec2(0.20, 0.048), 0.020));
    col = mix(col, uPrimaryContainer.rgb, lane * 0.85);

    float px = mix(-0.48, 0.38, fract(uTime * 0.28 + float(i) * 0.33));
    float pkt = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(px, ly), vec2(0.028, 0.012), 0.008));
    col = mix(col, uPrimary.rgb, pkt);
  }

  // Crisp Ed25519 signature barrier
  float shield = sdBox(p - vec2(-0.08, 0.0), vec2(0.014, 0.36), 0.010);
  col = mix(col, uPrimary.rgb, 1.0 - smoothstep(-0.003, 0.003, shield));

  // Unverified requests cleanly rejected before barrier
  for (int i = 0; i < 2; i++) {
    float ph = fract(uTime * 0.40 + float(i) * 0.5);
    float by = (i == 0 ? 0.25 : -0.25);
    float bx = ph < 0.5 ? mix(-0.56, -0.12, ph * 2.0) : mix(-0.12, -0.44, (ph - 0.5) * 2.0);
    float dotM = 1.0 - smoothstep(-0.003, 0.003, length(p - vec2(bx, by)) - 0.018);
    col = mix(col, uError.rgb, dotM * 0.88);
  }

  return col;
}

// 1: Saring & Padat — Top: 34 ns XOR-8 DNS sinkhole sieve | Bottom: Adaptive F2FS ZSTD compaction
vec3 renderSaringPadat(vec2 p) {
  vec3 col = uSurfaceLow.rgb;

  // Top half: Saring XOR-8 DNS filter bar
  float sieve = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(0.08, 0.19), vec2(0.014, 0.16), 0.008));
  col = mix(col, uTertiary.rgb, sieve * 0.9);
  for (int i = 0; i < 4; i++) {
    float fy = 0.07 + float(i) * 0.08;
    bool blocked = (i == 1 || i == 3);
    float t = fract(uTime * 0.45 + float(i) * 0.25);
    float fx = blocked ? mix(-0.48, 0.05, min(t * 1.4, 1.0)) : mix(-0.48, 0.52, t);
    float a = blocked ? (1.0 - smoothstep(0.7, 1.0, t)) : 1.0;
    float dP = (1.0 - smoothstep(-0.003, 0.003, length(p - vec2(fx, fy)) - 0.015)) * a;
    col = mix(col, blocked ? uError.rgb : uPrimary.rgb, dP);
  }

  // Subtle horizontal divider
  float div = 1.0 - smoothstep(0.001, 0.003, abs(p.y + 0.02));
  col = mix(col, uOutlineVar.rgb, div * 0.5);

  // Bottom half: Padat F2FS ZSTD block compaction
  float comp = 0.5 + 0.5 * sin(uTime * 0.85);
  for (int r = 0; r < 2; r++) {
    for (int c = 0; c < 8; c++) {
      float lx = -0.48 + float(c) * 0.135;
      float tx = -0.48 + float(c) * 0.086;
      float bx = mix(lx, tx, smoothstep(0.15, 0.85, comp));
      float by = -0.14 - float(r) * 0.095;
      float bw = mix(0.048, 0.036, comp);
      float blk = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(bx, by), vec2(bw, 0.028), 0.010));
      col = mix(col, mix(uPrimaryContainer.rgb, uPrimary.rgb, float(c) * 0.08 + comp * 0.35), blk);
    }
  }

  return col;
}

// 2: Laras & Tabir — Minimalist coordinate grid with sealed real position + draggable virtual pin
vec3 renderLarasTabir(vec2 p, float aspect) {
  vec3 col = uSurfaceLow.rgb;

  // Ultra-fine cartographic grid
  vec2 g = abs(fract(p * 6.0 + 0.5) - 0.5) / 6.0;
  float gridLine = 1.0 - smoothstep(0.001, 0.0025, min(g.x, g.y));
  col = mix(col, uOutlineVar.rgb, gridLine * 0.28);

  // Sealed real sensor / location ring (lower-left, restrained radius)
  vec2 realPos = vec2(-0.28, -0.14);
  float sealFill = 1.0 - smoothstep(-0.003, 0.003, length(p - realPos) - 0.095);
  col = mix(col, uError.rgb, sealFill * 0.09);
  float sealRing = abs(length(p - realPos) - 0.095) - 0.004;
  col = mix(col, uError.rgb, (1.0 - smoothstep(-0.002, 0.002, sealRing)) * 0.72);
  float realDot = 1.0 - smoothstep(-0.002, 0.002, length(p - realPos) - 0.014);
  col = mix(col, uError.rgb, realDot * 0.9);

  // Draggable virtual coordinate pin
  vec2 vPin = (uVirtualPin - 0.5) * vec2(aspect, -1.0);
  vPin = clamp(vPin, vec2(-aspect * 0.42, -0.38), vec2(aspect * 0.42, 0.38));

  float dPin = length(p - vPin);
  float pingR = fract(uTime * 0.38) * 0.20;
  float ping = exp(-pow((dPin - pingR) * 44.0, 2.0)) * (1.0 - pingR / 0.20);
  col = mix(col, uPrimary.rgb, ping * 0.65);

  float crossH = 1.0 - smoothstep(0.001, 0.0025, abs(p.y - vPin.y));
  float crossV = 1.0 - smoothstep(0.001, 0.0025, abs(p.x - vPin.x));
  col = mix(col, uPrimary.rgb, max(crossH, crossV) * 0.22);

  float pinOuter = 1.0 - smoothstep(-0.003, 0.003, dPin - 0.032);
  float pinCore = 1.0 - smoothstep(-0.002, 0.002, dPin - 0.013);
  col = mix(col, uPrimary.rgb, pinOuter);
  col = mix(col, uOnPrimary.rgb, pinCore);

  return col;
}

void main() {
  vec2 halfSize = vSizePx * 0.5;
  vec2 local = vLocalPx - halfSize;
  float boxD = sdBox(local, halfSize - vec2(1.0), 28.0);
  float aa = max(fwidth(boxD), 0.75);
  float mask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, boxD);
  if (mask <= 0.002) discard;

  float aspect = vSizePx.x / max(1.0, vSizePx.y);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  p.y = -p.y;

  float c = clamp(uChapter, 0.0, 2.0);
  vec3 col;
  if (c < 1.0) {
    col = mix(renderAkarKait(p), renderSaringPadat(p), smoothstep(0.0, 1.0, c));
  } else {
    col = mix(renderSaringPadat(p), renderLarasTabir(p, aspect), smoothstep(0.0, 1.0, c - 1.0));
  }

  float border = clamp((1.0 - smoothstep(-aa * 0.5, aa * 0.5, boxD)) - (1.0 - smoothstep(-aa * 0.5, aa * 0.5, boxD + 1.2)), 0.0, 1.0);
  col = mix(col, uOutlineVar.rgb, border * 0.65);

  fragColor = vec4(col, mask);
}
`;

export class PrivacySchematicRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly loc: Record<string, WebGLUniformLocation | null>;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, RECT_QUAD_VS, PRIVACY_FS, 'privacy-schematic');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create PrivacySchematic VAO');
    this.vao = vao;

    this.loc = {
      uViewport: gl.getUniformLocation(this.program, 'uViewport'),
      uRect: gl.getUniformLocation(this.program, 'uRect'),
      uTime: gl.getUniformLocation(this.program, 'uTime'),
      uChapter: gl.getUniformLocation(this.program, 'uChapter'),
      uVirtualPin: gl.getUniformLocation(this.program, 'uVirtualPin'),
      uSurfaceLow: gl.getUniformLocation(this.program, 'uSurfaceLow'),
      uSurfaceHigh: gl.getUniformLocation(this.program, 'uSurfaceHigh'),
      uPrimary: gl.getUniformLocation(this.program, 'uPrimary'),
      uPrimaryContainer: gl.getUniformLocation(this.program, 'uPrimaryContainer'),
      uTertiary: gl.getUniformLocation(this.program, 'uTertiary'),
      uError: gl.getUniformLocation(this.program, 'uError'),
      uOutlineVar: gl.getUniformLocation(this.program, 'uOutlineVar'),
      uOnPrimary: gl.getUniformLocation(this.program, 'uOnPrimary'),
    };
  }

  public render(
    rect: Rect,
    viewportW: number,
    viewportH: number,
    timeSec: number,
    chapterFloat: number,
    pinX: number,
    pinY: number,
    p: M3Palette,
  ): number {
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.loc.uViewport, viewportW, viewportH);
    gl.uniform4f(this.loc.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.uniform1f(this.loc.uTime, timeSec);
    gl.uniform1f(this.loc.uChapter, chapterFloat);
    gl.uniform2f(this.loc.uVirtualPin, pinX, pinY);
    gl.uniform4fv(this.loc.uSurfaceLow, p.surfaceContainerLow);
    gl.uniform4fv(this.loc.uSurfaceHigh, p.surfaceContainerHigh);
    gl.uniform4fv(this.loc.uPrimary, p.primary);
    gl.uniform4fv(this.loc.uPrimaryContainer, p.primaryContainer);
    gl.uniform4fv(this.loc.uTertiary, p.tertiary);
    gl.uniform4fv(this.loc.uError, p.error);
    gl.uniform4fv(this.loc.uOutlineVar, p.outlineVariant);
    gl.uniform4fv(this.loc.uOnPrimary, p.onPrimary);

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
