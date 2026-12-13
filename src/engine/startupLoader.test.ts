import test from 'node:test';
import assert from 'node:assert/strict';
import { StartupProgressTracker } from './startupLoader';

test('StartupProgressTracker advances monotonically across real loading milestones', () => {
  const tracker = new StartupProgressTracker();
  assert.equal(tracker.stage, 'boot');
  assert.equal(tracker.percent, 12);
  assert.equal(tracker.isDone, false);

  tracker.advance('kernel');
  assert.equal(tracker.stage, 'kernel');
  assert.equal(tracker.percent, 34);

  // Out-of-order older event must never regress progress
  tracker.advance('boot');
  assert.equal(tracker.stage, 'kernel');
  assert.equal(tracker.percent, 34);

  tracker.advance('webgl');
  assert.equal(tracker.percent, 68);

  tracker.advance('fonts');
  assert.equal(tracker.percent, 88);

  tracker.advance('ready');
  assert.equal(tracker.stage, 'ready');
  assert.equal(tracker.percent, 100);
  assert.equal(tracker.isDone, true);

  // Once ready, earlier stages cannot reopen the loader
  tracker.advance('fonts');
  assert.equal(tracker.stage, 'ready');
});

test('StartupProgressTracker records fatal initialization error cleanly', () => {
  const tracker = new StartupProgressTracker();
  tracker.advance('error', 'WebGL2 disabled by browser');
  assert.equal(tracker.stage, 'error');
  assert.equal(tracker.label, 'WebGL2 disabled by browser');
  assert.equal(tracker.isDone, false);
});
