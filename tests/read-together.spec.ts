import { expect } from '@playwright/test';
import { test, openBook, oracle, secondBeat, visitScene, passageReadable, readAt } from './reader-harness';

declare global {
  interface Window {
    __audioCalls?: string[];
  }
}

test('opening the story immediately supports silent, human-led reading at every reading position', async ({ page }) => {
  await page.addInitScript(() => {
    const calls: string[] = [];
    window.__audioCalls = calls;
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true, value: class { constructor(public text: string) {} },
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true, value: { getVoices: () => [], speak: () => calls.push('speak') },
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true, value: { getUserMedia: async () => { calls.push('microphone'); return new MediaStream(); } },
    });
    Object.defineProperty(window, 'MediaRecorder', {
      configurable: true, value: class { constructor() { calls.push('recorder'); } },
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true, value(this: HTMLMediaElement) {
        if (!this.muted && this.volume > 0) calls.push('audible media');
        return Promise.resolve();
      },
    });
  });
  await openBook(page);
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: '読み聞かせの操作' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  let positions = 0;
  for (const source of oracle.scenes) {
    const scene = await visitScene(page, source.id);
    const texts = scene.locator('.beat-text');
    const count = secondBeat.has(source.id) ? 2 : 1;
    await expect(texts).toHaveCount(count);
    for (let beat = 0; beat < count; beat++) {
      await readAt(texts.nth(beat));
      expect(await passageReadable(texts.nth(beat))).toBe(true);
      positions++;
    }
  }
  expect(positions).toBe(27);
  expect(await page.evaluate(() => window.__audioCalls)).toEqual([]);
});

test('the human reader can pause, discover and reread both beats in the seven two-beat scenes', async ({ page }, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: undefined });
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined });
  });
  await page.clock.install();
  const viewports = info.project.name === 'desktop-chromium'
    ? [page.viewportSize()!, { width: 1920, height: 1080 }, { width: 393, height: 852 }]
    : [page.viewportSize()!];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    // Start this reading session at its own width before choosing a passage.
    await openBook(page);
    for (const id of secondBeat.keys()) {
      await test.step(`Pause at scene ${id} in ${viewport.width}×${viewport.height}`, async () => {
        const scene = await visitScene(page, id);
        const first = scene.locator('[data-beat="1"] .beat-text');
        const answer = scene.locator('[data-beat="2"] .beat-text');
        const answerClearance = () => answer.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects()[0].top - innerHeight;
        });
        await readAt(first);
        const start = await page.evaluate(() => scrollY);
        // The reply follows immediately in native flow. A stopped reader may see
        // both beats on a tall display; time alone must never move or hide them.
        const originalAnswer = await answerClearance();
        const separation = await scene.evaluate(section => {
          const spans = section.querySelectorAll('.beat-text');
          const range = document.createRange();
          range.selectNodeContents(spans[0]);
          const first = range.getBoundingClientRect();
          range.selectNodeContents(spans[1]);
          return range.getBoundingClientRect().top - first.bottom;
        });
        expect(separation).toBeGreaterThanOrEqual(-1);
        await page.clock.fastForward(90_000);
        expect(await page.evaluate(() => scrollY)).toBe(start);
        expect(await passageReadable(first)).toBe(true);
        expect(await answerClearance()).toBeCloseTo(originalAnswer, 0);

        const remaining = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY);
        await readAt(answer);
        const replyY = await page.evaluate(() => scrollY);
        if (remaining > 1) expect(replyY).toBeGreaterThan(start);
        else {
          // The last two paragraphs can already fit on the same display.
          // The native bottom limit must keep the ending readable at rest.
          expect(id).toBe(20);
          expect(Math.abs(replyY - start)).toBeLessThanOrEqual(1);
          expect(await passageReadable(answer)).toBe(true);
        }
        await readAt(first);
        expect(await page.evaluate(() => scrollY)).toBe(start);
        expect(await answerClearance()).toBeCloseTo(originalAnswer, 0);
      });
    }
  }
});

test('native text selection across an illustration preserves the original words', async ({ page, browserName }) => {
  await openBook(page);
  for (const [id, secondStarts] of secondBeat) {
    const scene = await visitScene(page, id);
    const original = oracle.scenes[id - 1].text;
    for (const crossIllustration of [false, true]) {
      await scene.evaluate((section, across) => {
        const parts = section.querySelectorAll('.beat-text');
        const first = document.createTreeWalker(parts[0], NodeFilter.SHOW_TEXT).nextNode() as Text;
        const contents = document.createTreeWalker(across ? parts[1] : parts[0], NodeFilter.SHOW_TEXT);
        let end = contents.nextNode() as Text;
        while (contents.nextNode()) end = contents.currentNode as Text;
        // Leave one character outside either end of the cross-picture selection.
        getSelection()!.setBaseAndExtent(first, across ? 1 : 0, end, end.length - (across ? 1 : 0));
      }, crossIllustration);
      const expected = crossIllustration ? original.slice(1, -1) : original.slice(0, original.indexOf(secondStarts)).trimEnd();
      if (browserName === 'webkit') {
        // Observe the trusted keyboard action inside this page to keep iPhone
        // and iPad workers independent of one another's host clipboard.
        const observed = await page.evaluateHandle(() => ({
          copied: new Promise<string>(resolve => {
            document.addEventListener('copy', event => {
              const text = event.isTrusted && !event.defaultPrevented ? String(getSelection()) : '';
              event.preventDefault();
              resolve(text);
            }, { once: true });
          }),
        }));
        try {
          await page.keyboard.press('ControlOrMeta+c');
          const copied = await observed.evaluate(event => event.copied);
          expect(copied.replace(/\r?\n/g, ' '), 'WebKit copy selection in scene ' + id).toBe(expected);
        } finally { await observed.dispose(); }
        continue;
      }
      await page.keyboard.press('ControlOrMeta+c');
      const sink = await page.evaluateHandle(() => {
        const field = document.body.appendChild(document.createElement('textarea'));
        field.focus({ preventScroll: true });
        return field;
      });
      await page.keyboard.press('ControlOrMeta+v');
      const pasted = await sink.evaluate(field => { const value = field.value; field.remove(); return value; });
      await sink.dispose();
      expect(pasted.replace(/\r?\n/g, ' '), 'Pasted story text from scene ' + id).toBe(expected);
    }
  }
});

test.describe('static edition', () => {
  test.use({ javaScriptEnabled: false });

  test('the accessible score, all twenty passages and linked art survive with JavaScript disabled', async ({ page }) => {
    await page.goto('./#scene-17');
    await expect(page).toHaveTitle('Two Blades, Two Paths — Beyond Number One');
    const paragraphs = page.locator('.passage');
    await expect(paragraphs).toHaveCount(20);
    expect(await paragraphs.allTextContents()).toEqual(oracle.scenes.map(scene => scene.text));
    await expect(page.locator('[data-score]')).toHaveCount(6);
    const victory = page.locator('#scene-17');
    await expect(victory.locator('[data-score]')).toHaveAccessibleName('Score: Sako 3, Mine 2');
    const art = victory.locator('.scene-image');
    await expect(art).toBeInViewport();
    await expect(art).toHaveAttribute('src', /portrait\/17\.webp$/);
    expect(await art.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      return img.naturalHeight > img.naturalWidth && img.naturalWidth >= 393;
    })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await expect(page.locator('#scene-01')).toHaveCount(1);
  });
});
