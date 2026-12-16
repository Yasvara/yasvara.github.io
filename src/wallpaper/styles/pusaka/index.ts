import { WallpaperFamilyPack } from '../../types';
import { PUSAKA_CRAFT_STYLES } from './royalCrafts';
import { PUSAKA_MONUMENT_STYLES } from './sacredMonuments';

export const PUSAKA_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'pusaka',
    codeChar: 'U',
    index: 3,
    label: 'Keraton & Pusaka',
    shortLabel: 'Pusaka',
    mobileLabel: 'Pusaka',
    detail: 'Surya Majapahit, Borobudur 3D, Keris Pamor, Sriwijaya Gold & Gamelan Chladni',
    isNusantara: true,
  },
  styles: [...PUSAKA_MONUMENT_STYLES, ...PUSAKA_CRAFT_STYLES],
};
