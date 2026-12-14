// Each control owns one pointer until it is released or cancelled. A pointer
// that starts outside the controls can never enter a stick mid-gesture.
import { $ } from './hud.js';

const TAP_SLOP = 8;
const TAP_MS = 280;

export function touchControls(game, fire, jump) {
  const pad = { x: 0, y: 0, yaw: 0, pitch: 0, jump: false, zoom: false };
  const cancel = [];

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
      if (Math.hypot(dx, dy) > TAP_SLOP) press.dragged = true;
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
    // Keyboard and assistive activation have no preceding pointer gesture.
    if (tap)
      el.onclick = (e) => {
        if (e.detail === 0 && game.playing()) tap();
      };
  }

  function stick(id, aiming) {
    const el = $(id),
      knob = el.firstElementChild;
    let radius, offsetX, offsetY;
    function update(dx, dy) {
      const x = dx + offsetX,
        y = dy + offsetY;
      const distance = Math.hypot(x, y);
      const max = Math.max(distance, radius);
      const dead = aiming ? TAP_SLOP : radius * 0.1;
      const amount = Math.max(0, Math.min(1, (distance - dead) / (radius - dead)));
      const scale = (aiming ? amount ** 1.65 : amount) / (distance || 1);
      if (aiming) {
        pad.yaw = x * scale;
        pad.pitch = y * scale;
      } else {
        pad.x = x * scale;
        pad.y = -y * scale;
      }
      knob.style.transform = 'translate(' + (x / max) * radius + 'px,' + (y / max) * radius + 'px)';
    }
    bind(id, {
      start({ x, y }) {
        const rect = el.getBoundingClientRect();
        radius = rect.width * 0.31;
        // The right thumb can tap anywhere on the stick without nudging aim.
        offsetX = aiming ? 0 : x - rect.left - rect.width / 2;
        offsetY = aiming ? 0 : y - rect.top - rect.height / 2;
        update(0, 0);
      },
      move: update,
      end() {
        if (aiming) pad.yaw = pad.pitch = 0;
        else pad.x = pad.y = 0;
        knob.style.transform = '';
      },
      tap: aiming ? fire : null,
    });
  }
  stick('stick', false);
  stick('shoot', true);
  bind('leap', {
    start() {
      pad.jump = true;
      jump();
    },
    end() {
      pad.jump = false;
    },
  });
  function zoom(active) {
    pad.zoom = active;
    $('scope').setAttribute('aria-pressed', String(active));
  }
  bind('scope', { tap: () => zoom(!pad.zoom) });
  bind('tpause', { tap: () => game.pause() });
  pad.reset = () => {
    for (const clear of cancel) clear();
    zoom(false);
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
