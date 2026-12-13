import { WallpaperFamilyPack } from '../../types';
import { SURREAL_DREAMSCAPES } from './dreamscapes';
import { SURREAL_ORGANIC_CRAFT } from './organicCraft';

export const SURREAL_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'surreal',
    codeChar: 'M',
    index: 11,
    label: 'Surreal & Organic',
    shortLabel: 'Surreal',
    mobileLabel: 'Surreal',
    detail: 'Dream portals, Raja Ampat reefs, Bromo dunes, liquid mercury & porcelain kintsugi',
  },
  styles: [...SURREAL_DREAMSCAPES, ...SURREAL_ORGANIC_CRAFT],
};
