import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

await mkdir('test-results', { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage();
  const source = await readFile(new URL('../src/sound.js', import.meta.url), 'utf8');
  const clips = await page.evaluate(async (source) => {
    const { Sound } = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(source));
    const rate = 24000;
    const me = { id: 0, pos: { distanceTo: () => 0 } },
      target = { id: 1 };
    const clips = [];
    // Render identical initial pulses so the differences come from event layers only.
    window.AudioContext = class extends OfflineAudioContext {
      constructor() {
        super(1, rate, rate);
      }
      resume() {
        return Promise.resolve();
      }
    };
    for (const result of ['miss', 'body', 'frag', 'headshot', 'muted']) {
      let seed = 414;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const sound = new Sound({ vol: 68, muted: result === 'muted' });
      sound.unlock();
      sound.master.gain.setValueAtTime(0.68, 0);
      sound.event('shot', me, null, me);
      if (result !== 'miss') {
        target.health = result === 'body' ? 50 : 0;
        sound.event('hit', target, me, me);
        if (!target.health) sound.event('frag', target, me, me, result === 'headshot');
      }
      const data = (await sound.ctx.startRendering()).getChannelData(0);
      clips.push([...data]);
    }
    return clips;
  }, source);
  const energy = (arr) => Math.sqrt(arr.reduce((s, x) => s + x * x, 0) / arr.length);
  const diff = (a, b) => energy(a.map((x, i) => x - b[i]));
  for (const clip of clips.slice(0, 4)) {
    assert.ok(energy(clip.slice(0, 2400)) > 0.04, 'shot audible');
    assert.ok(Math.max(...clip.map(Math.abs)) < 1, 'no clipping');
    assert.ok(energy(clip.slice(-4800)) < 0.001, 'sound decays');
  }
  assert.ok(diff(clips[1], clips[0]) > 0.003);
  assert.ok(diff(clips[2], clips[1]) > 0.003);
  assert.ok(diff(clips[3], clips[2]) > 0.003);
  assert.equal(energy(clips[4]), 0);
  await writeFile('test-results/pulses.f32', new Float32Array(clips.slice(0, 4).flat()));
  console.log('Laser, body hit, frag, headshot and mute checks passed.');
} finally {
  await browser.close();
}
