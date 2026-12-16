import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectWasmSimd128Support,
  getWasmSimd128Engine,
  isBlockUniformScalar,
  runSimd128Benchmark,
  scanUniformBlocksBatch,
  xorFoldU32Fast,
  xorFoldU32Scalar,
} from './wasmSimd128';
import {
  ANDROID_SPARSE_MAGIC,
  autoMapFilenameToPartition,
  AVB_VBMETA_FLAG_HASHTREE_DISABLED,
  AVB_VBMETA_FLAG_VERIFICATION_DISABLED,
  detectImageHeaderFormat,
  encodeSparseChunksSimd128,
  inspectPartitionImage,
  patchVbmetaFlags,
} from './androidSparse';
import {
  buildCliFastbootScript,
  buildPosixFastbootShScript,
  buildWindowsFastbootBatScript,
  classifyWebUsbError,
  diagnoseWebUsbEnvironment,
  FastbootSession,
  parseFastbootPacket,
  SimulatedFastbootTransport,
} from './webusbFastboot';

test('Wasm SIMD128 binary module compiles, validates, and matches scalar uniform-block & XOR results byte-for-byte', async () => {
  assert.equal(detectWasmSimd128Support(), true);
  const engine = await getWasmSimd128Engine();
  assert.ok(engine, 'Expected Wasm SIMD128 engine to instantiate on V8');

  const blockSize = 4096;
  const buf = new Uint8Array(blockSize * 6);
  // Block 0: all zeros (uniform)
  // Block 1: uniform 0xAABBCCDD fill
  const view = new DataView(buf.buffer);
  for (let i = 0; i < blockSize; i += 4) {
    view.setUint32(blockSize + i, 0xaabbccdd, true);
  }
  // Block 2: mutated at very first byte -> non-uniform
  buf[blockSize * 2] = 0x01;
  // Block 3: mutated in the middle -> non-uniform
  buf[blockSize * 3 + 2048] = 0x7f;
  // Block 4: mutated at very last byte -> non-uniform
  buf[blockSize * 4 + blockSize - 1] = 0xff;
  // Block 5: all zeros (uniform)

  const simdMask = scanUniformBlocksBatch(buf, blockSize, engine);
  const scalarMask = scanUniformBlocksBatch(buf, blockSize, null);
  assert.deepEqual(Array.from(simdMask), [1, 1, 0, 0, 0, 1]);
  assert.deepEqual(Array.from(simdMask), Array.from(scalarMask));
  assert.equal(isBlockUniformScalar(buf, blockSize, blockSize), true);

  const simdXor = xorFoldU32Fast(buf, engine);
  const scalarXor = xorFoldU32Scalar(buf);
  assert.equal(simdXor, scalarXor);

  const bench = await runSimd128Benchmark(2);
  assert.equal(bench.usedSimd128, true);
  assert.equal(bench.uniformBlocksFound, bench.blockCount / 2);
  assert.ok(bench.simdThroughputGBs > 0);
});

test('Android image inspector detects ANDROID!, VNDRBOOT, AVB0, DTBO, and patches VBMeta flags at offset 120', async () => {
  assert.equal(autoMapFilenameToPartition('init_boot.img'), 'init_boot');
  assert.equal(autoMapFilenameToPartition('vendor_boot-onyx.img'), 'vendor_boot');
  assert.equal(autoMapFilenameToPartition('pulih-recovery.img'), 'recovery');
  assert.equal(autoMapFilenameToPartition('vbmeta_system.img'), 'vbmeta_system');

  const bootBuf = new Uint8Array(8192);
  bootBuf.set(new TextEncoder().encode('ANDROID!'), 0);
  new DataView(bootBuf.buffer).setUint32(40, 4, true);
  const bootInfo = await inspectPartitionImage(bootBuf);
  assert.equal(bootInfo.format, 'android-boot');
  assert.ok(bootInfo.headerDetail.includes('v4'));

  const vbmetaBuf = new Uint8Array(4096);
  vbmetaBuf.set(new TextEncoder().encode('AVB0'), 0);
  const vbInfo = detectImageHeaderFormat(vbmetaBuf);
  assert.equal(vbInfo.format, 'avb-vbmeta');

  const patched = patchVbmetaFlags(vbmetaBuf, { disableVerity: true, disableVerification: true });
  assert.equal(patched.patched, true);
  assert.equal(
    patched.flags,
    AVB_VBMETA_FLAG_HASHTREE_DISABLED | AVB_VBMETA_FLAG_VERIFICATION_DISABLED,
  );
  assert.equal(new DataView(patched.bytes.buffer).getUint32(120, false), 3);
});

test('encodeSparseChunksSimd128 skips zero blocks with DONT_CARE and splits cleanly under maxDownloadSize', async () => {
  const blockSize = 4096;
  const raw = new Uint8Array(blockSize * 32); // 128 KiB
  // Put dense data in blocks 2..5 and 20..23; leave rest zero
  for (let b of [2, 3, 4, 5, 20, 21, 22, 23]) {
    for (let i = 0; i < blockSize; i++) {
      raw[b * blockSize + i] = (b * 13 + i) & 0xff;
    }
  }

  const encoded = await encodeSparseChunksSimd128(raw, 28 * 1024, blockSize);
  assert.equal(encoded.usedSimd128, true);
  assert.equal(encoded.skippedZeroBlocks, 24);
  assert.equal(encoded.rawBlocks, 8);
  assert.ok(encoded.chunks.length >= 2, 'Expected split across multiple Fastboot chunks');
  assert.ok(encoded.sparseTotalBytes < raw.byteLength);

  for (const chunk of encoded.chunks) {
    assert.ok(chunk.byteLength <= 28 * 1024);
    const v = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    assert.equal(v.getUint32(0, true), ANDROID_SPARSE_MAGIC);
    assert.equal(v.getUint32(12, true), blockSize);
    assert.equal(v.getUint32(16, true), 32);
  }
});

test('FastbootSession probes POCO F7 simulator, enforces locked/codename safety guards, and flashes SIMD128 sparse payloads', async () => {
  const pkt = parseFastbootPacket(new TextEncoder().encode('OKAYonyx'));
  assert.equal(pkt.kind, 'OKAY');
  assert.equal(pkt.payload, 'onyx');

  // Locked bootloader must be rejected before write
  const lockedSession = new FastbootSession(new SimulatedFastbootTransport({ unlocked: false }));
  await lockedSession.probeDeviceInfo();
  await assert.rejects(
    () => lockedSession.downloadAndFlash('boot', new Uint8Array(4096)),
    /Bootloader is LOCKED/,
  );
  await lockedSession.close();

  // Unlocked POCO F7 simulator full end-to-end flow
  const logs: string[] = [];
  const session = new FastbootSession(new SimulatedFastbootTransport({ unlocked: true, product: 'onyx' }), (e) => {
    logs.push(e.message);
  });
  const info = await session.probeDeviceInfo();
  assert.equal(info.product, 'onyx');
  assert.equal(info.unlocked, true);
  assert.equal(info.currentSlot, 'a');

  // Codename guard rejects wrong device codename
  await assert.rejects(
    () => session.downloadAndFlash('boot', new Uint8Array(4096), { expectedCodename: 'marble' }),
    /Codename mismatch/,
  );

  // Build 2 MiB sparse-friendly synthetic boot image (mostly zero + ANDROID! header)
  const img = new Uint8Array(2 * 1024 * 1024);
  img.set(new TextEncoder().encode('ANDROID!'), 0);
  const res = await session.downloadAndFlash('boot', img, {
    autoSparseSimd128: true,
    expectedCodename: 'onyx',
  });
  assert.equal(res.usedSparseSimd, true);
  assert.ok(res.bytesTransferred < img.byteLength);

  await session.setActiveSlot('b');
  assert.equal(session.info?.currentSlot, 'b');
  await session.reboot('recovery');
  await session.close();
  assert.ok(logs.some((l) => l.includes('Wasm SIMD128')));
});

test('diagnoseWebUsbEnvironment detects iframe Permissions-Policy blocks, classifies USB errors, and builds CLI scripts', () => {
  const iframeBlocked = diagnoseWebUsbEnvironment({
    hasNavigatorUsb: false,
    isSecureContext: true,
    isEmbeddedIframe: true,
    permissionsPolicyAllowsUsb: false,
    userAgent: 'Mozilla/5.0 Chrome/136.0.0.0 Safari/537.36',
  });
  assert.equal(iframeBlocked.status, 'iframe-blocked');
  assert.equal(iframeBlocked.needsStandaloneTab, true);

  const firefox = diagnoseWebUsbEnvironment({
    hasNavigatorUsb: false,
    isSecureContext: true,
    isEmbeddedIframe: false,
    permissionsPolicyAllowsUsb: null,
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:138.0) Gecko/20100101 Firefox/138.0',
  });
  assert.equal(firefox.status, 'unsupported-browser');
  assert.ok(firefox.headline.includes('Firefox'));

  const ready = diagnoseWebUsbEnvironment({
    hasNavigatorUsb: true,
    isSecureContext: true,
    isEmbeddedIframe: false,
    permissionsPolicyAllowsUsb: true,
    userAgent: 'Mozilla/5.0 Chrome/136.0.0.0 Safari/537.36',
  });
  assert.equal(ready.status, 'ready');
  assert.equal(ready.canAttemptUsb, true);

  const policyErr = classifyWebUsbError(
    new Error('Access to the feature "usb" is disallowed by permissions policy.'),
    true,
  );
  assert.equal(policyErr.needsStandaloneTab, true);

  const cli = buildCliFastbootScript(
    [
      { partition: 'boot', filename: 'boot.img' },
      { partition: 'vbmeta', filename: 'vbmeta.img' },
    ],
    { patchVbmeta: true, wipeUserdata: true },
  );
  assert.ok(cli.includes('fastboot flash boot boot.img'));
  assert.ok(cli.includes('fastboot --disable-verity --disable-verification flash vbmeta vbmeta.img'));
  assert.ok(cli.includes('fastboot -w'));

  const sh = buildPosixFastbootShScript(
    [{ partition: 'vbmeta', filename: 'vbmeta.img' }],
    { patchVbmeta: true, wipeUserdata: false, expectedCodename: 'onyx' },
  );
  assert.ok(sh.startsWith('#!/usr/bin/env bash'));
  assert.ok(sh.includes('expected \'onyx\''));
  assert.ok(sh.includes('--disable-verity --disable-verification flash "vbmeta" "vbmeta.img"'));

  const bat = buildWindowsFastbootBatScript(
    [{ partition: 'boot', filename: 'boot.img' }],
    { patchVbmeta: false, wipeUserdata: true },
  );
  assert.ok(bat.includes('@echo off'));
  assert.ok(bat.includes('fastboot flash boot "boot.img" || goto :fail'));
  assert.ok(bat.includes('fastboot -w || goto :fail'));
});
