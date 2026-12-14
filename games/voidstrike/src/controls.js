import { $, show } from './hud.js';
import { clamp } from './sim.js';

export function controls(game, settings) {
  const keys = new Set(),
    canvas = $('world');
  const input = { x: 0, y: 0, jump: false, fire: false, zoom: false };
  const touch = matchMedia('(pointer:coarse)').matches;
  const isLocked = () => document.pointerLockElement === canvas;
  let down = false,
    zoom = false,
    drag = false,
    shot = false,
    hop = false,
    lookId,
    stickId,
    stickX = 0,
    stickY = 0,
    lastX,
    lastY;
  let tapJump = 0,
    tapShot = 0;
  function reset() {
    keys.clear();
    down = zoom = drag = shot = hop = false;
    lookId = stickId = null;
    stickX = stickY = tapJump = tapShot = 0;
    $('stick').firstElementChild.style.transform = '';
    input.fire = input.jump = input.zoom = false;
    show('hint', false);
  }
  function turn(dx, dy, scale = 1) {
    if (!game.playing()) return;
    const p = game.match.me;
    if (p.dead) return;
    const speed = 0.00032 * settings.sens * scale * (input.zoom ? 0.55 : 1);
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
    if (!game.running() || (touch && e.sourceCapabilities?.firesTouchEvents)) return;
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
  function startLook(e) {
    if (e.pointerType === 'mouse' || !game.running()) return;
    e.preventDefault();
    game.skip();
    if (lookId == null) {
      lookId = e.pointerId;
      e.currentTarget.setPointerCapture(lookId);
      lastX = e.clientX;
      lastY = e.clientY;
    }
  }
  for (const area of [canvas, $('shoot')]) {
    area.addEventListener('pointerdown', startLook);
    area.addEventListener('pointermove', (e) => {
      if (e.pointerId === lookId) {
        turn(e.clientX - lastX, e.clientY - lastY, 2.1);
        lastX = e.clientX;
        lastY = e.clientY;
      }
    });
    area.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId === lookId) lookId = null;
    });
  }
  function stick(e) {
    if (e.pointerId !== stickId) return;
    const rect = $('stick').getBoundingClientRect();
    let x = e.clientX - rect.x - rect.width / 2,
      y = e.clientY - rect.y - rect.height / 2;
    const r = Math.max(34, Math.hypot(x, y));
    stickX = x / r;
    stickY = -y / r;
    $('stick').firstElementChild.style.transform = 'translate(' + stickX * 34 + 'px,' + -stickY * 34 + 'px)';
  }
  $('stick').onpointerdown = (e) => {
    e.preventDefault();
    stickId = e.pointerId;
    $('stick').setPointerCapture(e.pointerId);
    stick(e);
  };
  $('stick').onpointermove = stick;
  $('stick').onlostpointercapture = () => {
    stickId = null;
    stickX = stickY = 0;
    $('stick').firstElementChild.style.transform = '';
  };
  for (const id of ['leap', 'shoot']) {
    const b = $(id);
    b.onpointerdown = (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      if (id === 'leap') {
        hop = true;
        tapJump = 0.12;
      } else {
        shot = true;
        tapShot = 0.12;
      }
    };
    b.onlostpointercapture = () => {
      if (id === 'leap') hop = false;
      else shot = false;
    };
  }
  $('tpause').onclick = () => game.pause();
  return {
    capture,
    release,
    input,
    step(dt) {
      const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
      input.x = axis('KeyD', 'KeyA') + stickX;
      input.y = axis('KeyW', 'KeyS') + stickY;
      input.jump = keys.has('Space') || hop || tapJump > 0;
      input.fire = keys.has('KeyF') || down || shot || tapShot > 0;
      input.zoom = zoom;
      tapJump = game.match.me.ground ? 0 : Math.max(0, tapJump - dt);
      tapShot = game.match.me.cool > 0 ? Math.max(0, tapShot - dt) : 0;
      turn(axis('ArrowRight', 'ArrowLeft') * dt * 810, axis('ArrowDown', 'ArrowUp') * dt * 620);
      return input;
    },
  };
}
