import { createProgram, RECT_QUAD_VS } from '../engine/glUtils';
import type { KacaUniformParams } from '../engine/kacaEngine';
import { M3Palette } from '../engine/m3Color';
import { Rect } from '../engine/layout';

const BENTO_MICRO_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vLocalPx;
in vec2 vSizePx;

uniform vec2 uViewport;
uniform vec4 uRect;
uniform float uTime;
uniform float uMode;     // 0=Nada, 1=Hentak, 2=Pentas, 3=MiThermalEngine, 4=Rekam
uniform float uPulse;    // 0..1 interactive trigger boost
uniform float uAlpha;    // 0..1 opacity for shared-element background fly-away
uniform vec4 uSurfaceLow;
uniform vec4 uPrimary;
uniform vec4 uPrimaryContainer;
uniform vec4 uTertiary;
uniform vec4 uError;
uniform vec4 uOutlineVar;

// Live Kaca optical glass backdrop & lighting uniforms for Recessed Glass Well + Tinted Crystal Elements
uniform sampler2D uBackdropSharp;
uniform sampler2D uBackdropBlur;
uniform vec4 uGlassState;  // (glassActive 0/1, isDark 0/1, rimIntensity, dispersion)
uniform vec2 uLightDir;    // screen-space (+y down) normalized architectural key light direction
uniform vec3 uPointer;     // (pointerPxX, pointerPxY, pointerAlpha)

out vec4 fragColor;

float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Samples the recessed borosilicate glass well floor from the live composited backdrop
vec3 sampleRecessedBackdrop(vec2 uv, float sharpMix, float isDark) {
  vec2 clamped = clamp(uv, vec2(0.002), vec2(0.998));
  vec3 blurCol = texture(uBackdropBlur, clamped).rgb;
  vec3 sharpCol = texture(uBackdropSharp, clamped).rgb;
  vec3 bg = mix(blurCol, sharpCol, sharpMix);
  // Translucent recessed borosilicate optical depth (lets live organic blobs flow clearly through in Light & Dark)
  vec3 mineralFloor = isDark > 0.5 ? vec3(0.045, 0.078, 0.075) : vec3(0.87, 0.925, 0.915);
  bg = mix(bg, mineralFloor, isDark > 0.5 ? 0.17 : 0.15);
  bg *= isDark > 0.5 ? 0.89 : 0.952;
  return bg;
}

// Composites a 3D sculpted tinted crystal element (emerald / jade / sapphire / ruby crystal)
// resting inside the recessed borosilicate glass well, complete with:
//   1) Soft tinted caustic shadow projected onto the recessed well floor
//   2) SDF-gradient 3D cabochon crystal dome normal
//   3) Beer-Lambert volumetric crystal refraction & transmission
//   4) Internal focused caustic bounce + razor-sharp overhead & cursor specular glint
vec3 compositeCrystal(
  vec3 wellCol,
  float dElem,
  float dShadow,
  vec3 tintCol,
  float density,
  float domeWidth,
  vec2 screenUv,
  vec2 screenPx,
  vec2 lightUp,
  float aaP,
  float glassActive,
  float isDark
) {
  float mask = 1.0 - smoothstep(-aaP, aaP, dElem);

  // Stock AOSP fallback: preserve crisp flat M3 tonal surfaces when Kaca Glass is Off/Stock
  if (glassActive < 0.5) {
    return mix(wellCol, tintCol, mask);
  }

  vec3 col = wellCol;

  // 1) Cast Tinted Caustic Shadow onto the recessed well floor beneath the crystal element
  float shadowDist = max(dShadow, 0.0);
  float contactAO = exp(-max(dElem, 0.0) * 52.0) * 0.28;
  float dropShadow = exp(-shadowDist * 26.0) * (isDark > 0.5 ? 0.44 : 0.24);
  float causticPocket = exp(-abs(shadowDist - 0.012) * 44.0) * smoothstep(0.085, 0.0, shadowDist);

  vec3 shadowTint = isDark > 0.5 ? vec3(0.005, 0.018, 0.014) : mix(tintCol * 0.28, vec3(0.04, 0.11, 0.09), 0.55);
  col = mix(col, shadowTint, clamp((contactAO + dropShadow) * (0.45 + 0.55 * density), 0.0, 0.52));

  // Luminous emerald-tinted caustic light focused through the crystal onto the well floor
  vec3 causticLight = mix(tintCol, vec3(0.84, 1.0, 0.93), isDark > 0.5 ? 0.36 : 0.58);
  col = mix(col, causticLight, clamp(causticPocket * (0.22 + 0.28 * density) * (isDark > 0.5 ? 0.52 : 0.65), 0.0, 0.46));

  if (mask <= 0.002) {
    return col;
  }

  // 2) Analytical 3D cabochon crystal dome normal via screen-space SDF derivatives (+x right, +y up)
  vec2 grad = vec2(dFdx(dElem), dFdy(dElem));
  vec2 eNorm = grad * inversesqrt(max(dot(grad, grad), 1e-10));
  float depthIn = clamp(-dElem / max(domeWidth, 0.012), 0.0, 1.0);
  float domeHeight = sqrt(clamp(1.0 - pow(1.0 - depthIn, 2.0), 0.0, 1.0));
  float rimSlope = pow(1.0 - depthIn, 0.72);
  vec2 nXY = eNorm * (rimSlope * 0.86);
  vec3 N = normalize(vec3(nXY, sqrt(max(0.10, 1.0 - dot(nXY, nXY)))));

  // 3) Live backdrop refraction through the 3D tinted crystal dome (Beer-Lambert spectral absorption)
  vec2 refrOffset = -nXY * vec2(0.013, -0.013) * (0.65 + 0.35 * density);
  vec3 behindCrystal = sampleRecessedBackdrop(screenUv + refrOffset, 0.68, isDark);

  float opticalPath = mix(0.45, 1.55, domeHeight);
  // Boost chromatic jewel richness in dark mode so tinted crystal elements gleam richly rather than looking silvery-pale
  float lumaHue = dot(tintCol, vec3(0.2126, 0.7152, 0.0722));
  vec3 boostedDarkHue = clamp(vec3(lumaHue) + (tintCol - vec3(lumaHue)) * 1.95, 0.0, 1.0);
  vec3 crystalHue = isDark > 0.5
    ? mix(boostedDarkHue * 0.82, boostedDarkHue, 0.55)
    : mix(tintCol, tintCol * 0.92 + vec3(0.0, 0.06, 0.025), 0.28);
  vec3 absorption = exp(-opticalPath * (0.78 + 1.92 * density) * (vec3(1.0) - crystalHue));
  vec3 transmitted = behindCrystal * absorption;

  // Blend internal jewel translucency so crystal elements retain vivid emerald depth over any backdrop
  vec3 innerJewel = isDark > 0.5
    ? mix(crystalHue * 0.78, mix(crystalHue, vec3(0.42, 0.96, 0.70), 0.32), 1.0 - density * 0.45)
    : mix(crystalHue * 0.88, mix(crystalHue, vec3(0.72, 0.98, 0.85), 0.32), 1.0 - density * 0.55);
  float jewelMix = clamp(mix(0.28, 0.66, density) * (0.72 + 0.28 * domeHeight), 0.16, 0.74);
  vec3 crystalCol = mix(transmitted, innerJewel, jewelMix);

  // 4) Internal Focused Caustic Bounce along opposing bottom-right inner crystal wall
  float innerCausticAlign = pow(max(0.0, dot(eNorm, lightUp)), 2.0);
  float innerCrescent = smoothstep(0.02, 0.45, depthIn) * (1.0 - smoothstep(0.38, 0.95, depthIn));
  vec3 internalGlow = isDark > 0.5
    ? mix(crystalHue, vec3(0.56, 1.0, 0.82), 0.58)
    : mix(crystalHue, vec3(0.82, 1.0, 0.92), 0.62);
  crystalCol = mix(
    crystalCol,
    internalGlow,
    clamp(innerCausticAlign * innerCrescent * (0.38 + 0.46 * density) * (isDark > 0.5 ? 0.82 : 0.68), 0.0, 0.66)
  );

  // 5) Crisp Overhead Studio Specular + Interactive Cursor Glint + Fresnel Crystal Rim
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 Lkey = normalize(vec3(-lightUp * 0.82, 0.70));
  vec3 Hkey = normalize(Lkey + V);
  float specSharp = pow(max(dot(N, Hkey), 0.0), 40.0) * 0.78;
  float specBroad = pow(max(dot(N, Hkey), 0.0), 8.0) * 0.18;

  // Subtle interactive cursor specular reflection gliding across crystal facets
  vec2 toCurPx = uPointer.xy - screenPx;
  float curProx = uPointer.z * exp(-length(toCurPx) / 340.0);
  vec3 Lcur = normalize(vec3(toCurPx.x, -toCurPx.y, 140.0));
  vec3 Hcur = normalize(Lcur + V);
  float specCur = pow(max(dot(N, Hcur), 0.0), 34.0) * curProx * 0.58;

  float fresnel = pow(1.0 - max(N.z, 0.0), 3.2);
  float rimFront = (1.0 - smoothstep(0.0, 0.24, depthIn)) * (0.28 + 0.72 * max(0.0, dot(eNorm, -lightUp)));
  float rimBackShade = (1.0 - smoothstep(0.0, 0.18, depthIn)) * max(0.0, dot(eNorm, lightUp));

  crystalCol *= 1.0 - rimBackShade * (isDark > 0.5 ? 0.28 : 0.16);
  float totalSpec = clamp(specSharp + specBroad + specCur + rimFront * 0.54 + fresnel * 0.24, 0.0, 0.92);
  vec3 specCol = mix(vec3(0.94, 1.0, 0.98), vec3(1.0), 0.72);
  crystalCol = mix(crystalCol, specCol, totalSpec * (isDark > 0.5 ? 0.86 : 0.82));

  return mix(col, crystalCol, mask);
}

void main() {
  vec2 halfSize = vSizePx * 0.5;
  vec2 local = vLocalPx - halfSize;
  float wellRadius = 18.0;
  float boxD = sdBox(local, halfSize - vec2(0.5), wellRadius);
  float aa = max(fwidth(boxD), 0.75);
  float mask = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, boxD);
  if (mask <= 0.002) discard;

  float glassActive = uGlassState.x;
  float isDark = uGlassState.y;
  float rimIntensity = uGlassState.z;

  vec2 screenPx = uRect.xy + vLocalPx;
  vec2 invVp = 1.0 / max(uViewport, vec2(1.0));
  vec2 screenUv = clamp(vec2(screenPx.x * invVp.x, 1.0 - screenPx.y * invVp.y), vec2(0.002), vec2(0.998));

  // Light direction in normalized shader space (+x right, +y up)
  vec2 lightUp = normalize(vec2(uLightDir.x, -uLightDir.y) + vec2(1e-5));
  // Shadow offset projected down-right onto the recessed well floor (+y up space)
  vec2 shadowOffP = lightUp * 0.022;

  // ---- RECESSED BOROSILICATE GLASS WELL SURFACE ----
  vec3 col = uSurfaceLow.rgb;
  float edgeDistPx = max(-boxD, 0.0);
  if (glassActive > 0.5) {
    // Analytical outward normal of the recessed well boundary (screen +y down)
    vec2 absL = abs(local);
    float cr = min(wellRadius, min(halfSize.x, halfSize.y));
    vec2 q = absL - halfSize + vec2(cr);
    vec2 qPos = max(q, vec2(0.0));
    vec2 s = sign(local);
    vec2 wellNorm;
    if (dot(qPos, qPos) > 1e-6) {
      wellNorm = s * (qPos * inversesqrt(dot(qPos, qPos)));
    } else {
      wellNorm = s * step(q.yx, q.xy);
    }

    // Concave milled inner bevel refracts backdrop slightly INWARD (physically opposite to convex outer card!)
    float wellBevel = smoothstep(16.0, 0.0, edgeDistPx);
    float concaveCurve = wellBevel * wellBevel;
    vec2 wellRefrUv = vec2(wellNorm.x * invVp.x, -wellNorm.y * invVp.y) * (13.0 * concaveCurve);
    col = sampleRecessedBackdrop(screenUv + wellRefrUv, 0.56, isDark);

    // Subtle micro-etched optical frosted grain inside the carved basin (distinguishes well floor from clear card)
    float wellGrain = (hash21(floor(screenPx) + vec2(29.1, 73.7)) - 0.5) * (isDark > 0.5 ? 0.010 : 0.007);
    col += vec3(wellGrain);

    // Physical Debossed Lighting:
    // Top-left carved inner wall casts smooth recessed inner shadow; bottom-right wall catches bright specular lip!
    float topLeftWall = max(0.0, dot(wellNorm, -uLightDir));
    float botRightWall = max(0.0, dot(wellNorm, uLightDir));

    // Smooth debossed cavity ambient occlusion + subtle engraved top-left inner wall groove
    float innerGroove = exp(-edgeDistPx * 0.70) * (0.20 + 0.80 * topLeftWall);
    float recessedAO = exp(-edgeDistPx * 0.13) * (0.18 + 0.82 * topLeftWall);
    vec3 cavityShadow = isDark > 0.5 ? vec3(0.004, 0.012, 0.014) : vec3(0.07, 0.16, 0.16);
    float shadowAmt = clamp((innerGroove * (isDark > 0.5 ? 0.42 : 0.18) + recessedAO * (isDark > 0.5 ? 0.28 : 0.12)), 0.0, 0.58);
    col = mix(col, cavityShadow, shadowAmt);

    // Crisp bottom-right borosilicate catch-light lip where overhead light strikes the carved lower edge
    float catchLip = (1.0 - smoothstep(0.0, 1.55, abs(edgeDistPx - 0.90))) * (0.20 + 0.80 * botRightWall);
    float catchGlow = exp(-edgeDistPx * 0.24) * pow(botRightWall, 2.0) * 0.32;
    vec3 lipCol = isDark > 0.5 ? vec3(0.76, 0.98, 0.96) : vec3(1.0);
    col = mix(col, lipCol, clamp((catchLip * 0.78 + catchGlow) * rimIntensity * (isDark > 0.5 ? 0.62 : 0.88), 0.0, 0.88));
  }

  float aspect = vSizePx.x / max(1.0, vSizePx.y);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  p.y = -p.y;
  float aaP = max(1.2 / max(vSizePx.y, 60.0), 0.0045);

  // Tinted crystal color palette derived directly from active Material You seed (Rimba = emerald crystal!)
  vec3 crystalTrackTint = uPrimaryContainer.rgb;
  vec3 crystalActiveTint = uPrimary.rgb;
  vec3 crystalAccentTint = uTertiary.rgb;
  vec3 crystalErrorTint = uError.rgb;

  if (uMode < 0.5) {
    // 0: Nada — 10-band FastMixer equalizer with translucent pale crystal tracks & emerald crystal bars
    int bars = 10;
    float span = min(aspect * 0.76, 2.2);
    float bw = span / float(bars);
    float barHalfW = bw * 0.28;

    float dTracks = 1e5;
    float dTracksSh = 1e5;
    float dActive = 1e5;
    float dActiveSh = 1e5;

    for (int i = 0; i < 10; i++) {
      float fi = float(i);
      float bx = -span * 0.5 + (fi + 0.5) * bw;
      float amp = 0.11 + 0.21 * abs(sin(fi * 0.65 + uTime * 1.9)) * (0.7 + 0.3 * cos(fi * 0.4 - uTime * 1.1));
      amp *= (1.0 + uPulse * 0.25);

      dTracks = min(dTracks, sdBox(p - vec2(bx, 0.0), vec2(barHalfW, 0.34), barHalfW));
      dTracksSh = min(dTracksSh, sdBox(p - shadowOffP - vec2(bx, 0.0), vec2(barHalfW, 0.34), barHalfW));

      dActive = min(dActive, sdBox(p - vec2(bx, 0.0), vec2(barHalfW, amp), barHalfW));
      dActiveSh = min(dActiveSh, sdBox(p - shadowOffP - vec2(bx, 0.0), vec2(barHalfW, amp), barHalfW));
    }

    col = compositeCrystal(col, dTracks, dTracksSh, crystalTrackTint, 0.32, barHalfW * 0.85, screenUv, screenPx, lightUp, aaP, glassActive, isDark);
    col = compositeCrystal(col, dActive, dActiveSh, crystalActiveTint, 0.90, barHalfW * 0.90, screenUv, screenPx, lightUp, aaP, glassActive, isDark);
  } else if (uMode < 1.5) {
    // 1: Hentak — Sculpted crystal scallop ring, stereo haptic crystal capsules, and emerald crystal core
    float beat = 0.5 + 0.5 * sin(uTime * 2.4) + uPulse * 0.3;
    float ang = atan(p.y, p.x);
    float outerR = 0.34 + 0.025 * beat + 0.032 * cos(8.0 * ang + uTime * 0.4);
    float dScallop = length(p) - outerR;
    vec2 pSh = p - shadowOffP;
    float angSh = atan(pSh.y, pSh.x);
    float outerRSh = 0.34 + 0.025 * beat + 0.032 * cos(8.0 * angSh + uTime * 0.4);
    float dScallopSh = length(pSh) - outerRSh;

    col = compositeCrystal(col, dScallop, dScallopSh, crystalTrackTint, 0.38, 0.095, screenUv, screenPx, lightUp, aaP, glassActive, isDark);

    // Directional left/right tactile crystal capsules (Hexagon CDSP stereo haptic channels)
    float sideOff = 0.44 + 0.05 * beat;
    float capH = 0.16 + 0.04 * beat;
    float dSide = min(
      sdBox(p - vec2(-sideOff, 0.0), vec2(0.055, capH), 0.055),
      sdBox(p - vec2( sideOff, 0.0), vec2(0.055, capH), 0.055)
    );
    float dSideSh = min(
      sdBox(pSh - vec2(-sideOff, 0.0), vec2(0.055, capH), 0.055),
      sdBox(pSh - vec2( sideOff, 0.0), vec2(0.055, capH), 0.055)
    );
    col = compositeCrystal(col, dSide, dSideSh, crystalAccentTint, 0.92, 0.050, screenUv, screenPx, lightUp, aaP, glassActive, isDark);

    // Inner sculpted emerald crystal motor squircle core
    float coreHalf = 0.145 + 0.018 * beat;
    float dCore = sdBox(p, vec2(coreHalf), 0.068);
    float dCoreSh = sdBox(pSh, vec2(coreHalf), 0.068);
    col = compositeCrystal(col, dCore, dCoreSh, crystalActiveTint, 0.95, 0.072, screenUv, screenPx, lightUp, aaP, glassActive, isDark);
  } else if (uMode < 2.5) {
    // 2: Pentas — Frosted crystal in-game sidebar card + Pantau NEON crystal telemetry capsules
    vec2 pSh = p - shadowOffP;

    // Left crystal sidebar slab + right Pantau HUD crystal plate
    float dPanel = sdBox(p - vec2(-0.34, 0.0), vec2(0.24, 0.34), 0.06);
    float dPanelSh = sdBox(pSh - vec2(-0.34, 0.0), vec2(0.24, 0.34), 0.06);
    float dHud = sdBox(p - vec2(0.26, 0.0), vec2(0.28, 0.28), 0.055);
    float dHudSh = sdBox(pSh - vec2(0.26, 0.0), vec2(0.28, 0.28), 0.055);

    col = compositeCrystal(col, min(dPanel, dHud), min(dPanelSh, dHudSh), crystalTrackTint, 0.36, 0.068, screenUv, screenPx, lightUp, aaP, glassActive, isDark);

    // Sidebar toggle pills (top active emerald crystal, lower two subtle clear crystal toggles)
    float dActiveSw = sdBox(p - vec2(-0.34, 0.16), vec2(0.15, 0.042), 0.042);
    float dActiveSwSh = sdBox(pSh - vec2(-0.34, 0.16), vec2(0.15, 0.042), 0.042);
    float dInactiveSw = min(
      sdBox(p - vec2(-0.34, 0.0), vec2(0.15, 0.042), 0.042),
      sdBox(p - vec2(-0.34, -0.16), vec2(0.15, 0.042), 0.042)
    );
    float dInactiveSwSh = min(
      sdBox(pSh - vec2(-0.34, 0.0), vec2(0.15, 0.042), 0.042),
      sdBox(pSh - vec2(-0.34, -0.16), vec2(0.15, 0.042), 0.042)
    );
    col = compositeCrystal(col, dInactiveSw, dInactiveSwSh, mix(uSurfaceLow.rgb, vec3(0.92, 0.98, 0.96), 0.5), 0.22, 0.036, screenUv, screenPx, lightUp, aaP, glassActive, isDark);
    col = compositeCrystal(col, dActiveSw, dActiveSwSh, crystalActiveTint, 0.92, 0.038, screenUv, screenPx, lightUp, aaP, glassActive, isDark);

    // Pantau live frame-time crystal bars
    float dBars = 1e5;
    float dBarsSh = 1e5;
    float dPeak = 1e5;
    float dPeakSh = 1e5;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float bx = 0.08 + fi * 0.09;
      float bh = 0.09 + 0.06 * sin(uTime * 2.0 + fi * 0.9);
      float db = sdBox(p - vec2(bx, -0.14 + bh), vec2(0.026, bh), 0.020);
      float dbSh = sdBox(pSh - vec2(bx, -0.14 + bh), vec2(0.026, bh), 0.020);
      if (i == 4) {
        dPeak = db;
        dPeakSh = dbSh;
      } else {
        dBars = min(dBars, db);
        dBarsSh = min(dBarsSh, dbSh);
      }
    }
    col = compositeCrystal(col, dBars, dBarsSh, crystalActiveTint, 0.90, 0.024, screenUv, screenPx, lightUp, aaP, glassActive, isDark);
    col = compositeCrystal(col, dPeak, dPeakSh, crystalAccentTint, 0.94, 0.024, screenUv, screenPx, lightUp, aaP, glassActive, isDark);
  } else if (uMode < 3.5) {
    // 3: MiThermalEngine — 7-segment crystal thermal & charging gauge
    vec2 pSh = p - shadowOffP;
    float load = 0.5 + 0.5 * sin(uTime * 1.15);
    float dUnlit = 1e5;
    float dUnlitSh = 1e5;
    float dLit = 1e5;
    float dLitSh = 1e5;
    float dHot = 1e5;
    float dHotSh = 1e5;

    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float sx = (fi - 3.0) * 0.175;
      float seg = sdBox(p - vec2(sx, 0.0), vec2(0.065, 0.22), 0.042);
      float segSh = sdBox(pSh - vec2(sx, 0.0), vec2(0.065, 0.22), 0.042);
      float frac = fi / 6.0;
      bool lit = frac <= (0.42 + load * 0.42);
      if (!lit) {
        dUnlit = min(dUnlit, seg);
        dUnlitSh = min(dUnlitSh, segSh);
      } else if (i >= 5) {
        dHot = min(dHot, seg);
        dHotSh = min(dHotSh, segSh);
      } else {
        dLit = min(dLit, seg);
        dLitSh = min(dLitSh, segSh);
      }
    }
    col = compositeCrystal(col, dUnlit, dUnlitSh, crystalTrackTint, 0.32, 0.052, screenUv, screenPx, lightUp, aaP, glassActive, isDark);
    col = compositeCrystal(col, dLit, dLitSh, crystalActiveTint, 0.92, 0.056, screenUv, screenPx, lightUp, aaP, glassActive, isDark);
    col = compositeCrystal(col, dHot, dHotSh, crystalAccentTint, 0.94, 0.056, screenUv, screenPx, lightUp, aaP, glassActive, isDark);
  } else {
    // 4: Rekam — Crystal optical viewfinder, translucent REC badge with ruby jewel, and crystal audio meters
    vec2 pSh = p - shadowOffP;
    float dVf = sdBox(p - vec2(-0.10, 0.0), vec2(0.42, 0.30), 0.068);
    float dVfSh = sdBox(pSh - vec2(-0.10, 0.0), vec2(0.42, 0.30), 0.068);
    col = compositeCrystal(col, dVf, dVfSh, crystalTrackTint, 0.36, 0.078, screenUv, screenPx, lightUp, aaP, glassActive, isDark);

    // Clear crystal recording badge top-left inside viewfinder
    float dRecPill = sdBox(p - vec2(-0.34, 0.16), vec2(0.11, 0.048), 0.048);
    float dRecPillSh = sdBox(pSh - vec2(-0.34, 0.16), vec2(0.11, 0.048), 0.048);
    col = compositeCrystal(col, dRecPill, dRecPillSh, mix(uSurfaceLow.rgb, vec3(0.96, 0.99, 0.98), 0.55), 0.24, 0.036, screenUv, screenPx, lightUp, aaP, glassActive, isDark);

    // Ruby crystal REC indicator jewel + emerald crystal waveform bar
    float dRecDot = length(p - vec2(-0.40, 0.16)) - 0.025;
    float dRecDotSh = length(pSh - vec2(-0.40, 0.16)) - 0.025;
    col = compositeCrystal(col, dRecDot, dRecDotSh, crystalErrorTint, 0.95, 0.024, screenUv, screenPx, lightUp, aaP, glassActive, isDark);

    float dRecBar = sdBox(p - vec2(-0.31, 0.16), vec2(0.045, 0.013), 0.013);
    float dRecBarSh = sdBox(pSh - vec2(-0.31, 0.16), vec2(0.045, 0.013), 0.013);
    col = compositeCrystal(col, dRecBar, dRecBarSh, crystalActiveTint, 0.90, 0.012, screenUv, screenPx, lightUp, aaP, glassActive, isDark);

    // Right emerald crystal audio level capsules
    float dAudio = 1e5;
    float dAudioSh = 1e5;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float bh = 0.10 + 0.12 * abs(sin(uTime * 2.2 + fi * 1.1));
      dAudio = min(dAudio, sdBox(p - vec2(0.46 + fi * 0.095, 0.0), vec2(0.032, bh), 0.032));
      dAudioSh = min(dAudioSh, sdBox(pSh - vec2(0.46 + fi * 0.095, 0.0), vec2(0.032, bh), 0.032));
    }
    col = compositeCrystal(col, dAudio, dAudioSh, crystalActiveTint, 0.92, 0.030, screenUv, screenPx, lightUp, aaP, glassActive, isDark);
  }

  // Subtle top outer lip sheen so the carved well rim transitions seamlessly into the surrounding borosilicate card
  if (glassActive > 0.5) {
    float rimTransition = 1.0 - smoothstep(0.0, 1.2, edgeDistPx);
    vec3 rimBlend = isDark > 0.5 ? vec3(0.03, 0.05, 0.06) : vec3(0.76, 0.85, 0.85);
    col = mix(col, rimBlend, rimTransition * (isDark > 0.5 ? 0.38 : 0.24));
  }

  fragColor = vec4(col, mask * clamp(uAlpha, 0.0, 1.0));
}
`;

export interface BentoGlassContext {
  readonly sharpTex: WebGLTexture | null;
  readonly blurTex: WebGLTexture | null;
  readonly kacaParams: KacaUniformParams | null;
  readonly parallaxX: number;
  readonly parallaxY: number;
  readonly pointerPxX: number;
  readonly pointerPxY: number;
  readonly pointerAlpha: number;
}

export class BentoMicroShaderRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly loc: Record<string, WebGLUniformLocation | null>;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, RECT_QUAD_VS, BENTO_MICRO_FS, 'bento-micro');
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create BentoMicro VAO');
    this.vao = vao;

    this.loc = {
      uViewport: gl.getUniformLocation(this.program, 'uViewport'),
      uRect: gl.getUniformLocation(this.program, 'uRect'),
      uTime: gl.getUniformLocation(this.program, 'uTime'),
      uMode: gl.getUniformLocation(this.program, 'uMode'),
      uPulse: gl.getUniformLocation(this.program, 'uPulse'),
      uAlpha: gl.getUniformLocation(this.program, 'uAlpha'),
      uSurfaceLow: gl.getUniformLocation(this.program, 'uSurfaceLow'),
      uPrimary: gl.getUniformLocation(this.program, 'uPrimary'),
      uPrimaryContainer: gl.getUniformLocation(this.program, 'uPrimaryContainer'),
      uTertiary: gl.getUniformLocation(this.program, 'uTertiary'),
      uError: gl.getUniformLocation(this.program, 'uError'),
      uOutlineVar: gl.getUniformLocation(this.program, 'uOutlineVar'),
      uBackdropSharp: gl.getUniformLocation(this.program, 'uBackdropSharp'),
      uBackdropBlur: gl.getUniformLocation(this.program, 'uBackdropBlur'),
      uGlassState: gl.getUniformLocation(this.program, 'uGlassState'),
      uLightDir: gl.getUniformLocation(this.program, 'uLightDir'),
      uPointer: gl.getUniformLocation(this.program, 'uPointer'),
    };
  }

  public render(
    rect: Rect,
    viewportW: number,
    viewportH: number,
    timeSec: number,
    modeIndex: number,
    pulse: number,
    p: M3Palette,
    alpha = 1,
    glassCtx?: BentoGlassContext,
  ): number {
    if (alpha <= 0.01) return 0;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.loc.uViewport, viewportW, viewportH);
    gl.uniform4f(this.loc.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.uniform1f(this.loc.uTime, timeSec);
    gl.uniform1f(this.loc.uMode, modeIndex);
    gl.uniform1f(this.loc.uPulse, pulse);
    gl.uniform1f(this.loc.uAlpha, alpha);
    gl.uniform4fv(this.loc.uSurfaceLow, p.surfaceContainerLow);
    gl.uniform4fv(this.loc.uPrimary, p.primary);
    gl.uniform4fv(this.loc.uPrimaryContainer, p.primaryContainer);
    gl.uniform4fv(this.loc.uTertiary, p.tertiary);
    gl.uniform4fv(this.loc.uError, p.error);
    gl.uniform4fv(this.loc.uOutlineVar, p.outlineVariant);

    const kp = glassCtx?.kacaParams ?? null;
    const hasGlass = Boolean(kp && kp.shaderPath > 0 && glassCtx?.sharpTex && glassCtx?.blurTex);
    if (hasGlass && glassCtx?.sharpTex && glassCtx?.blurTex && kp) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, glassCtx.sharpTex);
      gl.uniform1i(this.loc.uBackdropSharp, 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, glassCtx.blurTex);
      gl.uniform1i(this.loc.uBackdropBlur, 2);

      const lx = 0.8660254 + glassCtx.parallaxX * 0.42;
      const ly = 0.5 + glassCtx.parallaxY * 0.42;
      const inv = 1 / Math.max(0.001, Math.hypot(lx, ly));

      gl.uniform4f(
        this.loc.uGlassState,
        1.0,
        kp.isDark ? 1.0 : 0.0,
        kp.rimIntensity,
        kp.dispersion,
      );
      gl.uniform2f(this.loc.uLightDir, lx * inv, ly * inv);
      gl.uniform3f(
        this.loc.uPointer,
        glassCtx.pointerPxX,
        glassCtx.pointerPxY,
        glassCtx.pointerAlpha,
      );
    } else {
      gl.uniform4f(this.loc.uGlassState, 0.0, p.mode === 'dark' ? 1.0 : 0.0, 0.0, 0.0);
      gl.uniform2f(this.loc.uLightDir, 0.8660254, 0.5);
      gl.uniform3f(this.loc.uPointer, 0, 0, 0);
    }

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    return 1;
  }

  public dispose(): void {
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
