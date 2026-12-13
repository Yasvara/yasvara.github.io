import { GLSL_CHUNKS, GLSL_CORE_PREAMBLE } from './commonChunks';
import { GlslChunkId, WallpaperStyleModule } from '../types';

const CHUNK_ORDER: readonly GlslChunkId[] = ['noise', 'sdf2d', 'sdf3d', 'optics', 'batik'];

/**
 * Composes a standalone GLSL ES 3.00 fragment shader for a single wallpaper style.
 * Guarantees seamless periodic animation when motionMode == 1 by deriving `t` and `loopAngle`
 * purely from uLoop (cos/sin harmonics of 2*PI*phase), so phase 0.0 and phase 1.0 match identically.
 */
export function composeStyleFragmentShader(style: WallpaperStyleModule): string {
  const uniqueChunks = new Set<GlslChunkId>(style.chunks);
  const chunkCode = CHUNK_ORDER.filter((id) => uniqueChunks.has(id))
    .map((id) => GLSL_CHUNKS[id])
    .join('\n');

  return `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
${GLSL_CORE_PREAMBLE}
${chunkCode}

vec3 renderWallpaperStyle(
  vec2 p, float t,
  vec3 surf, vec3 surfLow, vec3 surfCont,
  vec3 priCol, vec3 priCont, vec3 secCont,
  vec3 terCol, vec3 terCont, vec3 outVar, float isD
) {
${style.glslBody}
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float zoom = 0.65 + uControls.z * 0.9;
  p = rot2(uExtra.x) * (p / zoom);
  p = applyCodecGenomeSpace(p);
  p += uParallax * 0.04;

  // Periodic seamless time scalar:
  // Static mode (uExtra.w == 0): t = 0.0 (deterministic museum still)
  // Live Loop mode (uExtra.w == 1): smooth C-infinity periodic cycle (phase 0 == phase 1)
  float t = uLoop.w * 1.45 * uExtra.w;

  float hueShift = uControls.w + uGenomeB.z * 0.22;
  float terSplit = hueShift + uGenomeB.z * 0.18 * uGenomeB.w;
  vec3 surf     = shiftHue(uSurface.rgb, hueShift * 0.45);
  vec3 surfLow  = shiftHue(uSurfaceLow.rgb, hueShift * 0.45);
  vec3 surfCont = shiftHue(uSurfaceCont.rgb, hueShift * 0.45);
  vec3 priCol   = shiftHue(uPrimary.rgb, hueShift);
  vec3 priCont  = shiftHue(uPrimaryCont.rgb, hueShift);
  vec3 secCont  = shiftHue(uSecondaryCont.rgb, hueShift);
  vec3 terCol   = shiftHue(uTertiary.rgb, terSplit);
  vec3 terCont  = shiftHue(uTertiaryCont.rgb, terSplit);
  vec3 outVar   = shiftHue(uOutlineVar.rgb, hueShift * 0.5);

  vec3 col = renderWallpaperStyle(
    p, t,
    surf, surfLow, surfCont,
    priCol, priCont, secCont,
    terCol, terCont, outVar, uIsDark
  );

  col = applyStudioEditorialGrade(col, uv, p, priCol, terCol, uIsDark);

  // Subtle tactile studio film grain
  float grain = (hash21(floor(gl_FragCoord.xy) + vec2(uSeedB.z * 37.0, uSeedB.w * 53.0)) - 0.5) * (0.045 * uExtra.y);
  col = clamp(col + grain, 0.0, 1.0);

  outColor = vec4(col, 1.0);
}
`;
}
