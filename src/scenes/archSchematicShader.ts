import { createProgram, RECT_QUAD_VS } from '../engine/glUtils';
import { M3Palette } from '../engine/m3Color';
import { Rect } from '../engine/layout';

/**
 * Act 2: framefx Vulkan/GLES Pipeline Schematic Shader
 * Smoothly morphs across the 4 real libframefx.so / lepasd stages:
 * 0: Lapis  — In-frame render-graph pass splitter (Scene S, Depth D, Velocity V, isolated UI pass)
 * 1: Luwes  — HUD-clean 2x/4x frame generation (optical-flow warp on 3D scene while HUD stays crisp)
 * 2: Kelir  — Scene-only depth-aware ReShade & 3D LUT sweep cleanly underneath the UI layer
 * 3: Lepas  — External FPS cap unlocker stepping frame pacing cleanly from 60 Hz up to 120 Hz lock
 */
const ARCH_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vLocalPx;
in vec2 vSizePx;

uniform float uTime;
uniform float uChapter;     // continuous 0.0 .. 3.0
uniform vec2 uImpulseUv;
uniform float uImpulseAge;
uniform vec4 uSurfaceLow;
uniform vec4 uSurfaceHigh;
uniform vec4 uPrimary;
uniform vec4 uPrimaryContainer;
uniform vec4 uSecondary;
uniform vec4 uTertiary;
uniform vec4 uError;
uniform vec4 uOutlineVar;
uniform vec4 uOnSurface;

out vec4 fragColor;

float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

// 0: Lapis — 4 cleanly separated render-graph planes (Scene S, Depth D, Velocity V, Native UI)
vec3 renderLapis(vec2 p) {
  vec3 col = uSurfaceLow.rgb;

  // Fine calibration hairline cross
  float cx = 1.0 - smoothstep(0.001, 0.0025, abs(p.x));
  float cy = 1.0 - smoothstep(0.001, 0.0025, abs(p.y));
  col = mix(col, uOutlineVar.rgb, max(cx, cy) * 0.22);

  // Perspective-sheared render pass layers fanning out cleanly along diagonal
  float spread = 0.088 + 0.012 * sin(uTime * 1.1);
  for (int i = 0; i < 4; i++) {
    float fi = float(i) - 1.5;
    vec2 off = vec2(fi * spread * 1.35, fi * spread * 0.72);
    vec2 q = p - off;
    // Slight architectural isometric skew
    q.x += q.y * 0.18;

    float dCard = sdBox(q, vec2(0.24, 0.17), 0.028);
    float aa = max(fwidth(dCard), 0.003);
    float fill = 1.0 - smoothstep(-aa, aa, dCard);
    float border = clamp(fill - (1.0 - smoothstep(-aa, aa, dCard + 0.005)), 0.0, 1.0);

    vec3 layerCol = uSurfaceHigh.rgb;
    if (i == 0) {
      // Scene pass (S): soft depth terrain contour
      float ridge = smoothstep(-0.02, 0.02, q.y + 0.03 * sin(q.x * 16.0));
      layerCol = mix(uSurfaceHigh.rgb, uPrimaryContainer.rgb, 0.55 * (1.0 - ridge));
    } else if (i == 1) {
      // Depth pass (D): clean tonal depth ramp bands
      float bands = fract((q.x + 0.24) * 5.0);
      layerCol = mix(uSurfaceLow.rgb, uPrimary.rgb, smoothstep(0.0, 1.0, (q.x + 0.24) * 1.8) * (0.45 + 0.12 * bands));
    } else if (i == 2) {
      // Velocity pass (V): clean motion vector ticks
      vec2 cell = fract(q * 11.0) - 0.5;
      float vecLine = 1.0 - smoothstep(0.025, 0.055, sdSegment(cell, vec2(-0.22, -0.06), vec2(0.22, 0.06)));
      layerCol = mix(uSurfaceHigh.rgb, uTertiary.rgb, vecLine * 0.85);
    } else {
      // Top Native UI / HUD pass: crisp unwarped HUD bars
      float topHud = 1.0 - smoothstep(-0.003, 0.003, sdBox(q - vec2(-0.11, 0.11), vec2(0.085, 0.015), 0.007));
      float miniMap = 1.0 - smoothstep(-0.003, 0.003, sdBox(q - vec2(0.14, 0.08), vec2(0.042, 0.042), 0.010));
      layerCol = mix(uSurfaceLow.rgb, uPrimary.rgb, max(topHud, miniMap) * 0.92);
    }

    col = mix(col, layerCol, fill * (i == 3 ? 0.92 : 0.88));
    col = mix(col, i == 3 ? uPrimary.rgb : uOutlineVar.rgb, border * (i == 3 ? 0.95 : 0.75));
  }

  return col;
}

// 1: Luwes — HUD-clean Frame Generation (Frame N -> Synthesized N+0.5 -> Frame N+1 with static sharp HUD)
vec3 renderLuwes(vec2 p) {
  vec3 col = uSurfaceLow.rgb;

  // 3 sequential frame cards: Real N (left), Luwes Synthesized N+0.5 (center, elevated), Real N+1 (right)
  float anim = 0.5 + 0.5 * sin(uTime * 1.5);
  for (int i = 0; i < 3; i++) {
    float cx = (float(i) - 1.0) * 0.41;
    bool isGen = (i == 1);
    vec2 q = p - vec2(cx, 0.0);
    vec2 halfB = isGen ? vec2(0.175, 0.28) : vec2(0.155, 0.24);
    float dBox = sdBox(q, halfB, 0.028);
    float aa = max(fwidth(dBox), 0.003);
    float mask = 1.0 - smoothstep(-aa, aa, dBox);
    float border = clamp(mask - (1.0 - smoothstep(-aa, aa, dBox + 0.005)), 0.0, 1.0);

    // Moving 3D object interpolated smoothly across N -> N+0.5 -> N+1
    float objX = mix(-0.065, 0.065, float(i) * 0.5) + (anim - 0.5) * 0.05;
    float objY = -0.02 + 0.03 * sin(float(i) * 1.1 + uTime * 1.5);
    float obj = 1.0 - smoothstep(-0.004, 0.004, length(q - vec2(objX, objY)) - 0.048);

    // Optical-flow guide streak in the synthesized frame
    float trail = isGen ? (1.0 - smoothstep(-0.004, 0.004, sdSegment(q, vec2(objX - 0.07, objY), vec2(objX, objY)) - 0.012)) * 0.45 : 0.0;

    // Static, razor-sharp HUD bar at top of every frame (zero motion warp!)
    float hud = 1.0 - smoothstep(-0.003, 0.003, sdBox(q - vec2(0.0, halfB.y - 0.055), vec2(halfB.x - 0.045, 0.016), 0.008));

    vec3 inner = isGen ? uPrimaryContainer.rgb : uSurfaceHigh.rgb;
    inner = mix(inner, uTertiary.rgb, trail);
    inner = mix(inner, uPrimary.rgb, obj * 0.90);
    inner = mix(inner, uOnSurface.rgb, hud * 0.92);

    col = mix(col, inner, mask);
    col = mix(col, isGen ? uPrimary.rgb : uOutlineVar.rgb, border);
  }

  return col;
}

// 2: Kelir — Scene-only Depth ReShade & 3D LUT grading wipe under an untouched UI overlay
vec3 renderKelir(vec2 p) {
  vec3 col = uSurfaceLow.rgb;

  // Viewport frame
  float frameD = sdBox(p, vec2(0.56, 0.34), 0.032);
  float aa = max(fwidth(frameD), 0.003);
  float inFrame = 1.0 - smoothstep(-aa, aa, frameD);
  float border = clamp(inFrame - (1.0 - smoothstep(-aa, aa, frameD + 0.005)), 0.0, 1.0);

  // Sweeping before/after Kelir grading divider
  float splitX = sin(uTime * 0.75) * 0.34;
  float graded = smoothstep(splitX - 0.008, splitX + 0.008, p.x);

  // Procedural 3D scene geometry (layered architectural planes + focal sphere)
  float horizon = 0.04 + 0.055 * sin(p.x * 5.0) + 0.025 * cos(p.x * 11.0);
  float terrain = 1.0 - smoothstep(-0.004, 0.004, p.y - horizon);
  float sphere = 1.0 - smoothstep(-0.004, 0.004, length(p - vec2(0.02, 0.06)) - 0.145);

  // Raw ungraded scene (flat neutral) vs Kelir depth-graded scene (ACES + GTAO + warm/cool depth)
  vec3 rawScene = mix(uSurfaceLow.rgb, uSurfaceHigh.rgb, terrain * 0.7 + sphere * 0.5);
  vec3 gradedScene = mix(uPrimaryContainer.rgb * 0.85, uPrimary.rgb, terrain * 0.55);
  gradedScene = mix(gradedScene, uTertiary.rgb, sphere * 0.88);
  // Subtle depth AO ring around sphere in graded side
  float gtao = exp(-abs(length(p - vec2(0.02, 0.06)) - 0.155) * 26.0);
  gradedScene = mix(gradedScene, uSurfaceLow.rgb, gtao * 0.45);

  vec3 scene = mix(rawScene, gradedScene, graded);

  // Crisp Kelir split hairline
  float splitLine = 1.0 - smoothstep(0.002, 0.005, abs(p.x - splitX));
  scene = mix(scene, uOnSurface.rgb, splitLine * 0.85);

  // Native HUD elements rendered cleanly ABOVE both raw & graded halves (untouched by LUT!)
  float hudL = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(-0.34, 0.24), vec2(0.14, 0.024), 0.012));
  float hudR = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2( 0.38, 0.24), vec2(0.10, 0.024), 0.012));
  scene = mix(scene, uOnSurface.rgb, max(hudL, hudR) * 0.90);

  col = mix(col, scene, inFrame);
  col = mix(col, uOutlineVar.rgb, border * 0.8);
  return col;
}

// 3: Lepas — External 60 FPS cap unlocked smoothly to 120 Hz panel refresh cadence
vec3 renderLepas(vec2 p) {
  vec3 col = uSurfaceLow.rgb;

  // Baseline frame-time reference rails (16.6ms top, 8.3ms bottom)
  float rail60 = 1.0 - smoothstep(0.001, 0.003, abs(p.y - 0.16));
  float rail120 = 1.0 - smoothstep(0.001, 0.003, abs(p.y + 0.16));
  col = mix(col, uOutlineVar.rgb, max(rail60, rail120) * 0.45);

  // Left half: capped 60 Hz wider ticks | Right half: Lepas unlocked 120 Hz tight uniform cadence
  float unlockGate = smoothstep(-0.05, 0.05, p.x);

  // Upper 60 Hz capped pulse bars (left)
  for (int i = 0; i < 5; i++) {
    float x = -0.54 + fract(float(i) * 0.20 + uTime * 0.22) * 0.50;
    float bar = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(x, 0.16), vec2(0.012, 0.075), 0.006));
    col = mix(col, uOutlineVar.rgb, bar * (1.0 - unlockGate) * 0.85);
  }

  // Lower 120 Hz panel-rate locked cadence bars (right — 2x density, steady height)
  for (int i = 0; i < 10; i++) {
    float x = 0.04 + fract(float(i) * 0.10 + uTime * 0.38) * 0.52;
    float bar = 1.0 - smoothstep(-0.003, 0.003, sdBox(p - vec2(x, -0.16), vec2(0.008, 0.088), 0.005));
    col = mix(col, uPrimary.rgb, bar * unlockGate * 0.92);
  }

  // Smooth step transition curve connecting 16.6ms (left) down to 8.3ms (right)
  float curveY = mix(0.16, -0.16, smoothstep(-0.14, 0.14, p.x));
  float slope = -0.32 * 4.5 * exp(-pow(p.x * 8.0, 2.0));
  float dist = abs(p.y - curveY) / sqrt(1.0 + slope * slope);
  float trace = 1.0 - smoothstep(0.005, 0.011, dist);
  col = mix(col, mix(uOutlineVar.rgb, uPrimary.rgb, unlockGate), trace);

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

  float c = clamp(uChapter, 0.0, 3.0);
  vec3 col;
  if (c < 1.0) {
    col = mix(renderLapis(p), renderLuwes(p), smoothstep(0.0, 1.0, c));
  } else if (c < 2.0) {
    col = mix(renderLuwes(p), renderKelir(p), smoothstep(0.0, 1.0, c - 1.0));
  } else {
    col = mix(renderKelir(p), renderLepas(p), smoothstep(0.0, 1.0, c - 2.0));
  }

  // Subtle interactive ripple if user clicks schematic
  if (uImpulseAge < 1.6) {
    vec2 impP = (uImpulseUv - 0.5) * vec2(aspect, -1.0);
    float d = length(p - impP);
    float ring = exp(-pow((d - uImpulseAge * 0.7) * 36.0, 2.0)) * exp(-uImpulseAge * 2.5);
    col = mix(col, uPrimary.rgb, ring * 0.45);
  }

  float border = clamp((1.0 - smoothstep(-aa * 0.5, aa * 0.5, boxD)) - (1.0 - smoothstep(-aa * 0.5, aa * 0.5, boxD + 1.2)), 0.0, 1.0);
  col = mix(col, uOutlineVar.rgb, border * 0.65);

  fragColor = vec4(col, mask);
}
`;

export class ArchSchematicRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly loc: Record<string, WebGLUniformLocation | null>;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, RECT_QUAD_VS, ARCH_FS, 'arch-schematic');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create ArchSchematic VAO');
    this.vao = vao;

    this.loc = {
      uViewport: gl.getUniformLocation(this.program, 'uViewport'),
      uRect: gl.getUniformLocation(this.program, 'uRect'),
      uTime: gl.getUniformLocation(this.program, 'uTime'),
      uChapter: gl.getUniformLocation(this.program, 'uChapter'),
      uImpulseUv: gl.getUniformLocation(this.program, 'uImpulseUv'),
      uImpulseAge: gl.getUniformLocation(this.program, 'uImpulseAge'),
      uSurfaceLow: gl.getUniformLocation(this.program, 'uSurfaceLow'),
      uSurfaceHigh: gl.getUniformLocation(this.program, 'uSurfaceHigh'),
      uPrimary: gl.getUniformLocation(this.program, 'uPrimary'),
      uPrimaryContainer: gl.getUniformLocation(this.program, 'uPrimaryContainer'),
      uSecondary: gl.getUniformLocation(this.program, 'uSecondary'),
      uTertiary: gl.getUniformLocation(this.program, 'uTertiary'),
      uError: gl.getUniformLocation(this.program, 'uError'),
      uOutlineVar: gl.getUniformLocation(this.program, 'uOutlineVar'),
      uOnSurface: gl.getUniformLocation(this.program, 'uOnSurface'),
    };
  }

  public render(
    rect: Rect,
    viewportW: number,
    viewportH: number,
    timeSec: number,
    chapterFloat: number,
    impulseUvX: number,
    impulseUvY: number,
    impulseAge: number,
    p: M3Palette,
  ): number {
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.loc.uViewport, viewportW, viewportH);
    gl.uniform4f(this.loc.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.uniform1f(this.loc.uTime, timeSec);
    gl.uniform1f(this.loc.uChapter, chapterFloat);
    gl.uniform2f(this.loc.uImpulseUv, impulseUvX, impulseUvY);
    gl.uniform1f(this.loc.uImpulseAge, impulseAge);
    gl.uniform4fv(this.loc.uSurfaceLow, p.surfaceContainerLow);
    gl.uniform4fv(this.loc.uSurfaceHigh, p.surfaceContainerHigh);
    gl.uniform4fv(this.loc.uPrimary, p.primary);
    gl.uniform4fv(this.loc.uPrimaryContainer, p.primaryContainer);
    gl.uniform4fv(this.loc.uSecondary, p.secondary);
    gl.uniform4fv(this.loc.uTertiary, p.tertiary);
    gl.uniform4fv(this.loc.uError, p.error);
    gl.uniform4fv(this.loc.uOutlineVar, p.outlineVariant);
    gl.uniform4fv(this.loc.uOnSurface, p.onSurface);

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
