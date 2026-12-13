import { WallpaperFamilyPack } from '../../types';
import { HERITAGE_BATIK_STYLES } from './heritageBatik';
import { NUSANTARA_WEAVE_STYLES } from './nusantaraWeave';

export const BATIK_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'batik',
    codeChar: 'B',
    index: 0,
    label: 'Batik & Tenun',
    shortLabel: 'Batik',
    mobileLabel: 'Batik',
    detail: 'Royal Parang, Kawung, Cirebon Mega Mendung, Songket, Ulos & hand-loomed ikat',
    isNusantara: true,
  },
  styles: [...HERITAGE_BATIK_STYLES, ...NUSANTARA_WEAVE_STYLES],
};
