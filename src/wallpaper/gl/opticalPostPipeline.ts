import { createProgram, FULLSCREEN_QUAD_VS } from '../../engine/glUtils';

const BRIGHT_PASS_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSrcTex;
uniform vec2 uTexel;
uniform float uIsDark;

void main() {
  vec3 c0 = texture(uSrcTex, vUv).rgb;
  vec3 c1 = texture(uSrcTex, vUv + vec2(uTexel.x, uTexel.y)).rgb;
  vec3 c2 = texture(uSrcTex, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  vec3 c3 = texture(uSrcTex, vUv + vec2(uTexel.x, -uTexel.y)).rgb;
  vec3 c4 = texture(uSrcTex, vUv + vec2(-uTexel.x, -uTexel.y)).rgb;
  vec3 col = c0 * 0.4 + (c1 + c2 + c3 + c4) * 0.15;

  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float thresh = uIsDark > 0.5 ? 0.56 : 0.80;
  float knee = 0.24;
  float soft = clamp(luma - thresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 0.0001);
  float contrib = max(soft, luma - thresh) / max(luma, 0.0001);
  outColor = vec4(col * clamp(contrib, 0.0, 1.5), 1.0);
}
`;

const KAWASE_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSrcTex;
uniform vec2 uOffset;

void main() {
  vec3 sum = texture(uSrcTex, vUv).rgb * 0.28;
  sum += texture(uSrcTex, vUv + vec2(uOffset.x * 1.35, uOffset.y)).rgb * 0.12;
  sum += texture(uSrcTex, vUv + vec2(-uOffset.x * 1.35, uOffset.y)).rgb * 0.12;
  sum += texture(uSrcTex, vUv + vec2(uOffset.x * 1.35, -uOffset.y)).rgb * 0.12;
  sum += texture(uSrcTex, vUv + vec2(-uOffset.x * 1.35, -uOffset.y)).rgb * 0.12;
  sum += texture(uSrcTex, vUv + vec2(uOffset.x * 3.1, 0.0)).rgb * 0.12;
  sum += texture(uSrcTex, vUv - vec2(uOffset.x * 3.1, 0.0)).rgb * 0.12;
  outColor = vec4(sum, 1.0);
}
`;

const CINEMA_COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uBaseTex;
uniform sampler2D uBloomTex;
uniform vec4 uPostParams; // (bloomStrength, chromaStrength, isDark, grainAmount)

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec2 centered = vUv - 0.5;
  float r2 = dot(centered, centered);
  vec2 caOff = centered * (0.0022 * uPostParams.y * (0.4 + r2 * 2.4));
  float r = texture(uBaseTex, clamp(vUv + caOff, 0.001, 0.999)).r;
  float g = texture(uBaseTex, vUv).g;
  float b = texture(uBaseTex, clamp(vUv - caOff, 0.001, 0.999)).b;
  vec3 base = vec3(r, g, b);

  vec3 bloom = texture(uBloomTex, vUv).rgb;
  float isD = uPostParams.z;
  float bloomAmt = uPostParams.x * (isD > 0.5 ? 0.52 : 0.22);

  vec3 hdr = base + bloom * bloomAmt;
  vec3 filmed = acesFilm(hdr * (isD > 0.5 ? 1.08 : 1.02));
  vec3 col = mix(clamp(hdr, 0.0, 1.0), filmed, isD > 0.5 ? 0.42 : 0.18);

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

interface FboTarget {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}

export class WallpaperOpticalPostPipeline {
  private readonly gl: WebGL2RenderingContext;
  private readonly vao: WebGLVertexArrayObject;
  private readonly brightProg: WebGLProgram;
  private readonly blurProg: WebGLProgram;
  private readonly compProg: WebGLProgram;

  private readonly brightLocs: { uSrcTex: WebGLUniformLocation | null; uTexel: WebGLUniformLocation | null; uIsDark: WebGLUniformLocation | null };
  private readonly blurLocs: { uSrcTex: WebGLUniformLocation | null; uOffset: WebGLUniformLocation | null };
  private readonly compLocs: { uBaseTex: WebGLUniformLocation | null; uBloomTex: WebGLUniformLocation | null; uPostParams: WebGLUniformLocation | null };

  private bloomA: FboTarget | null = null;
  private bloomB: FboTarget | null = null;

  constructor(gl: WebGL2RenderingContext, vao: WebGLVertexArrayObject) {
    this.gl = gl;
    this.vao = vao;
    this.brightProg = createProgram(gl, FULLSCREEN_QUAD_VS, BRIGHT_PASS_FS, 'wp-post-bright');
    this.blurProg = createProgram(gl, FULLSCREEN_QUAD_VS, KAWASE_BLUR_FS, 'wp-post-kawase');
    this.compProg = createProgram(gl, FULLSCREEN_QUAD_VS, CINEMA_COMPOSITE_FS, 'wp-post-comp');

    this.brightLocs = {
      uSrcTex: gl.getUniformLocation(this.brightProg, 'uSrcTex'),
      uTexel: gl.getUniformLocation(this.brightProg, 'uTexel'),
      uIsDark: gl.getUniformLocation(this.brightProg, 'uIsDark'),
    };
    this.blurLocs = {
      uSrcTex: gl.getUniformLocation(this.blurProg, 'uSrcTex'),
      uOffset: gl.getUniformLocation(this.blurProg, 'uOffset'),
    };
    this.compLocs = {
      uBaseTex: gl.getUniformLocation(this.compProg, 'uBaseTex'),
      uBloomTex: gl.getUniformLocation(this.compProg, 'uBloomTex'),
      uPostParams: gl.getUniformLocation(this.compProg, 'uPostParams'),
    };
  }

  private ensureTarget(slot: 'a' | 'b', w: number, h: number): FboTarget | null {
    const gl = this.gl;
    const tw = Math.max(32, Math.round(w));
    const th = Math.max(32, Math.round(h));
    const cur = slot === 'a' ? this.bloomA : this.bloomB;
    if (cur && cur.w === tw && cur.h === th) return cur;

    if (cur) {
      gl.deleteTexture(cur.tex);
      gl.deleteFramebuffer(cur.fbo);
    }
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);

    const next: FboTarget = { tex, fbo, w: tw, h: th };
    if (slot === 'a') this.bloomA = next;
    else this.bloomB = next;
    return next;
  }

  applyCinemaPost(
    srcTex: WebGLTexture,
    srcW: number,
    srcH: number,
    dstFbo: WebGLFramebuffer | null,
    dstW: number,
    dstH: number,
    refraction: number,
    isDark: boolean,
    grain: number,
  ): void {
    const gl = this.gl;
    const bw = Math.max(48, Math.min(320, Math.round(srcW * 0.35)));
    const bh = Math.max(48, Math.min(320, Math.round(srcH * 0.35)));
    const tA = this.ensureTarget('a', bw, bh);
    const tB = this.ensureTarget('b', bw, bh);
    if (!tA || !tB) return;

    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);

    gl.bindFramebuffer(gl.FRAMEBUFFER, tA.fbo);
    gl.viewport(0, 0, tA.w, tA.h);
    gl.useProgram(this.brightProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(this.brightLocs.uSrcTex, 0);
    gl.uniform2f(this.brightLocs.uTexel, 1 / srcW, 1 / srcH);
    gl.uniform1f(this.brightLocs.uIsDark, isDark ? 1.0 : 0.0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.useProgram(this.blurProg);
    gl.uniform1i(this.blurLocs.uSrcTex, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, tB.fbo);
    gl.bindTexture(gl.TEXTURE_2D, tA.tex);
    gl.uniform2f(this.blurLocs.uOffset, 1.5 / tA.w, 1.5 / tA.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, tA.fbo);
    gl.bindTexture(gl.TEXTURE_2D, tB.tex);
    gl.uniform2f(this.blurLocs.uOffset, 2.8 / tA.w, 2.8 / tA.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo);
    gl.viewport(0, 0, dstW, dstH);
    gl.useProgram(this.compProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(this.compLocs.uBaseTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tA.tex);
    gl.uniform1i(this.compLocs.uBloomTex, 1);
    gl.uniform4f(
      this.compLocs.uPostParams,
      0.55 + 0.55 * refraction,
      0.25 + 0.75 * refraction,
      isDark ? 1.0 : 0.0,
      grain,
    );
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    const gl = this.gl;
    if (this.bloomA) {
      gl.deleteTexture(this.bloomA.tex);
      gl.deleteFramebuffer(this.bloomA.fbo);
    }
    if (this.bloomB) {
      gl.deleteTexture(this.bloomB.tex);
      gl.deleteFramebuffer(this.bloomB.fbo);
    }
    gl.deleteProgram(this.brightProg);
    gl.deleteProgram(this.blurProg);
    gl.deleteProgram(this.compProg);
  }
}
