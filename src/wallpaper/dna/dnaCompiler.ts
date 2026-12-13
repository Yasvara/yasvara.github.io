import { mulberry32, normalizeWallpaperSeed } from '../seedCodec';
import { WallpaperStyleModule, WallpaperThemeSpec } from '../types';
import {
  DNA_FIELD_BLOCKS,
  DNA_HARMONY_BLOCKS,
  DNA_MANIFOLD_BLOCKS,
  DNA_MATERIAL_BLOCKS,
  DNA_MODULATOR_BLOCKS,
  DNA_OPTICS_BLOCKS,
} from './blocks';
import {
  DnaChromosome,
  DnaFieldId,
  DnaHarmonyId,
  DnaManifoldId,
  DnaMaterialId,
  DnaModulatorId,
  DnaOpticsId,
} from './types';

const MANIFOLDS: readonly DnaManifoldId[] = [
  'polar-spiral',
  'mobius-inversion',
  'kaleido-dihedral',
  'fluted-refraction',
  'hyperbolic-poincare',
  'wave-ribbon',
  'isometric-prism',
  'golden-horizon',
];

const FIELDS: readonly DnaFieldId[] = [
  'raymarch-csg',
  'apollonian-fractal',
  'curl-fluid',
  'phyllotaxis-bloom',
  'turing-organic',
  'voronoi-crystal',
  'interference-caustics',
  'volumetric-nebula',
];

const MODULATORS: readonly DnaModulatorId[] = [
  'dual-curl',
  'harmonic-ripple',
  'kintsugi-fissure',
  'orbital-rings',
  'topo-contours',
  'silk-folds',
];

const MATERIALS: readonly DnaMaterialId[] = [
  'spectral-glass',
  'liquid-chrome',
  'subsurface-jade',
  'velvet-iridescent',
  'obsidian-magma',
  'editorial-gold',
];

const OPTICS: readonly DnaOpticsId[] = [
  'volumetric-rays',
  'diffraction-stars',
  'prism-bokeh',
  'mirror-horizon',
  'aurora-veil',
  'studio-rim',
];

const HARMONIES: readonly DnaHarmonyId[] = [
  'obsidian-luminous',
  'pearl-iridescent',
  'split-complementary',
  'mineral-duotone',
  'triadic-editorial',
  'warm-cool-cinema',
];

/**
 * Decodes any 24-bit seed + Genesis variant into a deterministic 6-layer DNA chromosome.
 * Variant 0 ("Infinite DNA") spans ALL 82,944 graph topologies × 16.7M continuous seed states.
 */
export function decodeDnaChromosome(seed: number, variant = 0): DnaChromosome {
  const norm = normalizeWallpaperSeed(seed);
  const rng = mulberry32(norm ^ Math.imul(variant + 19, 0x9e3779b1));
  const pick = <T>(arr: readonly T[]): [T, number] => {
    const idx = Math.floor(rng() * arr.length) % arr.length;
    return [arr[idx], idx];
  };

  let [manifold, mIdx] = pick(MANIFOLDS);
  let [field, fIdx] = pick(FIELDS);
  let [modulator, dIdx] = pick(MODULATORS);
  let [material, bIdx] = pick(MATERIALS);
  let [optics, oIdx] = pick(OPTICS);
  let [harmony, hIdx] = pick(HARMONIES);

  if (variant === 3) {
    const fracManifolds: readonly DnaManifoldId[] = ['mobius-inversion', 'kaleido-dihedral', 'hyperbolic-poincare', 'polar-spiral'];
    const fracFields: readonly DnaFieldId[] = ['apollonian-fractal', 'voronoi-crystal', 'phyllotaxis-bloom', 'interference-caustics'];
    manifold = fracManifolds[Math.floor(rng() * fracManifolds.length)];
    field = fracFields[Math.floor(rng() * fracFields.length)];
    mIdx = MANIFOLDS.indexOf(manifold);
    fIdx = FIELDS.indexOf(field);
  } else if (variant === 7) {
    const nusMats: readonly DnaMaterialId[] = ['editorial-gold', 'subsurface-jade', 'obsidian-magma', 'velvet-iridescent'];
    const nusMods: readonly DnaModulatorId[] = ['kintsugi-fissure', 'silk-folds', 'topo-contours', 'dual-curl'];
    material = nusMats[Math.floor(rng() * nusMats.length)];
    modulator = nusMods[Math.floor(rng() * nusMods.length)];
    bIdx = MATERIALS.indexOf(material);
    dIdx = MODULATORS.indexOf(modulator);
  }

  const graphKey = `dna-m${mIdx}-f${fIdx}-d${dIdx}-b${bIdx}-o${oIdx}-h${hIdx}`;
  const dnaSignatureLabel = `${manifold.split('-')[0].toUpperCase()}·${field.split('-')[0].toUpperCase()}·${material.split('-')[0].toUpperCase()}`;

  return {
    seed: norm,
    variant,
    manifold,
    field,
    modulator,
    material,
    optics,
    harmony,
    graphKey,
    dnaSignatureLabel,
  };
}

/**
 * Runtime GLSL DNA Compiler:
 * Dynamically synthesizes a complete, self-contained GLSL ES 3.00 WallpaperStyleModule
 * for any 24-bit seed on-the-fly while preserving clean baseSpec.id and caching by programKey.
 */
export function compileDnaStyleModule(
  seed: number,
  variant: number,
  baseSpec: WallpaperThemeSpec,
): { readonly module: WallpaperStyleModule; readonly chromosome: DnaChromosome } {
  const chromosome = decodeDnaChromosome(seed, variant);
  const glslBody = [
    `  // Runtime GLSL DNA Graph: ${chromosome.graphKey}`,
    DNA_MANIFOLD_BLOCKS[chromosome.manifold],
    DNA_FIELD_BLOCKS[chromosome.field],
    DNA_MODULATOR_BLOCKS[chromosome.modulator],
    DNA_HARMONY_BLOCKS[chromosome.harmony],
    DNA_MATERIAL_BLOCKS[chromosome.material],
    DNA_OPTICS_BLOCKS[chromosome.optics],
    `  return clamp(col, 0.0, 1.0);`,
  ].join('\n');

  const module: WallpaperStyleModule = {
    spec: baseSpec,
    programKey: `${baseSpec.id}:${chromosome.graphKey}`,
    chunks: ['noise', 'sdf2d', 'sdf3d', 'optics', 'batik'],
    glslBody,
  };

  return { module, chromosome };
}

export function isRuntimeDnaStyle(engine: string, variant: number): boolean {
  return engine === 'genesis' && (variant === 0 || variant === 3 || variant === 7);
}
