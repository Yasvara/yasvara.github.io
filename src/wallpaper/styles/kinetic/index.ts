import { WallpaperFamilyPack } from '../../types';
import { KINETIC_HARMONIC_STYLES } from './harmonicWaves';
import { KINETIC_FLOW_STYLES } from './flowFields';

export const KINETIC_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'kinetic',
    codeChar: 'K',
    index: 7,
    label: 'Kinetic Flow',
    shortLabel: 'Kinetic',
    mobileLabel: 'Kinetic',
    detail: 'Gamelan standing waves, Tari Saman rhythms, moiré, Chladni plates & flux fields',
  },
  styles: [...KINETIC_HARMONIC_STYLES, ...KINETIC_FLOW_STYLES],
};
