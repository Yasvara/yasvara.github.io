import { decompress as zstdDecompress } from 'fzstd';

export const DEFAULT_SF_PROXY_URL = 'https://yasvara-sf-proxy.ireddragonicy.workers.dev';
export const DEV_SF_PROXY_PATH = '/api/sf-range';
export const DEFAULT_CANARY_SF_PATH =
  '/devices/onyx/17.2/canary/Yasvara-1.0-20261224-OFFICIAL-GMS-onyx.zip';

const MAX_HTTP_RANGE_BYTES = 16 * 1024 * 1024; // 16 MiB per coalesced Range request
const RANGE_COALESCE_GAP_BYTES = 64 * 1024; // merge nearby ops within 64 KiB

// Android Update Engine InstallOperation::Type
export const PAYLOAD_OP_REPLACE = 0;
export const PAYLOAD_OP_REPLACE_BZ = 1;
export const PAYLOAD_OP_ZERO = 6;
export const PAYLOAD_OP_DISCARD = 7;
export const PAYLOAD_OP_REPLACE_XZ = 8;
export const PAYLOAD_OP_ZSTD = 14;

export interface ByteRangeReader {
  readonly label: string;
  getTotalSize(): Promise<number>;
  readRange(start: number, endInclusive: number): Promise<Uint8Array>;
}

export interface PayloadExtent {
  readonly startBlock: number;
  readonly numBlocks: number;
}

export interface PayloadInstallOperation {
  readonly type: number;
  readonly dataOffset: number;
  readonly dataLength: number;
  readonly dstExtents: readonly PayloadExtent[];
  readonly dataSha256Hash?: Uint8Array;
}

export interface PayloadPartitionInfo {
  readonly name: string;
  readonly filename: string;
  readonly outputSizeBytes: number;
  readonly compressedBlobBytes: number;
  readonly operations: readonly PayloadInstallOperation[];
  readonly expectedSha256Hex: string | null;
  readonly supportedInBrowser: boolean;
  readonly unsupportedOpTypes: readonly number[];
  readonly opSummary: string;
  readonly isBootGroup: boolean;
}

export interface RemotePayloadInspection {
  readonly sourceLabel: string;
  readonly zipSizeBytes: number;
  readonly payloadZipOffset: number;
  readonly payloadSizeBytes: number;
  readonly crauVersion: number;
  readonly blockSize: number;
  readonly manifestSizeBytes: number;
  readonly metadataSignatureSizeBytes: number;
  readonly dataBlobAbsOffset: number;
  readonly manifestBytesFetched: number;
  readonly partitions: readonly PayloadPartitionInfo[];
}

export interface DumpProgressEvent {
  readonly partition: string;
  readonly phase: 'downloading' | 'decompressing' | 'verifying' | 'done';
  readonly downloadedBytes: number;
  readonly totalDownloadBytes: number;
  readonly percent: number;
}

export interface DumpedPartitionResult {
  readonly partition: string;
  readonly filename: string;
  readonly bytes: Uint8Array;
  readonly downloadedBytes: number;
  readonly outputBytes: number;
  readonly sha256Hex: string;
  readonly verified: boolean;
  readonly elapsedMs: number;
}

export interface CoalescedRangeSpan {
  readonly start: number;
  readonly endInclusive: number;
  readonly opIndices: readonly number[];
}

export interface SourceForgeBestReleaseInfo {
  readonly sfPath: string;
  readonly filename: string;
  readonly md5?: string;
  readonly publishedAt?: string;
}

export interface PartitionDumpPreset {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly partitions: readonly string[];
}

const BOOT_GROUP_PARTITIONS = new Set([
  'init_boot',
  'boot',
  'vendor_boot',
  'dtbo',
  'recovery',
  'vbmeta',
  'vbmeta_system',
  'vbmeta_system_dlkm',
  'vbmeta_vendor',
]);

export const PARTITION_DUMP_PRESETS: readonly PartitionDumpPreset[] = [
  {
    id: 'root-init',
    label: 'Root (init_boot)',
    description: 'Dump init_boot.img (~2.2 MiB) for Magisk / KernelSU / APatch',
    partitions: ['init_boot'],
  },
  {
    id: 'clean-flash',
    label: 'Clean Flash Core',
    description: 'Dump boot, init_boot, vendor_boot, dtbo, and recovery',
    partitions: ['boot', 'init_boot', 'vendor_boot', 'dtbo', 'recovery'],
  },
  {
    id: 'avb-vbmeta',
    label: 'AVB vbmeta',
    description: 'Dump vbmeta and vbmeta_system (~3 KiB total)',
    partitions: ['vbmeta', 'vbmeta_system'],
  },
] as const;

export function sanitizeSourceForgePath(raw: string): string {
  let cleaned = raw.trim();
  if (!cleaned) {
    throw new Error('SourceForge ROM path is required.');
  }

  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
    let parsed: URL;
    try {
      parsed = new URL(cleaned);
    } catch {
      throw new Error('Invalid SourceForge URL format.');
    }
    if (parsed.hostname.toLowerCase() !== 'sourceforge.net') {
      throw new Error('Only sourceforge.net/projects/yasvara/files/... URLs are supported.');
    }
    const prefix = '/projects/yasvara/files';
    if (!parsed.pathname.startsWith(`${prefix}/`)) {
      throw new Error('URL must point inside /projects/yasvara/files/devices/...');
    }
    cleaned = parsed.pathname.slice(prefix.length);
    if (cleaned.endsWith('/download')) {
      cleaned = cleaned.slice(0, -'/download'.length);
    }
  }

  if (!cleaned.startsWith('/')) cleaned = `/${cleaned}`;
  if (
    cleaned.length > 260 ||
    cleaned.includes('..') ||
    cleaned.includes('//') ||
    cleaned.includes('\\')
  ) {
    throw new Error('SourceForge path contains disallowed traversal characters.');
  }
  if (!/^\/devices\/[a-zA-Z0-9._/-]+\.zip$/.test(cleaned)) {
    throw new Error(
      'Path must match /devices/<codename>/<...>.zip (e.g. /devices/onyx/17.2/canary/Yasvara-....zip).',
    );
  }
  return cleaned;
}

export function sanitizeProxyBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_SF_PROXY_URL;
  if (trimmed === DEV_SF_PROXY_PATH) return DEV_SF_PROXY_PATH;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Proxy URL must be an https:// Worker URL or /api/sf-range.');
  }

  const host = parsed.hostname.toLowerCase();
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(isLocal && parsed.protocol === 'http:')) {
    throw new Error('Proxy URL must use HTTPS (except localhost dev).');
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
}

export function resolveDefaultSfProxyBaseUrl(envOverride?: string): string {
  if (envOverride && envOverride.trim()) {
    try {
      return sanitizeProxyBaseUrl(envOverride);
    } catch {
      // fall through
    }
  }
  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.googleusercontent.com') ||
      host.endsWith('.webcontainer.io')
    ) {
      return DEV_SF_PROXY_PATH;
    }
  }
  return DEFAULT_SF_PROXY_URL;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function describeOpType(opType: number): string {
  switch (opType) {
    case PAYLOAD_OP_REPLACE:
      return 'RAW';
    case PAYLOAD_OP_ZSTD:
      return 'ZSTD';
    case PAYLOAD_OP_ZERO:
      return 'ZERO';
    case PAYLOAD_OP_DISCARD:
      return 'DISCARD';
    case PAYLOAD_OP_REPLACE_XZ:
      return 'XZ';
    case PAYLOAD_OP_REPLACE_BZ:
      return 'BZ2';
    default:
      return `OP#${opType}`;
  }
}

export function isSupportedBrowserOp(opType: number): boolean {
  return (
    opType === PAYLOAD_OP_REPLACE ||
    opType === PAYLOAD_OP_ZSTD ||
    opType === PAYLOAD_OP_ZERO ||
    opType === PAYLOAD_OP_DISCARD
  );
}

export class SourceForgeProxyRangeReader implements ByteRangeReader {
  readonly label: string;
  private readonly proxyBase: string;
  private readonly sfPath: string;
  private cachedSize: number | null = null;

  constructor(proxyBaseUrl: string, sfPath: string) {
    this.proxyBase = sanitizeProxyBaseUrl(proxyBaseUrl);
    this.sfPath = sanitizeSourceForgePath(sfPath);
    this.label = this.sfPath.split('/').pop() || this.sfPath;
  }

  private buildRangeUrl(): string {
    return `${this.proxyBase}/range?path=${encodeURIComponent(this.sfPath)}`;
  }

  async getTotalSize(): Promise<number> {
    if (this.cachedSize !== null) return this.cachedSize;
    // Probe byte 0..0 so we get Content-Range: bytes 0-0/<totalSize> in 1 fast round-trip
    const resp = await fetch(this.buildRangeUrl(), {
      method: 'GET',
      headers: { Range: 'bytes=0-0' },
    });
    if (!resp.ok && resp.status !== 206) {
      const detail = await resp.text().catch(() => '');
      throw new Error(
        `Range proxy returned HTTP ${resp.status}${detail ? `: ${detail.slice(0, 180)}` : ''}`,
      );
    }
    const contentRange = resp.headers.get('content-range');
    if (contentRange) {
      const m = /bytes\s+\d+-\d+\/(\d+)/i.exec(contentRange);
      if (m) {
        this.cachedSize = Number(m[1]);
        return this.cachedSize;
      }
    }
    const len = resp.headers.get('content-length');
    if (len && resp.status === 200) {
      this.cachedSize = Number(len);
      return this.cachedSize;
    }
    throw new Error('Range proxy did not return Content-Range total size.');
  }

  async readRange(start: number, endInclusive: number): Promise<Uint8Array> {
    if (start < 0 || endInclusive < start) {
      throw new Error(`Invalid byte range: ${start}-${endInclusive}`);
    }
    const expectedLen = endInclusive - start + 1;
    if (expectedLen <= MAX_HTTP_RANGE_BYTES) {
      return this.fetchSingleChunk(start, endInclusive);
    }

    const combined = new Uint8Array(expectedLen);
    let cursor = start;
    let outOffset = 0;
    while (cursor <= endInclusive) {
      const chunkEnd = Math.min(endInclusive, cursor + MAX_HTTP_RANGE_BYTES - 1);
      const chunk = await this.fetchSingleChunk(cursor, chunkEnd);
      combined.set(chunk, outOffset);
      outOffset += chunk.byteLength;
      cursor = chunkEnd + 1;
    }
    return combined;
  }

  private async fetchSingleChunk(start: number, endInclusive: number): Promise<Uint8Array> {
    const resp = await fetch(this.buildRangeUrl(), {
      method: 'GET',
      headers: { Range: `bytes=${start}-${endInclusive}` },
    });
    if (resp.status !== 206 && resp.status !== 200) {
      const detail = await resp.text().catch(() => '');
      throw new Error(
        `Range fetch bytes=${start}-${endInclusive} failed (HTTP ${resp.status})${
          detail ? `: ${detail.slice(0, 160)}` : ''
        }`,
      );
    }
    const contentRange = resp.headers.get('content-range');
    if (contentRange) {
      const m = /bytes\s+\d+-\d+\/(\d+)/i.exec(contentRange);
      if (m) this.cachedSize = Number(m[1]);
    }
    const ab = await resp.arrayBuffer();
    const bytes = new Uint8Array(ab);
    const want = endInclusive - start + 1;
    if (resp.status === 200 && bytes.byteLength > want) {
      return bytes.subarray(start, endInclusive + 1);
    }
    return bytes;
  }
}

export class LocalBlobRangeReader implements ByteRangeReader {
  readonly label: string;
  private readonly blob: Blob;

  constructor(blob: Blob, label?: string) {
    this.blob = blob;
    this.label = label || ('name' in blob && typeof blob.name === 'string' ? blob.name : 'local.zip');
  }

  async getTotalSize(): Promise<number> {
    return this.blob.size;
  }

  async readRange(start: number, endInclusive: number): Promise<Uint8Array> {
    const slice = this.blob.slice(start, endInclusive + 1);
    return new Uint8Array(await slice.arrayBuffer());
  }
}

export async function fetchSourceForgeBestRelease(
  proxyBaseUrl: string,
): Promise<SourceForgeBestReleaseInfo> {
  const base = sanitizeProxyBaseUrl(proxyBaseUrl);
  const resp = await fetch(`${base}/meta`);
  if (!resp.ok) {
    throw new Error(`Unable to check SourceForge metadata (HTTP ${resp.status}).`);
  }
  const json = (await resp.json()) as {
    release?: { filename?: string; md5sum?: string; date?: string };
    platform_releases?: { linux?: { filename?: string; md5sum?: string; date?: string } };
  };
  const rel = json.release ?? json.platform_releases?.linux;
  const rawName = rel?.filename;
  if (!rawName) {
    throw new Error('SourceForge best_release.json did not include a release path.');
  }
  const sfPath = sanitizeSourceForgePath(rawName);
  return {
    sfPath,
    filename: sfPath.split('/').pop() || sfPath,
    md5: rel?.md5sum,
    publishedAt: rel?.date,
  };
}

// ============================================================================
// ZIP / ZIP64 Locator for payload.bin
// ============================================================================

function readUint64LE(dv: DataView, offset: number): number {
  const lo = dv.getUint32(offset, true);
  const hi = dv.getUint32(offset + 4, true);
  return hi * 4294967296 + lo;
}

function readUint64BE(dv: DataView, offset: number): number {
  const hi = dv.getUint32(offset, false);
  const lo = dv.getUint32(offset + 4, false);
  return hi * 4294967296 + lo;
}

function decodeAscii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  const end = Math.min(bytes.byteLength, start + len);
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

interface ZipPayloadLocation {
  readonly dataOffset: number;
  readonly uncompressedSize: number;
  readonly bytesFetched: number;
}

async function locatePayloadInZip(
  reader: ByteRangeReader,
  totalSize: number,
): Promise<ZipPayloadLocation> {
  const tailLen = Math.min(totalSize, 65557);
  const tailStart = totalSize - tailLen;
  const tail = await reader.readRange(tailStart, totalSize - 1);
  let bytesFetched = tail.byteLength;
  const tailDv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);

  // Find End of Central Directory (0x06054b50) scanning backward
  let eocdPos = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tailDv.getUint32(i, true) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) {
    throw new Error('Could not find ZIP End of Central Directory record.');
  }

  let cdSize = tailDv.getUint32(eocdPos + 12, true);
  let cdOffset = tailDv.getUint32(eocdPos + 16, true);

  // ZIP64 EOCD Locator (0x07064b50) sits 20 bytes before EOCD when archive > 4 GiB
  if (cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const locPos = eocdPos - 20;
    if (locPos < 0 || tailDv.getUint32(locPos, true) !== 0x07064b50) {
      throw new Error('ZIP64 archive detected, but ZIP64 EOCD Locator is missing.');
    }
    const zip64EocdAbs = readUint64LE(tailDv, locPos + 8);
    let z64Dv: DataView;
    if (zip64EocdAbs >= tailStart && zip64EocdAbs + 56 <= totalSize) {
      const rel = zip64EocdAbs - tailStart;
      z64Dv = new DataView(tail.buffer, tail.byteOffset + rel, 56);
    } else {
      const z64Buf = await reader.readRange(zip64EocdAbs, zip64EocdAbs + 55);
      bytesFetched += z64Buf.byteLength;
      z64Dv = new DataView(z64Buf.buffer, z64Buf.byteOffset, z64Buf.byteLength);
    }
    if (z64Dv.getUint32(0, true) !== 0x06064b50) {
      throw new Error('Invalid ZIP64 EOCD signature.');
    }
    cdSize = readUint64LE(z64Dv, 40);
    cdOffset = readUint64LE(z64Dv, 48);
  }

  if (cdSize === 0 || cdSize > 16 * 1024 * 1024) {
    throw new Error(`Unexpected ZIP Central Directory size (${cdSize} bytes).`);
  }

  const cdBytes = await reader.readRange(cdOffset, cdOffset + cdSize - 1);
  bytesFetched += cdBytes.byteLength;
  const cdDv = new DataView(cdBytes.buffer, cdBytes.byteOffset, cdBytes.byteLength);

  let pos = 0;
  while (pos + 46 <= cdBytes.byteLength) {
    if (cdDv.getUint32(pos, true) !== 0x02014b50) {
      throw new Error('Corrupt ZIP Central Directory entry signature.');
    }
    const method = cdDv.getUint16(pos + 10, true);
    let compSize = cdDv.getUint32(pos + 20, true);
    let uncompSize = cdDv.getUint32(pos + 24, true);
    const nameLen = cdDv.getUint16(pos + 28, true);
    const extraLen = cdDv.getUint16(pos + 30, true);
    const commentLen = cdDv.getUint16(pos + 32, true);
    let lfhOffset = cdDv.getUint32(pos + 42, true);

    const entryName = decodeAscii(cdBytes, pos + 46, nameLen);
    if (entryName === 'payload.bin') {
      if (method !== 0) {
        throw new Error(
          `payload.bin is compressed with ZIP method ${method}; HTTP Range dumping requires STORE (method 0).`,
        );
      }

      // Parse ZIP64 Extended Information Extra Field (header ID 0x0001)
      let exPos = pos + 46 + nameLen;
      const exEnd = exPos + extraLen;
      while (exPos + 4 <= exEnd && exPos + 4 <= cdBytes.byteLength) {
        const headerId = cdDv.getUint16(exPos, true);
        const dataSize = cdDv.getUint16(exPos + 2, true);
        if (headerId === 0x0001) {
          let cursor = exPos + 4;
          if (uncompSize === 0xffffffff && cursor + 8 <= exEnd) {
            uncompSize = readUint64LE(cdDv, cursor);
            cursor += 8;
          }
          if (compSize === 0xffffffff && cursor + 8 <= exEnd) {
            compSize = readUint64LE(cdDv, cursor);
            cursor += 8;
          }
          if (lfhOffset === 0xffffffff && cursor + 8 <= exEnd) {
            lfhOffset = readUint64LE(cdDv, cursor);
          }
          break;
        }
        exPos += 4 + dataSize;
      }

      // Read Local File Header (30 bytes) to find exact payload.bin data start
      const lfh = await reader.readRange(lfhOffset, lfhOffset + 29);
      bytesFetched += lfh.byteLength;
      const lfhDv = new DataView(lfh.buffer, lfh.byteOffset, lfh.byteLength);
      if (lfhDv.getUint32(0, true) !== 0x04034b50) {
        throw new Error('Invalid Local File Header signature for payload.bin.');
      }
      const lfhNameLen = lfhDv.getUint16(26, true);
      const lfhExtraLen = lfhDv.getUint16(28, true);
      const dataOffset = lfhOffset + 30 + lfhNameLen + lfhExtraLen;

      return {
        dataOffset,
        uncompressedSize: uncompSize,
        bytesFetched,
      };
    }

    pos += 46 + nameLen + extraLen + commentLen;
  }

  throw new Error('No payload.bin entry found inside this ROM ZIP.');
}

// ============================================================================
// CrAU v2 Header + Minimal Protobuf Wire Decoder for DeltaArchiveManifest
// ============================================================================

export interface CrauHeader {
  readonly version: number;
  readonly manifestSize: number;
  readonly metadataSignatureSize: number;
  readonly headerLength: number;
}

export function parseCrauHeader(bytes: Uint8Array): CrauHeader {
  if (bytes.byteLength < 24) {
    throw new Error('Payload header is too short (< 24 bytes).');
  }
  const magic = decodeAscii(bytes, 0, 4);
  if (magic !== 'CrAU') {
    throw new Error(`Invalid OTA payload magic "${magic}" (expected "CrAU").`);
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = readUint64BE(dv, 4);
  if (version !== 2) {
    throw new Error(`Unsupported CrAU payload version ${version} (expected v2).`);
  }
  const manifestSize = readUint64BE(dv, 12);
  const metadataSignatureSize = dv.getUint32(20, false);
  if (manifestSize === 0 || manifestSize > 64 * 1024 * 1024) {
    throw new Error(`Unexpected DeltaArchiveManifest size (${manifestSize} bytes).`);
  }
  return {
    version,
    manifestSize,
    metadataSignatureSize,
    headerLength: 24,
  };
}

class ProtoReader {
  private pos = 0;
  private readonly len: number;

  constructor(private readonly buf: Uint8Array) {
    this.len = buf.byteLength;
  }

  hasMore(): boolean {
    return this.pos < this.len;
  }

  readVarintBigInt(): bigint {
    let result = 0n;
    let shift = 0n;
    while (this.pos < this.len) {
      const b = this.buf[this.pos++];
      result |= BigInt(b & 0x7f) << shift;
      if ((b & 0x80) === 0) return result;
      shift += 7n;
      if (shift > 70n) {
        throw new Error('Malformed protobuf varint (> 10 bytes).');
      }
    }
    throw new Error('Unexpected EOF reading protobuf varint.');
  }

  readVarintNumber(): number {
    return Number(this.readVarintBigInt());
  }

  readBytes(): Uint8Array {
    const size = this.readVarintNumber();
    if (size < 0 || this.pos + size > this.len) {
      throw new Error('Protobuf length-delimited field exceeds buffer bounds.');
    }
    const slice = this.buf.subarray(this.pos, this.pos + size);
    this.pos += size;
    return slice;
  }

  readString(): string {
    const slice = this.readBytes();
    return new TextDecoder().decode(slice);
  }

  skip(wireType: number): void {
    switch (wireType) {
      case 0:
        this.readVarintBigInt();
        return;
      case 1:
        this.pos += 8;
        return;
      case 2: {
        const size = this.readVarintNumber();
        this.pos += size;
        return;
      }
      case 5:
        this.pos += 4;
        return;
      default:
        throw new Error(`Unsupported protobuf wire type ${wireType}.`);
    }
  }
}

function parseExtent(bytes: Uint8Array): PayloadExtent {
  const r = new ProtoReader(bytes);
  let startBlock = 0;
  let numBlocks = 0;
  while (r.hasMore()) {
    const tag = r.readVarintNumber();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 0) {
      startBlock = r.readVarintNumber();
    } else if (field === 2 && wire === 0) {
      numBlocks = r.readVarintNumber();
    } else {
      r.skip(wire);
    }
  }
  return { startBlock, numBlocks };
}

function parseInstallOperation(bytes: Uint8Array): PayloadInstallOperation {
  const r = new ProtoReader(bytes);
  let type = 0;
  let dataOffset = 0;
  let dataLength = 0;
  const dstExtents: PayloadExtent[] = [];
  let dataSha256Hash: Uint8Array | undefined;

  while (r.hasMore()) {
    const tag = r.readVarintNumber();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 0) {
      type = r.readVarintNumber();
    } else if (field === 2 && wire === 0) {
      dataOffset = r.readVarintNumber();
    } else if (field === 3 && wire === 0) {
      dataLength = r.readVarintNumber();
    } else if (field === 6 && wire === 2) {
      dstExtents.push(parseExtent(r.readBytes()));
    } else if (field === 7 && wire === 2) {
      dataSha256Hash = r.readBytes();
    } else {
      r.skip(wire);
    }
  }

  return { type, dataOffset, dataLength, dstExtents, dataSha256Hash };
}

function parsePartitionInfoField(bytes: Uint8Array): { size: number; hashHex: string | null } {
  const r = new ProtoReader(bytes);
  let size = 0;
  let hashHex: string | null = null;
  while (r.hasMore()) {
    const tag = r.readVarintNumber();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 0) {
      size = r.readVarintNumber();
    } else if (field === 2 && wire === 2) {
      hashHex = bytesToHex(r.readBytes());
    } else {
      r.skip(wire);
    }
  }
  return { size, hashHex };
}

function parsePartitionUpdate(bytes: Uint8Array, blockSize: number): PayloadPartitionInfo {
  const r = new ProtoReader(bytes);
  let name = '';
  let outputSizeBytes = 0;
  let expectedSha256Hex: string | null = null;
  const operations: PayloadInstallOperation[] = [];

  while (r.hasMore()) {
    const tag = r.readVarintNumber();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 2) {
      name = r.readString();
    } else if (field === 7 && wire === 2) {
      const pi = parsePartitionInfoField(r.readBytes());
      outputSizeBytes = pi.size;
      expectedSha256Hex = pi.hashHex;
    } else if (field === 8 && wire === 2) {
      operations.push(parseInstallOperation(r.readBytes()));
    } else {
      r.skip(wire);
    }
  }

  let compressedBlobBytes = 0;
  let maxBlockEnd = 0;
  const opCounts = new Map<number, number>();
  const unsupported = new Set<number>();

  for (const op of operations) {
    compressedBlobBytes += op.dataLength;
    opCounts.set(op.type, (opCounts.get(op.type) ?? 0) + 1);
    if (!isSupportedBrowserOp(op.type)) {
      unsupported.add(op.type);
    }
    for (const ext of op.dstExtents) {
      const end = (ext.startBlock + ext.numBlocks) * blockSize;
      if (end > maxBlockEnd) maxBlockEnd = end;
    }
  }

  if (outputSizeBytes === 0) {
    outputSizeBytes = maxBlockEnd;
  }

  const opSummary = Array.from(opCounts.entries())
    .map(([opType, count]) => `${describeOpType(opType)}×${count}`)
    .join(' · ');

  return {
    name,
    filename: `${name}.img`,
    outputSizeBytes,
    compressedBlobBytes,
    operations,
    expectedSha256Hex,
    supportedInBrowser: unsupported.size === 0,
    unsupportedOpTypes: Array.from(unsupported),
    opSummary: opSummary || 'EMPTY',
    isBootGroup: BOOT_GROUP_PARTITIONS.has(name),
  };
}

export function parseDeltaArchiveManifest(manifestBytes: Uint8Array): {
  readonly blockSize: number;
  readonly partitions: readonly PayloadPartitionInfo[];
} {
  // Pass 1: discover block_size (field 3) first so partition block extents compute cleanly
  let blockSize = 4096;
  const rawPartitionUpdates: Uint8Array[] = [];
  const r = new ProtoReader(manifestBytes);
  while (r.hasMore()) {
    const tag = r.readVarintNumber();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 3 && wire === 0) {
      blockSize = r.readVarintNumber();
    } else if (field === 13 && wire === 2) {
      rawPartitionUpdates.push(r.readBytes());
    } else {
      r.skip(wire);
    }
  }

  const partitions = rawPartitionUpdates
    .map((raw) => parsePartitionUpdate(raw, blockSize))
    .sort((a, b) => {
      if (a.isBootGroup !== b.isBootGroup) return a.isBootGroup ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  return { blockSize, partitions };
}

// ============================================================================
// High-Level Inspection & Coalesced Range Partition Extractor
// ============================================================================

export async function inspectPayloadFromReader(
  reader: ByteRangeReader,
): Promise<RemotePayloadInspection> {
  const totalSize = await reader.getTotalSize();
  if (totalSize < 24) {
    throw new Error('File is too small to be a valid OTA ZIP or payload.bin.');
  }

  // Peek first 4 bytes to detect raw payload.bin ("CrAU") vs OTA ZIP ("PK\x03\x04")
  const head4 = await reader.readRange(0, Math.min(23, totalSize - 1));
  let bytesFetched = head4.byteLength;
  let payloadZipOffset = 0;
  let payloadSizeBytes = totalSize;

  const isRawPayload = decodeAscii(head4, 0, 4) === 'CrAU';
  let crauHeaderBytes: Uint8Array;

  if (isRawPayload) {
    crauHeaderBytes = head4;
  } else {
    const loc = await locatePayloadInZip(reader, totalSize);
    payloadZipOffset = loc.dataOffset;
    payloadSizeBytes = loc.uncompressedSize;
    bytesFetched += loc.bytesFetched;
    crauHeaderBytes = await reader.readRange(payloadZipOffset, payloadZipOffset + 23);
    bytesFetched += crauHeaderBytes.byteLength;
  }

  const header = parseCrauHeader(crauHeaderBytes);
  const manifestStart = payloadZipOffset + header.headerLength;
  const manifestEnd = manifestStart + header.manifestSize - 1;
  const manifestBytes = await reader.readRange(manifestStart, manifestEnd);
  bytesFetched += manifestBytes.byteLength;

  const { blockSize, partitions } = parseDeltaArchiveManifest(manifestBytes);
  const dataBlobAbsOffset =
    payloadZipOffset + header.headerLength + header.manifestSize + header.metadataSignatureSize;

  return {
    sourceLabel: reader.label,
    zipSizeBytes: totalSize,
    payloadZipOffset,
    payloadSizeBytes,
    crauVersion: header.version,
    blockSize,
    manifestSizeBytes: header.manifestSize,
    metadataSignatureSizeBytes: header.metadataSignatureSize,
    dataBlobAbsOffset,
    manifestBytesFetched: bytesFetched,
    partitions,
  };
}

export function coalesceOperationRanges(
  operations: readonly PayloadInstallOperation[],
  maxSpanBytes: number = MAX_HTTP_RANGE_BYTES,
  maxGapBytes: number = RANGE_COALESCE_GAP_BYTES,
): readonly CoalescedRangeSpan[] {
  const indexed = operations
    .map((op, idx) => ({ op, idx }))
    .filter((entry) => entry.op.dataLength > 0)
    .sort((a, b) => a.op.dataOffset - b.op.dataOffset);

  const spans: CoalescedRangeSpan[] = [];
  for (const entry of indexed) {
    const opStart = entry.op.dataOffset;
    const opEnd = opStart + entry.op.dataLength - 1;
    const last = spans[spans.length - 1];
    if (
      last &&
      opStart <= last.endInclusive + 1 + maxGapBytes &&
      Math.max(last.endInclusive, opEnd) - last.start + 1 <= maxSpanBytes
    ) {
      spans[spans.length - 1] = {
        start: last.start,
        endInclusive: Math.max(last.endInclusive, opEnd),
        opIndices: [...last.opIndices, entry.idx],
      };
    } else {
      spans.push({
        start: opStart,
        endInclusive: opEnd,
        opIndices: [entry.idx],
      });
    }
  }
  return spans;
}

function writeDataToExtents(
  out: Uint8Array,
  data: Uint8Array,
  extents: readonly PayloadExtent[],
  blockSize: number,
): void {
  let srcPos = 0;
  for (const ext of extents) {
    const dstStart = ext.startBlock * blockSize;
    const dstLen = ext.numBlocks * blockSize;
    const copyLen = Math.min(dstLen, data.byteLength - srcPos, out.byteLength - dstStart);
    if (copyLen <= 0) break;
    out.set(data.subarray(srcPos, srcPos + copyLen), dstStart);
    srcPos += copyLen;
  }
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return bytesToHex(new Uint8Array(digest));
}

export async function dumpPartitionFromReader(
  reader: ByteRangeReader,
  inspection: RemotePayloadInspection,
  partition: PayloadPartitionInfo,
  onProgress?: (ev: DumpProgressEvent) => void,
): Promise<DumpedPartitionResult> {
  if (!partition.supportedInBrowser) {
    throw new Error(
      `${partition.filename} uses unsupported operation(s): ${partition.unsupportedOpTypes
        .map(describeOpType)
        .join(', ')}.`,
    );
  }

  const t0 = performance.now();
  const out = new Uint8Array(partition.outputSizeBytes);
  const spans = coalesceOperationRanges(partition.operations);
  const totalDownloadBytes = spans.reduce((sum, s) => sum + (s.endInclusive - s.start + 1), 0);
  let downloadedBytes = 0;

  onProgress?.({
    partition: partition.name,
    phase: 'downloading',
    downloadedBytes: 0,
    totalDownloadBytes,
    percent: 2,
  });

  for (const span of spans) {
    const absStart = inspection.dataBlobAbsOffset + span.start;
    const absEnd = inspection.dataBlobAbsOffset + span.endInclusive;
    const spanBytes = await reader.readRange(absStart, absEnd);
    downloadedBytes += spanBytes.byteLength;

    onProgress?.({
      partition: partition.name,
      phase: 'decompressing',
      downloadedBytes,
      totalDownloadBytes,
      percent:
        totalDownloadBytes > 0
          ? Math.min(90, Math.round((downloadedBytes / totalDownloadBytes) * 85))
          : 85,
    });

    for (const opIdx of span.opIndices) {
      const op = partition.operations[opIdx];
      const relStart = op.dataOffset - span.start;
      const chunk = spanBytes.subarray(relStart, relStart + op.dataLength);

      if (op.type === PAYLOAD_OP_REPLACE) {
        writeDataToExtents(out, chunk, op.dstExtents, inspection.blockSize);
      } else if (op.type === PAYLOAD_OP_ZSTD) {
        const decoded = zstdDecompress(chunk);
        writeDataToExtents(out, decoded, op.dstExtents, inspection.blockSize);
      } else if (op.type === PAYLOAD_OP_ZERO || op.type === PAYLOAD_OP_DISCARD) {
        // Output Uint8Array is already zero-initialized
      }
    }
  }

  onProgress?.({
    partition: partition.name,
    phase: 'verifying',
    downloadedBytes,
    totalDownloadBytes,
    percent: 94,
  });

  const sha256Hex = await computeSha256Hex(out);
  const verified =
    partition.expectedSha256Hex !== null
      ? sha256Hex.toLowerCase() === partition.expectedSha256Hex.toLowerCase()
      : true;

  if (!verified) {
    throw new Error(
      `SHA-256 verification failed for ${partition.filename}: expected ${partition.expectedSha256Hex?.slice(0, 16)}…, got ${sha256Hex.slice(0, 16)}…`,
    );
  }

  onProgress?.({
    partition: partition.name,
    phase: 'done',
    downloadedBytes,
    totalDownloadBytes,
    percent: 100,
  });

  return {
    partition: partition.name,
    filename: partition.filename,
    bytes: out,
    downloadedBytes,
    outputBytes: out.byteLength,
    sha256Hex,
    verified,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
  };
}
