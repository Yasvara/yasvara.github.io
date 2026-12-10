import test from 'node:test';
import assert from 'node:assert/strict';
import { InputController, InputCallbacks } from './input';
import { HitTarget } from './layout';

function createHarness(target: HitTarget | null) {
  const scrollDeltas: number[] = [];
  let scrollStarts = 0;
  let scrollEnds = 0;
  const phoneDrags: Array<[number, number]> = [];
  const samarDrags: Array<[number, number]> = [];
  const clicks: HitTarget[] = [];

  const cb: InputCallbacks = {
    hitTest: () => target,
    onWheel: () => {},
    onTouchScrollStart: () => {
      scrollStarts++;
    },
    onTouchScrollMove: (dy) => {
      scrollDeltas.push(dy);
    },
    onTouchScrollEnd: () => {
      scrollEnds++;
    },
    onClick: (t) => {
      clicks.push(t);
    },
    onPhoneDrag: (dx, dy) => {
      phoneDrags.push([dx, dy]);
    },
    onSamarDrag: (nx, ny) => {
      samarDrags.push([nx, ny]);
    },
    onKeyDown: () => false,
    onCursorChange: () => {},
    onAnyActivity: () => {},
  };

  return {
    input: new InputController(cb),
    get scrollStarts() {
      return scrollStarts;
    },
    get scrollEnds() {
      return scrollEnds;
    },
    scrollDeltas,
    phoneDrags,
    samarDrags,
    clicks,
  };
}

const PHONE_TARGET: HitTarget = {
  id: 'phone-drag',
  kind: 'phone-drag',
  rect: { x: 20, y: 300, w: 350, h: 360 },
  fixed: true,
  cursor: 'grab',
};

const SAMAR_TARGET: HitTarget = {
  id: 'privacy-stage',
  kind: 'privacy-stage',
  rect: { x: 20, y: 140, w: 350, h: 250 },
  fixed: true,
  cursor: 'crosshair',
};

test('vertical touch swipe on 3D phone scrolls the page without hijacking into phone drag', () => {
  const h = createHarness(PHONE_TARGET);

  h.input.handlePointerDown(1, 195, 480, 'touch');
  h.input.handlePointerMove(1, 196, 468); // -12px vertical -> should lock to touch-scroll
  h.input.handlePointerMove(1, 197, 420); // -48px more
  h.input.handlePointerUp(1, 197, 420);

  assert.equal(h.phoneDrags.length, 0, 'vertical touch swipe must not rotate 3D phone');
  assert.equal(h.scrollStarts, 1);
  assert.equal(h.scrollEnds, 1);
  assert.equal(
    h.scrollDeltas.reduce((a, b) => a + b, 0),
    60,
    'total scroll delta matches upward thumb drag',
  );
  assert.equal(h.clicks.length, 0);
});

test('decisive horizontal touch swipe on 3D phone rotates yaw only without scrolling', () => {
  const h = createHarness(PHONE_TARGET);

  h.input.handlePointerDown(2, 195, 480, 'touch');
  h.input.handlePointerMove(2, 215, 482); // +20dx, +2dy -> clearly horizontal
  h.input.handlePointerMove(2, 235, 490); // vertical jitter ignored on touch yaw
  h.input.handlePointerUp(2, 235, 490);

  assert.equal(h.scrollStarts, 0);
  assert.equal(h.scrollDeltas.length, 0);
  assert.equal(h.phoneDrags.length, 2);
  assert.deepEqual(h.phoneDrags[0], [20, 0]);
  assert.deepEqual(h.phoneDrags[1], [20, 0]);
});

test('quick tap on 3D phone dispatches onClick without triggering drag or scroll', () => {
  const h = createHarness(PHONE_TARGET);

  h.input.handlePointerDown(3, 195, 480, 'touch');
  h.input.handlePointerMove(3, 197, 482);
  h.input.handlePointerUp(3, 197, 482);

  assert.equal(h.phoneDrags.length, 0);
  assert.equal(h.scrollStarts, 0);
  assert.equal(h.clicks.length, 1);
  assert.equal(h.clicks[0].kind, 'phone-drag');
});

test('vertical touch swipe on Samar privacy stage scrolls instead of hijacking pin drag', () => {
  const h = createHarness(SAMAR_TARGET);

  h.input.handlePointerDown(4, 180, 260, 'touch');
  h.input.handlePointerMove(4, 182, 240);
  h.input.handlePointerMove(4, 182, 200);
  h.input.handlePointerUp(4, 182, 200);

  assert.equal(h.samarDrags.length, 0);
  assert.equal(h.scrollStarts, 1);
  assert.equal(h.scrollDeltas.reduce((a, b) => a + b, 0), 60);
});

test('desktop mouse drag on 3D phone rotates both yaw and pitch immediately', () => {
  const h = createHarness(PHONE_TARGET);

  h.input.handlePointerDown(5, 500, 400, 'mouse');
  h.input.handlePointerMove(5, 512, 392);
  h.input.handlePointerUp(5, 512, 392);

  assert.equal(h.scrollStarts, 0);
  assert.deepEqual(h.phoneDrags, [[12, -8]]);
});
