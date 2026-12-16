import {
  getWasmSimd128Engine,
  scanUniformBlocksBatch,
  WasmSimd128Exports,
  xorFoldU32Fast,
} from './wasmSimd128';

export const ANDROID_SPARSE_MAGIC = 0xed26ff3a;
export const SPARSE_HEADER_SIZE = 28;
export const CHUNK_HEADER_SIZE = 12;
export const DEFAULT_SPARSE_BLOCK_SIZE = 4096;

export const CHUNK_TYPE_RAW = 0xcac1;
export const CHUNK_TYPE_FILL = 0xcac2;
export const CHUNK_TYPE_DONT_CARE = 0xcac3;

export const AVB_VBMETA_FLAG_HASHTREE_DISABLED = 1;
export const AVB_VBMETA_FLAG_VERIFICATION_DISABLED = 2;

export type DetectedImageFormat =
  | 'android-boot'
  | 'android-vendor-boot'
  | 'avb-vbmeta'
  | 'android-sparse'
  | 'dtbo'
  | 'raw-binary';

export interface InspectedImageInfo {
  readonly format: DetectedImageFormat;
  readonly formatLabel: string;
  readonly headerDetail: string;
  readonly byteLength: number;
  readonly isSparseAlready: boolean;
  readonly sparseBlockCount: number;
  readonly uniformBlockCount: number;
  readonly estimatedSparseBytes: number;
  readonly savingsPercent: number;
  readonly xorFoldHex: string;
  readonly scanMs: number;
  readonly usedSimd128: boolean;
}

export interface SparseEncodedPayload {
  readonly chunks: readonly Uint8Array[];
  readonly originalBytes: number;
  readonly sparseTotalBytes: number;
  readonly skippedZeroBlocks: number;
  readonly fillBlocks: number;
  readonly rawBlocks: number;
  readonly usedSimd128: boolean;
  readonly encodeMs: number;
}

export const KNOWN_FASTBOOT_PARTITIONS: readonly string[] = [
  'boot',
  'init_boot',
  'vendor_boot',
  'dtbo',
  'recovery',
  'vbmeta',
  'vbmeta_system',
  'vbmeta_vendor',
  'super',
  'system',
  'vendor',
  'product',
  'userdata',
] as const;

export function autoMapFilenameToPartition(filename: string): string {
  const clean = filename
    .trim()
    .toLowerCase()
    .replace(/^.*[\\/]/, '')
    .replace(/\.(img|bin|raw)$/i, '');

  if (clean === 'boot' || clean.startsWith('boot_') || clean.startsWith('boot-')) return 'boot';
  if (clean.includes('init_boot')) return 'init_boot';
  if (clean.includes('vendor_boot')) return 'vendor_boot';
  if (clean === 'dtbo' || clean.startsWith('dtbo_') || clean.startsWith('dtbo-')) return 'dtbo';
  if (clean.includes('recovery') || clean.includes('pulih')) return 'recovery';
  if (clean.includes('vbmeta_system')) return 'vbmeta_system';
  if (clean.includes('vbmeta_vendor')) return 'vbmeta_vendor';
  if (clean.includes('vbmeta')) return 'vbmeta';
  if (clean.includes('super')) return 'super';
  if (clean.includes('vendor')) return 'vendor';
  if (clean.includes('system')) return 'system';
  if (clean.includes('product')) return 'product';
  return clean.replace(/[^a-z0-9_]/g, '') || 'boot';
}

function readAscii(data: Uint8Array, offset: number, length: number): string {
  if (offset + length > data.byteLength) return '';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(data[offset + i]);
  }
  return out;
}

export function detectImageHeaderFormat(data: Uint8Array): {
  readonly format: DetectedImageFormat;
  readonly formatLabel: string;
  readonly headerDetail: string;
} {
  if (data.byteLength >= 44) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const magic32Le = view.getUint32(0, true);
    const magic32Be = view.getUint32(0, false);

    if (magic32Le === ANDROID_SPARSE_MAGIC) {
      const blkSz = view.getUint32(12, true);
      const totalBlks = view.getUint32(16, true);
      const totalChunks = view.getUint32(20, true);
      return {
        format: 'android-sparse',
        formatLabel: 'Android Sparse',
        headerDetail: `${blkSz}B blocks · ${totalBlks.toLocaleString()} blks · ${totalChunks} chunks`,
      };
    }

    const ascii8 = readAscii(data, 0, 8);
    if (ascii8 === 'ANDROID!') {
      const headerVer = view.getUint32(40, true);
      return {
        format: 'android-boot',
        formatLabel: 'Android Boot',
        headerDetail: `ANDROID! header v${headerVer}`,
      };
    }

    if (ascii8 === 'VNDRBOOT') {
      const headerVer = view.getUint32(8, true);
      return {
        format: 'android-vendor-boot',
        formatLabel: 'Vendor Boot',
        headerDetail: `VNDRBOOT header v${headerVer}`,
      };
    }

    const ascii4 = readAscii(data, 0, 4);
    if (ascii4 === 'AVB0' && data.byteLength >= 124) {
      const flags = view.getUint32(120, false);
      return {
        format: 'avb-vbmeta',
        formatLabel: 'AVB 2.0 VBMeta',
        headerDetail: `AVB0 flags=0x${flags.toString(16)}`,
      };
    }

    if (magic32Be === 0xd7b7ab1e || magic32Be === 0xd00dfeed) {
      return {
        format: 'dtbo',
        formatLabel: 'Device Tree (DTBO)',
        headerDetail: magic32Be === 0xd7b7ab1e ? 'DTBO table magic' : 'Flattened DTB',
      };
    }
  }

  return {
    format: 'raw-binary',
    formatLabel: 'Raw Partition',
    headerDetail: `${data.byteLength.toLocaleString()} bytes`,
  };
}

/**
 * Applies `--disable-verity` and/or `--disable-verification` directly to an AVB0 vbmeta
 * image buffer in memory (offset 120, big-endian uint32 flags) — exact behavior of
 * AOSP `fastboot flash --disable-verity --disable-verification vbmeta vbmeta.img`.
 */
export function patchVbmetaFlags(
  data: Uint8Array,
  options: { readonly disableVerity: boolean; readonly disableVerification: boolean },
): { readonly bytes: Uint8Array; readonly patched: boolean; readonly flags: number } {
  if (data.byteLength < 124 || readAscii(data, 0, 4) !== 'AVB0') {
    return { bytes: data, patched: false, flags: 0 };
  }
  const copy = new Uint8Array(data);
  const view = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
  let flags = view.getUint32(120, false);
  if (options.disableVerity) flags |= AVB_VBMETA_FLAG_HASHTREE_DISABLED;
  if (options.disableVerification) flags |= AVB_VBMETA_FLAG_VERIFICATION_DISABLED;
  view.setUint32(120, flags, false);
  return { bytes: copy, patched: true, flags };
}

/**
 * Inspects a partition image using Wasm SIMD128 block scanning to predict sparse
 * compression savings and compute an instant SIMD128 XOR integrity fingerprint.
 */
export async function inspectPartitionImage(
  data: Uint8Array,
  engineOverride?: WasmSimd128Exports | null,
): Promise<InspectedImageInfo> {
  const t0 = performance.now();
  const header = detectImageHeaderFormat(data);
  const engine = engineOverride === undefined ? await getWasmSimd128Engine() : engineOverride;
  const xorFold = xorFoldU32Fast(data, engine);

  const isSparseAlready = header.format === 'android-sparse';
  const sparseBlockCount = Math.floor(data.byteLength / DEFAULT_SPARSE_BLOCK_SIZE);

  let uniformBlockCount = 0;
  let estimatedSparseBytes = data.byteLength;
  if (!isSparseAlready && sparseBlockCount > 0) {
    const mask = scanUniformBlocksBatch(data, DEFAULT_SPARSE_BLOCK_SIZE, engine);
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] === 1) uniformBlockCount++;
    }
    const rawBlocks = sparseBlockCount - uniformBlockCount;
    const tailBytes = data.byteLength - sparseBlockCount * DEFAULT_SPARSE_BLOCK_SIZE;
    estimatedSparseBytes =
      SPARSE_HEADER_SIZE +
      rawBlocks * DEFAULT_SPARSE_BLOCK_SIZE +
      tailBytes +
      Math.max(1, Math.min(sparseBlockCount, 64)) * CHUNK_HEADER_SIZE;
  }

  const savingsPercent =
    data.byteLength > 0 && estimatedSparseBytes < data.byteLength
      ? Math.max(0, Math.min(99, Math.round((1 - estimatedSparseBytes / data.byteLength) * 100)))
      : 0;

  return {
    format: header.format,
    formatLabel: header.formatLabel,
    headerDetail: header.headerDetail,
    byteLength: data.byteLength,
    isSparseAlready,
    sparseBlockCount,
    uniformBlockCount,
    estimatedSparseBytes: Math.min(data.byteLength, estimatedSparseBytes),
    savingsPercent,
    xorFoldHex: xorFold.toString(16).padStart(8, '0'),
    scanMs: Number(Math.max(0.05, performance.now() - t0).toFixed(2)),
    usedSimd128: Boolean(engine),
  };
}

interface SparseChunkOp {
  readonly type: typeof CHUNK_TYPE_RAW | typeof CHUNK_TYPE_FILL | typeof CHUNK_TYPE_DONT_CARE;
  readonly blockStart: number;
  readonly blockCount: number;
  readonly fillWord: number;
}

function writeSparseHeader(
  view: DataView,
  blockSize: number,
  totalBlocks: number,
  totalChunks: number,
): void {
  view.setUint32(0, ANDROID_SPARSE_MAGIC, true);
  view.setUint16(4, 1, true); // major_version
  view.setUint16(6, 0, true); // minor_version
  view.setUint16(8, SPARSE_HEADER_SIZE, true); // file_hdr_sz
  view.setUint16(10, CHUNK_HEADER_SIZE, true); // chunk_hdr_sz
  view.setUint32(12, blockSize, true); // blk_sz
  view.setUint32(16, totalBlocks, true); // total_blks
  view.setUint32(20, totalChunks, true); // total_chunks
  view.setUint32(24, 0, true); // image_checksum
}

function writeChunkHeader(
  view: DataView,
  offset: number,
  chunkType: number,
  chunkBlocks: number,
  totalBytes: number,
): void {
  view.setUint16(offset, chunkType, true);
  view.setUint16(offset + 2, 0, true); // reserved
  view.setUint32(offset + 4, chunkBlocks, true);
  view.setUint32(offset + 8, totalBytes, true);
}

/**
 * Encodes a raw partition image into one or more Fastboot-compliant Android Sparse
 * payloads (`0xED26FF3A`), each strictly <= `maxDownloadSize`, using Wasm SIMD128
 * to skip zero blocks (`DONT_CARE`) and collapse uniform blocks (`FILL`).
 */
export async function encodeSparseChunksSimd128(
  raw: Uint8Array,
  maxDownloadSize: number,
  blockSize = DEFAULT_SPARSE_BLOCK_SIZE,
  engineOverride?: WasmSimd128Exports | null,
): Promise<SparseEncodedPayload> {
  const t0 = performance.now();
  const engine = engineOverride === undefined ? await getWasmSimd128Engine() : engineOverride;

  // Pad to exact blockSize boundary
  const totalBlocks = Math.ceil(raw.byteLength / blockSize);
  const paddedLen = totalBlocks * blockSize;
  const alignedData =
    paddedLen === raw.byteLength
      ? raw
      : (() => {
          const padded = new Uint8Array(paddedLen);
          padded.set(raw, 0);
          return padded;
        })();

  const uniformMask = scanUniformBlocksBatch(alignedData, blockSize, engine);
  const srcView = new DataView(alignedData.buffer, alignedData.byteOffset, alignedData.byteLength);

  // Merge adjacent blocks into run-length sparse ops
  const ops: SparseChunkOp[] = [];
  let skippedZeroBlocks = 0;
  let fillBlocks = 0;
  let rawBlocks = 0;

  let b = 0;
  while (b < totalBlocks) {
    if (uniformMask[b] === 1) {
      const word = srcView.getUint32(b * blockSize, true);
      let end = b + 1;
      while (end < totalBlocks && uniformMask[end] === 1 && srcView.getUint32(end * blockSize, true) === word) {
        end++;
      }
      const count = end - b;
      if (word === 0) {
        ops.push({ type: CHUNK_TYPE_DONT_CARE, blockStart: b, blockCount: count, fillWord: 0 });
        skippedZeroBlocks += count;
      } else {
        ops.push({ type: CHUNK_TYPE_FILL, blockStart: b, blockCount: count, fillWord: word });
        fillBlocks += count;
      }
      b = end;
    } else {
      let end = b + 1;
      while (end < totalBlocks && uniformMask[end] === 0) {
        end++;
      }
      const count = end - b;
      ops.push({ type: CHUNK_TYPE_RAW, blockStart: b, blockCount: count, fillWord: 0 });
      rawBlocks += count;
      b = end;
    }
  }

  // Split ops into sparse images respecting maxDownloadSize (with leading/trailing DONT_CARE for multi-chunk fastboot)
  const safeLimit = Math.max(blockSize * 4 + SPARSE_HEADER_SIZE + CHUNK_HEADER_SIZE * 4, maxDownloadSize - 4096);
  const payloads: Uint8Array[] = [];

  let opIdx = 0;
  let blockCursor = 0;

  while (opIdx < ops.length) {
    const batchOps: SparseChunkOp[] = [];
    let payloadBytes = SPARSE_HEADER_SIZE;
    const leadingSkip = blockCursor;
    if (leadingSkip > 0) {
      payloadBytes += CHUNK_HEADER_SIZE;
    }

    while (opIdx < ops.length) {
      const op = ops[opIdx];
      const opExtraBytes =
        op.type === CHUNK_TYPE_RAW
          ? CHUNK_HEADER_SIZE + op.blockCount * blockSize
          : op.type === CHUNK_TYPE_FILL
            ? CHUNK_HEADER_SIZE + 4
            : CHUNK_HEADER_SIZE;

      const reserveTrailing = CHUNK_HEADER_SIZE;
      if (payloadBytes + opExtraBytes + reserveTrailing <= safeLimit) {
        batchOps.push(op);
        payloadBytes += opExtraBytes;
        blockCursor += op.blockCount;
        opIdx++;
      } else if (op.type === CHUNK_TYPE_RAW) {
        // Split oversized RAW run so it fits cleanly inside safeLimit
        const availableForRaw = safeLimit - payloadBytes - CHUNK_HEADER_SIZE - reserveTrailing;
        const fitBlocks = Math.floor(availableForRaw / blockSize);
        if (fitBlocks > 0) {
          batchOps.push({
            type: CHUNK_TYPE_RAW,
            blockStart: op.blockStart,
            blockCount: fitBlocks,
            fillWord: 0,
          });
          payloadBytes += CHUNK_HEADER_SIZE + fitBlocks * blockSize;
          blockCursor += fitBlocks;
          ops[opIdx] = {
            type: CHUNK_TYPE_RAW,
            blockStart: op.blockStart + fitBlocks,
            blockCount: op.blockCount - fitBlocks,
            fillWord: 0,
          };
        }
        break;
      } else {
        break;
      }
    }

    const trailingSkip = totalBlocks - blockCursor;
    if (trailingSkip > 0) {
      payloadBytes += CHUNK_HEADER_SIZE;
    }

    const chunkCount = (leadingSkip > 0 ? 1 : 0) + batchOps.length + (trailingSkip > 0 ? 1 : 0);
    const out = new Uint8Array(payloadBytes);
    const outView = new DataView(out.buffer);
    writeSparseHeader(outView, blockSize, totalBlocks, chunkCount);

    let cursor = SPARSE_HEADER_SIZE;
    if (leadingSkip > 0) {
      writeChunkHeader(outView, cursor, CHUNK_TYPE_DONT_CARE, leadingSkip, CHUNK_HEADER_SIZE);
      cursor += CHUNK_HEADER_SIZE;
    }

    for (const op of batchOps) {
      if (op.type === CHUNK_TYPE_DONT_CARE) {
        writeChunkHeader(outView, cursor, CHUNK_TYPE_DONT_CARE, op.blockCount, CHUNK_HEADER_SIZE);
        cursor += CHUNK_HEADER_SIZE;
      } else if (op.type === CHUNK_TYPE_FILL) {
        writeChunkHeader(outView, cursor, CHUNK_TYPE_FILL, op.blockCount, CHUNK_HEADER_SIZE + 4);
        outView.setUint32(cursor + CHUNK_HEADER_SIZE, op.fillWord, true);
        cursor += CHUNK_HEADER_SIZE + 4;
      } else {
        const rawBytes = op.blockCount * blockSize;
        writeChunkHeader(outView, cursor, CHUNK_TYPE_RAW, op.blockCount, CHUNK_HEADER_SIZE + rawBytes);
        cursor += CHUNK_HEADER_SIZE;
        const srcOff = op.blockStart * blockSize;
        out.set(alignedData.subarray(srcOff, srcOff + rawBytes), cursor);
        cursor += rawBytes;
      }
    }

    if (trailingSkip > 0) {
      writeChunkHeader(outView, cursor, CHUNK_TYPE_DONT_CARE, trailingSkip, CHUNK_HEADER_SIZE);
    }

    payloads.push(out);
  }

  const sparseTotalBytes = payloads.reduce((sum, p) => sum + p.byteLength, 0);
  return {
    chunks: payloads,
    originalBytes: raw.byteLength,
    sparseTotalBytes,
    skippedZeroBlocks,
    fillBlocks,
    rawBlocks,
    usedSimd128: Boolean(engine),
    encodeMs: Number(Math.max(0.05, performance.now() - t0).toFixed(2)),
  };
}
