import {
  createProgram,
  createRenderTarget,
  destroyRenderTarget,
  FULLSCREEN_QUAD_VS,
  RenderTarget,
  resizeRenderTarget,
} from '../engine/glUtils';
import { RGBA } from '../engine/m3Color';
import {
  createWorldWaveState,
  evaluateWorldWaveMetrics,
  stepWorldWave,
  WorldWaveState,
} from '../engine/worldTransition';

/**
 * Complex Optical "World Change" Portal Shader:
 * Seamlessly morphs the live captured Before World (`uPrevTex`) into the live
 * After World (`uCurrTex`) through an organic liquid wavefront with:
 * - Multi-harmonic fluid frontier ripple
 * - Gravitational outward lens compression on the retreating Before World
 * - Elastic inward lens magnification + curved-meniscus RGB dispersion on the emerging After World
 * - Dual-layer caustic glass rim tinted by the new theme's OKLab accent
 */
const WAVE_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uPrevTex;
uniform sampler2D uCurrTex;
uniform vec2 uViewport;
uniform vec2 uOrigin;     // CSS pixels from top-left
uniform float uRadius;    // CSS pixels
uniform float uTime;      // Elapsed transition seconds
uniform vec4 uWaveParams; // (rippleAmpPx, bandWidthPx, refractionStrength, chromaStrength)
uniform float uCaustic;   // Caustic rim intensity [0..1]
uniform vec4 uAccent;

out vec4 fragColor;

void main() {
  vec2 px = vec2(vUv.x * uViewport.x, (1.0 - vUv.y) * uViewport.y);
  vec2 delta = px - uOrigin;
  float dist = length(delta);
  vec2 dir = dist > 0.001 ? delta / dist : vec2(1.0, 0.0);
  float angle = atan(delta.y, delta.x);

  // Organic multi-harmonic fluid shockwave perimeter (settles to 0 at start & finish)
  float rippleAmp = uWaveParams.x;
  float bandW = max(14.0, uWaveParams.y);
  float refractStr = uWaveParams.z;
  float chromaStr = uWaveParams.w;

  float harmonic =
    sin(angle * 5.0 + uTime * 5.2) * 0.52 +
    sin(angle * 9.0 - uTime * 7.6 + 1.1) * 0.31 +
    cos(angle * 13.0 + uTime * 3.8 - 0.7) * 0.17;
  float waveR = uRadius + harmonic * rippleAmp;

  // Signed distance from world boundary: negative = After World (inside), positive = Before World (outside)
  float sd = dist - waveR;

  // Convert radial CSS-pixel direction to WebGL UV direction (Y flipped)
  vec2 uvPerPx = vec2(1.0 / max(uViewport.x, 1.0), -1.0 / max(uViewport.y, 1.0));
  vec2 dirUv = dir * uvPerPx;

  // Localized optical lens zones strictly around the moving boundary so interior text stays crisp
  float frontZone = exp(-pow(max(sd, 0.0) / (bandW * 0.85), 2.0));
  float wakeZone = exp(-pow(min(sd, 0.0) / (bandW * 1.15), 2.0));
  float meniscus = exp(-pow(sd / (bandW * 0.34), 2.0));

  // 1. Before World (retreating): gentle outward gravitational compression & subtle atmospheric veil
  float prevShiftPx = frontZone * refractStr * 10.5 * smoothstep(bandW * 1.8, 0.0, max(sd, 0.0));
  vec2 prevUv = clamp(vUv - dirUv * prevShiftPx, vec2(0.001), vec2(0.999));
  vec3 prevCol = texture(uPrevTex, prevUv).rgb;
  // Subtle cool/contrast pressure right ahead of the encroaching world wall
  float prevLuma = dot(prevCol, vec3(0.2126, 0.7152, 0.0722));
  prevCol = mix(prevCol, vec3(prevLuma) * 0.94, frontZone * 0.22 * uCaustic);

  // 2. After World (emerging): elastic lens bloom + curved-meniscus RGB chromatic dispersion
  float currShiftPx = wakeZone * refractStr * 11.5 * sin(clamp(-sd / max(bandW, 1.0), 0.0, 1.0) * 3.14159);
  float dispPx = meniscus * chromaStr * 2.7;
  vec2 currBaseUv = vUv + dirUv * currShiftPx;
  vec2 uvR = clamp(currBaseUv + dirUv * dispPx, vec2(0.001), vec2(0.999));
  vec2 uvG = clamp(currBaseUv, vec2(0.001), vec2(0.999));
  vec2 uvB = clamp(currBaseUv - dirUv * dispPx, vec2(0.001), vec2(0.999));
  vec3 currCol = vec3(
    texture(uCurrTex, uvR).r,
    texture(uCurrTex, uvG).g,
    texture(uCurrTex, uvB).b
  );

  // Soft refractive transition blend across the curved liquid frontier
  float edgeSoft = 2.5 + uCaustic * 4.5;
  float mask = 1.0 - smoothstep(-edgeSoft, edgeSoft, sd);
  vec3 mixed = mix(prevCol, currCol, mask);

  // 3. Dual-layer glass caustic meniscus sheen (accent-tinted refractive ring + crisp specular crest)
  float crestLine = exp(-pow(sd / 4.2, 2.0));
  float innerGlow = exp(-pow((sd + 9.0) / 14.0, 2.0)) * mask;
  float sheenAngle = 0.55 + 0.45 * sin(angle * 2.0 - uTime * 3.5 + 0.8);
  vec3 tintRim = mix(uAccent.rgb, vec3(1.0), 0.54);
  mixed += tintRim * innerGlow * 0.18 * uCaustic;
  mixed = mix(mixed, mix(mixed, tintRim, 0.5) + vec3(0.26) * sheenAngle, crestLine * 0.58 * uCaustic);

  fragColor = vec4(clamp(mixed, 0.0, 1.0), 1.0);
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
  private readonly uTime: WebGLUniformLocation | null;
  private readonly uWaveParams: WebGLUniformLocation | null;
  private readonly uCaustic: WebGLUniformLocation | null;
  private readonly uAccent: WebGLUniformLocation | null;

  private prevRt: RenderTarget | null = null;
  private currRt: RenderTarget | null = null;

  private state: WorldWaveState = {
    active: false,
    originX: 0,
    originY: 0,
    radius: 0,
    maxRadius: 1,
    velocity: 0,
    progress: 0,
    elapsed: 0,
  };

  public get active(): boolean {
    return this.state.active;
  }

  public get progress(): number {
    return this.state.progress;
  }

  public get radius(): number {
    return this.state.radius;
  }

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
    this.uTime = gl.getUniformLocation(this.program, 'uTime');
    this.uWaveParams = gl.getUniformLocation(this.program, 'uWaveParams');
    this.uCaustic = gl.getUniformLocation(this.program, 'uCaustic');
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
    renderPrevSceneIntoFbo: (prevFbo: WebGLFramebuffer) => void,
    reducedMotion: boolean,
  ): void {
    if (reducedMotion) {
      this.state.active = false;
      return;
    }
    this.ensureTargets(pixelW, pixelH);
    const gl = this.gl;
    const prevFbo = this.prevRt!.fbo;

    // Render complete snapshot of the "Before World" directly into prevFbo
    // (passing prevFbo ensures inner FBO passes like Kaca blur & 3D phone restore prevFbo!)
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
    gl.viewport(0, 0, pixelW, pixelH);
    renderPrevSceneIntoFbo(prevFbo);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.state = createWorldWaveState(originX, originY, viewportW, viewportH);
  }

  public step(dt: number): boolean {
    return stepWorldWave(this.state, dt);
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
    const metrics = evaluateWorldWaveMetrics(this.state.progress);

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
    gl.uniform2f(this.uOrigin, this.state.originX, this.state.originY);
    gl.uniform1f(this.uRadius, this.state.radius);
    gl.uniform1f(this.uTime, this.state.elapsed);
    gl.uniform4f(
      this.uWaveParams,
      metrics.rippleAmpPx,
      metrics.bandWidthPx,
      metrics.refractionStrength,
      metrics.chromaStrength,
    );
    gl.uniform1f(this.uCaustic, metrics.causticAlpha);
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
