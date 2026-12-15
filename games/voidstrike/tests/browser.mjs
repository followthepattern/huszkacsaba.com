import { checkTouch } from './touch.mjs';
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { mkdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

await mkdir('test-results', { recursive: true });
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1180, height: 720 } });
const errors = [];
const observe = (p) => {
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 320));
  });
  p.setDefaultTimeout(8500);
};
const sleep = (ms) => page.waitForTimeout(ms);
const snap = (name, p = page) => p.screenshot({ path: 'test-results/' + name + '.jpg', quality: 90 });
const visible = (selector) => page.locator(selector).waitFor({ state: 'visible' });
const url = process.env.GAME_URL || new URL('../index.html', import.meta.url).href;
// Drive the HUD with actual hit events at known times, independent of random bot aim.
async function checkDamage(p) {
  const { outputFiles } = await build({
    stdin: {
      contents: "export { Hud } from './src/hud.js'; export { Match, forward } from './src/sim.js';",
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    globalName: 'hudTest',
  });
  await p.addScriptTag({ content: outputFiles[0].text });
  const states = await p.evaluate(() => {
    const { Hud, Match, forward } = window.hudTest;
    const hud = new Hud();
    const match = new Match((...args) => hud.event(...args), { motion: true, skill: 0 });
    const bot = match.players[1];
    const body = () => match.fire(bot, forward(Math.PI, -0.027));
    const tick = (dt) => {
      hud.update(match, dt, null);
      const el = (id) => document.getElementById(id);
      return {
        hp: Number(el('health').textContent),
        trail: !el('hpTrail').hidden,
        loss: el('hpLoss').hidden ? '' : el('hpLoss').textContent,
        death: el('death').hidden ? '' : el('death').textContent,
      };
    };
    body();
    const first = tick(0.1);
    body();
    const second = tick(0.1);
    const dead = tick(0.4);
    match.spawn(match.me, 1);
    const fresh = tick(0);
    match.me.shield = 0;
    match.fire(bot, forward(Math.PI));
    const head = tick(0.4);
    match.spawn(match.me, 1);
    match.fire(match.me, forward(0, -0.027));
    tick(0.1);
    const bodyOnly = document.getElementById('notice').hidden;
    match.fire(match.me, forward(0, -0.027));
    tick(0.1);
    const bodyAward = document.getElementById('award').textContent;
    tick(1.2);
    const cleared = document.getElementById('notice').hidden;
    const keep = new Match((...args) => hud.event(...args), { motion: true, skill: 0, map: 'keep' });
    keep.die(keep.me, null);
    const lava = document.getElementById('death').textContent;
    const feed = document.querySelector('#feed div').textContent;
    return { first, second, dead, fresh, head, bodyOnly, bodyAward, cleared, lava, feed };
  });
  assert.ok(states.first.hp < 100 && states.first.hp > 50 && states.first.trail);
  assert.equal(states.first.loss, '−50 HP');
  assert.ok(states.second.hp < states.first.hp);
  assert.equal(states.second.loss, '−100 HP');
  assert.equal(states.dead.hp, 0);
  assert.equal(states.dead.death, 'Eliminated by Vex');
  assert.deepEqual(states.fresh, { hp: 100, trail: false, loss: '', death: '' });
  assert.equal(states.head.death, 'Headshot by Vex');
  assert.equal(states.head.hp, 0);
  assert.ok(states.bodyOnly && states.cleared);
  assert.equal(states.bodyAward, '+1 Frag');
  assert.equal(states.lava, 'Fell into lava');
  assert.equal(states.feed, 'You fell into lava');
}
try {
  observe(page);
  await page.setContent(await readFile(new URL('../src/page.html', import.meta.url), 'utf8'));
  await checkDamage(page);
  await page.goto(url);
  await snap('title');
  await page.click('#audio');
  assert.equal(await page.getAttribute('#audio', 'title'), 'Enable audio');
  await page.click('#audio');
  await page.click('#home .controls');
  await visible('#controls');
  await page.keyboard.press('Escape');
  await page.click('#home .settings');
  assert.equal(await page.inputValue('#fov'), '100');
  await page.selectOption('#skill', '0');
  await snap('settings');
  await page.click('#settings .close');
  await page.click('#begin');
  await visible('#intro');
  await sleep(220);
  await snap('intro');
  console.log('Pointer lock:', await page.evaluate(() => document.pointerLockElement?.id));
  await page.mouse.down();
  await visible('#hud');
  await sleep(120);
  await page.mouse.up();
  await snap('firstshot');
  assert.equal(await page.innerText('#myPoints'), '1');
  assert.equal(await page.textContent('#notice.critical #award'), '+1 Headshot');
  await page.keyboard.down('w');
  await sleep(420);
  await page.keyboard.down('Space');
  await sleep(270);
  await snap('jump');
  await page.keyboard.up('Space');
  await page.keyboard.up('w');
  await page.keyboard.down('Tab');
  await visible('#board');
  await snap('score');
  await page.keyboard.up('Tab');
  await page.keyboard.press('p');
  await visible('#pause');
  await snap('pause');
  await page.click('#pause .settings');
  await page.selectOption('#skill', '1');
  await page.click('#settings .close');
  await page.click('#resume');
  await sleep(400);
  await page.keyboard.down('ArrowLeft');
  await sleep(470);
  await page.keyboard.up('ArrowLeft');
  await page.mouse.down();
  await sleep(860);
  await snap('match');
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await visible('#pause');
  await page.click('#pause .home');
  await visible('#home');
  await page.reload();
  await page.click('#home .settings');
  assert.equal(await page.inputValue('#skill'), '1');
  await page.click('#settings .close');
  await page.click('#begin');
  await page.keyboard.press('f');
  await visible('#hud');
  await sleep(750);
  await snap('restart');
  await page.keyboard.press('p');
  await page.click('#pause .home');
  await page.click('#chooseMap');
  await visible('#maps');
  await snap('arenas');
  assert.equal(await page.getAttribute('.arena-card[aria-pressed=true]', 'data-map'), 'sky');
  await page.keyboard.press('Escape');
  await page.click('#chooseMap');
  await page.click('[data-map="keep"]');
  await page.reload();
  assert.equal(await page.textContent('#home .map-name'), 'Ember Keep');
  for (const [id, name] of [
    ['keep', 'Ember Keep'],
    ['sky', 'Sky Circuit'],
    ['keep', 'Ember Keep'],
  ]) {
    await page.click('#chooseMap');
    await page.click('[data-map="' + id + '"]');
    await page.click('#begin');
    await visible('#intro');
    assert.equal(await page.textContent('#intro .map-name'), name);
    await page.keyboard.press('f');
    await visible('#hud');
    await sleep(180);
    await snap('play-' + id);
    await page.keyboard.down('Tab');
    await visible('#board');
    assert.equal(await page.textContent('#verdict'), name);
    await page.keyboard.up('Tab');
    await page.keyboard.press('p');
    await page.click('#pause .home');
  }
  const direct = new URL(url);
  for (const [id, name] of [
    ['sky', 'Sky Circuit'],
    ['keep', 'Ember Keep'],
    ['missing', 'Sky Circuit'],
  ]) {
    direct.searchParams.set('map', id);
    await page.goto(direct.href);
    assert.equal(await page.textContent('#home .map-name'), name);
  }
  await page.close();
  console.log('Desktop game flow completed');
  const mobile = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  });
  observe(mobile);
  await checkTouch(mobile);
  await mobile.goto(url);
  assert.equal(await mobile.inputValue('#fov'), '86');
  await snap('landscape', mobile);
  await mobile.setViewportSize({ width: 390, height: 844 });
  await snap('phone', mobile);
  await mobile.tap('#chooseMap');
  await snap('arenas-phone', mobile);
  await mobile.setViewportSize({ width: 844, height: 390 });
  await snap('arenas-landscape', mobile);
  await mobile.tap('[data-map="keep"]');
  assert.equal(await mobile.textContent('#home .map-name'), 'Ember Keep');
  await mobile.tap('#begin');
  await mobile.tap('#world');
  await mobile.waitForSelector('#hud');
  await mobile.touchscreen.tap(675, 195);
  await mobile.waitForSelector('#notice.critical');
  assert.equal(await mobile.innerText('#myPoints'), '1');
  await mobile.tap('#leap');
  await mobile.waitForTimeout(140);
  await snap('touch', mobile);
  assert.equal(await mobile.locator('#shoot, #scope').count(), 0);
  const session = await mobile.context().newCDPSession(mobile);
  const gesture = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  await gesture('touchStart', { id: 1, x: 151, y: 294 }, { id: 2, x: 661, y: 247 });
  await gesture('touchMove', { id: 1, x: 151, y: 256 }, { id: 2, x: 696, y: 256 });
  assert.equal(await mobile.locator('.guide.held').count(), 2);
  await snap('touch-drag', mobile);
  await gesture('touchEnd');
  assert.equal(await mobile.locator('.guide.held').count(), 0);
  await session.detach();
  await mobile.setViewportSize({ width: 390, height: 844 });
  await snap('touch-portrait', mobile);
  await mobile.setViewportSize({ width: 844, height: 390 });
  await mobile.touchscreen.tap(740, 233);
  await mobile.touchscreen.tap(740, 233);
  assert.equal(await mobile.evaluate(() => visualViewport.scale), 1);
  await mobile.tap('#tpause');
  await mobile.waitForSelector('#pause', { state: 'visible' });
  await mobile.tap('#pause .controls');
  await snap('help', mobile);
  console.log('Touch game flow completed');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
