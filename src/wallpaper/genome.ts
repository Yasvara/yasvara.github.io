import { mulberry32, normalizeWallpaperSeed } from './seedCodec';

export interface WallpaperGenome {
  /** (focalX, focalY, warpMode 0..7, warpStrength 0..0.48) */
  readonly genomeA: Float32Array;
  /** (lightAzimuth -PI..PI, anisoScale 0.74..1.36, accentSplit -0.65..0.65, variationMix 0..1) */
  readonly genomeB: Float32Array;
}

/**
 * Pure-Codec Generative Genome v2:
 * Deterministically decodes any 24-bit seed into an 8-topology compositional genome.
 * - Curated hero default seeds keep variationMix = 0 so signature showcase framing is exact.
 * - Every non-default codec seed (Shuffle, Randomize, Endless Scroll waves 2+, custom codes)
 *   unlocks bold optical topologies (fluted glass, mirror fold, polar bloom, gravity vortex,
 *   silk shear, hyperbolic macro, wave interference), dramatic focal reframing, and editorial
 *   split-tone palettes so scrolling 50+ cards in any family keeps inventing fresh artwork.
 */
export function deriveWallpaperGenome(
  seed: number,
  engineIndex: number,
  variantIndex: number,
  defaultSeed?: number,
): WallpaperGenome {
  const normSeed = normalizeWallpaperSeed(seed);
  const isDefaultHero = defaultSeed !== undefined && normSeed === normalizeWallpaperSeed(defaultSeed);
  const variationMix = isDefaultHero ? 0.0 : 1.0;

  // Independent high-entropy PRNG stream salted with golden primes
  const prng = mulberry32(
    (normSeed ^ 0xa5a55a5a) ^ ((engineIndex + 3) * 0x27d4eb2d) ^ ((variantIndex + 7) * 0x165667b1),
  );

  // Expressive rule-of-thirds / golden-ratio focal camera shift
  const angleFocal = prng() * Math.PI * 2;
  const radiusFocal = (0.06 + prng() * 0.22) * variationMix;
  const focalX = Math.cos(angleFocal) * radiusFocal;
  const focalY = Math.sin(angleFocal) * radiusFocal;

  // 8 distinct compositional spatial topologies:
  // 0: dramatic macro/wide golden framing
  // 1: sweeping S-curve silk shear
  // 2: deep gravitational spiral vortex
  // 3: architectural fluted-glass optical slats
  // 4: dihedral kaleidoscope mirror fold (invents brand-new architectural symmetry!)
  // 5: polar radial bloom / concentric medallion projection
  // 6: hyperbolic wide-angle macro curvature
  // 7: organic dual-harmonic liquid wave warp
  const warpMode = Math.floor(prng() * 8);
  const warpStrength = (warpMode === 0 ? 0.0 : 0.16 + prng() * 0.30) * variationMix;

  // Directional studio key-light azimuth + expressive aspect zoom + split-tone palette pivot
  const lightAzimuth = (prng() - 0.5) * Math.PI * 2;
  const anisoScale = 1.0 + (prng() - 0.5) * 0.62 * variationMix;
  const accentSplit = (prng() - 0.5) * 1.25 * variationMix;

  return {
    genomeA: new Float32Array([focalX, focalY, warpMode, warpStrength]),
    genomeB: new Float32Array([lightAzimuth, anisoScale, accentSplit, variationMix]),
  };
}
