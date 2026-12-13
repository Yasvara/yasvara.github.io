import { WallpaperFamilyPack } from '../../types';
import { EXPRESSIVE_CORE_STYLES } from './coreShapes';
import { EXPRESSIVE_GRAPHIC_STYLES } from './graphicTokens';

export const EXPRESSIVE_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'expressive',
    codeChar: 'E',
    index: 2,
    label: 'M3 Expressive',
    shortLabel: 'Expressive',
    mobileLabel: 'M3E',
    detail: 'Android 17 capsules, Nusantara flora, shape tokens, bento grids & kinetic ribbons',
  },
  styles: [...EXPRESSIVE_CORE_STYLES, ...EXPRESSIVE_GRAPHIC_STYLES],
};
