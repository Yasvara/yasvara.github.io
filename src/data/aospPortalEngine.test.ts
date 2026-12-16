import test from 'node:test';
import assert from 'node:assert/strict';
import { AOSP_BUILDS, AOSP_CHANGELOGS } from './aospPortalData';
import {
  bytesToHex,
  filterAospBuilds,
  filterAospChangelogs,
  generateFlashPlan,
  getAospBuildById,
  normalizeSha256,
  verifySha256Checksum,
} from './aospPortalEngine';

test('filterAospBuilds filters accurately by variant and release channel', () => {
  const all = filterAospBuilds(AOSP_BUILDS, { variant: 'ALL', channel: 'ALL' });
  assert.equal(all.length, AOSP_BUILDS.length);

  const vanillaOfficial = filterAospBuilds(AOSP_BUILDS, { variant: 'VANILLA', channel: 'OFFICIAL' });
  assert.ok(vanillaOfficial.length >= 2);
  assert.ok(vanillaOfficial.every((b) => b.variant === 'VANILLA' && b.channel === 'OFFICIAL'));

  const gmsOnly = filterAospBuilds(AOSP_BUILDS, { variant: 'GMS', channel: 'ALL' });
  assert.ok(gmsOnly.length >= 2);
  assert.ok(gmsOnly.every((b) => b.variant === 'GMS'));

  const nightly = filterAospBuilds(AOSP_BUILDS, { variant: 'ALL', channel: 'NIGHTLY' });
  assert.ok(nightly.length >= 1);
  assert.ok(nightly.every((b) => b.channel === 'NIGHTLY'));
});

test('verifySha256Checksum validates exact match, sha256sum paste format, mismatch, and malformed input', () => {
  const latest = AOSP_BUILDS[0];

  const empty = verifySha256Checksum('   ', latest.sha256);
  assert.equal(empty.status, 'empty');

  const invalid = verifySha256Checksum('not-a-valid-hash', latest.sha256);
  assert.equal(invalid.status, 'invalid-format');

  const exactMatch = verifySha256Checksum(latest.sha256.toUpperCase(), latest.sha256);
  assert.equal(exactMatch.status, 'match');

  const sha256sumLine = `${latest.sha256}  ${latest.filename}`;
  assert.equal(normalizeSha256(sha256sumLine), latest.sha256);
  assert.equal(verifySha256Checksum(sha256sumLine, latest.sha256).status, 'match');

  const wrongHash = '0'.repeat(64);
  const mismatch = verifySha256Checksum(wrongHash, latest.sha256);
  assert.equal(mismatch.status, 'mismatch');

  assert.equal(bytesToHex(new Uint8Array([0x0a, 0xff, 0x00, 0x1b])), '0aff001b');
});

test('filterAospChangelogs filters by subsystem and multi-token search query', () => {
  const securityOnly = filterAospChangelogs(AOSP_CHANGELOGS, { subsystem: 'security', query: '' });
  assert.ok(securityOnly.length >= 2);
  assert.ok(securityOnly.every((c) => c.subsystem === 'security'));

  const framefxHits = filterAospChangelogs(AOSP_CHANGELOGS, { subsystem: 'all', query: 'luwes afme' });
  assert.equal(framefxHits.length, 1);
  assert.equal(framefxHits[0].subsystem, 'framefx');

  const none = filterAospChangelogs(AOSP_CHANGELOGS, { subsystem: 'device', query: 'nonexistent-token-xyz' });
  assert.equal(none.length, 0);
});

test('generateFlashPlan builds safe clean-flash vs dirty-update commands for each install method', () => {
  const build = getAospBuildById('onyx-20261213-official-vanilla');

  const cleanSideload = generateFlashPlan({
    sourceOs: 'hyperos-stock',
    method: 'recovery-sideload',
    build,
  });
  assert.equal(cleanSideload.requiresDataWipe, true);
  assert.ok(cleanSideload.combinedCommand.includes(`adb sideload ${build.filename}`));
  assert.ok(cleanSideload.combinedCommand.includes('fastboot flash recovery recovery.img'));

  const dirtyUpdate = generateFlashPlan({
    sourceOs: 'yasvara-update',
    method: 'recovery-sideload',
    build,
  });
  assert.equal(dirtyUpdate.requiresDataWipe, false);
  assert.ok(!dirtyUpdate.combinedCommand.includes('Format data'));
  assert.ok(dirtyUpdate.combinedCommand.includes(`adb sideload ${build.filename}`));

  const pasangPlan = generateFlashPlan({
    sourceOs: 'yasvara-update',
    method: 'pasang-cow',
    build,
  });
  assert.equal(pasangPlan.requiresDataWipe, false);
  assert.ok(pasangPlan.combinedCommand.includes(`yv install ota ${build.filename}`));

  const fastbootClean = generateFlashPlan({
    sourceOs: 'other-rom',
    method: 'fastboot-partitions',
    build,
  });
  assert.equal(fastbootClean.requiresDataWipe, true);
  assert.ok(fastbootClean.combinedCommand.includes('fastboot -w'));
});
