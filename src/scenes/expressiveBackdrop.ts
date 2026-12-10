import { createProgram, FULLSCREEN_QUAD_VS } from '../engine/glUtils';
import { M3Palette } from '../engine/m3Color';

/**
 * PixelOS-inspired, richer Google Material 3 Expressive Dynamic Kinetic Backdrop (WebGL2).
 * Renders crisp, bold, sculptural organic 4-corner fluid shapes (morphing botanical blobs,
 * secondary layered tonal silhouettes, and delicate architectural contour echoes) driven purely
 * by the active Nusantara OKLab Material You palette, scroll parallax, pointer drift, and tab.
 * Zero blurry AI gradients, zero dark neon glow, zero dot-grid slop.
 */
const EXPRESSIVE_BACKDROP_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform float uScrollY;
uniform vec2 uPointer;      // normalized 0..1
uniform float uTabIndex;    // 0=home, 1=features, 2=devices, 3=team
uniform float uIsDark;
uniform vec4 uSurface;
uniform vec4 uSurfaceLowest;
uniform vec4 uSurfaceLow;
uniform vec4 uSurfaceCont;
uniform vec4 uPrimaryCont;
uniform vec4 uSecondaryCont;
uniform vec4 uTertiaryCont;
uniform vec4 uOutlineVar;

out vec4 fragColor;

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Smooth organic fluid pebble / PixelOS Material You corner blob (multi-harmonic polar SDF)
float sdOrganicBlob(vec2 p, vec2 stretch, float baseR, float amp1, float amp2, float phase, float t) {
  vec2 q = p / stretch;
  float a = atan(q.y, q.x);
  float r = baseR
    + amp1 * sin(2.0 * a + phase + t * 0.65)
    + amp2 * cos(3.0 * a - phase * 1.3 - t * 0.48)
    + (amp2 * 0.42) * sin(5.0 * a + t * 0.32);
  return (length(q) - r) * min(stretch.x, stretch.y);
}

// Smooth 8-scallop Material 3 Expressive botanical accent form
float sdBotanical(vec2 p, float r, float lobes, float amp, float phase) {
  float a = atan(p.y, p.x) + phase;
  return length(p) - (r + amp * cos(lobes * a));
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  float aspect = res.x / res.y;
  // Top-down aspect-corrected coordinates centered at (0, 0): -Y is TOP, +Y is BOTTOM
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  vec2 ptr = (uPointer - 0.5) * vec2(aspect, 1.0);
  float scrollP = uScrollY * 0.00038;
  float t = uTime * 0.28;
  float tabPhase = uTabIndex * 1.15;

  // Clean Material You base surface
  vec3 col = uSurface.rgb;
  float darkScale = uIsDark > 0.5 ? 0.46 : 1.0;

  // ---- 1. TOP-RIGHT SCULPTURAL SWEEP (PixelOS-style bright elevated organic wave framing the 3D phone) ----
  vec2 trCenter = vec2(aspect * 0.52, -0.18)
                + vec2(0.03 * cos(t * 0.4 + tabPhase), 0.04 * sin(t * 0.35) - mod(scrollP * 0.22, 0.25))
                - ptr * 0.022;
  float dTR = sdOrganicBlob(
    rot2(-0.18 + 0.05 * sin(t * 0.3)) * (p - trCenter),
    vec2(0.82, 1.35),
    0.38,
    0.055,
    0.038,
    0.8 + tabPhase,
    t
  );
  float aaTR = max(fwidth(dTR), 0.0022);
  float mTR = 1.0 - smoothstep(-aaTR, aaTR, dTR);
  vec3 trCol = uIsDark > 0.5 ? uSurfaceCont.rgb : uSurfaceLowest.rgb;
  col = mix(col, trCol, mTR * (uIsDark > 0.5 ? 0.72 : 0.92));

  // Subtle architectural echo contour hugging the Top-Right wave
  float dTRLine = abs(dTR + 0.028) - 0.0014;
  float mTRLine = 1.0 - smoothstep(-aaTR, aaTR, dTRLine);
  col = mix(col, uOutlineVar.rgb, mTRLine * (uIsDark > 0.5 ? 0.24 : 0.30));

  // ---- 2. TOP-LEFT WARM / TERTIARY ORGANIC CORNER BLOB (Multi-layered complex Material Expressive) ----
  vec2 tlCenter = vec2(-aspect * 0.47, -0.46)
                + vec2(0.025 * sin(t * 0.42 + tabPhase), 0.025 * cos(t * 0.36))
                - ptr * 0.028;
  float dTLOuter = sdOrganicBlob(
    rot2(0.32 + 0.08 * sin(t * 0.35 + tabPhase)) * (p - tlCenter),
    vec2(1.22, 0.96),
    0.34,
    0.048,
    0.032,
    0.4 + tabPhase,
    t
  );
  float aaTL = max(fwidth(dTLOuter), 0.0022);
  float mTLOuter = 1.0 - smoothstep(-aaTL, aaTL, dTLOuter);
  col = mix(col, uTertiaryCont.rgb, mTLOuter * (uIsDark > 0.5 ? 0.34 : 0.78));

  // Secondary overlapping scalloped botanical layer nested inside Top-Left corner for richer complexity
  float dTLInner = sdBotanical(
    p - (tlCenter + vec2(-0.07, -0.05)),
    0.26,
    8.0,
    0.022,
    t * 0.25 + scrollP * 0.4 + tabPhase
  );
  float mTLInner = 1.0 - smoothstep(-aaTL, aaTL, dTLInner);
  col = mix(col, mix(uTertiaryCont.rgb, uPrimaryCont.rgb, 0.45), mTLInner * (uIsDark > 0.5 ? 0.26 : 0.52));

  // Crisp tonal contour arc sweeping past Top-Left blob
  float dTLArc = abs(dTLOuter - 0.042) - 0.0013;
  float mTLArc = 1.0 - smoothstep(-aaTL, aaTL, dTLArc);
  col = mix(col, uOutlineVar.rgb, mTLArc * (uIsDark > 0.5 ? 0.24 : 0.34));

  // ---- 3. BOTTOM-LEFT ORGANIC SECONDARY CONTOUR (Warm olive/slate sculptural counterweight) ----
  vec2 blCenter = vec2(-aspect * 0.48, 0.46)
                + vec2(0.028 * cos(t * 0.38), -0.03 * sin(t * 0.44 + tabPhase) + sin(scrollP) * 0.08)
                + ptr * 0.024;
  float dBL = sdOrganicBlob(
    rot2(-0.42 + 0.07 * cos(t * 0.32)) * (p - blCenter),
    vec2(1.05, 1.18),
    0.32,
    0.046,
    0.030,
    2.1 + tabPhase,
    t * 0.9
  );
  float aaBL = max(fwidth(dBL), 0.0022);
  float mBL = 1.0 - smoothstep(-aaBL, aaBL, dBL);
  col = mix(col, uSecondaryCont.rgb, mBL * (uIsDark > 0.5 ? 0.38 : 0.86));

  // Layered inner organic wave inside Bottom-Left blob
  float dBLInner = sdOrganicBlob(
    rot2(0.25 - 0.08 * sin(t * 0.36)) * (p - (blCenter + vec2(-0.08, 0.07))),
    vec2(0.95, 1.05),
    0.22,
    0.035,
    0.022,
    3.6,
    t * 1.1
  );
  float mBLInner = 1.0 - smoothstep(-aaBL, aaBL, dBLInner);
  col = mix(col, uSurfaceCont.rgb, mBLInner * (uIsDark > 0.5 ? 0.36 : 0.48));

  // ---- 4. BOTTOM-RIGHT VIBRANT PRIMARY CONTAINER BLOB + BOTANICAL RING (Anchors right column) ----
  vec2 brCenter = vec2(aspect * 0.44, 0.47)
                + vec2(-0.03 * sin(t * 0.40 + tabPhase), 0.026 * cos(t * 0.34) - sin(scrollP * 0.8) * 0.07)
                + ptr * 0.026;
  float dBROuter = sdOrganicBlob(
    rot2(0.46 + 0.06 * sin(t * 0.33 + tabPhase)) * (p - brCenter),
    vec2(1.18, 1.04),
    0.36,
    0.052,
    0.034,
    4.2 + tabPhase,
    t * 0.95
  );
  float aaBR = max(fwidth(dBROuter), 0.0022);
  float mBROuter = 1.0 - smoothstep(-aaBR, aaBR, dBROuter);
  col = mix(col, uPrimaryCont.rgb, mBROuter * (uIsDark > 0.5 ? 0.34 : 0.84));

  // Delicate secondary translucent botanical petal overlapping Bottom-Right edge
  float dBRPetal = sdBotanical(
    p - (brCenter + vec2(-0.14, 0.08)),
    0.21,
    6.0,
    0.026,
    -t * 0.28 + tabPhase
  );
  float mBRPetal = 1.0 - smoothstep(-aaBR, aaBR, dBRPetal);
  col = mix(col, uSecondaryCont.rgb, mBRPetal * (uIsDark > 0.5 ? 0.24 : 0.42));

  // Crisp subtle orbital contour line around Bottom-Right sculptural form
  float dBRArc = abs(dBROuter - 0.036) - 0.0013;
  float mBRArc = 1.0 - smoothstep(-aaBR, aaBR, dBRArc);
  col = mix(col, uOutlineVar.rgb, mBRArc * (uIsDark > 0.5 ? 0.24 : 0.34));

  // ---- 5. SUBTLE ARCHITECTURAL CENTER-CANVAS DEPTH RIBBON (Complex without cluttering text) ----
  float sweepY = -0.02 + 0.08 * sin(p.x * 1.9 + t * 0.45 + tabPhase) + 0.035 * cos(p.x * 3.4 - scrollP * 1.2);
  float dRibbon = abs(p.y - sweepY) - 0.0011;
  float aaRib = max(fwidth(p.y - sweepY), 0.0020);
  float ribFade = smoothstep(aspect * 0.55, aspect * 0.12, abs(p.x));
  float mRib = (1.0 - smoothstep(-aaRib, aaRib, dRibbon)) * ribFade;
  col = mix(col, uOutlineVar.rgb, mRib * 0.22 * darkScale);

  fragColor = vec4(col, 1.0);
}
`;

export class ExpressiveBackdropRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly loc: Record<string, WebGLUniformLocation | null>;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, FULLSCREEN_QUAD_VS, EXPRESSIVE_BACKDROP_FS, 'expressive-backdrop');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create ExpressiveBackdrop VAO');
    this.vao = vao;

    this.loc = {
      uResolution: gl.getUniformLocation(this.program, 'uResolution'),
      uTime: gl.getUniformLocation(this.program, 'uTime'),
      uScrollY: gl.getUniformLocation(this.program, 'uScrollY'),
      uPointer: gl.getUniformLocation(this.program, 'uPointer'),
      uTabIndex: gl.getUniformLocation(this.program, 'uTabIndex'),
      uIsDark: gl.getUniformLocation(this.program, 'uIsDark'),
      uSurface: gl.getUniformLocation(this.program, 'uSurface'),
      uSurfaceLowest: gl.getUniformLocation(this.program, 'uSurfaceLowest'),
      uSurfaceLow: gl.getUniformLocation(this.program, 'uSurfaceLow'),
      uSurfaceCont: gl.getUniformLocation(this.program, 'uSurfaceCont'),
      uPrimaryCont: gl.getUniformLocation(this.program, 'uPrimaryCont'),
      uSecondaryCont: gl.getUniformLocation(this.program, 'uSecondaryCont'),
      uTertiaryCont: gl.getUniformLocation(this.program, 'uTertiaryCont'),
      uOutlineVar: gl.getUniformLocation(this.program, 'uOutlineVar'),
    };
  }

  public render(
    viewportW: number,
    viewportH: number,
    timeSec: number,
    scrollY: number,
    pointerNormX: number,
    pointerNormY: number,
    tabIndex: number,
    palette: M3Palette,
  ): number {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.useProgram(this.program);
    gl.uniform2f(this.loc.uResolution, viewportW, viewportH);
    gl.uniform1f(this.loc.uTime, timeSec);
    gl.uniform1f(this.loc.uScrollY, scrollY);
    gl.uniform2f(this.loc.uPointer, pointerNormX, pointerNormY);
    gl.uniform1f(this.loc.uTabIndex, tabIndex);
    gl.uniform1f(this.loc.uIsDark, palette.mode === 'dark' ? 1.0 : 0.0);
    gl.uniform4fv(this.loc.uSurface, palette.surface);
    gl.uniform4fv(this.loc.uSurfaceLowest, palette.surfaceContainerLowest);
    gl.uniform4fv(this.loc.uSurfaceLow, palette.surfaceContainerLow);
    gl.uniform4fv(this.loc.uSurfaceCont, palette.surfaceContainer);
    gl.uniform4fv(this.loc.uPrimaryCont, palette.primaryContainer);
    gl.uniform4fv(this.loc.uSecondaryCont, palette.secondaryContainer);
    gl.uniform4fv(this.loc.uTertiaryCont, palette.tertiaryContainer);
    gl.uniform4fv(this.loc.uOutlineVar, palette.outlineVariant);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    gl.enable(gl.BLEND);
    return 1;
  }

  public dispose(): void {
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
