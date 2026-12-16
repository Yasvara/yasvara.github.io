import { WallpaperFamilyPack } from '../../types';
import { ARCHIPELAGO_LANDFORM_STYLES } from './landforms';
import { ARCHIPELAGO_TEMPLES_SEA_STYLES } from './templesAndSea';
import { ARCHIPELAGO_WONDERS_EXTENDED } from './wondersExtended';

export const ARCHIPELAGO_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'archipelago',
    codeChar: 'A',
    index: 1,
    label: 'Nusantara Isles',
    shortLabel: 'Archipelago',
    mobileLabel: 'Isles',
    detail: '22 islands: Raja Ampat, Kawah Ijen Blue Fire, Puncak Jaya, Komodo, Padar, Wakatobi & Rinjani',
    isNusantara: true,
  },
  styles: [...ARCHIPELAGO_LANDFORM_STYLES, ...ARCHIPELAGO_TEMPLES_SEA_STYLES, ...ARCHIPELAGO_WONDERS_EXTENDED],
};
