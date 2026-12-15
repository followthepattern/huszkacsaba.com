import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

await mkdir('test-results', { recursive: true });
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 720, height: 460 } });
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.error(e.message);
});
try {
  await page.goto(process.env.GAME_URL || new URL('../index.html', import.meta.url).href);
  const arena = await page.getAttribute('#world', 'aria-label');
  await page.click('#home .settings');
  await page.selectOption('#skill', '2');
  await page.uncheck('#motion');
  await page.click('#settings .close');
  await page.click('#begin');
  await page.waitForSelector('#hud');
  await page.mouse.down();
  const start = Date.now();
  await page.waitForSelector('#results', { state: 'visible', timeout: 220000 });
  await page.mouse.up();
  console.log(
    'Round complete in ' + Math.round((Date.now() - start) / 1000) + 's',
    await page.innerText('#board')
  );
  assert.equal(await page.innerText('tbody tr:first-child td:nth-child(2)'), '15');
  await page.screenshot({ path: 'test-results/end.jpg' });
  const home = await page.locator('#board .home').boundingBox();
  assert.ok(home.y + home.height <= 460);
  await page.click('#again');
  await page.waitForSelector('#hud');
  assert.equal(await page.getAttribute('#world', 'aria-label'), arena);
  assert.equal(await page.innerText('#myPoints'), '0');
  assert.equal(await page.innerText('#theirPoints'), '0');
  assert.equal(await page.innerText('#health'), '100');
  assert.deepEqual(errors, []);
  console.log('Replay reset scores and health.');
} finally {
  await browser.close();
}
