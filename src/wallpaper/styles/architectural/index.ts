import { WallpaperFamilyPack } from '../../types';
import { ARCH_MONOLITH_STYLES } from './monoliths';
import { ARCH_NUSANTARA_STYLES } from './nusantaraArch';

export const ARCHITECTURAL_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'architectural',
    codeChar: 'R',
    index: 6,
    label: 'Architectural',
    shortLabel: 'Arch',
    mobileLabel: 'Arch',
    detail: 'Brutalist light shafts, roster breeze blocks, Pendopo teak, Candi stone & Phinisi sails',
  },
  styles: [...ARCH_MONOLITH_STYLES, ...ARCH_NUSANTARA_STYLES],
};
