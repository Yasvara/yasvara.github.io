import { WallpaperFamilyPack } from '../../types';
import { LUMINOUS_SILK_STYLES } from './luminousSilk';
import { PLASMA_AURORA_STYLES } from './plasmaAurora';

export const CAUSTIC_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'caustic',
    codeChar: 'C',
    index: 5,
    label: 'Liquid Caustic',
    shortLabel: 'Caustic',
    mobileLabel: 'Caustic',
    detail: 'Silk caustics, opal film, aurora curtains, liquid chrome, bio-reef & solar corona',
  },
  styles: [...LUMINOUS_SILK_STYLES, ...PLASMA_AURORA_STYLES],
};
