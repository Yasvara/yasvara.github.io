import { WallpaperFamilyPack } from '../../types';
import { BLOWN_OPTICS_STYLES } from './blownOptics';
import { CRYSTAL_PRISM_STYLES } from './crystalPrisms';

export const GLASS_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'glass',
    codeChar: 'G',
    index: 4,
    label: 'Blown Glass',
    shortLabel: 'Glass',
    mobileLabel: 'Glass',
    detail: 'Borosilicate folds, crystal prisms, fluted kaca, dichroic lenses & spectral beams',
  },
  styles: [...BLOWN_OPTICS_STYLES, ...CRYSTAL_PRISM_STYLES],
};
