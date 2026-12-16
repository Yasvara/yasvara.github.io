import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import {
  decodePossiblyGzippedJson,
  decompressGzipBytes,
  isGzipBytes,
} from './gzipStream';

test('isGzipBytes detects gzip magic header cleanly and rejects plain JSON bytes', () => {
  const raw = new TextEncoder().encode('{"hello":"nusantara"}');
  const gz = new Uint8Array(gzipSync(raw));
  assert.equal(isGzipBytes(gz), true);
  assert.equal(isGzipBytes(raw), false);
  assert.equal(isGzipBytes(new Uint8Array([0x1f])), false);
});

test('decompressGzipBytes and decodePossiblyGzippedJson decompress gzip payloads on the fly and pass plain JSON through', async () => {
  const sample = {
    schemaVersion: 3,
    apps: [
      { appId: 'laras', displayName: 'Laras', screens: [{ id: 'home', title: 'Material 3 Studio' }] },
      { appId: 'pentas', displayName: 'Pentas', screens: [{ id: 'hud', title: 'GameSpace HUD' }] },
    ],
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(sample));
  const gzBytes = new Uint8Array(gzipSync(jsonBytes, { level: 9 }));

  assert.ok(gzBytes.byteLength < jsonBytes.byteLength, 'gzip payload should be smaller than raw JSON');

  const inflated = await decompressGzipBytes(gzBytes);
  assert.deepEqual(inflated, jsonBytes);

  const decodedFromGz = await decodePossiblyGzippedJson<typeof sample>(gzBytes);
  assert.deepEqual(decodedFromGz, sample);

  const decodedFromPlain = await decodePossiblyGzippedJson<typeof sample>(jsonBytes);
  assert.deepEqual(decodedFromPlain, sample);
});
