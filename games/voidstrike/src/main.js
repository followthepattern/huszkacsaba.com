import './style.css';
import { View } from './view.js';
import { Match, STEP, LIMIT } from './sim.js';
import { mapFor, SKY } from './maps.js';
import { Hud, $, show } from './hud.js';
import { Sound } from './sound.js';
import { controls, touch } from './controls.js';

const settings = {
  map: SKY.id,
  skill: 1,
  sens: 7,
  fov: touch ? 86 : 100,
  vol: 68,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  invert: false,
  muted: false,
};
const legacyKey = 'voidstrike-settings-v1';
const configKey = touch ? 'voidstrike-touch-settings-v2' : legacyKey;
try {
  const current = localStorage.getItem(configKey);
  const saved = JSON.parse(current ?? localStorage.getItem(legacyKey));
  // The old game saved 100° even if the player never opened settings.
  if (touch && !current && saved?.fov === 100) delete saved.fov;
  for (const key in settings) if (typeof saved?.[key] === typeof settings[key]) settings[key] = saved[key];
} catch {
  /* Local-file storage can be disabled. */
}
const url = new URL(location.href);
settings.map = mapFor(url.searchParams.get('map') ?? settings.map).id;
const hud = new Hud(),
  sound = new Sound(settings);
const introDuration = 1.86;
let state = 'home',
  panel = null,
  scoreboard = false,
  last = 0,
  remainder = 0,
  intro = 0,
  finishTime = 0,
  scoreRefresh = 0;

function showPanel(id) {
  panel = id;
  $('home').inert = !!id;
  for (const el of document.querySelectorAll('.panel')) el.hidden = el.id !== id;
  show('overlay', !!id);
  show('tools', (!id && state === 'home') || id === 'pause');
  $('overlay').scrollTop = 0;
}
const canDismiss = () => ['controls', 'settings', 'maps'].includes(panel);
function error(msg) {
  $('error').textContent = msg;
  show('error');
  setTimeout(() => show('error', false), 7000);
}
function uiTone() {
  sound.unlock();
  sound.click();
}
function draw() {
  const target = game.view.render(game.match, 0, input.input.zoom, intro / introDuration);
  hud.update(game.match, 0, target);
}
const game = {
  running: () => state === 'running',
  playing: () => state === 'running' && !intro && !game.match.winner,
  start() {
    sound.unlock();
    try {
      if (!this.view) this.view = new View($('world'), settings, touch);
      else this.view.loadMap(mapFor(settings.map));
    } catch (err) {
      console.error(err);
      error('This game needs WebGL 2. Open it in a browser with hardware acceleration enabled.');
      return;
    }
    this.match = new Match((type, p, other, detail) => {
      if (touch && type === 'frag' && p === this.match.me) input.reset();
      this.view.onEvent(type, p, other, detail);
      sound.event(type, p, other, this.match.me, detail);
      hud.event(type, p, other, detail);
    }, settings);
    this.view.reset();
    hud.reset();
    finishTime = 0;
    intro = settings.motion ? introDuration : 0;
    state = 'running';
    scoreboard = false;
    showPanel(null);
    show('home', false);
    show('intro', intro > 0);
    show('hud', !intro);
    input.capture();
    sound.music();
    draw();
    last = performance.now();
    remainder = 0;
  },
  skip() {
    if ($('intro').hidden) return;
    intro = 0;
    show('intro', false);
    show('hud');
  },
  pause() {
    if (!this.running()) return;
    state = 'paused';
    scoreboard = false;
    input.release();
    showPanel('pause');
    sound.click();
  },
  resume() {
    state = 'running';
    showPanel(null);
    input.capture();
    last = performance.now();
    remainder = 0;
  },
  home() {
    state = 'home';
    scoreboard = false;
    input.release();
    showPanel(null);
    show('home');
    show('intro', false);
    show('hud', false);
    this.match = null;
  },
  back() {
    if (canDismiss()) {
      const choosingMap = panel === 'maps';
      showPanel(state === 'home' ? null : 'pause');
      if (choosingMap) $('chooseMap').focus();
      if (state === 'paused') draw();
    } else if (this.running()) this.pause();
    else if (state === 'ended') this.home();
  },
  scores(visible) {
    if (!this.playing()) return;
    scoreboard = visible;
    if (visible) hud.board(this.match);
    showPanel(visible ? 'board' : null);
  },
  end() {
    state = 'ended';
    scoreboard = false;
    input.release();
    sound.music(!this.match.winner.id);
    hud.board(this.match, true);
    showPanel('board');
  },
};
const input = controls(game, settings);
function frame(now) {
  requestAnimationFrame(frame);
  if (!game.running()) return;
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
  last = now;
  if (intro) {
    intro -= dt;
    if (intro <= 0) game.skip();
    else {
      game.view.render(game.match, dt, false, intro / introDuration);
      return;
    }
  }
  remainder += dt;
  while (remainder >= STEP && !game.match.winner) {
    game.match.step(input.step(STEP));
    remainder -= STEP;
  }
  const target = game.view.render(game.match, dt, input.input.zoom);
  hud.update(game.match, dt, target);
  if (scoreboard && (hud.dirty || now > scoreRefresh)) {
    hud.board(game.match);
    scoreRefresh = now + 300;
  }
  // Keep the winning impact visible before the results overlay covers the arena.
  if (game.match.winner) {
    finishTime += dt;
    if (finishTime >= 0.94) game.end();
  }
}
requestAnimationFrame(frame);
window.addEventListener('resize', () => {
  if (game.view) {
    game.view.resize();
    if (game.match) draw();
  }
});
$('world').addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  game.pause();
  error('Graphics paused. Reload to restore the arena if it stays blank.');
});
$('world').addEventListener('webglcontextrestored', () => {
  if (game.view && game.match) {
    game.view.renderer.shadowMap.needsUpdate = true;
    draw();
  }
});

function toolIcon(id, icon, label) {
  const btn = $(id);
  btn.querySelector('use').setAttribute('href', '#' + icon);
  btn.setAttribute('aria-label', label);
  btn.title = label;
}
function save() {
  try {
    localStorage.setItem(configKey, JSON.stringify(settings));
  } catch {}
  const map = mapFor(settings.map);
  document.title = 'Voidstrike — ' + map.name;
  $('world').setAttribute('aria-label', map.name + ' arena');
  for (const el of document.querySelectorAll('.map-name')) el.textContent = map.name;
  for (const card of document.querySelectorAll('.arena-card'))
    card.setAttribute('aria-pressed', card.dataset.map === map.id);
  const muted = settings.muted || !settings.vol;
  toolIcon('audio', muted ? 'silent' : 'volume', muted ? 'Enable audio' : 'Mute audio');
  sound.level();
  $('fovValue').textContent = settings.fov + '°';
  $('volValue').textContent = settings.vol + '%';
  $('sensValue').textContent = settings.sens;
  for (const el of document.querySelectorAll('.mode'))
    el.textContent = settings.skill ? 'Deathmatch' : 'Practice';
  $('intro').querySelector('small').textContent =
    (settings.skill ? 'Deathmatch' : 'Practice') + ' · First to ' + LIMIT;
  $('description').textContent = [
    'Practice against moving bots that never shoot back.',
    'Race four bots to ' + LIMIT + ' frags. The blue score is yours. Orange shows the leading bot.',
    'The bots aim more accurately and fire faster. First to ' + LIMIT + ' frags wins.',
  ][settings.skill];
}
for (const el of document.querySelectorAll('#settings input, #settings select')) {
  const field = el.type === 'checkbox' ? 'checked' : 'value';
  el[field] = settings[el.id];
  el.oninput = () => {
    settings[el.id] = field === 'checked' ? el.checked : Number(el.value);
    if (el.id === 'vol') settings.muted = false;
    save();
  };
  if (el.id === 'vol') el.onchange = uiTone;
}
save();
for (const el of document.querySelectorAll('.controls,.settings,.home,.close')) {
  el.onclick = () => {
    uiTone();
    if (el.classList.contains('home')) game.home();
    else if (el.classList.contains('close')) game.back();
    else showPanel(el.classList.contains('settings') ? 'settings' : 'controls');
  };
}
$('overlay').onclick = (e) => {
  if (e.target === $('overlay') && canDismiss()) game.back();
};
$('chooseMap').onclick = () => {
  uiTone();
  showPanel('maps');
  document.querySelector('.arena-card[aria-pressed="true"]').focus();
};
for (const card of document.querySelectorAll('.arena-card')) {
  card.onclick = () => {
    uiTone();
    settings.map = card.dataset.map;
    if (url.protocol !== 'file:' && url.searchParams.has('map')) {
      url.searchParams.set('map', settings.map);
      history.replaceState(null, '', url);
    }
    save();
    showPanel(null);
    $('begin').focus();
  };
}
$('begin').onclick = $('again').onclick = () => game.start();
$('resume').onclick = () => {
  uiTone();
  game.resume();
};
$('audio').onclick = () => {
  if (!settings.vol) {
    settings.vol = 68;
    $('vol').value = 68;
    settings.muted = false;
  } else settings.muted = !settings.muted;
  save();
  uiTone();
};
const fullscreen = () => document.fullscreenElement || document.webkitFullscreenElement;
function updateFull() {
  toolIcon('full', fullscreen() ? 'shrink' : 'expand', fullscreen() ? 'Exit fullscreen' : 'Enter fullscreen');
}
document.addEventListener('fullscreenchange', updateFull);
document.addEventListener('webkitfullscreenchange', updateFull);
$('full').onclick = async () => {
  uiTone();
  try {
    if (fullscreen()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else
      await (
        document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen
      ).call(document.documentElement);
    updateFull();
  } catch {
    error('This browser does not allow full screen here.');
  }
};
if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) show('full', false);
for (let i = 0; i < 34; i++) {
  const bit = document.createElement('i');
  bit.style.setProperty('--x', Math.random() * 93 + '%');
  bit.style.setProperty('--t', 5 + Math.random() * 6 + 's');
  bit.style.setProperty('--d', -Math.random() * 12 + 's');
  $('dust').append(bit);
}
