import { WallpaperFamilyPack } from '../../types';
import { GENESIS_SYNTHESIS_STYLES } from './infiniteSynthesis';
import { GENESIS_PHYSICS_STYLES } from './physicsAndOptics';

export const GENESIS_FAMILY: WallpaperFamilyPack = {
  spec: {
    id: 'genesis',
    codeChar: 'Z',
    index: 12,
    label: 'Infinite DNA',
    shortLabel: 'Genesis',
    mobileLabel: 'DNA',
    detail: 'Runtime GLSL DNA compiler (82,944 shader graphs), live GPU ping-pong physics & 3D dispersive optics.',
  },
  styles: [...GENESIS_SYNTHESIS_STYLES, ...GENESIS_PHYSICS_STYLES],
};
