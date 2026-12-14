import { $, show } from './hud.js';
import { clamp } from './sim.js';
import { touchControls } from './touch.js';

export const touch = matchMedia('(pointer:coarse)').matches;

export function controls(game, settings) {
  const keys = new Set(),
    canvas = $('world');
  const input = { x: 0, y: 0, jump: false, fire: false, zoom: false };
  const isLocked = () => document.pointerLockElement === canvas;
  let down = false,
    zoom = false,
    drag = false;
  let tapJump = 0,
    tapShot = 0;
  const pad = touchControls(
    game,
    () => {
      tapShot = 0.12;
    },
    () => {
      tapJump = 0.12;
    }
  );
  function reset() {
    keys.clear();
    down = zoom = drag = false;
    tapJump = tapShot = 0;
    pad.reset();
    input.x = input.y = 0;
    input.fire = input.jump = input.zoom = false;
    show('hint', false);
  }
  function turn(dx, dy) {
    if (!game.playing()) return;
    const p = game.match.me;
    if (p.dead) return;
    const speed = 0.00032 * settings.sens * (input.zoom ? 0.55 : 1);
    p.yaw -= dx * speed;
    p.pitch = clamp(p.pitch - dy * speed * (settings.invert ? -1 : 1), -1.54, 1.54);
    game.view.sway = clamp(game.view.sway + dx * 0.00032, -0.033, 0.033);
  }
  const fallback = () => {
    if (game.running() && !isLocked() && !touch) show('hint');
  };
  function lock() {
    if (touch || isLocked()) return;
    if (!canvas.requestPointerLock) return fallback();
    try {
      canvas.requestPointerLock()?.catch(fallback);
    } catch {
      fallback();
    }
  }
  function capture() {
    reset();
    canvas.focus({ preventScroll: true });
    lock();
  }
  function release() {
    reset();
    if (isLocked()) document.exitPointerLock();
  }
  document.addEventListener('pointerlockerror', fallback);
  document.addEventListener('pointerlockchange', () => {
    if (isLocked()) {
      if (!game.running()) document.exitPointerLock();
      show('hint', false);
    } else if (game.running()) game.pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) game.pause();
  });
  window.addEventListener('blur', () => game.pause());
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (!e.repeat) game.back();
      return;
    }
    if (!game.running()) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (['Space', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code))
      e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyP') {
      game.pause();
      return;
    }
    if (e.code === 'Tab') game.scores(true);
    else game.skip();
    if (e.code === 'Space') tapJump = 0.12;
    if (e.code === 'KeyF') tapShot = 0.12;
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Tab') game.scores(false);
  });
  document.addEventListener('contextmenu', (e) => {
    if (game.running()) e.preventDefault();
  });
  document.addEventListener('mousemove', (e) => {
    if (isLocked() || drag) turn(e.movementX, e.movementY);
  });
  canvas.addEventListener('mousedown', (e) => {
    if (!game.running() || touch || e.sourceCapabilities?.firesTouchEvents) return;
    e.preventDefault();
    game.skip();
    if (e.button === 0) {
      down = true;
      tapShot = 0.12;
    }
    if (e.button === 2) zoom = true;
    if (!isLocked()) {
      drag = true;
      // Some browsers temporarily reject locking again immediately after Escape.
      if (!$('hint').hidden) lock();
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) down = false;
    if (e.button === 2) zoom = false;
    if (!e.buttons) drag = false;
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!game.running() || e.pointerType === 'mouse') return;
    e.preventDefault();
    // A touch on the arena can skip the flyover, but never aims or fires.
    if (!game.playing()) game.skip();
  });
  return {
    capture,
    reset,
    release,
    input,
    step(dt) {
      const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
      input.x = axis('KeyD', 'KeyA') + pad.x;
      input.y = axis('KeyW', 'KeyS') + pad.y;
      input.jump = keys.has('Space') || pad.jump || tapJump > 0;
      input.fire = keys.has('KeyF') || down || tapShot > 0;
      input.zoom = zoom || pad.zoom;
      tapJump = game.match.me.ground ? 0 : Math.max(0, tapJump - dt);
      tapShot = game.match.me.cool > 0 ? Math.max(0, tapShot - dt) : 0;
      // Integrate the right stick at the fixed simulation rate, even if the
      // thumb is stationary at the rim or the render frame rate changes.
      turn(
        (axis('ArrowRight', 'ArrowLeft') * 810 + pad.yaw * 1720) * dt,
        (axis('ArrowDown', 'ArrowUp') * 620 + pad.pitch * 1120) * dt
      );
      return input;
    },
  };
}
