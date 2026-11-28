import { expect, type Locator } from '@playwright/test';
import { test, openBook, oracle, sceneAt, visitScene, readAt, passageReadable, expectReadable, expectImageFailures, captureFrame } from './reader-harness';

test.describe('portrait discoveries', () => {
  test.beforeEach(async ({ page }, info) => {
    if (info.project.name === 'desktop-chromium') await page.setViewportSize({ width: 393, height: 852 });
  });

  test('native scrolling carries portraits and words together without snapping to a page', async ({ page, browserName }) => {
    await openBook(page);
    const scene = await visitScene(page, 6);
    const geometry = () => scene.evaluate(section => {
      const art = section.querySelector('.portrait-stage')!;
      const text = section.querySelector('.beat-text')!;
      return { y: scrollY, art: art.getBoundingClientRect().top, text: text.getBoundingClientRect().top,
        snap: [document.documentElement, document.body].map(el => getComputedStyle(el).scrollSnapType),
        mode: getComputedStyle(art).position };
    });
    const settle = () => page.evaluate(() => new Promise<void>(resolve => {
      let last = scrollY, repeated = 0;
      function frame() {
        repeated = Math.abs(scrollY - last) < .1 ? repeated + 1 : 0;
        last = scrollY;
        if (repeated >= 8) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }));
    const before = await geometry();
    expect(before.snap).toEqual(['none', 'none']);
    expect(['fixed', 'sticky']).not.toContain(before.mode);
    if (browserName === 'chromium') {
      await page.mouse.move(180, 400);
      await page.mouse.wheel(0, 147);
    } else {
      // Mobile WebKit exposes native hardware keyboard page scrolling through
      // Playwright, but rejects mouse.wheel. UIKit swipe QA is recorded separately.
      await page.keyboard.press('PageDown');
    }
    await expect.poll(async () => (await geometry()).y).toBeGreaterThan(before.y + 10);
    await settle();
    const after = await geometry();
    const delta = after.y - before.y;
    expect(Math.abs((before.art - after.art) - delta)).toBeLessThan(2);
    expect(Math.abs((before.text - after.text) - delta)).toBeLessThan(2);
    await page.waitForTimeout(250);
    expect((await geometry()).y).toBe(after.y);
    if (browserName === 'chromium') await page.mouse.wheel(0, -147);
    else await page.keyboard.press('PageUp');
    await expect.poll(async () => (await geometry()).y).toBeLessThan(after.y - 10);
    await settle();
    // Compare the same physical scroll position in both directions. Inertial
    // input devices need not travel an identical distance for the opposite stroke.
    await page.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), before.y);
    const back = await geometry();
    expect(Math.abs(back.art - before.art)).toBeLessThan(2);
    expect(Math.abs(back.text - before.text)).toBeLessThan(2);
    if (browserName === 'chromium') {
      // Chromium's device protocol supplies trusted touch input and native
      // panning. Dispatching DOM TouchEvents alone cannot scroll the browser.
      const touch = await page.context().newCDPSession(page);
      await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      async function swipe(from: number, to: number) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 152, y: from }] });
        for (let i = 1; i <= 8; i++) {
          await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 152, y: from + (to - from) * i / 8 }] });
          await page.waitForTimeout(24);
        }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await settle();
      }
      try {
        await swipe(530, 390);
        const upward = await geometry();
        expect(upward.y).toBeGreaterThan(back.y + 40);
        expect(Math.abs((back.art - upward.art) - (upward.y - back.y))).toBeLessThan(2);
        await swipe(390, 530);
        expect((await geometry()).y).toBeLessThan(upward.y - 40);
      } finally {
        await touch.detach();
      }
    }
  });

  test('a reader may pause at Mine’s question and reverse from Sako’s reply', async ({ page }) => {
    await openBook(page);
    const scene = await visitScene(page, 6);
    const question = scene.locator('[data-beat="1"] .beat-text');
    const reply = scene.locator('[data-beat="2"] .beat-text');
    const camera = scene.locator('.camera');
    await readAt(question);
    const whereAsked = await page.evaluate(() => scrollY);
    const replyTop = () => reply.evaluate(el => el.getBoundingClientRect().top);
    const originalReplyTop = await replyTop();
    await readAt(reply);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(whereAsked);
    expect(await replyTop()).toBeLessThan(originalReplyTop);
    await page.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), whereAsked);
    await expect.poll(() => passageReadable(question)).toBe(true);
    expect(await replyTop()).toBeCloseTo(originalReplyTop, 0);
    await scene.locator('.portrait-stage').evaluate(art => art.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const stage = scene.locator('.portrait-stage');
    const parked = await page.evaluate(() => scrollY);
    await expect(stage).toHaveAttribute('data-playback', 'complete');
    expect(await page.evaluate(() => scrollY)).toBe(parked);
    await readAt(question);
    expect(await page.evaluate(() => scrollY)).toBe(whereAsked);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const text of [question, reply, question]) await readAt(text);
    expect(await camera.evaluate(el => getComputedStyle(el).transform)).toBe('none');
    await expect(page.locator('canvas[data-running="true"]')).toHaveCount(0);
  });

  test('all nineteen neighboring scenes share the screen at their boundaries', async ({ page }, info) => {
    await openBook(page);
    const visibleContent = (scene: Locator) => scene.evaluate(section => {
      const inFrame = (r: DOMRect) => r.top < innerHeight - 8 && r.bottom > 8 && r.width > 10 && r.height > 0;
      const text = [...section.querySelectorAll('.beat-text, h2')].filter(e => {
        const r = e.getBoundingClientRect();
        return inFrame(r) && r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden';
      });
      const image = [...section.querySelectorAll('img')].filter(e => {
        if (!e.complete || !e.naturalWidth || !inFrame(e.getBoundingClientRect())) return false;
        for (let a: Element | null = e; a; a = a.parentElement) {
          const style = getComputedStyle(a);
          if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.1) return false;
        }
        return true;
      });
      return text.length + image.length;
    });
    for (let id = 2; id <= 20; id++) {
      await test.step('Join scenes ' + (id - 1) + ' and ' + id, async () => {
        const next = await visitScene(page, id);
        const previous = sceneAt(page, id - 1);
        await next.evaluate(section => {
          window.scrollBy({ top: section.getBoundingClientRect().top - innerHeight * .52, behavior: 'instant' });
          return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        });
        await expect.poll(() => visibleContent(previous)).toBeGreaterThan(0);
        await expect.poll(() => visibleContent(next)).toBeGreaterThan(0);
        const seam = await next.evaluate(section => {
          const prior = section.previousElementSibling!.getBoundingClientRect();
          return Math.abs(prior.bottom - section.getBoundingClientRect().top);
        });
        expect(seam).toBeLessThan(1);
        if (info.project.name === 'iphone-webkit') {
          const label = (n: number) => String(n).padStart(2, '0');
          await captureFrame(page, 'iphone-' + label(id - 1) + '-to-' + label(id));
        }
      });
    }
  });

  test('art recovers in place after both the full portrait and its preview return a temporary 503', async ({ page, baseURL }) => {
    const files = ['portrait/12.webp', 'portrait/preview/12.webp'].map(path => new URL(path, baseURL).href);
    expectImageFailures(page, files);
    const failed = new Set<string>();
    let available = false;
    await page.route(/\/portrait\/(?:preview\/)?12\.webp(?:\?.*)?$/, route => {
      if (available) return route.continue();
      const url = new URL(route.request().url());
      failed.add(url.origin + url.pathname);
      return route.fulfill({ status: 503, contentType: 'text/plain', headers: { 'cache-control': 'no-store' }, body: 'temporarily unavailable' });
    });
    await openBook(page);
    const scene = await visitScene(page, 12);
    await expectReadable(scene);
    await expect.poll(() => failed.size).toBe(2);
    const picture = scene.locator('.scene-image');
    await expect.poll(() => picture.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(0);
    expect(await scene.locator('.passage').textContent()).toBe(oracle.scenes[11].text);
    const initialScroll = await page.evaluate(() => scrollY);
    available = true;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => picture.evaluate((el: HTMLImageElement) =>
      el.naturalWidth > 0 && new URL(el.currentSrc).pathname)).toBe(new URL(files[0]).pathname);
    await picture.evaluate(async (el: HTMLImageElement) => { await el.decode(); });
    expect(await page.evaluate(() => scrollY)).toBe(initialScroll);
    expect(await scene.locator('.passage').textContent()).toBe(oracle.scenes[11].text);
    await expect.poll(() => passageReadable(scene.locator('[data-beat="1"] .beat-text'))).toBe(true);
  });

});
