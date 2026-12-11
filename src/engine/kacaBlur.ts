import { createProgram, FULLSCREEN_QUAD_VS } from './glUtils';
import { planKacaPyramid } from './kacaEngine';

/**
 * Exact WebGL2 port of Yasvara Kaca Dual-Kawase R8 5-tap Downsample shader
 * (`kKacaDualFilter_DownSampleEffect` in `KawaseBlurDualFilterV2.cpp`).
 */
const KACA_DOWN_FS = `#version 300 es
precision mediump float;

in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexelSize;
uniform float uOffset;
out vec4 fragColor;

void main() {
  vec2 d = uTexelSize * uOffset;
  vec3 c = texture(uSrc, vUv).rgb * 4.0;
  c += texture(uSrc, clamp(vUv + vec2(-d.x,  d.y), vec2(0.001), vec2(0.999))).rgb;
  c += texture(uSrc, clamp(vUv + vec2( d.x,  d.y), vec2(0.001), vec2(0.999))).rgb;
  c += texture(uSrc, clamp(vUv + vec2(-d.x, -d.y), vec2(0.001), vec2(0.999))).rgb;
  c += texture(uSrc, clamp(vUv + vec2( d.x, -d.y), vec2(0.001), vec2(0.999))).rgb;
  fragColor = vec4(c * 0.125, 1.0);
}
`;

/**
 * Exact WebGL2 port of Yasvara Kaca Dual-Kawase R8 8-tap Tent Upsample shader
 * (`kKacaDualFilter_UpSampleEffect` in `KawaseBlurDualFilterV2.cpp`).
 */
const KACA_UP_FS = `#version 300 es
precision mediump float;

in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexelSize;
uniform float uOffset;
out vec4 fragColor;

void main() {
  vec2 d = uTexelSize * uOffset;
  vec3 c = vec3(0.0);
  c += texture(uSrc, clamp(vUv + vec2(-d.x * 2.0, 0.0), vec2(0.001), vec2(0.999))).rgb;
  c += texture(uSrc, clamp(vUv + vec2( d.x * 2.0, 0.0), vec2(0.001), vec2(0.999))).rgb;
  c += texture(uSrc, clamp(vUv + vec2(0.0,  d.y * 2.0), vec2(0.001), vec2(0.999))).rgb;
  c += texture(uSrc, clamp(vUv + vec2(0.0, -d.y * 2.0), vec2(0.001), vec2(0.999))).rgb;

  c += texture(uSrc, clamp(vUv + vec2(-d.x,  d.y), vec2(0.001), vec2(0.999))).rgb * 2.0;
  c += texture(uSrc, clamp(vUv + vec2( d.x,  d.y), vec2(0.001), vec2(0.999))).rgb * 2.0;
  c += texture(uSrc, clamp(vUv + vec2(-d.x, -d.y), vec2(0.001), vec2(0.999))).rgb * 2.0;
  c += texture(uSrc, clamp(vUv + vec2( d.x, -d.y), vec2(0.001), vec2(0.999))).rgb * 2.0;

  fragColor = vec4(c * (1.0 / 12.0), 1.0);
}
`;

interface PyramidLevel {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

const INVALIDATE_COLOR: readonly number[] = [0x8ce0]; // gl.COLOR_ATTACHMENT0

/**
 * WebGL2 Yasvara Kaca R8 Dual-Kawase Backdrop & Blur Pyramid.
 * Optimized for silky 120 FPS:
 * - Zero-FBO direct-to-screen fast path when Kaca blur is off (`StockAosp`)
 * - TBDR `invalidateFramebuffer` hints before every FBO render to skip DRAM tile loads
 * - Hardware `gl.blitFramebuffer` fast-copy from sharp FBO to screen/ripple FBO
 * - FP16-friendly `mediump` Dual-Kawase passes (~0.35 MP total pyramid bandwidth)
 */
export class KacaBackdropPipeline {
  private readonly gl: WebGL2RenderingContext;
  private readonly downProg: WebGLProgram;
  private readonly upProg: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;

  private readonly downLoc: Record<string, WebGLUniformLocation | null>;
  private readonly upLoc: Record<string, WebGLUniformLocation | null>;

  private sharpLevel: PyramidLevel | null = null;
  private pyramid: PyramidLevel[] = [];
  private allocatedW = 0;
  private allocatedH = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.downProg = createProgram(gl, FULLSCREEN_QUAD_VS, KACA_DOWN_FS, 'kaca-down');
    this.upProg = createProgram(gl, FULLSCREEN_QUAD_VS, KACA_UP_FS, 'kaca-up');

    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create KacaBackdropPipeline VAO');
    this.vao = vao;

    this.downLoc = {
      uSrc: gl.getUniformLocation(this.downProg, 'uSrc'),
      uTexelSize: gl.getUniformLocation(this.downProg, 'uTexelSize'),
      uOffset: gl.getUniformLocation(this.downProg, 'uOffset'),
    };
    this.upLoc = {
      uSrc: gl.getUniformLocation(this.upProg, 'uSrc'),
      uTexelSize: gl.getUniformLocation(this.upProg, 'uTexelSize'),
      uOffset: gl.getUniformLocation(this.upProg, 'uOffset'),
    };
  }

  private createLevel(w: number, h: number): PyramidLevel {
    const gl = this.gl;
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) throw new Error('Failed to allocate Kaca pyramid FBO/texture');

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);

    return { fbo, tex, w, h };
  }

  private releaseTargets(): void {
    const gl = this.gl;
    if (this.sharpLevel) {
      gl.deleteFramebuffer(this.sharpLevel.fbo);
      gl.deleteTexture(this.sharpLevel.tex);
      this.sharpLevel = null;
    }
    for (const lvl of this.pyramid) {
      gl.deleteFramebuffer(lvl.fbo);
      gl.deleteTexture(lvl.tex);
    }
    this.pyramid = [];
    this.allocatedW = 0;
    this.allocatedH = 0;
  }

  public ensureSize(canvasW: number, canvasH: number, isSoftwareGl = false): void {
    const maxCap = isSoftwareGl ? 640 : 1280;
    const targetW = Math.max(2, Math.min(canvasW, maxCap));
    const targetH = Math.max(2, Math.round((canvasH / Math.max(1, canvasW)) * targetW));
    if (this.sharpLevel && this.allocatedW === targetW && this.allocatedH === targetH) {
      return;
    }

    this.releaseTargets();
    this.allocatedW = targetW;
    this.allocatedH = targetH;
    this.sharpLevel = this.createLevel(targetW, targetH);

    const plan = planKacaPyramid(targetW, targetH, 40);
    for (let i = 0; i < 4; i++) {
      this.pyramid.push(this.createLevel(plan.levelWidths[i], plan.levelHeights[i]));
    }
  }

  /**
   * Executes Yasvara's Dual-Kawase R8 ceil-halved blur pyramid starting from `sharp`.
   * Returns the blurred texture (pyramid[0] when activeLevels > 0, otherwise sharp.tex).
   */
  private runDualKawasePyramid(sharp: PyramidLevel, blurRadiusPx: number): WebGLTexture {
    const gl = this.gl;
    const plan = planKacaPyramid(sharp.w, sharp.h, blurRadiusPx);
    if (plan.activeLevels <= 0 || this.pyramid.length < plan.activeLevels) {
      return sharp.tex;
    }

    gl.bindVertexArray(this.vao);

    // Downsample chain: sharp -> L0 -> L1 -> ... -> L(active-1)
    gl.useProgram(this.downProg);
    gl.uniform1i(this.downLoc.uSrc, 0);
    gl.uniform1f(this.downLoc.uOffset, plan.downOffset);

    let prevTex = sharp.tex;
    let prevW = sharp.w;
    let prevH = sharp.h;
    for (let i = 0; i < plan.activeLevels; i++) {
      const dst = this.pyramid[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, INVALIDATE_COLOR);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, prevTex);
      gl.uniform2f(this.downLoc.uTexelSize, 1 / prevW, 1 / prevH);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      prevTex = dst.tex;
      prevW = dst.w;
      prevH = dst.h;
    }

    // Upsample tent chain: L(active-1) -> ... -> L0 (half-res 0.5x output matching lib.rs!)
    gl.useProgram(this.upProg);
    gl.uniform1i(this.upLoc.uSrc, 0);
    gl.uniform1f(this.upLoc.uOffset, plan.upOffset);

    for (let i = plan.activeLevels - 2; i >= 0; i--) {
      const src = this.pyramid[i + 1];
      const dst = this.pyramid[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, INVALIDATE_COLOR);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform2f(this.upLoc.uTexelSize, 1 / src.w, 1 / src.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.bindVertexArray(null);
    return this.pyramid[0].tex;
  }

  /**
   * Captures `drawBackdrop()` into `sharpTex`, runs Yasvara's Dual-Kawase R8 pyramid when
   * `blurRadiusPx > 0`, and hardware-blits the sharp backdrop onto the main screen framebuffer.
   */
  public captureAndBlur(
    canvasW: number,
    canvasH: number,
    blurRadiusPx: number,
    drawBackdrop: () => void,
    targetFbo: WebGLFramebuffer | null = null,
    isSoftwareGl = false,
  ): { sharpTex: WebGLTexture | null; blurTex: WebGLTexture | null } {
    const gl = this.gl;

    // Zero-FBO fast path when Stock AOSP / blur disabled
    if (blurRadiusPx <= 0.5) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
      gl.viewport(0, 0, canvasW, canvasH);
      drawBackdrop();
      return { sharpTex: null, blurTex: null };
    }

    this.ensureSize(canvasW, canvasH, isSoftwareGl);
    const sharp = this.sharpLevel;
    if (!sharp) {
      drawBackdrop();
      return { sharpTex: null, blurTex: null };
    }

    gl.disable(gl.BLEND);

    // 1. Render sharp dynamic parallax backdrop into L0 FBO (invalidate tile memory first)
    gl.bindFramebuffer(gl.FRAMEBUFFER, sharp.fbo);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, INVALIDATE_COLOR);
    gl.viewport(0, 0, sharp.w, sharp.h);
    drawBackdrop();

    // 2. Run Dual-Kawase R8 pyramid (ceil-halved L0..L3)
    const blurTex = this.runDualKawasePyramid(sharp, blurRadiusPx);

    // 3. Hardware DMA fast-blit sharp backdrop onto target framebuffer (default screen or Wave FBO)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sharp.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targetFbo);
    gl.blitFramebuffer(
      0,
      0,
      sharp.w,
      sharp.h,
      0,
      0,
      canvasW,
      canvasH,
      gl.COLOR_BUFFER_BIT,
      gl.LINEAR,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
    gl.viewport(0, 0, canvasW, canvasH);
    gl.enable(gl.BLEND);

    return { sharpTex: sharp.tex, blurTex };
  }

  /**
   * True multi-layer compositor glass stacking (SurfaceFlinger / CoreAnimation style):
   * Hardware-blits the currently rendered framebuffer (wallpaper + lower glass cards + buttons +
   * text + 3D scenes) into `sharpLevel` and optionally updates the Dual-Kawase pyramid so upper
   * stacked glass layers physically blur, refract, and optically compound over everything beneath them.
   * When `skipBlur = true`, reuses the existing blurred pyramid while updating `sharpTex` via a single
   * hardware DMA blit (ideal for nested glass controls sitting directly on top of a scrolled navbar).
   */
  public recaptureFromFramebuffer(
    sourceFbo: WebGLFramebuffer | null,
    canvasW: number,
    canvasH: number,
    blurRadiusPx: number,
    isSoftwareGl = false,
    skipBlur = false,
  ): { sharpTex: WebGLTexture | null; blurTex: WebGLTexture | null } {
    const gl = this.gl;
    if (blurRadiusPx <= 0.5) {
      return { sharpTex: null, blurTex: null };
    }

    this.ensureSize(canvasW, canvasH, isSoftwareGl);
    const sharp = this.sharpLevel;
    if (!sharp) {
      return { sharpTex: null, blurTex: null };
    }

    gl.disable(gl.BLEND);

    // 1. Hardware DMA blit from live composited framebuffer -> sharp FBO (single-sampled, zero stall)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sourceFbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sharp.fbo);
    gl.blitFramebuffer(
      0,
      0,
      canvasW,
      canvasH,
      0,
      0,
      sharp.w,
      sharp.h,
      gl.COLOR_BUFFER_BIT,
      gl.LINEAR,
    );

    // 2. Refresh Dual-Kawase blur pyramid unless reusing lower-layer blur for ultra-fast nested bevel stacking
    const blurTex =
      skipBlur && this.pyramid.length > 0
        ? this.pyramid[0].tex
        : this.runDualKawasePyramid(sharp, blurRadiusPx);

    // 3. Restore active draw framebuffer, viewport, and alpha blending
    gl.bindFramebuffer(gl.FRAMEBUFFER, sourceFbo);
    gl.viewport(0, 0, canvasW, canvasH);
    gl.enable(gl.BLEND);

    return { sharpTex: sharp.tex, blurTex };
  }

  public dispose(): void {
    this.releaseTargets();
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.downProg);
    this.gl.deleteProgram(this.upProg);
  }
}
