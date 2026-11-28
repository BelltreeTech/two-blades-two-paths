import { expect } from '@playwright/test';
import { captureFrame, openBook, sceneAt, test } from './reader-harness';
import { stagePose } from './playback-harness';
import { changedPixels } from './visible-pixels';
import { measureReadingContrast } from './readability';

const passages = [
  { id: 6, pose: .50, selector: '.cinematic-art' },
  { id: 13, pose: .39, selector: '.cinematic-art' },
  { id: 14, pose: .50, selector: '.cinematic-art' },
  { id: 15, pose: .45, selector: '.cinematic-art' },
  { id: 16, pose: .55, selector: '.cinematic-art' },
  { id: 17, pose: .70, selector: '.cinematic-art' },
  { id: 19, pose: .54, selector: '.cinematic-art' },
  { id: 20, pose: .64, selector: '.cinematic-art' },
];

test('new scenic effects reach the visible painting while the reader rests', async ({ page }, info) => {
  // Freeze before loading so screenshots sample one pose even on a slow runner.
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'));
  await openBook(page);
  for (const { id, pose, selector } of passages) {
    await test.step('Scene ' + id, async () => {
      const stage = sceneAt(page, id).locator('.portrait-stage');
      await stage.evaluate(art => art.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect.poll(async () => {
        await page.clock.runFor(16);
        return stage.getAttribute('data-playback');
      }).toBe('playing');
      await stage.evaluate(async art => {
        await Promise.all(Array.from(art.querySelectorAll('img[src]'), img => (img as HTMLImageElement).decode()));
      });
      const startY = await page.evaluate(() => scrollY);
      for (let i = 0; i < 160 && (await stagePose(stage)) < pose; i++) await page.clock.runFor(32);
      expect(await stagePose(stage)).toBeCloseTo(pose, 1);
      const art = await stage.boundingBox();
      const viewport = page.viewportSize()!;
      if (!art) throw Error('The painting must have a visible area');
      const x = Math.max(0, Math.ceil(art.x)), y = Math.max(0, Math.ceil(art.y));
      const width = Math.min(viewport.width, Math.floor(art.x + art.width)) - x;
      const height = Math.min(viewport.height, Math.floor(art.y + art.height)) - y;
      const clip = { x, y, width, height };
      // Compare exactly the same frame with and without the feature. A change
      // to an occluded or transparent layer cannot produce a passing count.
      if (info.project.name === 'iphone-webkit') {
        await captureFrame(page, 'iphone-' + String(id).padStart(2, '0') + '-motion');
      }
      const lit = await page.screenshot({ clip, scale: 'css' });
      const mask = await page.addStyleTag({ content: selector + '{display:none!important}' });
      let unlit: Buffer;
      try { unlit = await page.screenshot({ clip, scale: 'css' }); }
      finally { await mask.evaluate(node => node.parentNode?.removeChild(node)); }
      const changed = await changedPixels(page, lit, unlit, 14);
      expect(changed / (width * height), 'The optical effect visibly contributes to the portrait').toBeGreaterThan(.003);
      expect(await page.evaluate(() => scrollY)).toBe(startY);
    });
  }
});

test('the victory passage keeps its contrast at the beginning, middle and end of the light cue', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'));
  await openBook(page);
  const scene = sceneAt(page, 17);
  const stage = scene.locator('.portrait-stage');
  await stage.evaluate(art => art.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect.poll(async () => {
    await page.clock.runFor(16);
    return stage.getAttribute('data-playback');
  }).toBe('playing');
  const words = scene.locator('.beat-text').first();
  const position = await page.evaluate(() => scrollY);
  for (const target of [0, .57, 1]) {
    for (let frame = 0; frame < 170 && (await stagePose(stage)) < target; frame++) {
      await page.clock.runFor(32);
    }
    expect(await stagePose(stage)).toBeGreaterThanOrEqual(target);
    const contrast = await measureReadingContrast(page, words);
    expect(contrast.minimum, 'Rendered contrast at victory clock ' + target).toBeGreaterThanOrEqual(4.5);
    expect(await page.evaluate(() => scrollY)).toBe(position);
  }
});
