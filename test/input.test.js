import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../client/js/input.js';

const idle = { up: false, down: false, left: false, right: false };

// Exercise the input listeners without a browser or a WebSocket.
function setup(maxTouchPoints = 1) {
  const win = new EventTarget();
  win.navigator = { maxTouchPoints };
  const doc = new EventTarget();
  doc.defaultView = win;
  const stick = new EventTarget();
  stick.ownerDocument = doc;
  stick.firstElementChild = { style: {}, offsetWidth: 40 };
  stick.clientWidth = 100;
  stick.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 100 });
  stick.classList = { toggle: (_, hidden) => { stick.hidden = hidden; } };
  stick.setPointerCapture = (id) => { stick.captured = id; };
  stick.hasPointerCapture = (id) => stick.captured === id;
  stick.releasePointerCapture = () => { stick.captured = null; };

  const state = { unlocks: 0 };
  const input = createInput(stick, () => state.unlocks++, (keys) => { state.keys = keys; });
  input.setActive(true);
  function pointer(type, x = 0, y = 0, pointerId = 1, pointerType = 'touch') {
    stick.dispatchEvent(Object.assign(new Event(type), {
      pointerId, pointerType, clientX: 60 + x, clientY: 70 + y,
    }));
  }
  function key(type, code) {
    return win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }));
  }
  return { win, doc, stick, input, state, pointer, key };
}

describe('movement controls', () => {
  it('maps thumb travel to four flags, including diagonals and a neutral center', () => {
    const { pointer, stick, state } = setup();
    pointer('pointerdown', 3, -4);
    assert.deepEqual(state.keys, idle);
    assert.equal(state.unlocks, 1);
    pointer('pointermove', 5, -20);
    assert.deepEqual(state.keys, { ...idle, up: true });
    pointer('pointermove', 20, -20);
    assert.deepEqual(state.keys, { ...idle, up: true, right: true });
    pointer('pointermove', -200, 0);
    assert.deepEqual(state.keys, { ...idle, left: true });
    assert.equal(stick.firstElementChild.style.transform, 'translate(-30px, 0px)');
    pointer('pointermove', 0, 0);
    assert.deepEqual(state.keys, idle);
  });

  it('keeps one touch captured and releases only its contribution', () => {
    const { pointer, key, stick, state } = setup();
    pointer('pointerdown', 20, 0, 1, 'mouse');
    assert.equal(state.unlocks, 0);
    pointer('pointerdown', 20, 0);
    pointer('pointerdown', -10, 0, 2);
    pointer('pointerup', 0, 0, 2);
    assert.equal(stick.captured, 1);
    key('keydown', 'KeyD');
    key('keyup', 'KeyD');
    assert.equal(state.keys.right, true);
    key('keydown', 'ArrowDown');
    assert.deepEqual(state.keys, { ...idle, down: true, right: true });
    pointer('pointerup');
    assert.deepEqual(state.keys, { ...idle, down: true });
    assert.equal(stick.firstElementChild.style.transform, '');
  });

  it('stops on capture loss, cancellation, blur, page exit and leaving play', () => {
    const { pointer, key, stick, state, input, win, doc } = setup();
    for (const stop of [
      () => pointer('lostpointercapture'), () => pointer('pointercancel'),
      () => win.dispatchEvent(new Event('blur')), () => win.dispatchEvent(new Event('pagehide')),
      () => { doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); },
      () => input.setActive(false),
    ]) {
      pointer('pointerdown', 0, 25);
      assert.equal(state.keys.down, true);
      stop();
      pointer('pointermove', 25, 0);
      assert.deepEqual(state.keys, idle);
      assert.equal(stick.captured, null);
      doc.hidden = false;
    }
    assert.equal(stick.hidden, true);
    key('keydown', 'KeyW');
    input.setActive(true);
    assert.deepEqual(state.keys, idle);
  });

  it('releases both sources on chat focus and leaves editing keys alone', () => {
    const { pointer, key, win, doc, state } = setup();
    key('keydown', 'KeyW');
    pointer('pointerdown', -25, 0);
    doc.activeElement = { tagName: 'INPUT' };
    win.dispatchEvent(new Event('focusin'));
    assert.ok(key('keydown', 'KeyA'));
    assert.ok(key('keydown', 'ArrowRight'));
    pointer('pointerdown', 20, 0);
    assert.deepEqual(state.keys, idle);
  });

  it('keeps the stick hidden on desktop and honors overlapping keyboard bindings', () => {
    const { stick, key, state } = setup(0);
    assert.equal(stick.hidden, true);
    key('keydown', 'KeyW');
    key('keydown', 'ArrowUp');
    key('keyup', 'KeyW');
    assert.deepEqual(state.keys, { ...idle, up: true });
    key('keyup', 'ArrowUp');
    assert.deepEqual(state.keys, idle);
  });
});
