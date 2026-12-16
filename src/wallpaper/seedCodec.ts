import { WallpaperCodeChar, WallpaperEngineId } from './types';

export const ENGINE_ORDER: readonly WallpaperEngineId[] = [
  'batik',
  'archipelago',
  'wayang',
  'pusaka',
  'atelier',
  'surreal',
  'expressive',
  'paper',
  'glass',
  'caustic',
  'architectural',
  'kinetic',
  'sculpture',
  'celestial',
  'genesis',
] as const;

const ENGINE_TO_CODE: Record<WallpaperEngineId, WallpaperCodeChar> = {
  batik: 'B',
  archipelago: 'A',
  wayang: 'W',
  pusaka: 'U',
  atelier: 'X',
  surreal: 'M',
  expressive: 'E',
  paper: 'P',
  glass: 'G',
  caustic: 'C',
  architectural: 'R',
  kinetic: 'K',
  sculpture: 'S',
  celestial: 'L',
  genesis: 'Z',
};

const CODE_TO_ENGINE: Record<string, WallpaperEngineId> = {
  B: 'batik',
  A: 'archipelago',
  W: 'wayang',
  U: 'pusaka',
  X: 'atelier',
  M: 'surreal',
  E: 'expressive',
  P: 'paper',
  G: 'glass',
  C: 'caustic',
  R: 'architectural',
  K: 'kinetic',
  S: 'sculpture',
  L: 'celestial',
  Z: 'genesis',
};

export function normalizeWallpaperSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 0x2a8f54;
  return (Math.floor(Math.abs(seed)) >>> 0) & 0xffffff;
}

export function mulberry32(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function engineToIndex(engine: WallpaperEngineId): number {
  const idx = ENGINE_ORDER.indexOf(engine);
  return idx >= 0 ? idx : 0;
}

export function engineToCodeChar(engine: WallpaperEngineId): WallpaperCodeChar {
  return ENGINE_TO_CODE[engine] ?? 'E';
}

export function codeCharToEngine(ch: string): WallpaperEngineId | null {
  return CODE_TO_ENGINE[ch.toUpperCase()] ?? null;
}

export function encodeSeedCode(engine: WallpaperEngineId, seed: number, variant = 0): string {
  const norm = normalizeWallpaperSeed(seed);
  const v = Math.max(0, Math.min(99, Math.floor(variant)));
  const hex = norm.toString(16).toUpperCase().padStart(6, '0');
  return `YSV-${engineToCodeChar(engine)}${v}-${hex}`;
}

export function decodeSeedCode(
  input: string,
  fallbackEngine: WallpaperEngineId = 'batik',
  fallbackVariant = 0,
): { engine: WallpaperEngineId; variant: number; seed: number } | null {
  const cleaned = input.trim().toUpperCase();
  if (!cleaned) return null;

  const v3 = /^(?:YSV-)?([BAWUXMEPGCRKSLZ])(\d{1,2})-([0-9A-F]{1,8})$/.exec(cleaned);
  if (v3) {
    const eng = codeCharToEngine(v3[1]);
    if (!eng) return null;
    const vRaw = parseInt(v3[2], 10);
    const variant = Math.max(0, Math.min(99, Number.isFinite(vRaw) ? vRaw : 0));
    const seed = parseInt(v3[3], 16) & 0xffffff;
    return { engine: eng, variant, seed };
  }

  const v1 = /^(?:YSV-)?([BAWUXMEPGCRKSLZ])-([0-9A-F]{1,8})$/.exec(cleaned);
  if (v1) {
    const eng = codeCharToEngine(v1[1]);
    if (!eng) return null;
    const seed = parseInt(v1[2], 16) & 0xffffff;
    return { engine: eng, variant: 0, seed };
  }

  const rawHex = /^(?:0X)?([0-9A-F]{4,8})$/.exec(cleaned);
  if (rawHex) {
    const seed = parseInt(rawHex[1], 16) & 0xffffff;
    return { engine: fallbackEngine, variant: fallbackVariant, seed };
  }

  return null;
}

export function nextRandomWallpaperSeed(previousSeed: number, entropy = Math.random()): number {
  const prev = normalizeWallpaperSeed(previousSeed);
  const e = entropy < 0 ? 0 : entropy > 1 ? 1 : entropy;
  const raw = Math.floor(e * 0x1000000) & 0xffffff;
  const mixed = ((raw ^ ((prev * 1664525 + 1013904223) >>> 8)) >>> 0) & 0xffffff;
  return mixed === prev ? (mixed + 0x13579b) & 0xffffff : mixed;
}

export function generateRandomSeed24(previousSeed: number): number {
  return nextRandomWallpaperSeed(previousSeed);
}
