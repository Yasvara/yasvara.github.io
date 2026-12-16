import { WallpaperFamilyPack } from '../../types';
import { HERITAGE_BATIK_STYLES } from './heritageBatik';
import { NUSANTARA_WEAVE_STYLES } from './nusantaraWeave';
import { REGIONAL_BATIK_MASTERPIECES } from './regionalMasterpieces';

export const BATIK_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'batik',
    codeChar: 'B',
    index: 0,
    label: 'Batik & Tenun',
    shortLabel: 'Batik',
    mobileLabel: 'Batik',
    detail: '22 royal Parang, Kawung, Sidomukti, Sumba Ikat, Tapis, Sasirangan, Dayak & Karawo textiles',
    isNusantara: true,
  },
  styles: [...HERITAGE_BATIK_STYLES, ...NUSANTARA_WEAVE_STYLES, ...REGIONAL_BATIK_MASTERPIECES],
};
