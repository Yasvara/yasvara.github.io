import { WallpaperFamilyPack } from '../../types';
import { ARCHIPELAGO_LANDFORM_STYLES } from './landforms';
import { ARCHIPELAGO_TEMPLES_SEA_STYLES } from './templesAndSea';

export const ARCHIPELAGO_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'archipelago',
    codeChar: 'A',
    index: 1,
    label: 'Nusantara Isles',
    shortLabel: 'Archipelago',
    mobileLabel: 'Isles',
    detail: 'Raja Ampat karst, Bromo caldera, Subak terraces, Borobudur, Kelimutu & Wayang',
    isNusantara: true,
  },
  styles: [...ARCHIPELAGO_LANDFORM_STYLES, ...ARCHIPELAGO_TEMPLES_SEA_STYLES],
};
