import type { CompiledVectorDrawable } from './composeIR';
import { createProgram } from '../engine/glUtils';
import { Rect } from '../engine/layout';
import { M3Palette, RGBA } from '../engine/m3Color';
import { clamp } from '../engine/spring';

export type CornerRadii = readonly [number, number, number, number]; // [tl, tr, br, bl]

export interface ComposeHitTarget {
  readonly id: string;
  readonly rect: Rect; // Viewport CSS pixels
  readonly action: () => void;
  readonly onDrag?: (clientX: number) => void;
}

export function rgbaCss(c: RGBA, alphaScale = 1): string {
  const r = Math.round(clamp(c[0], 0, 1) * 255);
  const g = Math.round(clamp(c[1], 0, 1) * 255);
  const b = Math.round(clamp(c[2], 0, 1) * 255);
  const a = clamp(c[3] * alphaScale, 0, 1);
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

export function mixColor(a: RGBA, b: RGBA, t: number): RGBA {
  const k = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
    a[3] + (b[3] - a[3]) * k,
  ];
}

export function roundRectPath(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | CornerRadii,
): void {
  const [tl0, tr0, br0, bl0] = typeof r === 'number' ? [r, r, r, r] : r;
  const maxR = Math.min(w, h) * 0.5;
  const tl = Math.min(tl0, maxR);
  const tr = Math.min(tr0, maxR);
  const br = Math.min(br0, maxR);
  const bl = Math.min(bl0, maxR);

  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  if (tr > 0) ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  if (br > 0) ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  if (bl > 0) ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  if (tl > 0) ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

export function fillRoundRect(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | CornerRadii,
  fill: string,
): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function strokeRoundRect(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | CornerRadii,
  stroke: string,
  lineWidth: number,
): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

/**
 * Renders a real compiled Android VectorDrawable XML (`<vector><path android:pathData="..."/>`)
 * directly via native Path2D with exact viewport scaling and Compose tinting.
 */
const path2dCache = new Map<string, Path2D>();
function getCachedPath2D(d: string): Path2D {
  let p = path2dCache.get(d);
  if (!p) {
    p = new Path2D(d);
    path2dCache.set(d, p);
  }
  return p;
}

export function drawVectorDrawable(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  vec: CompiledVectorDrawable | undefined,
  x: number,
  y: number,
  size: number,
  tintCss?: string,
): void {
  if (!vec || typeof Path2D === 'undefined') return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / vec.viewportW, size / vec.viewportH);
  for (const p of vec.paths) {
    const path2d = getCachedPath2D(p.d);
    if (p.alpha !== undefined) ctx.globalAlpha *= p.alpha;
    if (p.stroke && !p.fill) {
      ctx.strokeStyle = tintCss ?? p.stroke;
      ctx.lineWidth = p.strokeWidth ?? 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(path2d);
    } else {
      const resolvedFill =
        tintCss ??
        (p.fill && !p.fill.startsWith('@') && !p.fill.startsWith('?') ? p.fill : '#ffffff');
      ctx.fillStyle = resolvedFill;
      ctx.fill(path2d);
    }
  }
  ctx.restore();
}

/**
 * Exact MaterialShapes.Cookie9Sided harmonic scalloped badge used by Pentas SettingsActivity.kt Hero.
 */
export function drawCookie9Sided(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  fillCss: string,
): void {
  ctx.save();
  ctx.beginPath();
  const steps = 144;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = radius * (0.91 + 0.09 * Math.cos(9 * a));
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fillCss;
  ctx.fill();
  ctx.restore();
}

/**
 * O(1) LRU cache for Canvas2D `measureText` keyed by `(font, text)`.
 * Eliminates repeated HarfBuzz/Pango text-shaping calls during 120 FPS scrolling.
 */
const textWidthCache = new Map<string, number>();
const TEXT_WIDTH_CACHE_MAX = 4096;

export function measureTextCached(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  text: string,
): number {
  if (!text) return 0;
  const key = `${ctx.font}\u0000${text}`;
  const cached = textWidthCache.get(key);
  if (cached !== undefined) return cached;
  const w = ctx.measureText(text).width;
  if (textWidthCache.size >= TEXT_WIDTH_CACHE_MAX) {
    // Evict oldest 1024 entries in a single amortized sweep
    let drop = 1024;
    for (const k of textWidthCache.keys()) {
      textWidthCache.delete(k);
      if (--drop <= 0) break;
    }
  }
  textWidthCache.set(key, w);
  return w;
}

function truncateEllipsisCached(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (measureTextCached(ctx, text) <= maxWidth) return text;
  let lo = 1;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (measureTextCached(ctx, `${text.slice(0, mid)}…`) <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return `${text.slice(0, lo)}…`;
}

/**
 * Truncates text cleanly with ellipsis to fit maxWidth (matching TextOverflow.Ellipsis).
 */
export function drawComposeText(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    size: number;
    weight?: number;
    family?: 'sans' | 'mono';
    color: string;
    align?: CanvasTextAlign;
    baseline?: CanvasTextBaseline;
    maxWidth?: number;
  },
): void {
  const family =
    opts.family === 'mono'
      ? '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
      : '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, Roboto, sans-serif';
  ctx.font = `${opts.weight ?? 500} ${opts.size}px ${family}`;
  ctx.fillStyle = opts.color;
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.baseline ?? 'top';

  const out =
    opts.maxWidth !== undefined && opts.maxWidth > 4
      ? truncateEllipsisCached(ctx, text, opts.maxWidth)
      : text;
  ctx.fillText(out, x, y);
}

export function drawWrappedComposeText(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  opts: {
    size: number;
    weight?: number;
    family?: 'sans' | 'mono';
    color: string;
    lineHeight?: number;
    maxLines?: number;
  },
): number {
  const family =
    opts.family === 'mono'
      ? '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
      : '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, Roboto, sans-serif';
  ctx.font = `${opts.weight ?? 400} ${opts.size}px ${family}`;
  ctx.fillStyle = opts.color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (measureTextCached(ctx, test) <= maxWidth || !cur) {
      cur = test;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);

  const maxLines = opts.maxLines ?? 4;
  const shown = lines.slice(0, maxLines);
  if (lines.length > maxLines && shown.length > 0) {
    shown[shown.length - 1] = truncateEllipsisCached(ctx, shown[shown.length - 1], maxWidth);
  }

  const lh = opts.lineHeight ?? opts.size * 1.38;
  for (let i = 0; i < shown.length; i++) {
    ctx.fillText(shown[i], x, y + i * lh);
  }
  return shown.length * lh;
}

/**
 * Draws the exact Yasvara Android 17 status bar seen in Laras & Pentas screenshots:
 * left clock + dot, center punch-hole, right net-speed + charging wattage + signal + Wi-Fi + green pill battery.
 */
export function drawYasvaraStatusBar(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  widthDp: number,
  p: M3Palette,
  batteryPct = 47,
  watts = '10.1W',
  darkSurface = true,
): void {
  const fg = darkSurface ? 'rgba(248,248,250,0.95)' : rgbaCss(p.onSurface, 0.92);
  const fgMuted = darkSurface ? 'rgba(235,235,240,0.72)' : rgbaCss(p.onSurfaceVariant, 0.8);
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');

  // Time + notification dot
  drawComposeText(ctx, `${hh}:${mm}`, 20, 12, { size: 12.5, weight: 700, color: fg });
  ctx.strokeStyle = fg;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(62, 18.5, 4.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(62, 18.5, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // POCO F7 center punch-hole camera
  ctx.fillStyle = '#060709';
  ctx.beginPath();
  ctx.arc(widthDp * 0.5, 18, 6.2, 0, Math.PI * 2);
  ctx.fill();

  // Right cluster: wattage + signal bars + Wi-Fi + green landscape battery pill
  const rightX = widthDp - 18;
  // Battery pill (green charging capsule with bolt + percentage)
  const batW = 28;
  const batH = 13.5;
  const batX = rightX - batW;
  const batY = 11.5;
  fillRoundRect(ctx, batX, batY, batW, batH, 4.5, 'rgba(255,255,255,0.22)');
  fillRoundRect(ctx, batX, batY, batW * 0.62, batH, 4.5, '#34d35e');
  drawComposeText(ctx, String(batteryPct), batX + batW * 0.54, batY + 2, {
    size: 9.2,
    weight: 800,
    color: '#07120a',
    align: 'center',
  });

  // Wi-Fi arc icon
  const wifiX = batX - 14;
  ctx.strokeStyle = fg;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(wifiX, 21.5, 6.5, -Math.PI * 0.78, -Math.PI * 0.22);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(wifiX, 21.5, 3.8, -Math.PI * 0.78, -Math.PI * 0.22);
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(wifiX, 21.5, 1.1, 0, Math.PI * 2);
  ctx.fill();

  // Cellular signal 4 bars
  const sigX = wifiX - 24;
  for (let i = 0; i < 4; i++) {
    const bh = 4 + i * 2.1;
    fillRoundRect(ctx, sigX + i * 3.8, 22 - bh, 2.4, bh, 1, fg);
  }

  // Wattage label (e.g. "⚡ 10.1W")
  drawComposeText(ctx, `⚡${watts}`, sigX - 6, 13.5, {
    size: 9.2,
    weight: 700,
    color: fgMuted,
    align: 'right',
  });
}

/**
 * Hardware-accelerated WebGL2 Rounded-Screen Texture Quad Renderer.
 * Renders the OffscreenCanvas Compose Surface inside the POCO F7 glass display
 * with exact anti-aliased corner clipping and zero DOM elements.
 */
const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[4](
  vec2(0.0, 0.0), vec2(1.0, 0.0), vec2(0.0, 1.0), vec2(1.0, 1.0)
);
uniform vec4 uRect;     // x, y, w, h in CSS px
uniform vec2 uViewport; // viewportW, viewportH
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p;
  vec2 px = uRect.xy + p * uRect.zw;
  vec2 ndc = (px / uViewport) * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform float uRadius;
out vec4 fragColor;
void main() {
  vec2 p = vUv * uSize - uSize * 0.5;
  vec2 b = uSize * 0.5 - vec2(uRadius);
  vec2 q = abs(p) - b;
  float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float alpha = 1.0 - smoothstep(-0.75, 0.75, dist);
  if (alpha < 0.005) discard;
  vec4 col = texture(uTex, vUv);
  fragColor = vec4(col.rgb, col.a * alpha);
}`;

export class ComposeWebGLSurface {
  private readonly gl: WebGL2RenderingContext;
  private readonly prog: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly tex: WebGLTexture;
  private readonly uRect: WebGLUniformLocation | null;
  private readonly uViewport: WebGLUniformLocation | null;
  private readonly uSize: WebGLUniformLocation | null;
  private readonly uRadius: WebGLUniformLocation | null;
  private readonly uTex: WebGLUniformLocation | null;

  private canvas: OffscreenCanvas | HTMLCanvasElement;
  private ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
  private pixelW = 0;
  private pixelH = 0;
  private texAllocW = 0;
  private texAllocH = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.prog = createProgram(gl, VERT_SRC, FRAG_SRC, 'ComposeWebGLSurface');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create ComposeWebGLSurface VAO');
    this.vao = vao;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create ComposeWebGLSurface texture');
    this.tex = tex;

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.uRect = gl.getUniformLocation(this.prog, 'uRect');
    this.uViewport = gl.getUniformLocation(this.prog, 'uViewport');
    this.uSize = gl.getUniformLocation(this.prog, 'uSize');
    this.uRadius = gl.getUniformLocation(this.prog, 'uRadius');
    this.uTex = gl.getUniformLocation(this.prog, 'uTex');

    if (typeof OffscreenCanvas !== 'undefined') {
      this.canvas = new OffscreenCanvas(784, 1552);
    } else {
      const c = document.createElement('canvas');
      c.width = 784;
      c.height = 1552;
      this.canvas = c;
    }
    const ctx = this.canvas.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
    if (!ctx) throw new Error('2D context unavailable for ComposeWebGLSurface');
    this.ctx = ctx;
  }

  /**
   * Ensures logical backing store size & dp transform WITHOUT clearing pixels
   * so static frames can skip repaint and GPU texture upload completely.
   */
  public prepareContext(
    logicalW: number,
    logicalH: number,
    scale = 2,
  ): { ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D; resized: boolean } {
    const pw = Math.max(64, Math.round(logicalW * scale));
    const ph = Math.max(64, Math.round(logicalH * scale));
    let resized = false;
    if (pw !== this.pixelW || ph !== this.pixelH) {
      this.pixelW = pw;
      this.pixelH = ph;
      this.canvas.width = pw;
      this.canvas.height = ph;
      resized = true;
    }
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    return { ctx: this.ctx, resized };
  }

  /**
   * Prepares the logical Compose dp canvas (`logicalW × logicalH` dp at `scale` pixel density)
   * and returns the 2D context already scaled to logical `dp` coordinates.
   */
  public beginFrame(logicalW: number, logicalH: number, scale = 2): OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D {
    const { ctx } = this.prepareContext(logicalW, logicalH, scale);
    ctx.clearRect(0, 0, logicalW, logicalH);
    return ctx;
  }

  /**
   * Composites the rasterized Compose frame inside `screenRect`.
   * Uses zero-reallocation `gl.texSubImage2D` once allocated, and skips GPU upload
   * completely when `uploadTexture === false` (static pixel reuse).
   */
  public compositeToScreen(
    screenRect: Rect,
    cornerRadius: number,
    viewportW: number,
    viewportH: number,
    uploadTexture = true,
  ): number {
    const gl = this.gl;
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);

    if (uploadTexture || this.texAllocW !== this.pixelW || this.texAllocH !== this.pixelH) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      if (this.texAllocW !== this.pixelW || this.texAllocH !== this.pixelH) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.canvas);
        this.texAllocW = this.pixelW;
        this.texAllocH = this.pixelH;
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.canvas);
      }
    }

    gl.uniform1i(this.uTex, 0);
    gl.uniform4f(this.uRect, screenRect.x, screenRect.y, screenRect.w, screenRect.h);
    gl.uniform2f(this.uViewport, viewportW, viewportH);
    gl.uniform2f(this.uSize, screenRect.w, screenRect.h);
    gl.uniform1f(this.uRadius, cornerRadius);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    return 1;
  }
}

export interface ComposeRenderContext {
  readonly ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
  readonly widthDp: number;
  readonly heightDp: number;
  readonly screenRect: Rect;
  readonly hoveredId: string;
  readonly allowPixelReuse?: boolean;
  readonly registerHit: (
    id: string,
    xDp: number,
    yDp: number,
    wDp: number,
    hDp: number,
    action: () => void,
    onDrag?: (clientX: number) => void,
    onPressChange?: (pressed: boolean) => void,
  ) => void;
}
