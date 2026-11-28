import { enterPainting } from './playback-harness';
import { expect, type Response } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { measureReadingContrast } from './readability';
import { test, type StoryPage, screenshots, deployPath, secondBeat, oracle, openBook, sceneAt, visitScene, readAt, expectReadable, passageReadable, expectNoOverflow, captureFrame } from './reader-harness';

function sha256(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex');
}

test('the whole opening sentence fits above phone browser chrome without scrolling', async ({ page }) => {
  // iPhone 16 Safari Simulator reports its expanded glass controls at y=769.
  // Reserve 62 px above and 90 below the web view, plus 12 px breathing room.
  const height = 852 - 62 - 90;
  await page.setViewportSize({ width: 393, height });
  await openBook(page);
  const firstSentence = oracle.scenes[0].text.slice(0, oracle.scenes[0].text.indexOf('.') + 1);
  const lines = await sceneAt(page, 1).locator('.beat-text').evaluate((paragraph, sentence) => {
    const node = paragraph.firstChild!;
    if (!node.textContent?.startsWith(sentence)) throw new Error('Opening sentence differs from the storyboard');
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, sentence.length);
    return [...range.getClientRects()].map(rect => ({ top: rect.top, bottom: rect.bottom }));
  }, firstSentence);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) {
    expect(line.top).toBeGreaterThanOrEqual(0);
    expect(line.bottom).toBeLessThanOrEqual(height - 12);
  }
  const title = sceneAt(page, 1).locator('h1');
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  const bounds = await title.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(394);
  const coverClearance = await sceneAt(page, 1).evaluate(scene => {
    // Sako is the higher traveler on the approved cover plate. Her head
    // starts just below 37% of the picture, below the valley ridge.
    const art = scene.querySelector('.scene-image')!.getBoundingClientRect();
    const subtitle = scene.querySelector('.subtitle')!.getBoundingClientRect();
    return art.top + art.height * .37 - subtitle.bottom;
  });
  expect(coverClearance, 'Enlarged title and subtitle stay above the two travelers').toBeGreaterThan(0);
  await expectNoOverflow(page);
});

test('twenty illustrations and passages match the storyboard in the production reader', async ({ page }, info) => {
  // Decoding and sampling all 27 composed text frames can exceed 90 s on iPad WebKit in CI.
  test.setTimeout(180_000);
  const deviceName = info.project.name.split('-')[0];
  const resources = new Map<string, Response>();
  const measurements: Array<{ scene: number; beat: number } & Awaited<ReturnType<typeof measureReadingContrast>>> = [];
  page.on('response', response => { if (/^https?:/.test(response.url())) resources.set(response.url(), response); });
  await openBook(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('main')).toHaveCount(1);
  const story = JSON.parse(await readFile('src/data/story.json', 'utf8'));
  expect(story.title).toBe(oracle.title);
  expect(story.scenes.map(({ id, text, beats, effect, score }: StoryPage) => ({ id, text, beats, effect, score }))).toEqual(oracle.scenes);
  const paragraphs = await page.locator('.passage').allTextContents();
  expect(paragraphs).toEqual(oracle.scenes.map(scene => scene.text));
  const words = paragraphs.flatMap(text => text.match(/\b\w+(?:[’'-]\w+)*\b/g) ?? []);
  expect(words).toHaveLength(594);
  expect(oracle.scenes.map(scene => scene.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(oracle.title, { ignoreCase: true });
  await captureFrame(page, deviceName + '-landing');

  // Late scenes should not already have fetched every original at initial load.
  expect([...resources.keys()].filter(url => url.includes('/portrait/')).length).toBeLessThan(20);
  for (const source of oracle.scenes) {
    await test.step('Read storyboard page ' + source.id, async () => {
      const scene = await visitScene(page, source.id);
      const passage = scene.locator('.passage');
      expect(await passage.textContent(), 'The original text appears once, verbatim and in order').toBe(source.text);
      const beatStart = secondBeat.get(source.id);
      if (beatStart) {
        const boundary = source.text.indexOf(beatStart);
        expect(boundary).toBeGreaterThan(0);
        const beats = passage.locator('[data-beat] .beat-text');
        await expect(beats).toHaveCount(2);
        await expect(beats.nth(0)).toHaveText(source.text.slice(0, boundary).trimEnd());
        await expect(beats.nth(1)).toHaveText(source.text.slice(boundary));
        await readAt(beats.nth(0));
      } else {
        await readAt(passage);
      }
      const mainImage = scene.locator('img.scene-image');
      await expect(mainImage).toHaveAttribute('src', /\.webp$/);
      const asset = await mainImage.evaluate(async (element: HTMLImageElement) => {
        await element.decode();
        return { width: element.naturalWidth, height: element.naturalHeight, url: element.currentSrc, alt: element.alt };
      });
      expect(asset.height, 'The primary composition is vertical on every screen').toBeGreaterThan(asset.width);
      expect(asset.width).toBeGreaterThanOrEqual(393);
      expect(asset.alt.trim()).not.toBe('');
      await expect(scene.getByRole('img', { name: asset.alt, exact: true })).toHaveCount(1);
      expect(await passage.evaluate(el => getComputedStyle(el).userSelect)).not.toBe('none');
      const publicFile = 'portrait/' + String(source.id).padStart(2, '0') + '.webp';
      expect(new URL(asset.url).pathname).toBe(deployPath + publicFile);
      const served = resources.get(asset.url)!;
      expect(served.headers()['content-type']).toMatch(/^image\/webp\b/);
      expect(sha256(await served.body())).toBe(sha256(await readFile(path.join('public', publicFile))));
      await expectNoOverflow(page);
      const name = deviceName === 'desktop' && source.id === 1 ? 'desktop-opening' : deviceName + '-' + String(source.id).padStart(2, '0');
      await captureFrame(page, name);
      if (info.project.name === 'iphone-webkit') {
        await mainImage.evaluate(img => img.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await captureFrame(page, name + '-painting');
        await readAt(passage.locator('[data-beat="1"] .beat-text'));
      }
      const firstContrast = await measureReadingContrast(page, passage.locator('[data-beat="1"] .beat-text'));
      measurements.push({ scene: source.id, beat: 1, ...firstContrast });
      expect(firstContrast.minimum, 'Visible text against the actual background on scene ' + source.id).toBeGreaterThanOrEqual(4.5);
      if (beatStart) {
        const answer = passage.locator('[data-beat="2"] .beat-text');
        await readAt(answer);
        await captureFrame(page, deviceName + '-' + String(source.id).padStart(2, '0') + '-answer');
        const result = await measureReadingContrast(page, answer);
        measurements.push({ scene: source.id, beat: 2, ...result });
        expect(result.minimum, 'Answer text against the actual background on scene ' + source.id).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
  expect(measurements).toHaveLength(27);
  await writeFile(path.join(screenshots, deviceName + '-reading-contrast.json'), JSON.stringify(measurements, null, 2) + '\n');
  expect([...resources.keys()].filter(url => new URL(url).pathname.includes('/art/'))).toEqual([]);

  const fonts = await page.evaluate(() => [...document.fonts]
    .filter(face => face.status === 'loaded').map(face => face.family.replace(/['"]/g, '')));
  for (const name of ['Cormorant Garamond', 'Cinzel', 'Lora']) {
    expect(fonts, 'Loaded, locally served book faces').toContain(name);
  }
  const base = new URL(page.url());
  const fetched = [...resources.entries()].filter(([url]) => /^https?:/.test(url));
  expect(fetched.filter(([url]) => {
    const parsed = new URL(url);
    return parsed.origin !== base.origin || !parsed.pathname.startsWith(base.pathname);
  }), 'Every production resource resolves under the deployment path').toEqual([]);
  for (const [url, response] of fetched) {
    if (new URL(url).pathname.endsWith('.woff2')) expect(response.headers()['content-type']).toMatch(/font|woff|octet-stream/i);
  }
});

test('fast forward, reverse and changing screen height leave the story readable', async ({ page }) => {
  await openBook(page);
  const view = page.viewportSize()!;
  for (const id of [20, 13, 4, 1, 16]) {
    await expectReadable(await visitScene(page, id));
  }
  const oldScroll = await page.evaluate(() => window.scrollY);
  await page.setViewportSize({ width: view.width, height: view.height - 100 });
  await expectReadable(await visitScene(page, 16));
  await expectNoOverflow(page);
  await page.setViewportSize(view);
  await expectReadable(await visitScene(page, 1));
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(oldScroll);

  // Readers can enlarge their default size. A long paragraph may need normal
  // vertical scrolling, but must stay inside its scene without lateral overflow.
  const longScene = sceneAt(page, 17);
  const originalSize = await longScene.locator('.passage').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await visitScene(page, 17);
  const geometry = await longScene.evaluate(el => {
    const body = el.querySelector('.passage')!;
    const text = body.getBoundingClientRect();
    const section = el.getBoundingClientRect();
    return { font: parseFloat(getComputedStyle(body).fontSize), contained: text.top >= section.top - 1 && text.bottom <= section.bottom + 1 };
  });
  expect(geometry.font).toBeGreaterThan(originalSize);
  expect(geometry.contained).toBe(true);
  await expectNoOverflow(page);

  // A responsive rem/vw formula need not double every computed size when the
  // root changes. Also exercise the long passage at a measured 200% body size.
  const passage = longScene.locator('.passage');
  const edges = await passage.evaluate((el: HTMLElement, original) => {
    el.style.fontSize = 2 * original + 'px';
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const lines: DOMRect[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      lines.push(...[...range.getClientRects()].filter(line => line.width && line.height));
    }
    return { font: parseFloat(getComputedStyle(el).fontSize), count: lines.length,
      inside: lines.every(line => line.left >= -1 && line.right <= innerWidth + 1),
      first: lines[0].top + scrollY, last: lines[lines.length - 1].bottom + scrollY };
  }, originalSize);
  expect(edges.font).toBeCloseTo(2 * originalSize, 2);
  expect(edges.count).toBeGreaterThan(1);
  expect(edges.inside).toBe(true);
  for (const printedY of [edges.first, edges.last]) {
    const visible = await page.evaluate(y => {
      scrollTo({ top: y - innerHeight / 2, behavior: 'instant' });
      return y - scrollY >= 0 && y - scrollY <= innerHeight;
    }, printedY);
    expect(visible).toBe(true);
  }
  expect(await passage.textContent()).toBe(oracle.scenes[16].text);
  await expectNoOverflow(page);
});

test('the active camera moves while the reader rests and releases distant artwork', async ({ page }) => {
  await openBook(page);
  const scene = sceneAt(page, 6);
  const stage = await enterPainting(page, 6);
  const camera = stage.locator('.camera');
  const transform = () => camera.evaluate(element => getComputedStyle(element).transform);
  const first = await transform();
  const y = await page.evaluate(() => scrollY);
  await expect.poll(transform).not.toBe(first);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  await expectReadable(await visitScene(page, 17));
  await expect(scene.locator('img.scene-image')).not.toHaveAttribute('src', /.+/);
  await expectReadable(await visitScene(page, 6));
  await expect(scene.locator('img.scene-image')).toHaveAttribute('src', /\.webp$/);
});

test('rotating the reading strip preserves the same passage and vertical artwork', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await openBook(page);
  const scene = await visitScene(page, 17);
  await readAt(scene.locator('[data-beat="1"] .beat-text'));
  for (const [width, height] of [[852, 393], [393, 852]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => scene.locator('.scene-image').evaluate((image: HTMLImageElement) =>
      image.naturalWidth > 0 && new URL(image.currentSrc).pathname)).toBe(deployPath + 'portrait/17.webp');
    await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', '17');
    expect(await scene.locator('.passage').textContent()).toBe(oracle.scenes[16].text);
    await expectNoOverflow(page);
  }
  await expect.poll(() => passageReadable(scene.locator('[data-beat="1"] .beat-text'))).toBe(true);
});

test('live motion preference stops particles and permits rereading in both directions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openBook(page);
  const active = page.locator('canvas[data-running="true"]');
  await enterPainting(page, 1);
  await expect.poll(() => active.count()).toBeGreaterThan(0);
  await expectReadable(await visitScene(page, 8));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(active).toHaveCount(0);
  for (const id of [9, 7, 20, 1]) await expectReadable(await visitScene(page, id));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await enterPainting(page, 1);
  await expect.poll(() => active.count()).toBeGreaterThan(0);
  await expectReadable(await visitScene(page, 4));
});

test('a reader with no 2D canvas can still reach and read the ending', async ({ page }) => {
  await page.addInitScript(() => {
    const nativeGetContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type === '2d') return null;
        return Reflect.apply(nativeGetContext, this, [type, ...args]);
      },
    });
  });
  await openBook(page);
  const last = await visitScene(page, 20);
  await expect(last.locator('.passage')).toHaveText(oracle.scenes[19].text);
  await expectReadable(last);
});
