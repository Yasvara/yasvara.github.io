import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  ByteRangeReader,
  coalesceOperationRanges,
  DEFAULT_SF_PROXY_URL,
  dumpPartitionFromReader,
  inspectPayloadFromReader,
  parseCrauHeader,
  parseDeltaArchiveManifest,
  PAYLOAD_OP_REPLACE,
  PAYLOAD_OP_REPLACE_XZ,
  resolveDefaultSfProxyBaseUrl,
  sanitizeProxyBaseUrl,
  sanitizeSourceForgePath,
} from './remotePayloadDumper';

function encodeVarint(value: number): number[] {
  const out: number[] = [];
  let v = BigInt(value);
  while (v >= 0x80n) {
    out.push(Number((v & 0x7fn) | 0x80n));
    v >>= 7n;
  }
  out.push(Number(v));
  return out;
}

function pbVarint(field: number, value: number): Uint8Array {
  return new Uint8Array([...encodeVarint((field << 3) | 0), ...encodeVarint(value)]);
}

function pbBytes(field: number, data: Uint8Array): Uint8Array {
  return new Uint8Array([...encodeVarint((field << 3) | 2), ...encodeVarint(data.byteLength), ...data]);
}

function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((s, p) => s + p.byteLength, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.byteLength;
  }
  return out;
}

function buildSyntheticStoredZipWithPayload(
  partitionName: string,
  rawImageBytes: Uint8Array,
): Uint8Array {
  const sha = new Uint8Array(crypto.createHash('sha256').update(rawImageBytes).digest());
  const blockSize = 4096;
  const numBlocks = Math.ceil(rawImageBytes.byteLength / blockSize);

  const extentMsg = concatBytes([pbVarint(1, 0), pbVarint(2, numBlocks)]);
  const opMsg = concatBytes([
    pbVarint(1, PAYLOAD_OP_REPLACE),
    pbVarint(2, 0),
    pbVarint(3, rawImageBytes.byteLength),
    pbBytes(6, extentMsg),
  ]);
  const partInfoMsg = concatBytes([pbVarint(1, rawImageBytes.byteLength), pbBytes(2, sha)]);
  const partUpdateMsg = concatBytes([
    pbBytes(1, new TextEncoder().encode(partitionName)),
    pbBytes(7, partInfoMsg),
    pbBytes(8, opMsg),
  ]);
  const manifest = concatBytes([pbVarint(3, blockSize), pbBytes(13, partUpdateMsg)]);

  // Build CrAU v2 payload.bin
  const crauHeader = new Uint8Array(24);
  crauHeader.set(new TextEncoder().encode('CrAU'), 0);
  const hdv = new DataView(crauHeader.buffer);
  hdv.setUint32(4, 0, false);
  hdv.setUint32(8, 2, false); // version = 2
  hdv.setUint32(12, 0, false);
  hdv.setUint32(16, manifest.byteLength, false);
  hdv.setUint32(20, 0, false); // metadataSignatureSize = 0

  const payloadBin = concatBytes([crauHeader, manifest, rawImageBytes]);

  // Wrap payload.bin in a minimal STORE ZIP
  const entryName = new TextEncoder().encode('payload.bin');
  const lfh = new Uint8Array(30 + entryName.byteLength);
  const ldv = new DataView(lfh.buffer);
  ldv.setUint32(0, 0x04034b50, true);
  ldv.setUint16(4, 20, true);
  ldv.setUint16(8, 0, true); // method = STORE
  ldv.setUint32(18, payloadBin.byteLength, true);
  ldv.setUint32(22, payloadBin.byteLength, true);
  ldv.setUint16(26, entryName.byteLength, true);
  lfh.set(entryName, 30);

  const cdOffset = lfh.byteLength + payloadBin.byteLength;
  const cd = new Uint8Array(46 + entryName.byteLength);
  const cdv = new DataView(cd.buffer);
  cdv.setUint32(0, 0x02014b50, true);
  cdv.setUint16(4, 20, true);
  cdv.setUint16(6, 20, true);
  cdv.setUint16(10, 0, true); // method = STORE
  cdv.setUint32(20, payloadBin.byteLength, true);
  cdv.setUint32(24, payloadBin.byteLength, true);
  cdv.setUint16(28, entryName.byteLength, true);
  cdv.setUint32(42, 0, true); // LFH offset = 0
  cd.set(entryName, 46);

  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054b50, true);
  edv.setUint16(8, 1, true);
  edv.setUint16(10, 1, true);
  edv.setUint32(12, cd.byteLength, true);
  edv.setUint32(16, cdOffset, true);

  return concatBytes([lfh, payloadBin, cd, eocd]);
}

class MemoryRangeReader implements ByteRangeReader {
  readonly label = 'synthetic-ota.zip';
  reads = 0;

  constructor(private readonly data: Uint8Array) {}

  async getTotalSize(): Promise<number> {
    return this.data.byteLength;
  }

  async readRange(start: number, endInclusive: number): Promise<Uint8Array> {
    this.reads += 1;
    return this.data.slice(start, endInclusive + 1);
  }
}

test('sanitizeSourceForgePath allows Yasvara SourceForge URLs/paths and rejects external or traversal inputs', () => {
  assert.equal(
    sanitizeSourceForgePath(
      'https://sourceforge.net/projects/yasvara/files/devices/onyx/17.2/canary/Yasvara-1.0-20261224-OFFICIAL-GMS-onyx.zip/download',
    ),
    '/devices/onyx/17.2/canary/Yasvara-1.0-20261224-OFFICIAL-GMS-onyx.zip',
  );
  assert.equal(
    sanitizeSourceForgePath('devices/onyx/17.2/canary/test.zip'),
    '/devices/onyx/17.2/canary/test.zip',
  );
  assert.throws(() => sanitizeSourceForgePath('https://evil.example/devices/onyx/rom.zip'));
  assert.throws(() => sanitizeSourceForgePath('/devices/onyx/../../etc/passwd.zip'));
  assert.throws(() => sanitizeSourceForgePath('/devices/onyx/17.2/readme.txt'));
});

test('proxy URL helpers default to ireddragonicy.workers.dev in non-browser runtimes and validate overrides', () => {
  assert.equal(resolveDefaultSfProxyBaseUrl(), DEFAULT_SF_PROXY_URL);
  assert.equal(sanitizeProxyBaseUrl('/api/sf-range'), '/api/sf-range');
  assert.equal(
    sanitizeProxyBaseUrl('https://yasvara-sf-proxy.ireddragonicy.workers.dev/'),
    'https://yasvara-sf-proxy.ireddragonicy.workers.dev',
  );
  assert.throws(() => sanitizeProxyBaseUrl('http://insecure.example.com'));
});

test('coalesceOperationRanges merges adjacent ops into minimal HTTP Range requests', () => {
  const spans = coalesceOperationRanges(
    [
      { type: 14, dataOffset: 1000, dataLength: 500, dstExtents: [] },
      { type: 14, dataOffset: 1500, dataLength: 500, dstExtents: [] },
      { type: 14, dataOffset: 900_000, dataLength: 400, dstExtents: [] },
    ],
    1024 * 1024,
    64 * 1024,
  );
  assert.equal(spans.length, 2);
  assert.equal(spans[0].start, 1000);
  assert.equal(spans[0].endInclusive, 1999);
  assert.deepEqual(spans[0].opIndices, [0, 1]);
  assert.equal(spans[1].start, 900_000);
});

test('inspectPayloadFromReader and dumpPartitionFromReader extract and SHA-256 verify partitions from OTA ZIP', async () => {
  const initBootBytes = new Uint8Array(8192);
  initBootBytes.set(new TextEncoder().encode('ANDROID!'), 0);
  for (let i = 16; i < initBootBytes.byteLength; i++) {
    initBootBytes[i] = (i * 37) & 0xff;
  }

  const zipBytes = buildSyntheticStoredZipWithPayload('init_boot', initBootBytes);
  const reader = new MemoryRangeReader(zipBytes);
  const info = await inspectPayloadFromReader(reader);

  assert.equal(info.crauVersion, 2);
  assert.equal(info.blockSize, 4096);
  assert.equal(info.partitions.length, 1);
  assert.equal(info.partitions[0].name, 'init_boot');
  assert.equal(info.partitions[0].filename, 'init_boot.img');
  assert.equal(info.partitions[0].isBootGroup, true);

  const dumped = await dumpPartitionFromReader(reader, info, info.partitions[0]);
  assert.equal(dumped.verified, true);
  assert.equal(dumped.outputBytes, initBootBytes.byteLength);
  assert.deepEqual(dumped.bytes, initBootBytes);
});

test('parseCrauHeader rejects malformed payload magic and unsupported versions', () => {
  const badMagic = new Uint8Array(24);
  assert.throws(() => parseCrauHeader(badMagic), /Invalid OTA payload magic/);

  const badVer = new Uint8Array(24);
  badVer.set(new TextEncoder().encode('CrAU'), 0);
  new DataView(badVer.buffer).setUint32(8, 1, false);
  assert.throws(() => parseCrauHeader(badVer), /Unsupported CrAU payload version/);
});

test('parseDeltaArchiveManifest flags unsupported legacy ops cleanly', () => {
  const opMsg = concatBytes([pbVarint(1, PAYLOAD_OP_REPLACE_XZ), pbVarint(2, 0), pbVarint(3, 128)]);
  const partUpdateMsg = concatBytes([
    pbBytes(1, new TextEncoder().encode('legacy_boot')),
    pbBytes(8, opMsg),
  ]);
  const manifest = concatBytes([pbVarint(3, 4096), pbBytes(13, partUpdateMsg)]);
  const parsed = parseDeltaArchiveManifest(manifest);
  assert.equal(parsed.partitions.length, 1);
  assert.equal(parsed.partitions[0].supportedInBrowser, false);
  assert.deepEqual(parsed.partitions[0].unsupportedOpTypes, [PAYLOAD_OP_REPLACE_XZ]);
});
