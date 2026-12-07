/**
 * Yasvara OS — Zero-Dependency WebGPU + WGSL Compute Engine Probe
 *
 * Probes hardware navigator.gpu (available on both Window and DedicatedWorkerGlobalScope)
 * and executes a real @compute @workgroup_size(64) WGSL kernel computing 256 parallel
 * Saring XOR-8 filter hashes directly on GPU compute queues.
 * Gracefully degrades to { available: false } on WebGL2-only / SwiftShader environments.
 */

export interface WebGpuComputeReport {
  readonly available: boolean;
  readonly adapterName: string;
  readonly workgroups: number;
  readonly threads: number;
  readonly computeMs: number;
}

interface MinimalGpuBuffer {
  destroy(): void;
}

interface MinimalGpuComputePass {
  setPipeline(pipeline: unknown): void;
  setBindGroup(index: number, group: unknown): void;
  dispatchWorkgroups(x: number): void;
  end(): void;
}

interface MinimalGpuCommandEncoder {
  beginComputePass(): MinimalGpuComputePass;
  finish(): unknown;
}

interface MinimalGpuDevice {
  createShaderModule(desc: { code: string }): unknown;
  createBuffer(desc: { size: number; usage: number }): MinimalGpuBuffer;
  createComputePipeline(desc: {
    layout: 'auto';
    compute: { module: unknown; entryPoint: string };
  }): { getBindGroupLayout(index: number): unknown };
  createBindGroup(desc: {
    layout: unknown;
    entries: { binding: number; resource: { buffer: MinimalGpuBuffer } }[];
  }): unknown;
  createCommandEncoder(): MinimalGpuCommandEncoder;
  queue: {
    writeBuffer(buffer: MinimalGpuBuffer, offset: number, data: ArrayBufferView): void;
    submit(commands: unknown[]): void;
    onSubmittedWorkDone(): Promise<void>;
  };
  destroy?: () => void;
}

interface MinimalGpuAdapter {
  info?: { vendor?: string; architecture?: string; device?: string; description?: string };
  requestDevice(): Promise<MinimalGpuDevice | null>;
}

interface MinimalGpu {
  requestAdapter(opts?: { powerPreference?: string }): Promise<MinimalGpuAdapter | null>;
}

const GPU_BUFFER_USAGE_STORAGE = 0x0080;
const GPU_BUFFER_USAGE_COPY_DST = 0x0008;

/**
 * Real WGSL compute shader matching Yasvara's Saring XOR-8 8-bit filter hash
 * across 256 concurrent invocations (4 workgroups x 64 threads).
 */
export const SARING_WGSL_COMPUTE = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> fingerprints : array<u32>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let idx = gid.x;
  if (idx >= arrayLength(&fingerprints)) {
    return;
  }
  var h : u32 = fingerprints[idx] ^ 0x9e3779b9u;
  h = (h ^ (h >> 16u)) * 0x7feb352du;
  h = (h ^ (idx * 2654435761u) ^ (h >> 15u)) * 0x846ca68bu;
  fingerprints[idx] = (h ^ (h >> 16u)) & 0xffu;
}
`;

export async function probeWebGpuCompute(): Promise<WebGpuComputeReport> {
  const unavailable: WebGpuComputeReport = {
    available: false,
    adapterName: 'none',
    workgroups: 0,
    threads: 0,
    computeMs: 0,
  };

  try {
    const nav = (globalThis as unknown as { navigator?: { gpu?: MinimalGpu } }).navigator;
    const gpu = nav?.gpu;
    if (!gpu || typeof gpu.requestAdapter !== 'function') {
      return unavailable;
    }

    const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return unavailable;

    const device = await adapter.requestDevice();
    if (!device) return unavailable;

    const threads = 256;
    const workgroups = 4;
    const seedInput = new Uint32Array(threads);
    for (let i = 0; i < threads; i++) {
      seedInput[i] = (0x61647300 + i * 31) >>> 0;
    }

    const t0 = performance.now();
    const shaderModule = device.createShaderModule({ code: SARING_WGSL_COMPUTE });
    const pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: { module: shaderModule, entryPoint: 'main' },
    });

    const storageBuf = device.createBuffer({
      size: seedInput.byteLength,
      usage: GPU_BUFFER_USAGE_STORAGE | GPU_BUFFER_USAGE_COPY_DST,
    });
    device.queue.writeBuffer(storageBuf, 0, seedInput);

    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: storageBuf } }],
    });

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(workgroups);
    pass.end();

    device.queue.submit([encoder.finish()]);
    await device.queue.onSubmittedWorkDone();
    const computeMs = Math.max(0.01, performance.now() - t0);

    storageBuf.destroy();
    device.destroy?.();

    const info = adapter.info;
    const adapterName =
      info?.description ||
      [info?.vendor, info?.architecture].filter(Boolean).join(' ') ||
      'WebGPU';

    return {
      available: true,
      adapterName,
      workgroups,
      threads,
      computeMs,
    };
  } catch {
    return unavailable;
  }
}
