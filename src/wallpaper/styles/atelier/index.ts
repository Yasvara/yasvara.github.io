import { WallpaperFamilyPack } from '../../types';
import { ATELIER_PROCEDURAL_STYLES } from './proceduralArt';
import { ATELIER_ABSTRACT_STYLES } from './abstractCraft';

export const ATELIER_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'atelier',
    codeChar: 'X',
    index: 10,
    label: 'Generative Atelier',
    shortLabel: 'Atelier',
    mobileLabel: 'Atelier',
    detail: 'Pure-codec procedural synthesis: domain alchemy, fractal vaults, 3D monoliths & chromatic silk',
  },
  styles: [...ATELIER_PROCEDURAL_STYLES, ...ATELIER_ABSTRACT_STYLES],
};
