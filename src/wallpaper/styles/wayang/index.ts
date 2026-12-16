import { WallpaperFamilyPack } from '../../types';
import { WAYANG_MYTHIC_ICONS } from './mythicIcons';
import { WAYANG_SACRED_DANCES } from './sacredDances';

export const WAYANG_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'wayang',
    codeChar: 'W',
    index: 2,
    label: 'Mitologi & Wayang',
    shortLabel: 'Wayang',
    mobileLabel: 'Wayang',
    detail: 'Garuda Wisnu, Tari Kecak, Barong Bali, Cenderawasih, Naga Basuki, Reog & Legong',
    isNusantara: true,
  },
  styles: [...WAYANG_MYTHIC_ICONS, ...WAYANG_SACRED_DANCES],
};
