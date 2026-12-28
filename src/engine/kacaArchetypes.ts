/**
 * Exact 1:1 mirror of `enum YasKacaArchetype` in:
 *   - `Yasvara/android_vendor_yasvara/theme-core/kaca/src/lib.rs`
 *   - `Yasvara/android_frameworks_base/.../yasvara/theme/YasKacaController.kt`
 *
 * Kept dependency-free so the main-thread boot shell (`themeStorage.ts`) never pulls
 * `wasmKernel.ts` before spawning the offscreen render worker.
 */
export enum KacaArchetype {
  Off = 0,
  StockAosp = 1,
  FrostedHaze = 2,
  HyperFrost = 3,
  LiquidRegular = 4,
  LiquidClear = 5,
  FluentAcrylic = 6,
  PrismaticCrown = 7,
}

export enum KacaShaderPath {
  Stock = 0,
  Frost = 1,
  LiquidGlass = 2,
}

export interface KacaArchetypeSpec {
  readonly id: KacaArchetype;
  readonly key: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly detail: string;
  readonly path: KacaShaderPath;
  readonly blurRadiusPx: number;
}

export const KACA_ARCHETYPE_SPECS: readonly KacaArchetypeSpec[] = [
  {
    id: KacaArchetype.LiquidRegular,
    key: 'liquid_regular',
    label: 'Liquid Regular',
    shortLabel: 'Liquid',
    detail: 'Optical meniscus with caustic depth',
    path: KacaShaderPath.LiquidGlass,
    blurRadiusPx: 14,
  },
  {
    id: KacaArchetype.LiquidClear,
    key: 'liquid_clear',
    label: 'Liquid Clear',
    shortLabel: 'Clear',
    detail: 'Pure optical quartz with crisp rim',
    path: KacaShaderPath.LiquidGlass,
    blurRadiusPx: 3,
  },
  {
    id: KacaArchetype.PrismaticCrown,
    key: 'prismatic_crown',
    label: 'Prismatic Crown',
    shortLabel: 'Prismatic',
    detail: 'Curved-bevel CIE prism dispersion',
    path: KacaShaderPath.LiquidGlass,
    blurRadiusPx: 6,
  },
  {
    id: KacaArchetype.HyperFrost,
    key: 'hyperos_frost',
    label: 'HyperOS Frost',
    shortLabel: 'HyperFrost',
    detail: 'Perceptual LAB clamp with linear light',
    path: KacaShaderPath.Frost,
    blurRadiusPx: 38,
  },
  {
    id: KacaArchetype.FrostedHaze,
    key: 'frosted_haze',
    label: 'Frosted Haze',
    shortLabel: 'Haze',
    detail: 'BT.709 vibrancy with soft atmospheric blur',
    path: KacaShaderPath.Frost,
    blurRadiusPx: 44,
  },
  {
    id: KacaArchetype.FluentAcrylic,
    key: 'fluent_acrylic',
    label: 'Fluent Acrylic',
    shortLabel: 'Acrylic',
    detail: 'Dense tinted frost with subtle edge lens',
    path: KacaShaderPath.LiquidGlass,
    blurRadiusPx: 34,
  },
  {
    id: KacaArchetype.StockAosp,
    key: 'stock',
    label: 'Stock AOSP',
    shortLabel: 'Solid',
    detail: 'Matte Material 3 surface (no blur)',
    path: KacaShaderPath.Stock,
    blurRadiusPx: 0,
  },
] as const;

export function getKacaArchetypeSpec(archetype: KacaArchetype): KacaArchetypeSpec {
  return KACA_ARCHETYPE_SPECS.find((s) => s.id === archetype) ?? KACA_ARCHETYPE_SPECS[0];
}

export function parseKacaArchetype(
  raw: string | number | null | undefined,
  fallback = KacaArchetype.LiquidRegular,
): KacaArchetype {
  if (typeof raw === 'number') {
    return raw >= KacaArchetype.Off && raw <= KacaArchetype.PrismaticCrown
      ? (raw as KacaArchetype)
      : fallback;
  }
  if (!raw) return fallback;
  switch (raw.trim().toLowerCase()) {
    case '0':
    case 'off':
    case 'none':
      return KacaArchetype.Off;
    case '1':
    case 'stock':
    case 'stock_aosp':
    case 'aosp':
    case 'solid':
      return KacaArchetype.StockAosp;
    case '2':
    case 'frosted':
    case 'frosted_haze':
    case 'haze':
      return KacaArchetype.FrostedHaze;
    case '3':
    case 'hyperos':
    case 'hyperos4':
    case 'hyper_frost':
    case 'hyperos_frost':
    case 'hyperfrost':
      return KacaArchetype.HyperFrost;
    case '4':
    case 'liquid':
    case 'liquid_regular':
    case 'liquid_glass':
    case 'liquid_glass_regular':
      return KacaArchetype.LiquidRegular;
    case '5':
    case 'clear':
    case 'liquid_clear':
    case 'liquid_glass_clear':
      return KacaArchetype.LiquidClear;
    case '6':
    case 'acrylic':
    case 'fluent_acrylic':
      return KacaArchetype.FluentAcrylic;
    case '7':
    case 'prismatic':
    case 'prismatic_crown':
    case 'liquid_prismatic':
    case 'liquid_glass_prismatic':
      return KacaArchetype.PrismaticCrown;
    default:
      return fallback;
  }
}
