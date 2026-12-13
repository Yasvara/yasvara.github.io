import { clampTextureDimension } from './browserCompat';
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
  private backdropLevel: PyramidLevel | null = null;
  private backdropBlurLevel: PyramidLevel | null = null;
  private pyramid: PyramidLevel[] = [];
  private allocatedW = 0;
  private allocatedH = 0;
  private lastBackdropKey = '';
  private lastBackdropHadBlur = false;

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
    const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
    const safeW = clampTextureDimension(w, maxTex);
    const safeH = clampTextureDimension(h, maxTex);
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) throw new Error('Failed to allocate Kaca pyramid FBO/texture');

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, safeW, safeH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);

    return { fbo, tex, w: safeW, h: safeH };
  }

  private releaseTargets(): void {
    const gl = this.gl;
    if (this.sharpLevel) {
      gl.deleteFramebuffer(this.sharpLevel.fbo);
      gl.deleteTexture(this.sharpLevel.tex);
      this.sharpLevel = null;
    }
    if (this.backdropLevel) {
      gl.deleteFramebuffer(this.backdropLevel.fbo);
      gl.deleteTexture(this.backdropLevel.tex);
      this.backdropLevel = null;
    }
    if (this.backdropBlurLevel) {
      gl.deleteFramebuffer(this.backdropBlurLevel.fbo);
      gl.deleteTexture(this.backdropBlurLevel.tex);
      this.backdropBlurLevel = null;
    }
    for (const lvl of this.pyramid) {
      gl.deleteFramebuffer(lvl.fbo);
      gl.deleteTexture(lvl.tex);
    }
    this.pyramid = [];
    this.allocatedW = 0;
    this.allocatedH = 0;
    this.lastBackdropKey = '';
    this.lastBackdropHadBlur = false;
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
    this.backdropLevel = this.createLevel(targetW, targetH);

    const plan = planKacaPyramid(targetW, targetH, 40);
    for (let i = 0; i < 4; i++) {
      this.pyramid.push(this.createLevel(plan.levelWidths[i], plan.levelHeights[i]));
    }
    this.backdropBlurLevel = this.createLevel(plan.levelWidths[0], plan.levelHeights[0]);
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
    cacheKey = '',
  ): { sharpTex: WebGLTexture | null; blurTex: WebGLTexture | null } {
    const gl = this.gl;

    // Zero-FBO fast path when Stock AOSP / blur disabled
    if (blurRadiusPx <= 0.5) {
      this.lastBackdropKey = '';
      this.lastBackdropHadBlur = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
      gl.viewport(0, 0, canvasW, canvasH);
      drawBackdrop();
      return { sharpTex: null, blurTex: null };
    }

    this.ensureSize(canvasW, canvasH, isSoftwareGl);
    const backdrop = this.backdropLevel;
    const backdropBlur = this.backdropBlurLevel;
    if (!backdrop || !backdropBlur) {
      drawBackdrop();
      return { sharpTex: null, blurTex: null };
    }

    gl.disable(gl.BLEND);

    const cacheHit =
      cacheKey.length > 0 &&
      cacheKey === this.lastBackdropKey &&
      this.lastBackdropHadBlur;

    let blurTex: WebGLTexture = backdropBlur.tex;
    if (!cacheHit) {
      // 1. Render sharp dynamic parallax backdrop into dedicated backdrop FBO
      gl.bindFramebuffer(gl.FRAMEBUFFER, backdrop.fbo);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, INVALIDATE_COLOR);
      gl.viewport(0, 0, backdrop.w, backdrop.h);
      drawBackdrop();

      // 2. Run Dual-Kawase R8 pyramid and cache L0 result into dedicated backdropBlur FBO
      const pyramidTex = this.runDualKawasePyramid(backdrop, blurRadiusPx);
      if (this.pyramid.length > 0 && pyramidTex === this.pyramid[0].tex) {
        const src = this.pyramid[0];
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src.fbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, backdropBlur.fbo);
        gl.blitFramebuffer(
          0, 0, src.w, src.h,
          0, 0, backdropBlur.w, backdropBlur.h,
          gl.COLOR_BUFFER_BIT,
          gl.NEAREST,
        );
        blurTex = backdropBlur.tex;
        this.lastBackdropHadBlur = true;
      } else {
        blurTex = pyramidTex;
        this.lastBackdropHadBlur = false;
      }
      this.lastBackdropKey = cacheKey;
    }

    // 3. Hardware DMA fast-blit cached sharp backdrop onto target framebuffer (1 blit on cache hit!)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, backdrop.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targetFbo);
    gl.blitFramebuffer(
      0,
      0,
      backdrop.w,
      backdrop.h,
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

    return { sharpTex: backdrop.tex, blurTex };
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

  /**
   * Ultra-low-bandwidth partial hardware DMA tile capture for the Optical Crystal Cursor:
   * Copies ONLY a small square region (`~160x160` px) around `(centerCssX, centerCssY)` from the
   * final composited framebuffer into `sharpLevel` so the cursor lens refracts live cards, icons,
   * typography, and 3D glass at <2% of full-screen blit bandwidth (zero blur pyramid cost!).
   */
  public recaptureRegionFromFramebuffer(
    sourceFbo: WebGLFramebuffer | null,
    canvasW: number,
    canvasH: number,
    viewportW: number,
    viewportH: number,
    centerCssX: number,
    centerCssY: number,
    halfExtentCss = 84,
    isSoftwareGl = false,
  ): { sharpTex: WebGLTexture | null; blurTex: WebGLTexture | null } {
    const gl = this.gl;
    this.ensureSize(canvasW, canvasH, isSoftwareGl);
    const sharp = this.sharpLevel;
    if (!sharp || viewportW <= 0 || viewportH <= 0) {
      return { sharpTex: null, blurTex: null };
    }

    const sx = canvasW / viewportW;
    const sy = canvasH / viewportH;
    const cxDev = centerCssX * sx;
    // Flip Y from top-down CSS px to bottom-up OpenGL framebuffer px
    const cyDev = (viewportH - centerCssY) * sy;
    const padX = halfExtentCss * sx;
    const padY = halfExtentCss * sy;

    const srcX0 = Math.max(0, Math.floor(cxDev - padX));
    const srcY0 = Math.max(0, Math.floor(cyDev - padY));
    const srcX1 = Math.min(canvasW, Math.ceil(cxDev + padX));
    const srcY1 = Math.min(canvasH, Math.ceil(cyDev + padY));

    if (srcX1 <= srcX0 || srcY1 <= srcY0) {
      return { sharpTex: sharp.tex, blurTex: this.backdropBlurLevel?.tex ?? sharp.tex };
    }

    const scaleToSharpX = sharp.w / canvasW;
    const scaleToSharpY = sharp.h / canvasH;
    const dstX0 = Math.max(0, Math.floor(srcX0 * scaleToSharpX));
    const dstY0 = Math.max(0, Math.floor(srcY0 * scaleToSharpY));
    const dstX1 = Math.min(sharp.w, Math.max(dstX0 + 1, Math.ceil(srcX1 * scaleToSharpX)));
    const dstY1 = Math.min(sharp.h, Math.max(dstY0 + 1, Math.ceil(srcY1 * scaleToSharpY)));

    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sourceFbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sharp.fbo);
    gl.blitFramebuffer(
      srcX0, srcY0, srcX1, srcY1,
      dstX0, dstY0, dstX1, dstY1,
      gl.COLOR_BUFFER_BIT,
      gl.LINEAR,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, sourceFbo);
    gl.viewport(0, 0, canvasW, canvasH);
    gl.enable(gl.BLEND);

    return {
      sharpTex: sharp.tex,
      blurTex: this.backdropBlurLevel?.tex ?? this.pyramid[0]?.tex ?? sharp.tex,
    };
  }

  public dispose(): void {
    this.releaseTargets();
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.downProg);
    this.gl.deleteProgram(this.upProg);
  }
}
