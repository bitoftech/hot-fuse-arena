// Keyboard and touch share the same four movement flags.
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function createInput(stick, unlock, onChange) {
  const knob = stick.firstElementChild;
  const doc = stick.ownerDocument;
  const win = doc.defaultView;
  const held = new Set();
  let active = false;
  let pointerId = null;
  let touch = {};

  function typing() {
    return doc.activeElement?.tagName === 'INPUT';
  }

  function sync() {
    const keys = { up: false, down: false, left: false, right: false, ...touch };
    for (const code of held) keys[KEYMAP[code]] = true;
    onChange(keys);
  }

  win.addEventListener('keydown', (e) => {
    if (!active || !KEYMAP[e.code] || typing()) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    sync();
    unlock();
  });
  win.addEventListener('keyup', (e) => {
    if (held.delete(e.code)) sync();
  });

  function move(e) {
    if (e.pointerId !== pointerId) return;
    const rect = stick.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    const distance = Math.hypot(x, y);
    const radius = (stick.clientWidth - knob.offsetWidth) / 2;
    const scale = radius / Math.max(radius, distance);
    knob.style.transform = `translate(${x * scale}px, ${y * scale}px)`;

    // Continuous thumb travel, but eight equal sectors outside an 8px dead zone.
    const threshold = distance * Math.sin(Math.PI / 8);
    touch = distance < 8 ? {} : {
      up: y < -threshold, down: y > threshold,
      left: x < -threshold, right: x > threshold,
    };
    sync();
  }

  function release() {
    if (pointerId !== null && stick.hasPointerCapture(pointerId)) {
      stick.releasePointerCapture(pointerId);
    }
    pointerId = null;
    knob.style.transform = '';
    touch = {};
    sync();
  }

  stick.addEventListener('pointerdown', (e) => {
    if (!active || e.pointerType !== 'touch' || pointerId !== null) return;
    if (typing()) return;
    e.preventDefault();
    stick.setPointerCapture(e.pointerId);
    pointerId = e.pointerId;
    move(e);
    unlock();
  });
  stick.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(type, (e) => {
      if (e.pointerId === pointerId) release();
    });
  }

  function reset() {
    held.clear();
    release();
  }

  win.addEventListener('focusin', () => {
    if (typing()) reset();
  });
  win.addEventListener('blur', reset);
  win.addEventListener('pagehide', reset);
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) reset();
  });

  function setActive(value) {
    if (active === value) return;
    active = value;
    if (!active) reset();
    stick.classList.toggle('hidden', !active || !win.navigator.maxTouchPoints);
  }

  return { setActive };
}
