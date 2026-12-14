import { $ } from './hud.js';

const TAP_MS = 280;
const TAP_SLOP = 6;

export function touchControls(game, fire, jump, turn) {
  const pad = { x: 0, y: 0, jump: false };
  const cancel = [];
  const canvas = $('world');

  // Only touches that start on the right half of the arena can aim or fire.
  // The left stick and jump button own their own pointers, independent of aim.
  const fingers = new Set();
  let aim = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !game.running()) return;
    e.preventDefault();
    if (!game.playing()) {
      game.skip();
      return;
    }
    if (game.match.me.dead) return;
    canvas.setPointerCapture(e.pointerId);
    fingers.add(e.pointerId);
    // Two fingers on the arena are a browser gesture, never a shot.
    if (fingers.size > 1) {
      aim = null;
      return;
    }
    if (e.clientX < innerWidth / 2) return;
    aim = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, dragged: false };
  });
  function look(e) {
    if (aim?.id !== e.pointerId) return;
    const dx = e.clientX - aim.x,
      dy = e.clientY - aim.y;
    // Allow a little tap jitter. Once a drag starts, follow every pixel,
    // including the final movement on release and reversals past the start.
    if (!aim.dragged && Math.hypot(dx, dy) <= TAP_SLOP) return;
    aim.dragged = true;
    aim.x = e.clientX;
    aim.y = e.clientY;
    turn(dx, dy);
  }
  function forget(e) {
    fingers.delete(e.pointerId);
    if (aim?.id === e.pointerId) aim = null;
  }
  canvas.addEventListener('pointermove', look);
  canvas.addEventListener('pointerup', (e) => {
    look(e);
    if (aim?.id === e.pointerId && !aim.dragged && e.timeStamp - aim.time <= TAP_MS && game.playing()) fire();
    forget(e);
  });
  canvas.addEventListener('pointercancel', forget);
  canvas.addEventListener('lostpointercapture', forget);

  function bind(id, { start, move, end, tap }) {
    const el = $(id);
    let press = null;
    function clear() {
      if (!press) return;
      const { pointer } = press;
      press = null;
      if (el.hasPointerCapture(pointer)) el.releasePointerCapture(pointer);
      el.classList.remove('held');
      end?.();
    }
    cancel.push(clear);
    el.onpointerdown = (e) => {
      e.preventDefault();
      if (press || !game.playing() || (game.match.me.dead && id !== 'tpause')) return;
      el.setPointerCapture(e.pointerId);
      press = { pointer: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, dragged: false };
      el.classList.add('held');
      start?.(press);
    };
    function track(e) {
      const dx = e.clientX - press.x,
        dy = e.clientY - press.y;
      if (Math.hypot(dx, dy) > 8) press.dragged = true;
      move?.(dx, dy);
    }
    el.onpointermove = (e) => {
      if (press?.pointer === e.pointerId) track(e);
    };
    el.onpointerup = (e) => {
      if (press?.pointer !== e.pointerId) return;
      track(e);
      const tapped = !press.dragged && e.timeStamp - press.time <= TAP_MS;
      clear();
      if (tapped && game.playing()) tap?.();
    };
    el.onlostpointercapture = el.onpointercancel = (e) => {
      if (press?.pointer === e.pointerId) clear();
    };
    if (tap)
      el.onclick = (e) => {
        if (e.detail === 0 && game.playing()) tap();
      };
  }

  const stick = $('stick'),
    knob = stick.firstElementChild;
  let radius, offsetX, offsetY;
  function steer(dx, dy) {
    const x = dx + offsetX,
      y = dy + offsetY;
    const distance = Math.hypot(x, y);
    const max = Math.max(distance, radius);
    const dead = radius * 0.1;
    const amount = Math.max(0, Math.min(1, (distance - dead) / (radius - dead)));
    const scale = amount / (distance || 1);
    pad.x = x * scale;
    pad.y = -y * scale;
    knob.style.transform = 'translate(' + (x / max) * radius + 'px,' + (y / max) * radius + 'px)';
  }
  bind('stick', {
    start({ x, y }) {
      const rect = stick.getBoundingClientRect();
      radius = rect.width * 0.31;
      offsetX = x - rect.left - rect.width / 2;
      offsetY = y - rect.top - rect.height / 2;
      steer(0, 0);
    },
    move: steer,
    end() {
      pad.x = pad.y = 0;
      knob.style.transform = '';
    },
  });
  bind('leap', {
    start() {
      pad.jump = true;
      jump();
    },
    end() {
      pad.jump = false;
    },
  });
  bind('tpause', { tap: () => game.pause() });
  pad.reset = () => {
    aim = null;
    fingers.clear();
    for (const clear of cancel) clear();
  };
  window.addEventListener('resize', pad.reset);

  // iOS also dispatches gesture events. Suppress native zoom, scrolling and
  // compatibility clicks only during a match, keeping menu controls native.
  function blockGesture(e) {
    if (game.running() && e.cancelable) e.preventDefault();
  }
  for (const type of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'gestureend'])
    document.addEventListener(type, blockGesture, { passive: false });
  return pad;
}
