import { $ } from './hud.js';

const TAP_MS = 280;
const TAP_SLOP = 6;
const RUN_DISTANCE = 18; // CSS pixels of thumb travel, independent of the rings.

// The inner dot stays under the fingertip. On longer swipes the outer ring
// trails behind it. Neither graphic receives events or constrains the controls.
function guide(id) {
  const ring = $(id),
    dot = ring.firstElementChild;
  let cx, cy, limit;
  function follow(x, y) {
    const dx = x - cx,
      dy = y - cy;
    const scale = limit / Math.max(limit, Math.hypot(dx, dy), 1);
    cx = x - dx * scale;
    cy = y - dy * scale;
    ring.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -50%)`;
    dot.style.transform = `translate3d(${x - cx}px, ${y - cy}px, 0)`;
  }
  return {
    show(x, y) {
      cx = x;
      cy = y;
      limit = ring.offsetWidth * 0.32;
      ring.classList.add('held');
      follow(x, y);
    },
    follow,
    reset() {
      ring.classList.remove('held');
      ring.style.transform = dot.style.transform = '';
    },
  };
}

export function touchControls(game, fire, jump, turn) {
  const pad = { x: 0, y: 0, jump: false };
  const canvas = $('world');
  const moveGuide = guide('moveGuide'),
    aimGuide = guide('aimGuide');
  let move = null,
    aim = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !game.running()) return;
    e.preventDefault();
    if (!game.playing()) {
      game.skip();
      return;
    }
    if (game.match.me.dead) return;
    const { pointerId: id, clientX: x, clientY: y } = e;
    // Assign once, so crossing the center never switches a thumb's role.
    if (x < innerWidth / 2) {
      if (move) return;
      move = { id, x, y };
      moveGuide.show(x, y);
    } else {
      if (aim) {
        aim.canFire = false;
        return;
      }
      aim = { id, x, y, time: e.timeStamp, dragged: false, canFire: true };
      aimGuide.show(x, y);
    }
    canvas.setPointerCapture(id);
  });
  function steer(x, y) {
    // Start on the first movement. Keep the origin close to the finger so a
    // short pull back can reverse direction even after a screen-length swipe.
    const dx = x - move.x,
      dy = y - move.y;
    const distance = Math.hypot(dx, dy);
    if (distance > RUN_DISTANCE) {
      move.x = x - dx * (RUN_DISTANCE / distance);
      move.y = y - dy * (RUN_DISTANCE / distance);
    }
    // Give small swipes enough speed to overcome ground friction immediately.
    const speed = Math.sqrt(Math.min(1, distance / RUN_DISTANCE));
    pad.x = (dx / (distance || 1)) * speed;
    pad.y = (-dy / (distance || 1)) * speed;
    moveGuide.follow(x, y);
  }
  function look(e) {
    if (aim?.id !== e.pointerId) return;
    const dx = e.clientX - aim.x,
      dy = e.clientY - aim.y;
    aimGuide.follow(e.clientX, e.clientY);
    // Allow a little tap jitter, then follow every pixel of a drag.
    if (!aim.dragged && Math.hypot(dx, dy) <= TAP_SLOP) return;
    aim.dragged = true;
    aim.x = e.clientX;
    aim.y = e.clientY;
    turn(dx, dy);
  }
  function stopMoving() {
    move = null;
    pad.x = pad.y = 0;
    moveGuide.reset();
  }
  function stopAiming() {
    aim = null;
    aimGuide.reset();
  }
  function forget(e) {
    if (move?.id === e.pointerId) stopMoving();
    if (aim?.id === e.pointerId) stopAiming();
  }
  canvas.addEventListener('pointermove', (e) => {
    if (move?.id === e.pointerId) steer(e.clientX, e.clientY);
    else look(e);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (aim?.id === e.pointerId) {
      look(e);
      if (aim.canFire && !aim.dragged && e.timeStamp - aim.time <= TAP_MS && game.playing()) fire();
    }
    forget(e);
  });
  canvas.addEventListener('pointercancel', forget);
  canvas.addEventListener('lostpointercapture', forget);

  const cancel = [];
  function bindButton(id, { start, end, tap }) {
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
      start?.();
    };
    function track(e) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press.dragged = true;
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
  bindButton('leap', {
    start() {
      pad.jump = true;
      jump();
    },
    end() {
      pad.jump = false;
    },
  });
  bindButton('tpause', { tap: () => game.pause() });
  pad.reset = () => {
    stopMoving();
    stopAiming();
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
