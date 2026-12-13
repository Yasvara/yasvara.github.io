import { createProgram, FULLSCREEN_QUAD_VS } from '../../engine/glUtils';
import { WallpaperStyleModule } from '../types';
import { composeStyleFragmentShader } from './shaderComposer';

export interface WallpaperProgramEntry {
  readonly styleId: string;
  readonly program: WebGLProgram;
  readonly locs: {
    readonly uResolution: WebGLUniformLocation | null;
    readonly uTime: WebGLUniformLocation | null;
    readonly uParallax: WebGLUniformLocation | null;
    readonly uIsDark: WebGLUniformLocation | null;
    readonly uQuality: WebGLUniformLocation | null;
    readonly uSeedA: WebGLUniformLocation | null;
    readonly uSeedB: WebGLUniformLocation | null;
    readonly uSeedC: WebGLUniformLocation | null;
    readonly uGenomeA: WebGLUniformLocation | null;
    readonly uGenomeB: WebGLUniformLocation | null;
    readonly uControls: WebGLUniformLocation | null;
    readonly uExtra: WebGLUniformLocation | null;
    readonly uLoop: WebGLUniformLocation | null;
    readonly uSurface: WebGLUniformLocation | null;
    readonly uSurfaceLow: WebGLUniformLocation | null;
    readonly uSurfaceCont: WebGLUniformLocation | null;
    readonly uPrimary: WebGLUniformLocation | null;
    readonly uPrimaryCont: WebGLUniformLocation | null;
    readonly uSecondaryCont: WebGLUniformLocation | null;
    readonly uTertiary: WebGLUniformLocation | null;
    readonly uTertiaryCont: WebGLUniformLocation | null;
    readonly uOutlineVar: WebGLUniformLocation | null;
    readonly uSimTex: WebGLUniformLocation | null;
  };
}

const DEFAULT_PROGRAM_CACHE_MAX = 64;

export class WallpaperProgramCache {
  private readonly gl: WebGL2RenderingContext;
  private readonly maxEntries: number;
  private readonly cache = new Map<string, WallpaperProgramEntry>();

  constructor(gl: WebGL2RenderingContext, maxEntries = DEFAULT_PROGRAM_CACHE_MAX) {
    this.gl = gl;
    this.maxEntries = maxEntries;
  }

  getOrCompile(style: WallpaperStyleModule): WallpaperProgramEntry {
    const id = style.programKey ?? style.spec.id;
    const hit = this.cache.get(id);
    if (hit) {
      this.cache.delete(id);
      this.cache.set(id, hit);
      return hit;
    }

    if (this.cache.size >= this.maxEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldest = this.cache.get(oldestKey);
        this.cache.delete(oldestKey);
        if (oldest) {
          this.gl.deleteProgram(oldest.program);
        }
      }
    }

    const fsSource = composeStyleFragmentShader(style);
    const program = createProgram(this.gl, FULLSCREEN_QUAD_VS, fsSource, `wp:${id}`);
    const gl = this.gl;
    const entry: WallpaperProgramEntry = {
      styleId: id,
      program,
      locs: {
        uResolution: gl.getUniformLocation(program, 'uResolution'),
        uTime: gl.getUniformLocation(program, 'uTime'),
        uParallax: gl.getUniformLocation(program, 'uParallax'),
        uIsDark: gl.getUniformLocation(program, 'uIsDark'),
        uQuality: gl.getUniformLocation(program, 'uQuality'),
        uSeedA: gl.getUniformLocation(program, 'uSeedA'),
        uSeedB: gl.getUniformLocation(program, 'uSeedB'),
        uSeedC: gl.getUniformLocation(program, 'uSeedC'),
        uGenomeA: gl.getUniformLocation(program, 'uGenomeA'),
        uGenomeB: gl.getUniformLocation(program, 'uGenomeB'),
        uControls: gl.getUniformLocation(program, 'uControls'),
        uExtra: gl.getUniformLocation(program, 'uExtra'),
        uLoop: gl.getUniformLocation(program, 'uLoop'),
        uSurface: gl.getUniformLocation(program, 'uSurface'),
        uSurfaceLow: gl.getUniformLocation(program, 'uSurfaceLow'),
        uSurfaceCont: gl.getUniformLocation(program, 'uSurfaceCont'),
        uPrimary: gl.getUniformLocation(program, 'uPrimary'),
        uPrimaryCont: gl.getUniformLocation(program, 'uPrimaryCont'),
        uSecondaryCont: gl.getUniformLocation(program, 'uSecondaryCont'),
        uTertiary: gl.getUniformLocation(program, 'uTertiary'),
        uTertiaryCont: gl.getUniformLocation(program, 'uTertiaryCont'),
        uOutlineVar: gl.getUniformLocation(program, 'uOutlineVar'),
        uSimTex: gl.getUniformLocation(program, 'uSimTex'),
      },
    };
    this.cache.set(id, entry);
    return entry;
  }

  verifyStyles(styles: readonly WallpaperStyleModule[]): {
    total: number;
    compiled: number;
    failed: { id: string; error: string }[];
  } {
    const failed: { id: string; error: string }[] = [];
    let compiled = 0;
    for (const style of styles) {
      try {
        const fs = composeStyleFragmentShader(style);
        const prog = createProgram(this.gl, FULLSCREEN_QUAD_VS, fs, `wp-verify:${style.spec.id}`);
        this.gl.deleteProgram(prog);
        compiled += 1;
      } catch (err) {
        failed.push({
          id: style.spec.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return { total: styles.length, compiled, failed };
  }

  dispose(): void {
    for (const entry of this.cache.values()) {
      this.gl.deleteProgram(entry.program);
    }
    this.cache.clear();
  }
}
