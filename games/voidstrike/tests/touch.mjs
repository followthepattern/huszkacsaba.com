import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

// Drive the real controls with browser touch input and a manually stepped clock.
// No WebGL or bot timing is needed to detect even a single stray shot.
export async function checkTouch(page) {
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
  assert.equal(neutral.scale, 1);
  assert.equal(await page.locator('#shoot, #scope').count(), 0);
  const left = await center(1, '#stick');
  const right = { id: 2, x: 595, y: 145 };
  const forward = { ...left, y: left.y - 46 };
  const upRight = { ...right, x: right.x + 82, y: right.y - 36 };
  // Look and move at once. A stationary thumb should never keep turning.
  await touch('touchStart', left, right);
  await touch('touchMove', forward, upRight);
  const first = await tick();
  assert.ok(first.y > 0.99 && first.yaw < 0 && first.pitch > 0 && !first.fire && !first.zoom);
  assert.deepEqual(await tick(), first);
  await touch('touchMove', forward, right);
  await touch('touchEnd', right);
  const release = await tick();
  assert.ok(release.y > 0.99 && !release.fire);
  assert.ok(Math.abs(release.yaw) < 1e-6 && Math.abs(release.pitch) < 1e-6);
  // A tap while moving fires exactly once. Tiny thumb movements are tap jitter.
  await touch('touchStart', right);
  await touch('touchEnd', { ...right, x: right.x + 2 });
  assert.deepEqual(await tick(), { ...release, fire: true });
  assert.deepEqual(await tick(), release);
  await touch('touchEnd');
  const still = await tick();
  assert.equal(still.y, 0);
  // Repeated taps at different points, including the former zoom button.
  for (const [x, y] of [
    [443, 51],
    [672, 195],
    [672, 195],
    [798, 330],
  ]) {
    await page.touchscreen.tap(x, y);
    assert.deepEqual(await tick(), { ...still, fire: true });
    assert.deepEqual(await tick(), still);
  }
  await touch('touchStart', right);
  await page.waitForTimeout(320);
  await touch('touchEnd');
  assert.deepEqual(await tick(), still);
  // Touches starting on the left can't turn into aim or fire.
  await page.touchscreen.tap(345, 160);
  await touch('touchStart', { ...right, x: 300 });
  await touch('touchMove', right);
  await touch('touchEnd');
  assert.deepEqual(await tick(), still);
  // Pinches and cancellations must leave aim, fire and page zoom unchanged.
  await touch('touchStart', { id: 3, x: 398, y: 180 }, { id: 4, x: 440, y: 180 });
  await touch('touchMove', { id: 3, x: 220, y: 150 }, { id: 4, x: 610, y: 210 });
  await touch('touchEnd');
  assert.deepEqual(await tick(), still);
  await touch('touchStart', right, { ...right, id: 5, x: 720 });
  await touch('touchEnd');
  assert.deepEqual(await tick(), still);
  await touch('touchStart', left, right);
  await touch('touchMove', forward, upRight);
  const aiming = await tick();
  await touch('touchCancel');
  assert.deepEqual(await tick(), { ...aiming, y: 0 });
  // Once aiming, dragging past the middle stays captured until release.
  await touch('touchStart', right);
  await touch('touchMove', { ...right, x: 300 });
  const across = await tick();
  assert.ok(across.yaw > aiming.yaw && !across.fire && !across.zoom);
  await touch('touchEnd');
  assert.deepEqual(await tick(), across);
  await touch('touchStart', left, right);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelectorAll('.held').length === 0);
  await touch('touchEnd');
  assert.deepEqual(await tick(), across);
  await page.touchscreen.tap(335, 593);
  assert.deepEqual(await tick(), { ...across, fire: true });
  await page.setViewportSize({ width: 844, height: 390 });
  await session.detach();
  console.log('Right-half tap, direct drag, simultaneous movement, cancellation and zoom prevention passed');
}
