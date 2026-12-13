import { WallpaperFamilyPack } from '../../types';
import { PAPER_STRATA_STYLES } from './cutStrata';
import { PAPER_CRAFT_STYLES } from './foldedCraft';

export const PAPER_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'paper',
    codeChar: 'P',
    index: 3,
    label: 'Paper & Geo',
    shortLabel: 'Paper',
    mobileLabel: 'Paper',
    detail: 'Cut-paper strata, origami folds, arches, contours, Bauhaus collage & washi',
  },
  styles: [...PAPER_STRATA_STYLES, ...PAPER_CRAFT_STYLES],
};
