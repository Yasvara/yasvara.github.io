import { createProgram } from './glUtils';
import { M3Palette } from './m3Color';
import { Rect } from './layout';

import { FOUNDER_PROFILE } from '../data/content';

export type FramefxMediaId = 'gbuffer' | 'luwes' | 'hud' | 'maintainer';
export type MediaFitMode = 'contain' | 'cover';

interface DecodedGifFrame {
  readonly bitmap: ImageBitmap;
  readonly durationSec: number;
}

interface MediaSlot {
  readonly id: FramefxMediaId;
  relPath: string;
  readonly animated: boolean;
  texture: WebGLTexture | null;
  width: number;
  height: number;
  ready: boolean;
  loading: boolean;
  gifFrames: DecodedGifFrame[];
  gifFrameIndex: number;
  gifFrameElapsed: number;
  uploadedFrameIndex: number;
}

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uRectSize;
uniform vec2 uTexSize;
uniform float uRadius;
uniform float uFitMode;
uniform vec4 uBgColor;
uniform vec4 uBorderColor;

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  // vUv.y = 0 at bottom, 1 at top (WebGL viewport coords)
  vec2 px = (vUv - 0.5) * uRectSize;
  vec2 halfSize = uRectSize * 0.5;
  float r = min(uRadius, min(halfSize.x, halfSize.y));
  float d = sdRoundedBox(px, halfSize, r);
  float aa = max(fwidth(d), 1.0);
  float mask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);
  if (mask <= 0.002) discard;

  float rectAspect = uRectSize.x / max(uRectSize.y, 1.0);
  float texAspect = uTexSize.x / max(uTexSize.y, 1.0);

  vec2 uv = vec2(vUv.x, 1.0 - vUv.y); // flip Y for HTML/ImageBitmap top-down coordinates
  vec2 scaledUv = uv;
  bool insideImage = true;

  vec2 coverUv = uv;
  if (texAspect > rectAspect) {
    float scaleX = rectAspect / texAspect;
    coverUv.x = (uv.x - 0.5) * scaleX + 0.5;
  } else {
    float scaleY = texAspect / rectAspect;
    coverUv.y = (uv.y - 0.5) * scaleY + 0.5;
  }

  float innerDistPx = 999.0;
  if (uFitMode > 0.5) {
    // Aspect-preserving cover (avatars / thumbnails)
    scaledUv = coverUv;
  } else {
    // Aspect-preserving contain inside rounded theater frame (zero cropping of on-device HUD)
    if (texAspect > rectAspect) {
      float scaleY = rectAspect / texAspect;
      float pad = (1.0 - scaleY) * 0.5;
      float edgeDist = min(abs(uv.y - pad), abs(uv.y - (1.0 - pad))) * uRectSize.y;
      innerDistPx = edgeDist;
      if (uv.y < pad || uv.y > 1.0 - pad) {
        insideImage = false;
      } else {
        scaledUv.y = (uv.y - pad) / scaleY;
      }
    } else {
      float scaleX = texAspect / rectAspect;
      float pad = (1.0 - scaleX) * 0.5;
      float edgeDist = min(abs(uv.x - pad), abs(uv.x - (1.0 - pad))) * uRectSize.x;
      innerDistPx = edgeDist;
      if (uv.x < pad || uv.x > 1.0 - pad) {
        insideImage = false;
      } else {
        scaledUv.x = (uv.x - pad) / scaleX;
      }
    }
  }

  vec4 col = uBgColor;
  if (insideImage) {
    col = texture(uTex, clamp(scaledUv, vec2(0.0), vec2(1.0)));
    // Ultra-subtle inner hairline framing the sharp 16:9 gameplay capture inside the ambient matte
    if (uFitMode < 0.5 && innerDistPx < 1.35) {
      float sep = 1.0 - smoothstep(0.0, 1.35, innerDistPx);
      col.rgb = mix(col.rgb, vec3(1.0), sep * 0.14);
    }
  } else {
    // Wide 13-tap dual-ring Ambilight blur derived from the capture itself (melts grid seams into creamy glow)
    vec2 ambUv = clamp(coverUv, vec2(0.06), vec2(0.94));
    vec2 r1 = vec2(0.075, 0.095);
    vec2 r2 = vec2(0.155, 0.190);
    vec3 acc = texture(uTex, ambUv).rgb * 0.14;
    acc += texture(uTex, clamp(ambUv + vec2( r1.x, 0.0), vec2(0.02), vec2(0.98))).rgb * 0.085;
    acc += texture(uTex, clamp(ambUv + vec2(-r1.x, 0.0), vec2(0.02), vec2(0.98))).rgb * 0.085;
    acc += texture(uTex, clamp(ambUv + vec2(0.0,  r1.y), vec2(0.02), vec2(0.98))).rgb * 0.085;
    acc += texture(uTex, clamp(ambUv + vec2(0.0, -r1.y), vec2(0.02), vec2(0.98))).rgb * 0.085;
    acc += texture(uTex, clamp(ambUv + vec2( r1.x,  r1.y), vec2(0.02), vec2(0.98))).rgb * 0.07;
    acc += texture(uTex, clamp(ambUv + vec2(-r1.x,  r1.y), vec2(0.02), vec2(0.98))).rgb * 0.07;
    acc += texture(uTex, clamp(ambUv + vec2( r1.x, -r1.y), vec2(0.02), vec2(0.98))).rgb * 0.07;
    acc += texture(uTex, clamp(ambUv + vec2(-r1.x, -r1.y), vec2(0.02), vec2(0.98))).rgb * 0.07;
    acc += texture(uTex, clamp(ambUv + vec2( r2.x,  r2.y * 0.5), vec2(0.02), vec2(0.98))).rgb * 0.06;
    acc += texture(uTex, clamp(ambUv + vec2(-r2.x,  r2.y * 0.5), vec2(0.02), vec2(0.98))).rgb * 0.06;
    acc += texture(uTex, clamp(ambUv + vec2( r2.x, -r2.y * 0.5), vec2(0.02), vec2(0.98))).rgb * 0.06;
    acc += texture(uTex, clamp(ambUv + vec2(-r2.x, -r2.y * 0.5), vec2(0.02), vec2(0.98))).rgb * 0.06;
    float edgeShadow = smoothstep(0.0, 22.0, innerDistPx);
    vec3 ambient = mix(uBgColor.rgb, acc * (0.38 + 0.14 * edgeShadow), 0.68);
    float vig = 1.0 - dot(vUv - 0.5, vUv - 0.5) * 0.62;
    col = vec4(ambient * clamp(vig, 0.68, 1.0), 1.0);
  }

  // Subtle crisp inner border along rounded outer contour
  float borderMask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, abs(d + 0.75) - 0.75);
  col.rgb = mix(col.rgb, uBorderColor.rgb, borderMask * uBorderColor.a);
  fragColor = vec4(col.rgb, col.a * mask);
}
`;

interface WebCodecsImageDecoder {
  readonly tracks: {
    readonly ready: Promise<void>;
    readonly selectedTrack: { readonly frameCount: number } | null;
  };
  decode(options?: { frameIndex?: number }): Promise<{
    readonly image: {
      readonly displayWidth: number;
      readonly displayHeight: number;
      readonly duration: number | null;
      close(): void;
    };
  }>;
  close(): void;
}

type ImageDecoderCtor = new (init: { data: ArrayBuffer | Uint8Array; type: string }) => WebCodecsImageDecoder;

export class FramefxMediaRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly baseUrl: string;
  private readonly onFrameReady: () => void;
  private readonly slots: Record<FramefxMediaId, MediaSlot>;

  private readonly uTex: WebGLUniformLocation | null;
  private readonly uRectSize: WebGLUniformLocation | null;
  private readonly uTexSize: WebGLUniformLocation | null;
  private readonly uRadius: WebGLUniformLocation | null;
  private readonly uFitMode: WebGLUniformLocation | null;
  private readonly uBgColor: WebGLUniformLocation | null;
  private readonly uBorderColor: WebGLUniformLocation | null;

  private destroyed = false;

  constructor(gl: WebGL2RenderingContext, baseUrl: string, onFrameReady: () => void) {
    this.gl = gl;
    this.baseUrl = baseUrl;
    this.onFrameReady = onFrameReady;
    this.program = createProgram(gl, VERT_SRC, FRAG_SRC, 'framefx-media');

    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create FramefxMediaRenderer VAO');
    this.vao = vao;

    this.uTex = gl.getUniformLocation(this.program, 'uTex');
    this.uRectSize = gl.getUniformLocation(this.program, 'uRectSize');
    this.uTexSize = gl.getUniformLocation(this.program, 'uTexSize');
    this.uRadius = gl.getUniformLocation(this.program, 'uRadius');
    this.uFitMode = gl.getUniformLocation(this.program, 'uFitMode');
    this.uBgColor = gl.getUniformLocation(this.program, 'uBgColor');
    this.uBorderColor = gl.getUniformLocation(this.program, 'uBorderColor');

    this.slots = {
      gbuffer: this.createSlot('gbuffer', 'assets/framefx/lapis-gbuffer.jpg', false),
      luwes: this.createSlot('luwes', 'assets/framefx/luwes-30v60.webp', true),
      hud: this.createSlot('hud', 'assets/framefx/lapis-hud.jpg', false),
      maintainer: this.createSlot('maintainer', FOUNDER_PROFILE.avatarUrl, false),
    };
  }

  private createSlot(id: FramefxMediaId, relPath: string, animated: boolean): MediaSlot {
    return {
      id,
      relPath,
      animated,
      texture: null,
      width: 1,
      height: 1,
      ready: false,
      loading: false,
      gifFrames: [],
      gifFrameIndex: 0,
      gifFrameElapsed: 0,
      uploadedFrameIndex: -1,
    };
  }

  public preloadAll(): void {
    this.ensureLoaded('gbuffer');
    this.ensureLoaded('hud');
    this.ensureLoaded('luwes');
    this.ensureLoaded('maintainer');
  }

  public updateUrl(id: FramefxMediaId, nextUrl: string): void {
    const slot = this.slots[id];
    if (!nextUrl || slot.relPath === nextUrl || this.destroyed) return;
    slot.relPath = nextUrl;
    slot.ready = false;
    slot.loading = false;
    this.ensureLoaded(id);
  }

  public isReady(id: FramefxMediaId): boolean {
    return this.slots[id].ready;
  }

  public hasActiveAnimation(activeId: FramefxMediaId | null): boolean {
    if (!activeId) return false;
    const slot = this.slots[activeId];
    return slot.animated && slot.ready && slot.gifFrames.length > 1;
  }

  public step(dt: number, activeId: FramefxMediaId | null): boolean {
    if (!activeId) return false;
    const slot = this.slots[activeId];
    if (!slot.animated || slot.gifFrames.length <= 1) return false;

    slot.gifFrameElapsed += dt;
    const current = slot.gifFrames[slot.gifFrameIndex];
    const dur = Math.max(0.025, current.durationSec);
    if (slot.gifFrameElapsed >= dur) {
      slot.gifFrameElapsed %= dur;
      slot.gifFrameIndex = (slot.gifFrameIndex + 1) % slot.gifFrames.length;
      return true;
    }
    return false;
  }

  private ensureLoaded(id: FramefxMediaId): void {
    const slot = this.slots[id];
    if (slot.ready || slot.loading || this.destroyed) return;
    slot.loading = true;
    void this.loadSlot(slot);
  }

  private async loadSlot(slot: MediaSlot): Promise<void> {
    try {
      const isExternal = /^https?:\/\//i.test(slot.relPath);
      const url = isExternal ? slot.relPath : new URL(slot.relPath, this.baseUrl).href;
      const res = await fetch(url, isExternal ? { mode: 'cors', referrerPolicy: 'no-referrer' } : undefined);
      if (!res.ok || this.destroyed) {
        slot.loading = false;
        return;
      }

      if (slot.animated) {
        const buf = await res.arrayBuffer();
        if (this.destroyed) return;

        const mimeType = slot.relPath.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/gif';
        const Decoder = (globalThis as unknown as { ImageDecoder?: ImageDecoderCtor }).ImageDecoder;
        if (Decoder) {
          try {
            const decoder = new Decoder({ data: new Uint8Array(buf), type: mimeType });
            await decoder.tracks.ready;
            const total = Math.min(180, decoder.tracks.selectedTrack?.frameCount ?? 1);
            // Decode first frame immediately so user sees content right away
            const first = await decoder.decode({ frameIndex: 0 });
            if (this.destroyed) {
              first.image.close();
              decoder.close();
              return;
            }
            const firstBmp = await createImageBitmap(first.image as unknown as ImageBitmapSource);
            const firstDur = (first.image.duration ?? 50_000) / 1_000_000;
            first.image.close();

            slot.width = firstBmp.width;
            slot.height = firstBmp.height;
            slot.gifFrames.push({ bitmap: firstBmp, durationSec: Math.max(0.025, firstDur || 0.05) });
            this.uploadBitmap(slot, firstBmp);
            slot.uploadedFrameIndex = 0;
            slot.ready = true;
            this.onFrameReady();

            // Decode remaining frames asynchronously in background
            for (let i = 1; i < total; i++) {
              if (this.destroyed) break;
              const decoded = await decoder.decode({ frameIndex: i });
              const bmp = await createImageBitmap(decoded.image as unknown as ImageBitmapSource);
              const dur = (decoded.image.duration ?? 50_000) / 1_000_000;
              decoded.image.close();
              slot.gifFrames.push({ bitmap: bmp, durationSec: Math.max(0.025, dur || 0.05) });
            }
            decoder.close();
            if (!this.destroyed) this.onFrameReady();
            return;
          } catch {
            // Fall through to single-frame createImageBitmap below
          }
        }

        const fallbackBmp = await createImageBitmap(new Blob([buf], { type: mimeType }));
        if (this.destroyed) {
          fallbackBmp.close();
          return;
        }
        slot.width = fallbackBmp.width;
        slot.height = fallbackBmp.height;
        this.uploadBitmap(slot, fallbackBmp);
        fallbackBmp.close();
        slot.ready = true;
        this.onFrameReady();
        return;
      }

      const blob = await res.blob();
      if (this.destroyed) return;
      const bitmap = await createImageBitmap(blob);
      if (this.destroyed) {
        bitmap.close();
        return;
      }
      slot.width = bitmap.width;
      slot.height = bitmap.height;
      this.uploadBitmap(slot, bitmap);
      bitmap.close();
      slot.ready = true;
      this.onFrameReady();
    } catch {
      slot.loading = false;
    }
  }

  private uploadBitmap(slot: MediaSlot, bitmap: ImageBitmap): void {
    const gl = this.gl;
    if (!slot.texture) {
      const tex = gl.createTexture();
      if (!tex) return;
      slot.texture = tex;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, slot.texture);
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
  }

  public render(
    id: FramefxMediaId,
    rect: Rect,
    viewportW: number,
    viewportH: number,
    palette: M3Palette,
    radius = 24,
    fitMode: MediaFitMode = 'contain',
  ): number {
    this.ensureLoaded(id);
    const slot = this.slots[id];
    if (!slot.ready || !slot.texture) return 0;

    if (slot.animated && slot.gifFrames.length > 0 && slot.uploadedFrameIndex !== slot.gifFrameIndex) {
      this.uploadBitmap(slot, slot.gifFrames[slot.gifFrameIndex].bitmap);
      slot.uploadedFrameIndex = slot.gifFrameIndex;
    }

    const gl = this.gl;
    const dprX = gl.drawingBufferWidth / Math.max(1, viewportW);
    const dprY = gl.drawingBufferHeight / Math.max(1, viewportH);

    const vx = Math.round(rect.x * dprX);
    const vw = Math.max(1, Math.round(rect.w * dprX));
    const vh = Math.max(1, Math.round(rect.h * dprY));
    const vy = Math.round(gl.drawingBufferHeight - (rect.y + rect.h) * dprY);

    gl.viewport(vx, vy, vw, vh);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, slot.texture);
    gl.uniform1i(this.uTex, 0);
    gl.uniform2f(this.uRectSize, rect.w, rect.h);
    gl.uniform2f(this.uTexSize, slot.width, slot.height);
    gl.uniform1f(this.uRadius, radius);
    gl.uniform1f(this.uFitMode, fitMode === 'cover' ? 1.0 : 0.0);
    // Clean dark theater matte behind letterboxed on-device gameplay frames
    if (fitMode === 'cover') {
      gl.uniform4f(
        this.uBgColor,
        palette.primaryContainer[0],
        palette.primaryContainer[1],
        palette.primaryContainer[2],
        1.0,
      );
      gl.uniform4f(
        this.uBorderColor,
        palette.outlineVariant[0],
        palette.outlineVariant[1],
        palette.outlineVariant[2],
        0.75,
      );
    } else {
      gl.uniform4f(this.uBgColor, 0.055, 0.075, 0.062, 1.0);
      gl.uniform4f(
        this.uBorderColor,
        palette.outlineVariant[0],
        palette.outlineVariant[1],
        palette.outlineVariant[2],
        0.55,
      );
    }

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    return 1;
  }

  public destroy(): void {
    this.destroyed = true;
    const gl = this.gl;
    for (const key of ['gbuffer', 'luwes', 'hud', 'maintainer'] as const) {
      const slot = this.slots[key];
      if (slot.texture) {
        gl.deleteTexture(slot.texture);
        slot.texture = null;
      }
      for (const f of slot.gifFrames) {
        f.bitmap.close();
      }
      slot.gifFrames.length = 0;
    }
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
  }
}
