import { WallpaperFamilyPack } from '../../types';
import { SCULPTURE_RAYMARCH_STYLES } from './raymarchedForms';
import { SCULPTURE_CEREMONIAL_STYLES } from './ceremonialMetal';

export const SCULPTURE_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'sculpture',
    codeChar: 'S',
    index: 8,
    label: '3D Sculpture',
    shortLabel: 'Sculpt 3D',
    mobileLabel: '3D',
    detail: 'Raymarched mercury, twisted monoliths, Keris pamor, bronze gong & jade relief',
  },
  styles: [...SCULPTURE_RAYMARCH_STYLES, ...SCULPTURE_CEREMONIAL_STYLES],
};
