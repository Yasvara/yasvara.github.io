import { createProgram, FULLSCREEN_QUAD_VS } from '../engine/glUtils';
import { M3Palette } from '../engine/m3Color';

/**
 * Dynamic Multi-Layer Parallax Material 3 Expressive Backdrop (WebGL2).
 * Inspired by Yasvara's `WallpaperParallax.kt` + PixelOS sculptural cleanliness:
 * - Far plane (0.45x parallax): expansive elevated tonal wave + ambient color pools
 * - Mid plane (1.00x parallax): 4-corner organic botanical blobs & rich seed-tinted silhouettes
 *   specifically calibrated so Kaca Liquid Glass / Prismatic Crown / HyperOS Frost visibly
 *   refracts, disperses, and frosts living color right behind every UI card & pill
 * - Near plane (1.75x parallax): sweeping architectural contour ribbons + floating luminous orbs
 * Zero dark neon glow, zero muddy noise, zero dot-grid slop.
 */
const EXPRESSIVE_BACKDROP_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform float uScrollY;
uniform vec2 uParallax;     // smoothed WallpaperParallax offset in [-1, 1]
uniform float uTabIndex;    // 0=home, 1=features, 2=devices, 3=team
uniform float uIsDark;
uniform vec4 uSurface;
uniform vec4 uSurfaceLowest;
uniform vec4 uSurfaceLow;
uniform vec4 uSurfaceCont;
uniform vec4 uPrimary;
uniform vec4 uPrimaryCont;
uniform vec4 uSecondaryCont;
uniform vec4 uTertiary;
uniform vec4 uTertiaryCont;
uniform vec4 uOutlineVar;

out vec4 fragColor;

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Smooth organic fluid pebble / Material You corner blob (multi-harmonic polar SDF)
float sdOrganicBlob(vec2 p, vec2 stretch, float baseR, float amp1, float amp2, float phase, float t) {
  vec2 q = p / stretch;
  float a = atan(q.y, q.x);
  float r = baseR
    + amp1 * sin(2.0 * a + phase + t * 0.68)
    + amp2 * cos(3.0 * a - phase * 1.3 - t * 0.52)
    + (amp2 * 0.42) * sin(5.0 * a + t * 0.36);
  return (length(q) - r) * min(stretch.x, stretch.y);
}

// Smooth N-lobe Material 3 Expressive botanical accent form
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

  // 3-plane WallpaperParallax displacement (far / mid / near)
  vec2 parFar  = uParallax * vec2(0.024 * aspect, 0.024);
  vec2 parMid  = uParallax * vec2(0.056 * aspect, 0.052);
  vec2 parNear = uParallax * vec2(0.098 * aspect, 0.088);

  float scrollP = uScrollY * 0.00042;
  float t = uTime * 0.36;
  float tabPhase = uTabIndex * 1.25;

  // Clean Material You base surface with subtle radial tonal depth
  vec3 col = uSurface.rgb;
  float darkScale = uIsDark > 0.5 ? 0.58 : 1.0;

  // ---- FAR PLANE (0.45x parallax): Soft ambient atmospheric pools for glass vibrancy ----
  vec2 farA = vec2(-aspect * 0.24, -0.22) - parFar + vec2(0.05 * sin(t * 0.45 + tabPhase), 0.04 * cos(t * 0.38));
  vec2 farB = vec2( aspect * 0.26,  0.24) + parFar * 0.9 + vec2(-0.04 * cos(t * 0.42), 0.05 * sin(t * 0.34 + tabPhase));
  float gA = exp(-dot(p - farA, p - farA) * 2.6);
  float gB = exp(-dot(p - farB, p - farB) * 2.4);
  col = mix(col, uTertiaryCont.rgb, gA * (uIsDark > 0.5 ? 0.26 : 0.34));
  col = mix(col, uPrimaryCont.rgb,  gB * (uIsDark > 0.5 ? 0.28 : 0.36));

  // ---- MID PLANE 1: TOP-RIGHT SCULPTURAL SWEEP (elevated organic wave framing hero / cards) ----
  vec2 trCenter = vec2(aspect * 0.50, -0.18)
                + vec2(0.036 * cos(t * 0.42 + tabPhase), 0.042 * sin(t * 0.36) - mod(scrollP * 0.24, 0.28))
                - parMid * 0.72;
  float dTR = sdOrganicBlob(
    rot2(-0.18 + 0.06 * sin(t * 0.32)) * (p - trCenter),
    vec2(0.86, 1.38),
    0.40,
    0.058,
    0.040,
    0.8 + tabPhase,
    t
  );
  float aaTR = max(fwidth(dTR), 0.0022);
  float mTR = 1.0 - smoothstep(-aaTR, aaTR, dTR);
  vec3 trCol = uIsDark > 0.5 ? uSurfaceCont.rgb : uSurfaceLowest.rgb;
  col = mix(col, trCol, mTR * (uIsDark > 0.5 ? 0.76 : 0.92));

  float dTRLine = abs(dTR + 0.028) - 0.0014;
  float mTRLine = 1.0 - smoothstep(-aaTR, aaTR, dTRLine);
  col = mix(col, uOutlineVar.rgb, mTRLine * (uIsDark > 0.5 ? 0.28 : 0.34));

  // ---- MID PLANE 2: TOP-LEFT TERTIARY ORGANIC CORNER BLOB + BOTANICAL CORE ----
  vec2 tlCenter = vec2(-aspect * 0.44, -0.42)
                + vec2(0.034 * sin(t * 0.46 + tabPhase), 0.030 * cos(t * 0.38))
                - parMid;
  float dTLOuter = sdOrganicBlob(
    rot2(0.32 + 0.09 * sin(t * 0.38 + tabPhase)) * (p - tlCenter),
    vec2(1.26, 1.00),
    0.36,
    0.050,
    0.034,
    0.4 + tabPhase,
    t
  );
  float aaTL = max(fwidth(dTLOuter), 0.0022);
  float mTLOuter = 1.0 - smoothstep(-aaTL, aaTL, dTLOuter);
  col = mix(col, uTertiaryCont.rgb, mTLOuter * (uIsDark > 0.5 ? 0.46 : 0.86));

  float dTLInner = sdBotanical(
    p - (tlCenter + vec2(-0.06, -0.04) - parNear * 0.25),
    0.27,
    8.0,
    0.024,
    t * 0.28 + scrollP * 0.45 + tabPhase
  );
  float mTLInner = 1.0 - smoothstep(-aaTL, aaTL, dTLInner);
  col = mix(col, mix(uTertiary.rgb, uPrimaryCont.rgb, 0.58), mTLInner * (uIsDark > 0.5 ? 0.34 : 0.46));

  float dTLArc = abs(dTLOuter - 0.042) - 0.0013;
  float mTLArc = 1.0 - smoothstep(-aaTL, aaTL, dTLArc);
  col = mix(col, uOutlineVar.rgb, mTLArc * (uIsDark > 0.5 ? 0.28 : 0.36));

  // ---- MID PLANE 3: BOTTOM-LEFT ORGANIC SECONDARY CONTOUR ----
  vec2 blCenter = vec2(-aspect * 0.45, 0.44)
                + vec2(0.032 * cos(t * 0.40), -0.034 * sin(t * 0.46 + tabPhase) + sin(scrollP) * 0.09)
                + parMid * 0.88;
  float dBL = sdOrganicBlob(
    rot2(-0.42 + 0.08 * cos(t * 0.34)) * (p - blCenter),
    vec2(1.10, 1.22),
    0.34,
    0.048,
    0.032,
    2.1 + tabPhase,
    t * 0.92
  );
  float aaBL = max(fwidth(dBL), 0.0022);
  float mBL = 1.0 - smoothstep(-aaBL, aaBL, dBL);
  col = mix(col, uSecondaryCont.rgb, mBL * (uIsDark > 0.5 ? 0.48 : 0.90));

  float dBLInner = sdOrganicBlob(
    rot2(0.25 - 0.09 * sin(t * 0.38)) * (p - (blCenter + vec2(-0.07, 0.06) + parNear * 0.2)),
    vec2(0.98, 1.08),
    0.23,
    0.038,
    0.024,
    3.6,
    t * 1.12
  );
  float mBLInner = 1.0 - smoothstep(-aaBL, aaBL, dBLInner);
  col = mix(col, mix(uPrimaryCont.rgb, uSurfaceCont.rgb, 0.42), mBLInner * (uIsDark > 0.5 ? 0.42 : 0.56));

  // ---- MID PLANE 4: BOTTOM-RIGHT VIBRANT PRIMARY CONTAINER BLOB + PETAL ----
  vec2 brCenter = vec2(aspect * 0.41, 0.44)
                + vec2(-0.034 * sin(t * 0.42 + tabPhase), 0.030 * cos(t * 0.36) - sin(scrollP * 0.85) * 0.08)
                + parMid * 0.96;
  float dBROuter = sdOrganicBlob(
    rot2(0.46 + 0.07 * sin(t * 0.35 + tabPhase)) * (p - brCenter),
    vec2(1.22, 1.08),
    0.38,
    0.054,
    0.036,
    4.2 + tabPhase,
    t * 0.95
  );
  float aaBR = max(fwidth(dBROuter), 0.0022);
  float mBROuter = 1.0 - smoothstep(-aaBR, aaBR, dBROuter);
  col = mix(col, uPrimaryCont.rgb, mBROuter * (uIsDark > 0.5 ? 0.46 : 0.88));

  float dBRPetal = sdBotanical(
    p - (brCenter + vec2(-0.13, 0.07) + parNear * 0.28),
    0.23,
    6.0,
    0.028,
    -t * 0.32 + tabPhase
  );
  float mBRPetal = 1.0 - smoothstep(-aaBR, aaBR, dBRPetal);
  col = mix(col, mix(uPrimary.rgb, uPrimaryCont.rgb, 0.65), mBRPetal * (uIsDark > 0.5 ? 0.34 : 0.42));

  float dBRArc = abs(dBROuter - 0.036) - 0.0013;
  float mBRArc = 1.0 - smoothstep(-aaBR, aaBR, dBRArc);
  col = mix(col, uOutlineVar.rgb, mBRArc * (uIsDark > 0.5 ? 0.28 : 0.36));

  // ---- NEAR PLANE (1.75x parallax): Floating luminous tonal glass-refractor orbs & twin architectural ribbons ----
  // Clean sculpted forms drifting behind cards & pills so Kaca Snell refraction & Cauchy chromatic aberration shine!
  vec2 orb1Pos = vec2(-aspect * 0.14, 0.16)
               + vec2(0.06 * sin(t * 0.52 + tabPhase), 0.05 * cos(t * 0.44) - mod(scrollP * 0.35, 0.45) + 0.16)
               - parNear * 0.85;
  float dOrb1 = sdBotanical(p - orb1Pos, 0.155, 4.0, 0.019, t * 0.4 + tabPhase);
  float aaO1 = max(fwidth(dOrb1), 0.0020);
  float mOrb1 = 1.0 - smoothstep(-aaO1, aaO1, dOrb1);
  col = mix(col, mix(uPrimaryCont.rgb, uPrimary.rgb, 0.34), mOrb1 * (uIsDark > 0.5 ? 0.38 : 0.48));
  float mOrb1Rim = 1.0 - smoothstep(-aaO1, aaO1, abs(dOrb1) - 0.0014);
  col = mix(col, uPrimary.rgb, mOrb1Rim * (uIsDark > 0.5 ? 0.45 : 0.34));

  vec2 orb2Pos = vec2(aspect * 0.16, -0.22)
               + vec2(-0.055 * cos(t * 0.48), 0.048 * sin(t * 0.41 + tabPhase) + sin(scrollP * 1.1) * 0.09)
               + parNear * 0.78;
  float dOrb2 = sdOrganicBlob(rot2(t * 0.25) * (p - orb2Pos), vec2(1.15, 0.92), 0.13, 0.018, 0.012, 1.4, t);
  float aaO2 = max(fwidth(dOrb2), 0.0020);
  float mOrb2 = 1.0 - smoothstep(-aaO2, aaO2, dOrb2);
  col = mix(col, mix(uTertiaryCont.rgb, uTertiary.rgb, 0.32), mOrb2 * (uIsDark > 0.5 ? 0.36 : 0.44));
  float mOrb2Rim = 1.0 - smoothstep(-aaO2, aaO2, abs(dOrb2) - 0.0014);
  col = mix(col, uTertiary.rgb, mOrb2Rim * (uIsDark > 0.5 ? 0.42 : 0.30));

  // Twin sweeping architectural depth ribbons moving on near parallax plane
  vec2 pRib = p + parNear * 0.45;
  float sweepY1 = -0.04 + 0.09 * sin(pRib.x * 1.85 + t * 0.52 + tabPhase) + 0.035 * cos(pRib.x * 3.3 - scrollP * 1.3);
  float sweepY2 =  0.16 + 0.07 * cos(pRib.x * 1.55 - t * 0.42 + tabPhase * 0.7) + 0.025 * sin(pRib.x * 2.8 + scrollP * 0.9);
  float dRib1 = abs(pRib.y - sweepY1) - 0.0016;
  float dRib2 = abs(pRib.y - sweepY2) - 0.0014;
  float aaRib1 = max(fwidth(pRib.y - sweepY1), 0.0018);
  float aaRib2 = max(fwidth(pRib.y - sweepY2), 0.0018);
  float ribFade = smoothstep(aspect * 0.58, aspect * 0.10, abs(p.x));
  float mRib1 = (1.0 - smoothstep(-aaRib1, aaRib1, dRib1)) * ribFade;
  float mRib2 = (1.0 - smoothstep(-aaRib2, aaRib2, dRib2)) * ribFade;
  col = mix(col, mix(uOutlineVar.rgb, uTertiary.rgb, 0.35), mRib1 * 0.36 * darkScale);
  col = mix(col, mix(uPrimary.rgb, uOutlineVar.rgb, 0.35), mRib2 * 0.32 * darkScale);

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
      uParallax: gl.getUniformLocation(this.program, 'uParallax'),
      uTabIndex: gl.getUniformLocation(this.program, 'uTabIndex'),
      uIsDark: gl.getUniformLocation(this.program, 'uIsDark'),
      uSurface: gl.getUniformLocation(this.program, 'uSurface'),
      uSurfaceLowest: gl.getUniformLocation(this.program, 'uSurfaceLowest'),
      uSurfaceLow: gl.getUniformLocation(this.program, 'uSurfaceLow'),
      uSurfaceCont: gl.getUniformLocation(this.program, 'uSurfaceCont'),
      uPrimary: gl.getUniformLocation(this.program, 'uPrimary'),
      uPrimaryCont: gl.getUniformLocation(this.program, 'uPrimaryCont'),
      uSecondaryCont: gl.getUniformLocation(this.program, 'uSecondaryCont'),
      uTertiary: gl.getUniformLocation(this.program, 'uTertiary'),
      uTertiaryCont: gl.getUniformLocation(this.program, 'uTertiaryCont'),
      uOutlineVar: gl.getUniformLocation(this.program, 'uOutlineVar'),
    };
  }

  public render(
    viewportW: number,
    viewportH: number,
    timeSec: number,
    scrollY: number,
    parallaxX: number,
    parallaxY: number,
    tabIndex: number,
    palette: M3Palette,
  ): number {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.useProgram(this.program);
    gl.uniform2f(this.loc.uResolution, viewportW, viewportH);
    gl.uniform1f(this.loc.uTime, timeSec);
    gl.uniform1f(this.loc.uScrollY, scrollY);
    gl.uniform2f(this.loc.uParallax, parallaxX, parallaxY);
    gl.uniform1f(this.loc.uTabIndex, tabIndex);
    gl.uniform1f(this.loc.uIsDark, palette.mode === 'dark' ? 1.0 : 0.0);
    gl.uniform4fv(this.loc.uSurface, palette.surface);
    gl.uniform4fv(this.loc.uSurfaceLowest, palette.surfaceContainerLowest);
    gl.uniform4fv(this.loc.uSurfaceLow, palette.surfaceContainerLow);
    gl.uniform4fv(this.loc.uSurfaceCont, palette.surfaceContainer);
    gl.uniform4fv(this.loc.uPrimary, palette.primary);
    gl.uniform4fv(this.loc.uPrimaryCont, palette.primaryContainer);
    gl.uniform4fv(this.loc.uSecondaryCont, palette.secondaryContainer);
    gl.uniform4fv(this.loc.uTertiary, palette.tertiary);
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
