import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

// Drive the real controls with browser touch input and a manually stepped clock.
// No WebGL or bot timing is needed to detect even a single stray shot.
export async function checkSticks(page) {
  const { outputFiles } = await build({
    stdin: {
      contents: "import './src/style.css'; export { controls } from './src/controls.js';",
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    globalName: 'padTest',
    outdir: 'dist',
    loader: { '.webp': 'dataurl', '.woff2': 'dataurl' },
  });
  await page.setContent(await readFile(new URL('../src/page.html', import.meta.url), 'utf8'));
  for (const f of outputFiles) {
    if (f.path.endsWith('.js')) await page.addScriptTag({ content: f.text });
    else await page.addStyleTag({ content: f.text });
  }
  await page.evaluate(() => {
    const me = { yaw: 0, pitch: 0, ground: true, cool: 0 };
    const game = { match: { me }, view: { sway: 0 }, running: () => true, playing: () => true };
    const pad = window.padTest.controls(game, { sens: 7 });
    window.tick = () => ({ ...pad.step(1 / 120), yaw: me.yaw, pitch: me.pitch, scale: visualViewport.scale });
    document.querySelector('#home').hidden = document.querySelector('#tools').hidden = true;
    document.querySelector('#hud').hidden = false;
  });
  const session = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  const tick = () => page.evaluate(() => window.tick());
  const center = async (id, selector) => {
    const r = await page.locator(selector).boundingBox();
    return { id, x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  const neutral = await tick();
  const left = await center(1, '#stick'),
    right = await center(2, '#shoot');
  const forward = { ...left, y: left.y - 46 },
    upRight = { ...right, x: right.x + 37, y: right.y - 22 };
  await touch('touchStart', left, right);
  await touch('touchMove', forward, upRight);
  const first = await tick(),
    second = await tick();
  assert.ok(first.y > 0.99 && first.yaw < 0 && first.pitch > 0 && !first.fire);
  assert.ok(second.yaw < first.yaw && second.pitch > first.pitch && !second.zoom);
  // Drag back to center before lifting. This still isn't a tap.
  await touch('touchMove', forward, right);
  await touch('touchEnd', right);
  const release = await tick();
  assert.ok(release.y > 0.99 && !release.fire && release.yaw === second.yaw);
  await touch('touchStart', right);
  await touch('touchEnd', right);
  const shot = await tick();
  assert.ok(shot.y > 0.99 && shot.fire && !shot.zoom && shot.yaw === second.yaw);
  assert.equal((await tick()).fire, false);
  await touch('touchEnd');
  const still = await tick();
  assert.equal(still.y, 0);
  await touch('touchStart', left, right);
  await touch('touchMove', forward, upRight);
  await touch('touchCancel');
  assert.deepEqual(await tick(), still);
  // A second finger on a claimed stick cannot interrupt it or trigger a shot.
  const extra = { ...right, id: 5, x: right.x - 12 };
  await touch('touchStart', right);
  await touch('touchStart', extra);
  await touch('touchEnd', extra);
  assert.deepEqual(await tick(), still);
  assert.equal(await page.locator('#shoot.held').count(), 1);
  await page.waitForTimeout(320);
  await touch('touchEnd');
  assert.deepEqual(await tick(), still);
  // Tap, swipe and pinch on the arena. All should be ignored.
  await page.touchscreen.tap(420, 180);
  await page.touchscreen.tap(420, 180);
  await touch('touchStart', { id: 2, x: 555, y: 180 });
  await touch('touchMove', right);
  await touch('touchEnd');
  assert.deepEqual(await tick(), still);
  await touch('touchStart', { id: 3, x: 398, y: 180 }, { id: 4, x: 440, y: 180 });
  await touch('touchMove', { id: 3, x: 220, y: 150 }, { id: 4, x: 610, y: 210 });
  await touch('touchEnd');
  assert.deepEqual(await tick(), still);
  await page.tap('#scope');
  assert.deepEqual(await tick(), { ...still, zoom: true });
  await page.tap('#shoot');
  assert.deepEqual(await tick(), { ...still, fire: true, zoom: true });
  await page.tap('#scope');
  assert.deepEqual(await tick(), still);
  await touch('touchStart', left, right);
  await touch('touchMove', forward, upRight);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelectorAll('.held').length === 0);
  await touch('touchEnd');
  assert.deepEqual(await tick(), still);
  await page.setViewportSize({ width: 844, height: 390 });
  assert.equal(neutral.scale, 1);
  await session.detach();
  console.log('Dual sticks, aim release, tap fire, cancellation, pinch and zoom passed');
}
