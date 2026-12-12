import test from 'node:test';
import assert from 'node:assert/strict';
import { FALLBACK_DEVICES } from '../data/content';
import {
  applyImagePreset,
  closeDeviceDownload,
  computeSelectedImagesSummary,
  createDeviceDownloadState,
  formatBytesLabel,
  openDeviceDownload,
  setDeviceDownloadTab,
  togglePartitionImage,
} from './deviceDownloads';

test('device download modal state defaults to ZIP tab with clean-flash images pre-selected', () => {
  const images = FALLBACK_DEVICES[0].partitionImages;
  assert.equal(images.length, 8);
  assert.ok(images.some((i) => i.filename === 'boot.img'));
  assert.ok(images.some((i) => i.filename === 'init_boot.img'));
  assert.ok(images.some((i) => i.filename === 'vendor_boot.img'));
  assert.ok(images.some((i) => i.filename === 'dtbo.img'));
  assert.ok(images.some((i) => i.filename === 'recovery.img'));
  assert.ok(images.some((i) => i.filename === 'vbmeta.img'));
  assert.ok(images.some((i) => i.filename === 'vbmeta_system.img'));
  assert.ok(images.some((i) => i.filename === 'super_empty.img'));

  let state = createDeviceDownloadState();
  assert.equal(state.open, false);

  state = openDeviceDownload(state, 0, images);
  assert.equal(state.open, true);
  assert.equal(state.activeTab, 'zip');
  assert.deepEqual(state.selectedImageIds, ['boot', 'init_boot', 'vendor_boot', 'dtbo']);

  state = setDeviceDownloadTab(state, 'images');
  assert.equal(state.activeTab, 'images');

  state = closeDeviceDownload(state);
  assert.equal(state.open, false);
});

test('partition image presets, individual toggling, and fastboot command assembly work accurately', () => {
  const images = FALLBACK_DEVICES[0].partitionImages;
  let state = openDeviceDownload(createDeviceDownloadState(), 0, images);

  state = applyImagePreset(state, 'boot-init', images);
  assert.deepEqual(state.selectedImageIds, ['boot', 'init_boot']);
  const bootInitSummary = computeSelectedImagesSummary(state.selectedImageIds, images);
  assert.equal(bootInitSummary.count, 2);
  assert.deepEqual(bootInitSummary.filenames, ['boot.img', 'init_boot.img']);
  assert.equal(
    bootInitSummary.fastbootScript,
    'fastboot flash boot boot.img && fastboot flash init_boot init_boot.img',
  );

  // Toggle recovery on
  state = togglePartitionImage(state, 'recovery');
  assert.equal(state.selectedImageIds.includes('recovery'), true);
  const withRec = computeSelectedImagesSummary(state.selectedImageIds, images);
  assert.equal(withRec.count, 3);
  assert.ok(withRec.fastbootScript.includes('fastboot flash recovery recovery.img'));

  // Toggle boot off
  state = togglePartitionImage(state, 'boot');
  assert.equal(state.selectedImageIds.includes('boot'), false);

  // Preset: All
  state = applyImagePreset(state, 'all', images);
  assert.equal(state.selectedImageIds.length, 8);

  // Preset: Clear
  state = applyImagePreset(state, 'clear', images);
  assert.equal(state.selectedImageIds.length, 0);
  const emptySummary = computeSelectedImagesSummary(state.selectedImageIds, images);
  assert.equal(emptySummary.count, 0);
  assert.equal(emptySummary.totalLabel, '0 B');
  assert.equal(emptySummary.fastbootScript, '');
  assert.equal(emptySummary.primaryUrl, null);
});

test('formatBytesLabel formats KB, MB, and GB cleanly', () => {
  assert.equal(formatBytesLabel(0), '0 B');
  assert.equal(formatBytesLabel(8 * 1024), '8 KB');
  assert.equal(formatBytesLabel(64 * 1024 * 1024), '64.0 MB');
  assert.equal(formatBytesLabel(Math.round(2.18 * 1024 * 1024 * 1024)), '2.18 GB');
});
