import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeQsTileCornerRadius,
  createAospWidgetState,
  getAospWidgetCopy,
  toggleFramefxWidget,
  toggleRustWidget,
} from './aospWidgets';

test('AOSP widget state defaults to active Rust Native and Vulkan framefx tiles and toggles cleanly', () => {
  const initial = createAospWidgetState();
  assert.equal(initial.rustActive, true);
  assert.equal(initial.framefxActive, true);

  const initialCopy = getAospWidgetCopy(initial);
  assert.equal(initialCopy.rustTitle, 'Rust Native');
  assert.equal(initialCopy.rustSub, 'Full core · Active');
  assert.equal(initialCopy.framefxTitle, 'Vulkan framefx');
  assert.equal(initialCopy.framefxSub, '120 FPS · Hooked');
  assert.equal(initialCopy.qssiTitle, 'QSSI 17.0');
  assert.equal(initialCopy.qssiSub, 'Android 17 base · CodeLinaro');

  const toggledRust = toggleRustWidget(initial);
  assert.equal(toggledRust.rustActive, false);
  assert.equal(toggledRust.framefxActive, true);
  assert.equal(getAospWidgetCopy(toggledRust).rustSub, 'Core · Standby');

  const toggledFramefx = toggleFramefxWidget(toggledRust);
  assert.equal(toggledFramefx.framefxActive, false);
  assert.equal(getAospWidgetCopy(toggledFramefx).framefxSub, '60 FPS · Native');
});

test('computeQsTileCornerRadius morphs smoothly between Android 17 pill (active) and squircle (inactive)', () => {
  const tileH = 66;
  const activeR = computeQsTileCornerRadius(tileH, 1, 0);
  const inactiveR = computeQsTileCornerRadius(tileH, 0, 0);
  const midR = computeQsTileCornerRadius(tileH, 0.5, 0);

  assert.equal(activeR, 33);
  assert.equal(inactiveR, 18);
  assert.ok(midR > inactiveR && midR < activeR);

  // Hover adds subtle tactile softening without collapsing radius
  const activeHoverR = computeQsTileCornerRadius(tileH, 1, 1);
  assert.ok(activeHoverR < activeR && activeHoverR >= 20);
});
