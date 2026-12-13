export type DnaManifoldId =
  | 'polar-spiral'
  | 'mobius-inversion'
  | 'kaleido-dihedral'
  | 'fluted-refraction'
  | 'hyperbolic-poincare'
  | 'wave-ribbon'
  | 'isometric-prism'
  | 'golden-horizon';

export type DnaFieldId =
  | 'raymarch-csg'
  | 'apollonian-fractal'
  | 'curl-fluid'
  | 'phyllotaxis-bloom'
  | 'turing-organic'
  | 'voronoi-crystal'
  | 'interference-caustics'
  | 'volumetric-nebula';

export type DnaModulatorId =
  | 'dual-curl'
  | 'harmonic-ripple'
  | 'kintsugi-fissure'
  | 'orbital-rings'
  | 'topo-contours'
  | 'silk-folds';

export type DnaMaterialId =
  | 'spectral-glass'
  | 'liquid-chrome'
  | 'subsurface-jade'
  | 'velvet-iridescent'
  | 'obsidian-magma'
  | 'editorial-gold';

export type DnaOpticsId =
  | 'volumetric-rays'
  | 'diffraction-stars'
  | 'prism-bokeh'
  | 'mirror-horizon'
  | 'aurora-veil'
  | 'studio-rim';

export type DnaHarmonyId =
  | 'obsidian-luminous'
  | 'pearl-iridescent'
  | 'split-complementary'
  | 'mineral-duotone'
  | 'triadic-editorial'
  | 'warm-cool-cinema';

export interface DnaChromosome {
  readonly seed: number;
  readonly variant: number;
  readonly manifold: DnaManifoldId;
  readonly field: DnaFieldId;
  readonly modulator: DnaModulatorId;
  readonly material: DnaMaterialId;
  readonly optics: DnaOpticsId;
  readonly harmony: DnaHarmonyId;
  readonly graphKey: string;
  readonly dnaSignatureLabel: string;
}

/** 8 × 8 × 6 × 6 × 6 × 6 = 82,944 distinct structural GLSL shader topologies */
export const DNA_TOTAL_GRAPH_TOPOLOGIES = 8 * 8 * 6 * 6 * 6 * 6;
