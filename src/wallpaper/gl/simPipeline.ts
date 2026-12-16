import { createProgram, FULLSCREEN_QUAD_VS } from '../../engine/glUtils';

export type WallpaperSimMode = 'turing' | 'fluid' | 'wave';

const SIM_INIT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec4 uSimSeed; // (seedX, seedY, mode 0=turing 1=fluid 2=wave, complexity)

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = vUv;
  float mode = uSimSeed.z;
  float sx = uSimSeed.x;
  float sy = uSimSeed.y;
  float comp = uSimSeed.w;

  if (mode < 0.5) {
    // Rich multi-scale Gray-Scott initial labyrinth + spore field so coral blooms across entire frame
    vec2 p = uv * 6.2831853;
    float waveA = sin(p.x * (3.0 + floor(comp * 2.0)) + cos(p.y * 2.0 + sx * 6.28));
    float waveB = cos(p.y * (3.0 + floor(comp * 2.0)) - sin(p.x * 3.0 + sy * 6.28));
    float ribbon = smoothstep(0.14, 0.0, abs(waveA * 0.55 + waveB * 0.45));
    float v = ribbon * 0.72;
    float u = mix(1.0, 0.45, ribbon);
    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      vec2 c = vec2(
        fract(hash21(vec2(fi + 1.1, sx * 19.3)) + sy * 0.37),
        fract(hash21(vec2(fi + 3.7, sy * 23.1)) + sx * 0.41)
      );
      vec2 d = abs(uv - c);
      d = min(d, 1.0 - d);
      float rad = 0.036 + 0.024 * hash21(vec2(fi, sx + sy));
      float m = smoothstep(rad, rad * 0.45, length(d));
      v = max(v, m * 0.88);
      u = min(u, mix(1.0, 0.38, m));
    }
    outColor = vec4(u, v, 0.0, 1.0);
  } else if (mode < 1.5) {
    // Curl-Advected Fluid Ink: rich multi-channel pigment ribbons
    vec2 p = (uv - 0.5) * 6.2831853;
    float r1 = 0.5 + 0.5 * sin(p.x * (2.0 + floor(comp * 3.0)) + sin(p.y * 2.0 + sx * 6.28));
    float r2 = 0.5 + 0.5 * cos(p.y * (2.0 + floor(comp * 2.0)) - cos(p.x * 3.0 + sy * 6.28));
    float r3 = smoothstep(0.18, 0.04, abs(sin(p.x + p.y + sx * 4.0) * 0.35 - (uv.y - 0.5)));
    outColor = vec4(r1, r2, r3, 1.0);
  } else {
    // Smooth band-limited Gaussian wavelets for crystal-clear optical water caustics
    float h = 0.5;
    vec2 p = uv * 6.2831853;
    h += 0.14 * sin(p.x * 2.0 + sx * 6.28) * cos(p.y * 2.0 + sy * 6.28);
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      vec2 c = vec2(
        fract(hash21(vec2(fi + 2.3, sx * 17.7)) + 0.12),
        fract(hash21(vec2(fi + 5.9, sy * 13.3)) + 0.12)
      );
      vec2 d = abs(uv - c);
      d = min(d, 1.0 - d);
      float r2 = dot(d, d);
      float wavelet = cos(sqrt(r2) * (24.0 + comp * 14.0)) * exp(-r2 * (38.0 + comp * 24.0));
      h += wavelet * (mod(fi, 2.0) < 0.5 ? 0.28 : -0.24);
    }
    h = clamp(h, 0.05, 0.95);
    outColor = vec4(h, h, 0.5, 1.0);
  }
}
`;

const SIM_STEP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uPrevTex;
uniform vec2 uTexel;
uniform vec4 uSimParams; // (mode 0/1/2, feedOrCurl, killOrDamp, angleRad)
uniform vec4 uSimSeed;   // (seedX, seedY, stepPhase, complexity)

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 uv = vUv;
  float mode = uSimParams.x;

  if (mode < 0.5) {
    // Anisotropic Gray-Scott Reaction-Diffusion PDE step
    vec2 c = texture(uPrevTex, uv).rg;
    vec2 n = texture(uPrevTex, uv + vec2(0.0, uTexel.y)).rg;
    vec2 s = texture(uPrevTex, uv - vec2(0.0, uTexel.y)).rg;
    vec2 e = texture(uPrevTex, uv + vec2(uTexel.x, 0.0)).rg;
    vec2 w = texture(uPrevTex, uv - vec2(uTexel.x, 0.0)).rg;
    vec2 ne = texture(uPrevTex, uv + vec2(uTexel.x, uTexel.y)).rg;
    vec2 nw = texture(uPrevTex, uv + vec2(-uTexel.x, uTexel.y)).rg;
    vec2 se = texture(uPrevTex, uv + vec2(uTexel.x, -uTexel.y)).rg;
    vec2 sw = texture(uPrevTex, uv - vec2(uTexel.x, uTexel.y)).rg;

    float aniso = 0.055 * sin(uSimParams.w);
    vec2 lap = (n + s) * (0.20 + aniso) + (e + w) * (0.20 - aniso) + (ne + nw + se + sw) * 0.05 - c;
    float u = c.r;
    float v = c.g;
    float uvv = u * v * v;
    float feed = uSimParams.y;
    float kill = uSimParams.z;
    float du = 0.21 * lap.r - uvv + feed * (1.0 - u);
    float dv = 0.105 * lap.g + uvv - (feed + kill) * v;
    outColor = vec4(clamp(u + du * 1.0, 0.0, 1.0), clamp(v + dv * 1.0, 0.0, 1.0), clamp(abs(lap.g) * 6.0, 0.0, 1.0), 1.0);
  } else if (mode < 1.5) {
    // Divergence-free Curl-Noise Fluid Ink Advection with subtle vorticity swirl
    float freq = 3.2 + uSimSeed.w * 2.8;
    vec2 p = uv * freq + vec2(uSimSeed.x * 5.0, uSimSeed.y * 5.0);
    float eps = 0.035;
    float n0 = vnoise(p) + 0.5 * vnoise(p * 2.05 + vec2(3.1, 1.7));
    float nx = vnoise(p + vec2(eps, 0.0)) + 0.5 * vnoise((p + vec2(eps, 0.0)) * 2.05 + vec2(3.1, 1.7));
    float ny = vnoise(p + vec2(0.0, eps)) + 0.5 * vnoise((p + vec2(0.0, eps)) * 2.05 + vec2(3.1, 1.7));
    vec2 vel = vec2(ny - n0, -(nx - n0)) / eps;
    vec2 backUv = fract(uv - vel * uTexel * (2.6 + uSimParams.y * 2.4));
    vec3 adv = texture(uPrevTex, backUv).rgb;
    float ridge = smoothstep(0.08, 0.55, length(vel) * 0.16);
    adv.b = clamp(mix(adv.b, ridge, 0.08), 0.0, 1.0);
    outColor = vec4(adv, 1.0);
  } else {
    // Shock-free diffusive optical water wave & caustic field (silky in RGBA8)
    vec3 cur = texture(uPrevTex, uv).rgb;
    vec3 n = texture(uPrevTex, uv + vec2(0.0, uTexel.y)).rgb;
    vec3 s = texture(uPrevTex, uv - vec2(0.0, uTexel.y)).rgb;
    vec3 e = texture(uPrevTex, uv + vec2(uTexel.x, 0.0)).rgb;
    vec3 w = texture(uPrevTex, uv - vec2(uTexel.x, 0.0)).rgb;
    vec3 ne = texture(uPrevTex, uv + vec2(uTexel.x, uTexel.y)).rgb;
    vec3 nw = texture(uPrevTex, uv + vec2(-uTexel.x, uTexel.y)).rgb;
    vec3 se = texture(uPrevTex, uv + vec2(uTexel.x, -uTexel.y)).rgb;
    vec3 sw = texture(uPrevTex, uv - vec2(uTexel.x, uTexel.y)).rgb;
    vec3 avg = (n + s + e + w) * 0.20 + (ne + nw + se + sw) * 0.05;

    vec2 grad = vec2(e.r - w.r, n.r - s.r);
    vec2 advUv = fract(uv - vec2(grad.y, -grad.x) * (1.2 + uSimParams.y * 0.9) * uTexel * 3.8);
    float advH = texture(uPrevTex, advUv).r;
    float smoothH = mix(advH, avg.r, 0.44);
    float focus = clamp(abs(avg.r - cur.r) * 7.5 + length(grad) * 2.4, 0.0, 1.0);
    float caustic = mix(avg.b, focus, 0.28);
    outColor = vec4(clamp(smoothH, 0.0, 1.0), clamp(mix(avg.g, smoothH, 0.45), 0.0, 1.0), clamp(caustic, 0.0, 1.0), 1.0);
  }
}
`;

export class WallpaperSimPipeline {
  private readonly gl: WebGL2RenderingContext;
  private readonly vao: WebGLVertexArrayObject;
  private readonly initProg: WebGLProgram;
  private readonly stepProg: WebGLProgram;
  private readonly initSeedLoc: WebGLUniformLocation | null;
  private readonly stepPrevLoc: WebGLUniformLocation | null;
  private readonly stepTexelLoc: WebGLUniformLocation | null;
  private readonly stepParamsLoc: WebGLUniformLocation | null;
  private readonly stepSeedLoc: WebGLUniformLocation | null;

  private readonly texA: WebGLTexture;
  private readonly texB: WebGLTexture;
  private readonly fboA: WebGLFramebuffer;
  private readonly fboB: WebGLFramebuffer;
  private readonly fallbackTex: WebGLTexture;
  private readonly size: number;
  private lastKey = '';
  private activeTex: WebGLTexture;

  constructor(gl: WebGL2RenderingContext, vao: WebGLVertexArrayObject, isSoftware: boolean) {
    this.gl = gl;
    this.vao = vao;
    this.size = isSoftware ? 128 : 256;

    this.initProg = createProgram(gl, FULLSCREEN_QUAD_VS, SIM_INIT_FS, 'wp-sim-init');
    this.stepProg = createProgram(gl, FULLSCREEN_QUAD_VS, SIM_STEP_FS, 'wp-sim-step');
    this.initSeedLoc = gl.getUniformLocation(this.initProg, 'uSimSeed');
    this.stepPrevLoc = gl.getUniformLocation(this.stepProg, 'uPrevTex');
    this.stepTexelLoc = gl.getUniformLocation(this.stepProg, 'uTexel');
    this.stepParamsLoc = gl.getUniformLocation(this.stepProg, 'uSimParams');
    this.stepSeedLoc = gl.getUniformLocation(this.stepProg, 'uSimSeed');

    const mkTarget = (): { tex: WebGLTexture; fbo: WebGLFramebuffer } => {
      const tex = gl.createTexture()!;
      const fbo = gl.createFramebuffer()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.size, this.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      return { tex, fbo };
    };

    const a = mkTarget();
    const b = mkTarget();
    this.texA = a.tex;
    this.fboA = a.fbo;
    this.texB = b.tex;
    this.fboB = b.fbo;
    this.activeTex = this.texA;

    const fb = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, fb);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.fallbackTex = fb;
  }

  getFallbackTexture(): WebGLTexture {
    return this.fallbackTex;
  }

  ensureSimulation(
    mode: WallpaperSimMode,
    seed: number,
    complexity: number,
    refraction: number,
    isSoftware: boolean,
  ): WebGLTexture {
    const compBucket = Math.round(complexity * 12);
    const key = `${mode}:${seed}:${compBucket}`;
    if (key === this.lastKey) return this.activeTex;

    const gl = this.gl;
    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const prevVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const prevBlend = gl.isEnabled(gl.BLEND);

    const sx = ((seed & 0xfff) / 4096) + 0.03;
    const sy = (((seed >>> 12) & 0xfff) / 4096) + 0.07;
    const modeNum = mode === 'turing' ? 0.0 : mode === 'fluid' ? 1.0 : 2.0;

    const regime = seed % 4;
    const feed = regime === 0 ? 0.037 : regime === 1 ? 0.054 : regime === 2 ? 0.029 : 0.042;
    const kill = regime === 0 ? 0.060 : regime === 1 ? 0.062 : regime === 2 ? 0.057 : 0.061;
    const steps =
      mode === 'turing'
        ? isSoftware ? 34 : 72
        : mode === 'fluid'
          ? isSoftware ? 16 : 30
          : isSoftware ? 14 : 26;

    gl.disable(gl.BLEND);
    gl.viewport(0, 0, this.size, this.size);
    gl.bindVertexArray(this.vao);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboA);
    gl.useProgram(this.initProg);
    gl.uniform4f(this.initSeedLoc, sx, sy, modeNum, complexity);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.useProgram(this.stepProg);
    gl.uniform2f(this.stepTexelLoc, 1 / this.size, 1 / this.size);
    gl.uniform4f(
      this.stepParamsLoc,
      modeNum,
      mode === 'turing' ? feed : refraction,
      kill,
      sx * Math.PI * 2,
    );
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.stepPrevLoc, 0);

    let readTex = this.texA;
    let writeFbo = this.fboB;
    let writeTex = this.texB;
    for (let i = 0; i < steps; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, writeFbo);
      gl.bindTexture(gl.TEXTURE_2D, readTex);
      gl.uniform4f(this.stepSeedLoc, sx, sy, i / Math.max(1, steps), complexity);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const nextRead = writeTex;
      writeFbo = writeFbo === this.fboB ? this.fboA : this.fboB;
      writeTex = writeTex === this.texB ? this.texA : this.texB;
      readTex = nextRead;
    }

    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
    gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
    if (prevBlend) gl.enable(gl.BLEND);

    this.activeTex = readTex;
    this.lastKey = key;
    return this.activeTex;
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteTexture(this.texA);
    gl.deleteTexture(this.texB);
    gl.deleteTexture(this.fallbackTex);
    gl.deleteFramebuffer(this.fboA);
    gl.deleteFramebuffer(this.fboB);
    gl.deleteProgram(this.initProg);
    gl.deleteProgram(this.stepProg);
  }
}

export function getSimModeForStyle(engine: string, variant: number): WallpaperSimMode | null {
  if (engine === 'genesis') {
    if (variant === 4) return 'turing';
    if (variant === 5) return 'fluid';
    if (variant === 6) return 'wave';
    return null;
  }
  if (engine === 'archipelago') {
    if (variant === 10) return 'fluid';
    if (variant === 12) return 'wave';
    if (variant === 17) return 'turing';
    return null;
  }
  return null;
}
