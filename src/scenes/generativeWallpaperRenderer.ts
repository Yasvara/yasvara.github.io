import { createProgram, RECT_QUAD_VS } from '../engine/glUtils';
import { Rect } from '../engine/layout';
import { M3Palette } from '../engine/m3Color';
import {
  clampExportDimensions,
  compileDnaStyleModule,
  computeSeamlessLoopState,
  deriveWallpaperShaderParams,
  getStyleModule,
  isRuntimeDnaStyle,
  resolveWallpaperPalette,
  WALLPAPER_STYLE_MODULES,
  WallpaperConfig,
} from '../engine/wallpaperEngine';
import { WallpaperOpticalPostPipeline } from '../wallpaper/gl/opticalPostPipeline';
import { WallpaperProgramCache, WallpaperProgramEntry } from '../wallpaper/gl/programCache';
import { getSimModeForStyle, WallpaperSimPipeline } from '../wallpaper/gl/simPipeline';

const ROUNDED_BLIT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uRectSize;
uniform float uCornerRadius;

float sdRoundRect(vec2 p, vec2 halfSize, float r) {
  vec2 q = abs(p) - halfSize + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  vec2 px = (vUv - 0.5) * uRectSize;
  float r = min(uCornerRadius, min(uRectSize.x, uRectSize.y) * 0.5);
  float d = sdRoundRect(px, uRectSize * 0.5, r);
  float alpha = 1.0 - smoothstep(-0.75, 0.75, d);
  if (alpha <= 0.002) discard;
  vec3 col = texture(uTex, vec2(vUv.x, 1.0 - vUv.y)).rgb;
  outColor = vec4(col, alpha);
}
`;

const THUMB_TEX_SIZE = 128;
const FEED_CARD_TEX_W = 280;
const FEED_CARD_TEX_H = 420;
const FEED_CARD_SW_W = 160;
const FEED_CARD_SW_H = 240;
const THUMB_CACHE_MAX = 32;
const FEED_CACHE_MAX = 48;

interface CachedTexEntry {
  tex: WebGLTexture;
  key: string;
}

export class GenerativeWallpaperRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly vao: WebGLVertexArrayObject;
  private readonly programCache: WallpaperProgramCache;
  private readonly simPipeline: WallpaperSimPipeline;
  private readonly postPipeline: WallpaperOpticalPostPipeline;
  private readonly roundedBlitProgram: WebGLProgram;
  private readonly roundedBlitLocs: {
    uViewport: WebGLUniformLocation | null;
    uRect: WebGLUniformLocation | null;
    uRectSize: WebGLUniformLocation | null;
    uCornerRadius: WebGLUniformLocation | null;
    uTex: WebGLUniformLocation | null;
  };
  private readonly isSoftwareRenderer: boolean;

  private swTex: WebGLTexture | null = null;
  private swFbo: WebGLFramebuffer | null = null;
  private swW = 0;
  private swH = 0;

  private previewTex: WebGLTexture | null = null;
  private previewFbo: WebGLFramebuffer | null = null;
  private previewW = 0;
  private previewH = 0;
  private previewContentKey = '';

  private postSrcTex: WebGLTexture | null = null;
  private postSrcFbo: WebGLFramebuffer | null = null;
  private postSrcW = 0;
  private postSrcH = 0;

  private thumbFbo: WebGLFramebuffer | null = null;
  private readonly thumbCache = new Map<string, CachedTexEntry>();
  private readonly feedCache = new Map<string, CachedTexEntry>();

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create VAO for GenerativeWallpaperRenderer');
    this.vao = vao;

    const rendererStr = String(gl.getParameter(gl.RENDERER) ?? '');
    this.isSoftwareRenderer = /swiftshader|llvmpipe|software|angle.*warp/i.test(rendererStr);

    this.programCache = new WallpaperProgramCache(gl, 64);
    this.simPipeline = new WallpaperSimPipeline(gl, this.vao, this.isSoftwareRenderer);
    this.postPipeline = new WallpaperOpticalPostPipeline(gl, this.vao);

    this.roundedBlitProgram = createProgram(gl, RECT_QUAD_VS, ROUNDED_BLIT_FS, 'wallpaper-rounded-blit');
    this.roundedBlitLocs = {
      uViewport: gl.getUniformLocation(this.roundedBlitProgram, 'uViewport'),
      uRect: gl.getUniformLocation(this.roundedBlitProgram, 'uRect'),
      uRectSize: gl.getUniformLocation(this.roundedBlitProgram, 'uRectSize'),
      uCornerRadius: gl.getUniformLocation(this.roundedBlitProgram, 'uCornerRadius'),
      uTex: gl.getUniformLocation(this.roundedBlitProgram, 'uTex'),
    };
  }

  private ensureTarget(
    kind: 'sw' | 'preview' | 'postSrc',
    targetW: number,
    targetH: number,
  ): { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number } | null {
    const gl = this.gl;
    const w = Math.max(64, Math.round(targetW));
    const h = Math.max(64, Math.round(targetH));
    const existingFbo = kind === 'sw' ? this.swFbo : kind === 'preview' ? this.previewFbo : this.postSrcFbo;
    const existingTex = kind === 'sw' ? this.swTex : kind === 'preview' ? this.previewTex : this.postSrcTex;
    const existingW = kind === 'sw' ? this.swW : kind === 'preview' ? this.previewW : this.postSrcW;
    const existingH = kind === 'sw' ? this.swH : kind === 'preview' ? this.previewH : this.postSrcH;

    if (existingFbo && existingTex && existingW === w && existingH === h) {
      return { fbo: existingFbo, tex: existingTex, w, h };
    }

    if (existingTex) gl.deleteTexture(existingTex);
    if (existingFbo) gl.deleteFramebuffer(existingFbo);

    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) return null;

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

    if (kind === 'sw') {
      this.swTex = tex;
      this.swFbo = fbo;
      this.swW = w;
      this.swH = h;
    } else if (kind === 'preview') {
      this.previewTex = tex;
      this.previewFbo = fbo;
      this.previewW = w;
      this.previewH = h;
      this.previewContentKey = '';
    } else {
      this.postSrcTex = tex;
      this.postSrcFbo = fbo;
      this.postSrcW = w;
      this.postSrcH = h;
    }
    return { fbo, tex, w, h };
  }

  private drawStylePass(
    width: number,
    height: number,
    timeSec: number,
    parallaxX: number,
    parallaxY: number,
    config: WallpaperConfig,
    sitePalette: M3Palette,
    quality: number,
    explicitPhase01?: number,
  ): void {
    const gl = this.gl;
    const baseStyle = getStyleModule(config.engine, config.variant);
    const style = isRuntimeDnaStyle(config.engine, config.variant)
      ? compileDnaStyleModule(config.seed, config.variant, baseStyle.spec).module
      : baseStyle;
    const entry: WallpaperProgramEntry = this.programCache.getOrCompile(style);
    const locs = entry.locs;
    const params = deriveWallpaperShaderParams(config, baseStyle.spec.defaultSeed);
    const palette = resolveWallpaperPalette(config.paletteId, sitePalette, config.toneOverride);

    const simMode = getSimModeForStyle(config.engine, config.variant);
    const simTex = simMode
      ? this.simPipeline.ensureSimulation(
          simMode,
          config.seed,
          config.complexity,
          config.refraction,
          this.isSoftwareRenderer,
        )
      : this.simPipeline.getFallbackTexture();

    let phase01: number;
    let angleRad: number;
    let cosP: number;
    let sinP: number;
    let motionFlag = params.extra[3];
    if (explicitPhase01 !== undefined) {
      phase01 = ((explicitPhase01 % 1) + 1) % 1;
      angleRad = phase01 * Math.PI * 2;
      cosP = Math.cos(angleRad);
      sinP = Math.sin(angleRad);
      motionFlag = 1;
    } else {
      const loop = computeSeamlessLoopState(
        timeSec,
        config.loopDuration ?? 6,
        config.motionMode ?? 'static',
      );
      phase01 = loop.phase01;
      angleRad = loop.angleRad;
      cosP = loop.cosPhase;
      sinP = loop.sinPhase;
      motionFlag = loop.motionFactor;
    }
    params.extra[3] = motionFlag;

    gl.useProgram(entry.program);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(locs.uResolution, width, height);
    gl.uniform1f(locs.uTime, timeSec);
    gl.uniform2f(locs.uParallax, parallaxX, parallaxY);
    gl.uniform1f(locs.uIsDark, palette.mode === 'dark' ? 1.0 : 0.0);
    gl.uniform1f(locs.uQuality, quality);
    gl.uniform4fv(locs.uSeedA, params.seedA);
    gl.uniform4fv(locs.uSeedB, params.seedB);
    gl.uniform4fv(locs.uSeedC, params.seedC);
    gl.uniform4fv(locs.uGenomeA, params.genomeA);
    gl.uniform4fv(locs.uGenomeB, params.genomeB);
    gl.uniform4fv(locs.uControls, params.controls);
    gl.uniform4fv(locs.uExtra, params.extra);
    gl.uniform4f(locs.uLoop, phase01, angleRad, cosP, sinP);
    gl.uniform4fv(locs.uSurface, palette.surface);
    gl.uniform4fv(locs.uSurfaceLow, palette.surfaceContainerLow);
    gl.uniform4fv(locs.uSurfaceCont, palette.surfaceContainer);
    gl.uniform4fv(locs.uPrimary, palette.primary);
    gl.uniform4fv(locs.uPrimaryCont, palette.primaryContainer);
    gl.uniform4fv(locs.uSecondaryCont, palette.secondaryContainer);
    gl.uniform4fv(locs.uTertiary, palette.tertiary);
    gl.uniform4fv(locs.uTertiaryCont, palette.tertiaryContainer);
    gl.uniform4fv(locs.uOutlineVar, palette.outlineVariant);
    if (locs.uSimTex) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, simTex);
      gl.uniform1i(locs.uSimTex, 1);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (locs.uSimTex) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.bindVertexArray(null);
  }

  private blitRoundedTexture(
    viewportW: number,
    viewportH: number,
    rect: Rect,
    cornerRadius: number,
    tex: WebGLTexture,
  ): void {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.roundedBlitProgram);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.roundedBlitLocs.uViewport, viewportW, viewportH);
    gl.uniform4f(this.roundedBlitLocs.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.uniform2f(this.roundedBlitLocs.uRectSize, rect.w, rect.h);
    gl.uniform1f(this.roundedBlitLocs.uCornerRadius, cornerRadius);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.roundedBlitLocs.uTex, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(null);
  }

  renderFullscreen(
    width: number,
    height: number,
    timeSec: number,
    parallaxX: number,
    parallaxY: number,
    config: WallpaperConfig,
    palette: M3Palette,
    isSoftwareGl = this.isSoftwareRenderer,
  ): number {
    const gl = this.gl;
    const prevBlend = gl.isEnabled(gl.BLEND);
    gl.disable(gl.BLEND);
    const useSw = isSoftwareGl || this.isSoftwareRenderer;
    const prevVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const targetW = Math.max(2, prevVp[2] || width);
    const targetH = Math.max(2, prevVp[3] || height);
    const resolvedPal = resolveWallpaperPalette(config.paletteId, palette, config.toneOverride);

    const srcScale = useSw && targetW * targetH > 240_000 ? 0.5 : 1.0;
    const srcTarget = this.ensureTarget('sw', targetW * srcScale, targetH * srcScale);
    if (srcTarget) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, srcTarget.fbo);
      gl.viewport(0, 0, srcTarget.w, srcTarget.h);
      this.drawStylePass(srcTarget.w, srcTarget.h, timeSec, parallaxX, parallaxY, config, palette, useSw ? 0.0 : 1.0);

      // Apply 3-Pass Cinema Optical Post (Dual-Kawase Bloom + Anamorphic Glare + Optical CA + ACES Filmic)
      this.postPipeline.applyCinemaPost(
        srcTarget.tex,
        srcTarget.w,
        srcTarget.h,
        prevFbo,
        targetW,
        targetH,
        config.refraction,
        resolvedPal.mode === 'dark',
        config.grain,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
      gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
      if (prevBlend) gl.enable(gl.BLEND);
      return 5;
    }

    this.drawStylePass(width, height, timeSec, parallaxX, parallaxY, config, palette, useSw ? 0.0 : 1.0);
    if (prevBlend) gl.enable(gl.BLEND);
    return 1;
  }

  renderInRect(
    viewportW: number,
    viewportH: number,
    rect: Rect,
    cornerRadius: number,
    exportW: number,
    exportH: number,
    timeSec: number,
    parallaxX: number,
    parallaxY: number,
    config: WallpaperConfig,
    palette: M3Palette,
    isSoftwareGl = this.isSoftwareRenderer,
  ): number {
    const gl = this.gl;
    const useSw = isSoftwareGl || this.isSoftwareRenderer;
    const scale = useSw ? 0.65 : 1.0;
    const maxEdge = useSw ? 420 : 960;
    const aspect = Math.max(0.25, Math.min(4.0, exportW / Math.max(1, exportH)));
    let targetW = Math.max(96, Math.round(rect.w * scale));
    let targetH = Math.max(96, Math.round(targetW / aspect));
    if (targetW > maxEdge || targetH > maxEdge) {
      const k = maxEdge / Math.max(targetW, targetH);
      targetW = Math.max(96, Math.round(targetW * k));
      targetH = Math.max(96, Math.round(targetH * k));
    }

    const isStatic = (config.motionMode ?? 'static') === 'static';
    const previewKey = isStatic
      ? [
          targetW,
          targetH,
          config.engine,
          config.variant,
          config.seed,
          config.paletteId,
          config.toneOverride ?? 'auto',
          config.complexity.toFixed(3),
          config.refraction.toFixed(3),
          config.scale.toFixed(3),
          config.colorShift.toFixed(3),
          config.angle.toFixed(3),
          config.grain.toFixed(3),
          parallaxX.toFixed(3),
          parallaxY.toFixed(3),
          palette.mode,
          palette.primary[0].toFixed(3),
          palette.primary[1].toFixed(3),
          palette.primary[2].toFixed(3),
        ].join('|')
      : '';

    const target = this.ensureTarget('preview', targetW, targetH);
    if (!target) return 0;

    if (isStatic && previewKey === this.previewContentKey) {
      this.blitRoundedTexture(viewportW, viewportH, rect, cornerRadius, target.tex);
      return 1;
    }

    const srcTarget = this.ensureTarget('postSrc', targetW, targetH);
    if (!srcTarget) return 0;

    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const prevVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const prevBlend = gl.isEnabled(gl.BLEND);
    const resolvedPal = resolveWallpaperPalette(config.paletteId, palette, config.toneOverride);

    // Pass 1: Render generative artwork / Runtime DNA / GPU Ping-Pong physics into srcTarget
    gl.bindFramebuffer(gl.FRAMEBUFFER, srcTarget.fbo);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, srcTarget.w, srcTarget.h);
    this.drawStylePass(srcTarget.w, srcTarget.h, timeSec, parallaxX, parallaxY, config, palette, useSw ? 0.0 : 1.0);

    // Pass 2..4: 3-Pass Cinema Optical Post (Bright-Pass -> Dual-Kawase Anamorphic Bloom -> ACES Filmic Composite)
    this.postPipeline.applyCinemaPost(
      srcTarget.tex,
      srcTarget.w,
      srcTarget.h,
      target.fbo,
      target.w,
      target.h,
      config.refraction,
      resolvedPal.mode === 'dark',
      config.grain,
    );

    this.previewContentKey = previewKey;

    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
    gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
    if (prevBlend) gl.enable(gl.BLEND);

    this.blitRoundedTexture(viewportW, viewportH, rect, cornerRadius, target.tex);
    return 5;
  }

  private renderCachedCard(
    cache: Map<string, CachedTexEntry>,
    maxEntries: number,
    slotKey: string,
    contentKey: string,
    texW: number,
    texH: number,
    viewportW: number,
    viewportH: number,
    rect: Rect,
    cornerRadius: number,
    config: WallpaperConfig,
    palette: M3Palette,
    allowBake: boolean,
  ): { drawCalls: number; baked: boolean; ready: boolean } {
    const gl = this.gl;
    let entry = cache.get(slotKey);
    const isFresh = entry !== undefined && entry.key === contentKey;
    if (!isFresh && !allowBake) {
      return { drawCalls: 0, baked: false, ready: false };
    }

    let drawCalls = 0;
    let baked = false;

    if (!entry) {
      let recycledTex: WebGLTexture | null = null;
      if (cache.size >= maxEntries) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey !== undefined) {
          const oldest = cache.get(oldestKey);
          cache.delete(oldestKey);
          recycledTex = oldest?.tex ?? null;
        }
      }
      const tex = recycledTex ?? gl.createTexture();
      if (!tex) return { drawCalls: 0, baked: false, ready: false };
      if (!recycledTex) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindTexture(gl.TEXTURE_2D, null);
      }
      entry = { tex, key: '' };
      cache.set(slotKey, entry);
    } else {
      cache.delete(slotKey);
      cache.set(slotKey, entry);
    }

    if (entry.key !== contentKey) {
      if (!this.thumbFbo) {
        this.thumbFbo = gl.createFramebuffer();
      }
      if (this.thumbFbo) {
        const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
        const prevVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
        const prevBlend = gl.isEnabled(gl.BLEND);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.thumbFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, entry.tex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
          gl.disable(gl.BLEND);
          gl.viewport(0, 0, texW, texH);
          const staticCfg: WallpaperConfig = { ...config, motionMode: 'static' };
          this.drawStylePass(texW, texH, 0, 0, 0, staticCfg, palette, 0.0);
          entry.key = contentKey;
          drawCalls += 1;
          baked = true;
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
        gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
        if (prevBlend) gl.enable(gl.BLEND);
      }
    }

    this.blitRoundedTexture(viewportW, viewportH, rect, cornerRadius, entry.tex);
    return { drawCalls: drawCalls + 1, baked, ready: true };
  }

  renderThumbnailInRect(
    viewportW: number,
    viewportH: number,
    rect: Rect,
    cornerRadius: number,
    config: WallpaperConfig,
    palette: M3Palette,
  ): number {
    const slotKey = `${config.engine}:${config.variant}`;
    const contentKey = [
      slotKey,
      config.seed,
      config.paletteId,
      config.toneOverride ?? 'auto',
      config.complexity.toFixed(2),
      config.refraction.toFixed(2),
      config.scale.toFixed(2),
      config.colorShift.toFixed(2),
      config.angle.toFixed(2),
      palette.mode,
      palette.primary[0].toFixed(3),
      palette.primary[1].toFixed(3),
      palette.primary[2].toFixed(3),
    ].join('|');
    const thumbSize = this.isSoftwareRenderer ? 64 : THUMB_TEX_SIZE;
    return this.renderCachedCard(
      this.thumbCache,
      THUMB_CACHE_MAX,
      slotKey,
      contentKey,
      thumbSize,
      thumbSize,
      viewportW,
      viewportH,
      rect,
      cornerRadius,
      config,
      palette,
      true,
    ).drawCalls;
  }

  renderFeedCardInRect(
    viewportW: number,
    viewportH: number,
    rect: Rect,
    cornerRadius: number,
    cardId: string,
    config: WallpaperConfig,
    palette: M3Palette,
    allowBake: boolean,
  ): { drawCalls: number; baked: boolean; ready: boolean } {
    const contentKey = [
      cardId,
      config.engine,
      config.variant,
      config.seed,
      config.paletteId,
      config.toneOverride ?? 'auto',
      config.complexity.toFixed(2),
      config.refraction.toFixed(2),
      config.scale.toFixed(2),
      config.colorShift.toFixed(2),
      config.angle.toFixed(2),
      palette.mode,
      palette.primary[0].toFixed(3),
      palette.primary[1].toFixed(3),
      palette.primary[2].toFixed(3),
    ].join('|');
    const texW = this.isSoftwareRenderer ? FEED_CARD_SW_W : FEED_CARD_TEX_W;
    const texH = this.isSoftwareRenderer ? FEED_CARD_SW_H : FEED_CARD_TEX_H;
    return this.renderCachedCard(
      this.feedCache,
      FEED_CACHE_MAX,
      cardId,
      contentKey,
      texW,
      texH,
      viewportW,
      viewportH,
      rect,
      cornerRadius,
      config,
      palette,
      allowBake,
    );
  }

  renderToPixels(
    rawWidth: number,
    rawHeight: number,
    timeSec: number,
    config: WallpaperConfig,
    palette: M3Palette,
    explicitPhase01?: number,
  ): { width: number; height: number; pixels: Uint8Array } | null {
    const gl = this.gl;
    const { width, height } = clampExportDimensions(rawWidth, rawHeight);
    const maxTex = (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) || 4096;
    const w = Math.min(width, maxTex);
    const h = Math.min(height, maxTex);

    const srcTex = gl.createTexture();
    const srcFbo = gl.createFramebuffer();
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!srcTex || !srcFbo || !tex || !fbo) {
      if (srcTex) gl.deleteTexture(srcTex);
      if (srcFbo) gl.deleteFramebuffer(srcFbo);
      if (tex) gl.deleteTexture(tex);
      if (fbo) gl.deleteFramebuffer(fbo);
      return null;
    }

    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const prevVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const prevBlend = gl.isEnabled(gl.BLEND);
    const resolvedPal = resolveWallpaperPalette(config.paletteId, palette, config.toneOverride);

    try {
      const initTexFbo = (t: WebGLTexture, f: WebGLFramebuffer): boolean => {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      };

      if (!initTexFbo(srcTex, srcFbo) || !initTexFbo(tex, fbo)) {
        return null;
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, srcFbo);
      gl.disable(gl.BLEND);
      gl.viewport(0, 0, w, h);
      this.drawStylePass(w, h, timeSec, 0, 0, config, palette, 1.0, explicitPhase01);

      this.postPipeline.applyCinemaPost(
        srcTex,
        w,
        h,
        fbo,
        w,
        h,
        config.refraction,
        resolvedPal.mode === 'dark',
        config.grain,
      );

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      const bottomUp = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bottomUp);

      const topDown = new Uint8Array(w * h * 4);
      const rowBytes = w * 4;
      for (let y = 0; y < h; y++) {
        const srcOff = (h - 1 - y) * rowBytes;
        const dstOff = y * rowBytes;
        topDown.set(bottomUp.subarray(srcOff, srcOff + rowBytes), dstOff);
      }
      return { width: w, height: h, pixels: topDown };
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
      gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
      if (prevBlend) gl.enable(gl.BLEND);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.deleteFramebuffer(srcFbo);
      gl.deleteTexture(srcTex);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
    }
  }

  verifyAllStyleShaders(): {
    total: number;
    compiled: number;
    failed: { id: string; error: string }[];
  } {
    const baseResult = this.programCache.verifyStyles(WALLPAPER_STYLE_MODULES);
    // Also verify 6 diverse Runtime DNA Compiler chromosomes compile cleanly in WebGL2
    const dnaBaseSpec = getStyleModule('genesis', 0).spec;
    const sampleSeeds = [0x112233, 0x445566, 0x778899, 0xaabbcc, 0xddeeff, 0x314159];
    const dnaModules = sampleSeeds.map((s) => compileDnaStyleModule(s, 0, dnaBaseSpec).module);
    const dnaResult = this.programCache.verifyStyles(dnaModules);
    return {
      total: baseResult.total,
      compiled: baseResult.compiled,
      failed: [...baseResult.failed, ...dnaResult.failed],
    };
  }

  dispose(): void {
    const gl = this.gl;
    if (this.swTex) gl.deleteTexture(this.swTex);
    if (this.swFbo) gl.deleteFramebuffer(this.swFbo);
    if (this.previewTex) gl.deleteTexture(this.previewTex);
    if (this.previewFbo) gl.deleteFramebuffer(this.previewFbo);
    if (this.postSrcTex) gl.deleteTexture(this.postSrcTex);
    if (this.postSrcFbo) gl.deleteFramebuffer(this.postSrcFbo);
    if (this.thumbFbo) gl.deleteFramebuffer(this.thumbFbo);
    for (const entry of this.thumbCache.values()) gl.deleteTexture(entry.tex);
    this.thumbCache.clear();
    for (const entry of this.feedCache.values()) gl.deleteTexture(entry.tex);
    this.feedCache.clear();
    this.simPipeline.dispose();
    this.postPipeline.dispose();
    this.programCache.dispose();
    gl.deleteProgram(this.roundedBlitProgram);
    gl.deleteVertexArray(this.vao);
  }
}
