import { WallpaperFamilyPack } from '../../types';
import { COSMOS_SKY_STYLES } from './cosmosAndSky';
import { ATMOSPHERIC_LIGHT_STYLES } from './atmosphericLight';

export const CELESTIAL_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'celestial',
    codeChar: 'L',
    index: 9,
    label: 'Celestial & Sky',
    shortLabel: 'Celestial',
    mobileLabel: 'Sky',
    detail: 'Equator zenith stars, eclipse corona, planetary rings, Senja dusk & bamboo mist',
  },
  styles: [...COSMOS_SKY_STYLES, ...ATMOSPHERIC_LIGHT_STYLES],
};
