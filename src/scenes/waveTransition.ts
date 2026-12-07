import {
  createProgram,
  createRenderTarget,
  destroyRenderTarget,
  FULLSCREEN_QUAD_VS,
  RenderTarget,
  resizeRenderTarget,
} from '../engine/glUtils';
import { RGBA } from '../engine/m3Color';

const WAVE_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uPrevTex;
uniform sampler2D uCurrTex;
uniform vec2 uViewport;
uniform vec2 uOrigin;   // CSS pixels from top-left
uniform float uRadius;  // CSS pixels
uniform vec4 uAccent;

out vec4 fragColor;

void main() {
  vec2 px = vec2(vUv.x * uViewport.x, (1.0 - vUv.y) * uViewport.y);
  float dist = length(px - uOrigin);
  float feather = 28.0;
  float mask = 1.0 - smoothstep(uRadius - feather, uRadius + 4.0, dist);

  vec4 prevCol = texture(uPrevTex, vUv);
  vec4 currCol = texture(uCurrTex, vUv);

  // Subtle Material You tonal ring right on the expanding wavefront
  float ring = exp(-pow((dist - uRadius) / 14.0, 2.0)) * smoothstep(0.0, 20.0, uRadius);
  vec3 mixed = mix(prevCol.rgb, currCol.rgb, mask);
  mixed = mix(mixed, uAccent.rgb, ring * 0.22);

  fragColor = vec4(mixed, 1.0);
}
`;

export class RadialWaveTransition {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly uPrevTex: WebGLUniformLocation | null;
  private readonly uCurrTex: WebGLUniformLocation | null;
  private readonly uViewport: WebGLUniformLocation | null;
  private readonly uOrigin: WebGLUniformLocation | null;
  private readonly uRadius: WebGLUniformLocation | null;
  private readonly uAccent: WebGLUniformLocation | null;

  private prevRt: RenderTarget | null = null;
  private currRt: RenderTarget | null = null;

  public active = false;
  public originX = 0;
  public originY = 0;
  public radius = 0;
  public maxRadius = 1;
  private velocity = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, FULLSCREEN_QUAD_VS, WAVE_FS, 'radial-wave');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create RadialWave VAO');
    this.vao = vao;

    this.uPrevTex = gl.getUniformLocation(this.program, 'uPrevTex');
    this.uCurrTex = gl.getUniformLocation(this.program, 'uCurrTex');
    this.uViewport = gl.getUniformLocation(this.program, 'uViewport');
    this.uOrigin = gl.getUniformLocation(this.program, 'uOrigin');
    this.uRadius = gl.getUniformLocation(this.program, 'uRadius');
    this.uAccent = gl.getUniformLocation(this.program, 'uAccent');
  }

  private ensureTargets(pixelW: number, pixelH: number): void {
    if (!this.prevRt) {
      this.prevRt = createRenderTarget(this.gl, pixelW, pixelH, true);
      this.currRt = createRenderTarget(this.gl, pixelW, pixelH, true);
    } else {
      resizeRenderTarget(this.gl, this.prevRt, pixelW, pixelH);
      resizeRenderTarget(this.gl, this.currRt!, pixelW, pixelH);
    }
  }

  public start(
    originX: number,
    originY: number,
    viewportW: number,
    viewportH: number,
    pixelW: number,
    pixelH: number,
    renderPrevSceneIntoBoundFbo: () => void,
    reducedMotion: boolean,
  ): void {
    if (reducedMotion) {
      this.active = false;
      return;
    }
    this.ensureTargets(pixelW, pixelH);
    const gl = this.gl;

    // Render snapshot of previous palette into prevRt
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.prevRt!.fbo);
    gl.viewport(0, 0, pixelW, pixelH);
    renderPrevSceneIntoBoundFbo();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.originX = originX;
    this.originY = originY;
    this.radius = 8;
    this.velocity = 950;
    const d1 = Math.hypot(originX, originY);
    const d2 = Math.hypot(viewportW - originX, originY);
    const d3 = Math.hypot(originX, viewportH - originY);
    const d4 = Math.hypot(viewportW - originX, viewportH - originY);
    this.maxRadius = Math.max(d1, d2, d3, d4) + 64;
    this.active = true;
  }

  public step(dt: number): boolean {
    if (!this.active) return false;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    // Spring-accelerated smooth expansion
    const remaining = this.maxRadius - this.radius;
    const accel = remaining * 26.0 - this.velocity * 5.2;
    this.velocity = Math.max(420, this.velocity + accel * clampedDt);
    this.radius += this.velocity * clampedDt;
    if (this.radius >= this.maxRadius) {
      this.active = false;
      return false;
    }
    return true;
  }

  public get currentFbo(): WebGLFramebuffer | null {
    return this.currRt?.fbo ?? null;
  }

  public bindCurrentTarget(pixelW: number, pixelH: number): void {
    this.ensureTargets(pixelW, pixelH);
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.currRt!.fbo);
    this.gl.viewport(0, 0, pixelW, pixelH);
  }

  public compositeToScreen(
    viewportW: number,
    viewportH: number,
    pixelW: number,
    pixelH: number,
    accent: RGBA,
  ): number {
    if (!this.prevRt || !this.currRt) return 0;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, pixelW, pixelH);
    gl.disable(gl.BLEND);

    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.prevRt.texture);
    gl.uniform1i(this.uPrevTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.currRt.texture);
    gl.uniform1i(this.uCurrTex, 1);

    gl.uniform2f(this.uViewport, viewportW, viewportH);
    gl.uniform2f(this.uOrigin, this.originX, this.originY);
    gl.uniform1f(this.uRadius, this.radius);
    gl.uniform4fv(this.uAccent, accent);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    gl.enable(gl.BLEND);
    return 1;
  }

  public dispose(): void {
    if (this.prevRt) destroyRenderTarget(this.gl, this.prevRt);
    if (this.currRt) destroyRenderTarget(this.gl, this.currRt);
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
