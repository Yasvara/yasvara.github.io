import { createProgram } from './glUtils';
import { RGBA } from './m3Color';

const MAX_GLYPH_QUADS = 16384;
const FLOATS_PER_QUAD = 16; // aDestRect(4), aUvRect(4), aColor(4), aClipRect(4)
const ATLAS_SIZE = 2048;

export type FontFamily = 'sans' | 'mono';
export type FontWeight = 400 | 500 | 600 | 700;
export type TextAlign = 'left' | 'center' | 'right';

export interface TextStyle {
  readonly family: FontFamily;
  readonly weight: FontWeight;
  readonly size: number;
  readonly letterSpacing?: number;
}

interface GlyphMetrics {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
  readonly w: number; // logical CSS px
  readonly h: number; // logical CSS px
  readonly bearingX: number; // logical CSS px
  readonly bearingY: number; // logical CSS px from baseline up
  readonly advance: number; // logical CSS px
}

const TEXT_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec4 aDestRect; // x, y, w, h in CSS pixels
layout(location = 1) in vec4 aUvRect;   // u0, v0, u1, v1
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec4 aClipRect; // x, y, w, h (w <= 0 => unclipped)

uniform vec2 uViewport;

out vec2 vUv;
out vec4 vColor;
out vec2 vScreenPx;
out vec2 vGlyphCenterPx;
out vec4 vClipRect;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  vec2 px = aDestRect.xy + corner * aDestRect.zw;
  vScreenPx = px;
  vGlyphCenterPx = aDestRect.xy + aDestRect.zw * 0.5;
  vUv = mix(aUvRect.xy, aUvRect.zw, corner);
  vColor = aColor;
  vClipRect = aClipRect;

  vec2 ndc = vec2(
    (px.x / uViewport.x) * 2.0 - 1.0,
    1.0 - (px.y / uViewport.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const TEXT_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec4 vColor;
in vec2 vScreenPx;
in vec2 vGlyphCenterPx;
in vec4 vClipRect;

uniform vec2 uViewport;
uniform sampler2D uAtlas;
uniform sampler2D uBackdropBlur;
uniform vec4 uAdaptiveParams; // (enabled, glassBaseLuma, glassTintMix, 0.0)

out vec4 fragColor;

void main() {
  if (vClipRect.z > 0.0) {
    if (
      vScreenPx.x < vClipRect.x ||
      vScreenPx.x > vClipRect.x + vClipRect.z ||
      vScreenPx.y < vClipRect.y ||
      vScreenPx.y > vClipRect.y + vClipRect.w
    ) {
      discard;
    }
  }
  float alpha = texture(uAtlas, vUv).a;
  if (alpha < 0.01) discard;

  vec3 ink = vColor.rgb;
  float outAlpha = vColor.a;
  if (uAdaptiveParams.x > 0.5) {
    vec2 invVp = 1.0 / max(uViewport, vec2(1.0));
    vec2 cuv = clamp(vec2(vGlyphCenterPx.x * invVp.x, 1.0 - vGlyphCenterPx.y * invVp.y), vec2(0.002), vec2(0.998));
    // 5-tap word-coherent horizontal window (+/-36px) prevents mid-word color splits over busy game UI/photos
    float d1 = 18.0 * invVp.x;
    float d2 = 36.0 * invVp.x;
    vec3 bg =
      texture(uBackdropBlur, cuv).rgb * 0.30 +
      texture(uBackdropBlur, clamp(cuv - vec2(d1, 0.0), vec2(0.002), vec2(0.998))).rgb * 0.22 +
      texture(uBackdropBlur, clamp(cuv + vec2(d1, 0.0), vec2(0.002), vec2(0.998))).rgb * 0.22 +
      texture(uBackdropBlur, clamp(cuv - vec2(d2, 0.0), vec2(0.002), vec2(0.998))).rgb * 0.13 +
      texture(uBackdropBlur, clamp(cuv + vec2(d2, 0.0), vec2(0.002), vec2(0.998))).rgb * 0.13;
    float bgY = dot(bg, vec3(0.2126, 0.7152, 0.0722));
    float effY = mix(bgY, uAdaptiveParams.y, uAdaptiveParams.z);
    float inkY = dot(ink, vec3(0.2126, 0.7152, 0.0722));
    float chroma = max(ink.r, max(ink.g, ink.b)) - min(ink.r, min(ink.g, ink.b));

    if (inkY < 0.52) {
      // Decisive WCAG perceptual crossover (0.49..0.53): never stalls in low-contrast 50% gray!
      float darkBg = 1.0 - smoothstep(0.49, 0.53, effY);
      float targetLuma = mix(1.0, 0.88, clamp(inkY / 0.48, 0.0, 1.0));
      vec3 liftedAccent = mix(vec3(targetLuma), clamp(ink * 2.1 + vec3(0.38), 0.0, 1.0), clamp(chroma * 2.4, 0.0, 0.85));
      ink = mix(ink, liftedAccent, darkBg);
      outAlpha = min(1.0, outAlpha + (1.0 - outAlpha) * 0.62 * darkBg);
    } else {
      // Decisive WCAG perceptual crossover for dark-mode white ink passing over bright scenes
      float brightBg = smoothstep(0.52, 0.56, effY);
      float targetLuma = mix(0.20, 0.06, clamp((inkY - 0.52) / 0.48, 0.0, 1.0));
      vec3 deepenedAccent = mix(vec3(targetLuma), ink * 0.34, clamp(chroma * 2.4, 0.0, 0.85));
      ink = mix(ink, deepenedAccent, brightBg);
    }
  }

  fragColor = vec4(ink, outAlpha * alpha);
}
`;

const FONT_FACE_SOURCES: readonly { family: string; weight: string; url: string }[] = [
  {
    family: 'Plus Jakarta Sans',
    weight: '400',
    url: 'https://fonts.gstatic.com/s/plusjakartasans/v8/LDIbaomQNQcsA88c7O9yZ4KMCoOg4IA6-91aHEjcWuA_qU79TR_V.woff2',
  },
  {
    family: 'Plus Jakarta Sans',
    weight: '500',
    url: 'https://fonts.gstatic.com/s/plusjakartasans/v8/LDIbaomQNQcsA88c7O9yZ4KMCoOg4IA6-91aHEjcWuA_m079TR_V.woff2',
  },
  {
    family: 'Plus Jakarta Sans',
    weight: '600',
    url: 'https://fonts.gstatic.com/s/plusjakartasans/v8/LDIbaomQNQcsA88c7O9yZ4KMCoOg4IA6-91aHEjcWuA_d0n9TR_V.woff2',
  },
  {
    family: 'Plus Jakarta Sans',
    weight: '700',
    url: 'https://fonts.gstatic.com/s/plusjakartasans/v8/LDIbaomQNQcsA88c7O9yZ4KMCoOg4IA6-91aHEjcWuA_Tkn9TR_V.woff2',
  },
  {
    family: 'JetBrains Mono',
    weight: '400',
    url: 'https://fonts.gstatic.com/s/jetbrainsmono/v20/tDbY2o-flEEny0FZhsfKu5WU4zr3E_BX0PnT8RD8yKxTOlOV.woff2',
  },
  {
    family: 'JetBrains Mono',
    weight: '600',
    url: 'https://fonts.gstatic.com/s/jetbrainsmono/v20/tDbY2o-flEEny0FZhsfKu5WU4zr3E_BX0PnT8RD8FqtTOlOV.woff2',
  },
];

export class TextEngine {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private readonly texture: WebGLTexture;
  private readonly uViewportLoc: WebGLUniformLocation | null;
  private readonly uAtlasLoc: WebGLUniformLocation | null;
  private readonly uBackdropBlurLoc: WebGLUniformLocation | null;
  private readonly uAdaptiveParamsLoc: WebGLUniformLocation | null;

  private adaptiveBlurTex: WebGLTexture | null = null;
  private adaptiveGlassBaseLuma = 0.96;
  private adaptiveGlassTintMix = 0.14;

  private readonly data: Float32Array;
  private count = 0;

  private readonly atlasCanvas: HTMLCanvasElement | OffscreenCanvas;
  private readonly atlasCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  private readonly glyphs = new Map<string, GlyphMetrics>();
  private readonly wrapCache = new Map<string, readonly string[]>();

  private atlasDpr: number;
  private shelfX = 2;
  private shelfY = 2;
  private shelfH = 0;
  private dirtyAtlas = false;
  public fontsLoaded = false;

  constructor(gl: WebGL2RenderingContext, atlasDpr: number) {
    this.gl = gl;
    this.atlasDpr = Math.max(1, Math.min(2.5, atlasDpr));
    this.program = createProgram(gl, TEXT_VS, TEXT_FS, 'text-atlas');
    this.uViewportLoc = gl.getUniformLocation(this.program, 'uViewport');
    this.uAtlasLoc = gl.getUniformLocation(this.program, 'uAtlas');
    this.uBackdropBlurLoc = gl.getUniformLocation(this.program, 'uBackdropBlur');
    this.uAdaptiveParamsLoc = gl.getUniformLocation(this.program, 'uAdaptiveParams');

    this.data = new Float32Array(MAX_GLYPH_QUADS * FLOATS_PER_QUAD);

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const tex = gl.createTexture();
    if (!vao || !vbo || !tex) throw new Error('Failed to create TextEngine GL objects');
    this.vao = vao;
    this.vbo = vbo;
    this.texture = tex;

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);

    const stride = FLOATS_PER_QUAD * 4;
    for (let loc = 0; loc < 4; loc++) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, loc * 16);
      gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    if (typeof document !== 'undefined') {
      const el = document.createElement('canvas');
      el.width = ATLAS_SIZE;
      el.height = ATLAS_SIZE;
      this.atlasCanvas = el;
    } else if (typeof OffscreenCanvas !== 'undefined') {
      this.atlasCanvas = new OffscreenCanvas(ATLAS_SIZE, ATLAS_SIZE);
    } else {
      throw new Error('No 2D canvas surface available for TextEngine');
    }
    const ctx = (this.atlasCanvas.getContext('2d', { willReadFrequently: false }) ??
      this.atlasCanvas.getContext('2d')) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (!ctx) throw new Error('Failed to create 2D glyph rasterizer context');
    this.atlasCtx = ctx;

    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, ATLAS_SIZE, ATLAS_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  public async loadWebFonts(onReady: () => void): Promise<void> {
    const fontSet: FontFaceSet | undefined =
      typeof document !== 'undefined'
        ? document.fonts
        : (globalThis as unknown as { fonts?: FontFaceSet }).fonts;
    if (typeof FontFace === 'undefined' || !fontSet) return;

    const tasks = FONT_FACE_SOURCES.map(async (src) => {
      try {
        const ff = new FontFace(src.family, `url(${src.url}) format('woff2')`, {
          weight: src.weight,
          style: 'normal',
          display: 'swap',
        });
        const loaded = await Promise.race([
          ff.load(),
          new Promise<null>((resolve) => globalThis.setTimeout(() => resolve(null), 2600)),
        ]);
        if (loaded) {
          (fontSet as unknown as { add: (face: FontFace) => void }).add(loaded);
          return true;
        }
      } catch {
        // Offline or blocked CDN: gracefully keep system geometric sans / mono
      }
      return false;
    });

    const results = await Promise.all(tasks);
    if (results.some(Boolean)) {
      this.fontsLoaded = true;
      this.clearAtlas();
      onReady();
    }
  }

  public setAtlasDpr(dpr: number): void {
    const next = Math.max(1, Math.min(2.5, dpr));
    if (Math.abs(next - this.atlasDpr) > 0.15) {
      this.atlasDpr = next;
      this.clearAtlas();
    }
  }

  public clearAtlas(): void {
    this.glyphs.clear();
    this.wrapCache.clear();
    this.shelfX = 2;
    this.shelfY = 2;
    this.shelfH = 0;
    this.atlasCtx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
    this.dirtyAtlas = true;
  }

  private cssFont(style: TextStyle): string {
    const px = Math.round(style.size * this.atlasDpr * 10) / 10;
    const fam =
      style.family === 'mono'
        ? '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
        : '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    return `${style.weight} ${px}px ${fam}`;
  }

  private getGlyph(ch: string, style: TextStyle): GlyphMetrics {
    const sizeKey = Math.round(style.size * 2) / 2;
    const key = `${style.family}:${style.weight}:${sizeKey}:${ch}`;
    const cached = this.glyphs.get(key);
    if (cached) return cached;

    const ctx = this.atlasCtx;
    ctx.font = this.cssFont(style);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';

    const m = ctx.measureText(ch);
    const dpr = this.atlasDpr;
    const advance = m.width / dpr;

    if (ch === ' ' || ch === '\t') {
      const spaceAdv = advance * (style.family === 'sans' ? 1.14 : 1.0);
      const spaceMetrics: GlyphMetrics = {
        u0: 0,
        v0: 0,
        u1: 0,
        v1: 0,
        w: 0,
        h: 0,
        bearingX: 0,
        bearingY: 0,
        advance: ch === '\t' ? spaceAdv * 2 : spaceAdv,
      };
      this.glyphs.set(key, spaceMetrics);
      return spaceMetrics;
    }

    const pad = 3;
    const left = Math.ceil(Math.max(0, m.actualBoundingBoxLeft ?? 0)) + pad;
    const right = Math.ceil(Math.max(m.width, m.actualBoundingBoxRight ?? m.width)) + pad;
    const ascent = Math.ceil(m.actualBoundingBoxAscent ?? style.size * dpr * 0.85) + pad;
    const descent = Math.ceil(m.actualBoundingBoxDescent ?? style.size * dpr * 0.25) + pad;

    const gw = Math.max(2, left + right);
    const gh = Math.max(2, ascent + descent);

    if (this.shelfX + gw + 2 > ATLAS_SIZE) {
      this.shelfX = 2;
      this.shelfY += this.shelfH + 2;
      this.shelfH = 0;
    }
    if (this.shelfY + gh + 2 > ATLAS_SIZE) {
      // Shelf full: reset cleanly
      this.clearAtlas();
      return this.getGlyph(ch, style);
    }

    const gx = this.shelfX;
    const gy = this.shelfY;
    this.shelfX += gw + 2;
    if (gh > this.shelfH) this.shelfH = gh;

    ctx.clearRect(gx, gy, gw, gh);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(ch, gx + left, gy + ascent);
    this.dirtyAtlas = true;

    const metrics: GlyphMetrics = {
      u0: gx / ATLAS_SIZE,
      v0: gy / ATLAS_SIZE,
      u1: (gx + gw) / ATLAS_SIZE,
      v1: (gy + gh) / ATLAS_SIZE,
      w: gw / dpr,
      h: gh / dpr,
      bearingX: -left / dpr,
      bearingY: ascent / dpr,
      advance,
    };
    this.glyphs.set(key, metrics);
    return metrics;
  }

  public measureWidth(text: string, style: TextStyle): number {
    const tracking = style.letterSpacing ?? 0;
    let w = 0;
    for (let i = 0; i < text.length; i++) {
      w += this.getGlyph(text[i], style).advance;
      if (i + 1 < text.length) w += tracking;
    }
    return w;
  }

  public truncateToWidth(text: string, style: TextStyle, maxWidth: number): string {
    if (this.measureWidth(text, style) <= maxWidth) return text;
    const ellipsis = '...';
    const ellW = this.measureWidth(ellipsis, style);
    let out = '';
    let w = 0;
    const tracking = style.letterSpacing ?? 0;
    for (let i = 0; i < text.length; i++) {
      const adv = this.getGlyph(text[i], style).advance + (i > 0 ? tracking : 0);
      if (w + adv + ellW > maxWidth) break;
      w += adv;
      out += text[i];
    }
    return out.trimEnd() + ellipsis;
  }

  public wrapLines(text: string, style: TextStyle, maxWidth: number): readonly string[] {
    const cacheKey = `${style.family}:${style.weight}:${style.size}:${Math.round(maxWidth)}:${text}`;
    const cached = this.wrapCache.get(cacheKey);
    if (cached) return cached;

    const words = text.split(' ');
    const lines: string[] = [];
    let current = '';
    const spaceW = this.getGlyph(' ', style).advance;
    let currentW = 0;

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const wordW = this.measureWidth(word, style);
      if (current.length === 0) {
        current = word;
        currentW = wordW;
      } else if (currentW + spaceW + wordW <= maxWidth) {
        current += ' ' + word;
        currentW += spaceW + wordW;
      } else {
        lines.push(current);
        current = word;
        currentW = wordW;
      }
    }
    if (current.length > 0) lines.push(current);
    this.wrapCache.set(cacheKey, lines);
    return lines;
  }

  public setAdaptiveBackdrop(
    blurTex: WebGLTexture | null,
    glassBaseLuma = 0.96,
    glassTintMix = 0.14,
  ): void {
    this.adaptiveBlurTex = blurTex;
    this.adaptiveGlassBaseLuma = glassBaseLuma;
    this.adaptiveGlassTintMix = glassTintMix;
  }

  public begin(): void {
    this.count = 0;
  }

  /**
   * Draws a single line of text where (x, topY) is the top of the line box.
   */
  public drawText(
    text: string,
    x: number,
    topY: number,
    style: TextStyle,
    color: RGBA,
    align: TextAlign = 'left',
    maxWidth?: number,
    clip?: { x: number; y: number; w: number; h: number },
  ): number {
    const finalStr = maxWidth !== undefined ? this.truncateToWidth(text, style, maxWidth) : text;
    const totalW = this.measureWidth(finalStr, style);
    let cursorX = x;
    if (align === 'center') cursorX = x - totalW * 0.5;
    else if (align === 'right') cursorX = x - totalW;

    const baselineY = topY + style.size * 0.86;
    const tracking = style.letterSpacing ?? 0;
    const d = this.data;

    const cx = clip?.x ?? 0;
    const cy = clip?.y ?? 0;
    const cw = clip?.w ?? 0;
    const ch = clip?.h ?? 0;

    for (let i = 0; i < finalStr.length; i++) {
      const g = this.getGlyph(finalStr[i], style);
      if (g.w > 0 && this.count < MAX_GLYPH_QUADS) {
        const o = this.count * FLOATS_PER_QUAD;
        d[o + 0] = Math.round((cursorX + g.bearingX) * 2) * 0.5;
        d[o + 1] = Math.round((baselineY - g.bearingY) * 2) * 0.5;
        d[o + 2] = g.w;
        d[o + 3] = g.h;

        d[o + 4] = g.u0;
        d[o + 5] = g.v0;
        d[o + 6] = g.u1;
        d[o + 7] = g.v1;

        d[o + 8] = color[0];
        d[o + 9] = color[1];
        d[o + 10] = color[2];
        d[o + 11] = color[3];

        d[o + 12] = cx;
        d[o + 13] = cy;
        d[o + 14] = cw;
        d[o + 15] = ch;
        this.count++;
      }
      cursorX += g.advance + tracking;
    }
    return totalW;
  }

  /**
   * Draws multi-line wrapped text and returns the final bottom Y coordinate.
   */
  public drawWrappedText(
    text: string,
    x: number,
    topY: number,
    maxWidth: number,
    style: TextStyle,
    color: RGBA,
    lineHeightMultiplier = 1.5,
    maxLines?: number,
    clip?: { x: number; y: number; w: number; h: number },
  ): number {
    const lines = this.wrapLines(text, style, maxWidth);
    const lineH = style.size * lineHeightMultiplier;
    const limit = maxLines !== undefined ? Math.min(lines.length, maxLines) : lines.length;
    for (let i = 0; i < limit; i++) {
      let line = lines[i];
      if (maxLines !== undefined && i === limit - 1 && lines.length > limit) {
        line = this.truncateToWidth(line + '...', style, maxWidth);
      }
      this.drawText(line, x, topY + i * lineH, style, color, 'left', undefined, clip);
    }
    return topY + limit * lineH;
  }

  public flush(viewportW: number, viewportH: number): number {
    if (this.count === 0) return 0;
    const gl = this.gl;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    if (this.dirtyAtlas) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.atlasCanvas);
      this.dirtyAtlas = false;
    }

    gl.useProgram(this.program);
    gl.uniform2f(this.uViewportLoc, viewportW, viewportH);
    gl.uniform1i(this.uAtlasLoc, 0);

    if (this.adaptiveBlurTex) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.adaptiveBlurTex);
      gl.uniform1i(this.uBackdropBlurLoc, 1);
      gl.uniform4f(
        this.uAdaptiveParamsLoc,
        1.0,
        this.adaptiveGlassBaseLuma,
        this.adaptiveGlassTintMix,
        0.0,
      );
      gl.activeTexture(gl.TEXTURE0);
    } else {
      gl.uniform1i(this.uBackdropBlurLoc, 0);
      gl.uniform4f(this.uAdaptiveParamsLoc, 0.0, 0.96, 0.14, 0.0);
    }

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, this.count * FLOATS_PER_QUAD));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.bindVertexArray(null);

    this.count = 0;
    return 1;
  }

  public dispose(): void {
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteBuffer(this.vbo);
    this.gl.deleteTexture(this.texture);
    this.gl.deleteProgram(this.program);
  }
}
