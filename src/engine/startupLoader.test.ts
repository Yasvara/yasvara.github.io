import test from 'node:test';
import assert from 'node:assert/strict';
import { StartupProgressTracker } from './startupLoader';

test('StartupProgressTracker advances monotonically across real loading milestones and network resources', () => {
  const tracker = new StartupProgressTracker();
  assert.equal(tracker.stage, 'boot');
  assert.equal(tracker.percent, 8);
  assert.equal(tracker.isDone, false);

  // Absorbing real inline resource progress advances smoothly within boot headroom
  tracker.absorbInitialPercent(16);
  assert.equal(tracker.percent, 16);

  // Real PerformanceResourceTiming arrivals advance smoothly without crossing next gate
  const afterRes = tracker.recordResourceLoaded(2);
  assert.ok(afterRes > 16 && afterRes <= 22, `expected 16 < ${afterRes} <= 22`);

  tracker.advance('worker');
  assert.equal(tracker.stage, 'worker');
  assert.equal(tracker.percent, 24);

  const afterWorkerRes = tracker.recordResourceLoaded(3);
  assert.ok(afterWorkerRes > 24 && afterWorkerRes <= 39);

  tracker.advance('kernel');
  assert.equal(tracker.stage, 'kernel');
  assert.equal(tracker.percent, 42);

  // Out-of-order older event must never regress progress
  tracker.advance('boot');
  assert.equal(tracker.stage, 'kernel');
  assert.equal(tracker.percent, 42);

  tracker.advance('webgl');
  assert.equal(tracker.percent, 58);

  tracker.advance('shaders');
  assert.equal(tracker.percent, 76);

  tracker.advance('fonts');
  assert.equal(tracker.percent, 90);

  tracker.advance('ready');
  assert.equal(tracker.stage, 'ready');
  assert.equal(tracker.percent, 100);
  assert.equal(tracker.isDone, true);

  // Once ready, earlier stages or resource events cannot reopen or regress the loader
  tracker.advance('fonts');
  tracker.recordResourceLoaded(5);
  assert.equal(tracker.stage, 'ready');
  assert.equal(tracker.percent, 100);
});

test('StartupProgressTracker glides dynamically through intermediate milestones to 100% before dismissing', () => {
  const tracker = new StartupProgressTracker();
  tracker.absorbInitialPercent(22);

  // Even while waiting on worker startup, visual progress stays alive within worker headroom (<= 39%)
  tracker.advance('worker');
  let frame = tracker.stepVisual(0.1);
  assert.ok(frame.percent >= 22 && frame.percent <= 39, `unexpected worker visual ${frame.percent}`);
  assert.equal(frame.shouldDismiss, false);

  // Simulate fast burst where kernel -> webgl -> shaders -> ready arrive almost simultaneously
  tracker.advance('kernel');
  tracker.advance('webgl');
  tracker.advance('shaders');
  tracker.advance('ready');

  // Must NOT dismiss prematurely at 22-39%; must sweep dynamically through intermediate milestones up to 100%
  const seenPercents: number[] = [];
  const seenStages = new Set<string>();
  for (let i = 0; i < 40; i++) {
    frame = tracker.stepVisual(0.025);
    seenPercents.push(frame.percent);
    seenStages.add(frame.stage);
    if (frame.percent < 100) {
      assert.equal(frame.shouldDismiss, false, `dismissed too early at ${frame.percent}%`);
    }
    if (frame.shouldDismiss) break;
  }

  assert.equal(frame.percent, 100);
  assert.equal(frame.stage, 'ready');
  assert.equal(frame.label, 'Ready');
  assert.equal(frame.shouldDismiss, true);
  assert.ok(seenStages.has('shaders') || seenStages.has('webgl'), 'expected intermediate stages during sweep');
  assert.ok(seenPercents.some((p) => p > 40 && p < 95), 'expected smooth intermediate percentages');
});

test('StartupProgressTracker honors reducedMotion by snapping immediately to 100% on ready', () => {
  const tracker = new StartupProgressTracker();
  tracker.absorbInitialPercent(22);
  tracker.advance('ready');

  const frame = tracker.stepVisual(0, true);
  assert.equal(frame.percent, 100);
  assert.equal(frame.stage, 'ready');
  assert.equal(frame.shouldDismiss, true);
});

test('StartupProgressTracker records fatal initialization error cleanly', () => {
  const tracker = new StartupProgressTracker();
  tracker.advance('error', 'WebGL2 disabled by browser');
  assert.equal(tracker.stage, 'error');
  assert.equal(tracker.label, 'WebGL2 disabled by browser');
  assert.equal(tracker.isDone, false);
});
