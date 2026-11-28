import { expect } from '@playwright/test';
import { expectImageFailures, openBook, oracle, sceneAt, test, visitScene } from './reader-harness';

const portrait = { width: 393, height: 852 };
const landscape = { width: 852, height: 393 };

test('rotating at the tournament victory keeps the same reading beat within the continuous strip', async ({ page }) => {
  await page.setViewportSize(landscape);
  await openBook(page);
  const scene = await visitScene(page, 17);
  const second = scene.locator('[data-beat="2"] .beat-text');
  const position = () => second.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return (rect.top + rect.height / 2) / innerHeight;
  });
  await second.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect.poll(position).toBeCloseTo(.5, 2);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  for (const viewport of [portrait, landscape, portrait]) {
    await page.setViewportSize(viewport);
    await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', '17');
    await expect(second).toHaveCount(1);
    await expect.poll(async () => Math.abs(await position() - .5)).toBeLessThan(.035);
    await expect(scene.locator('.scene-image')).toHaveAttribute('src', /\/portrait\/17\.webp$/);
  }
});

test('a recovered full portrait re-enables the camera and effects', async ({ page, baseURL }) => {
  await page.setViewportSize(portrait);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expectImageFailures(page, [new URL('portrait/11.webp', baseURL).href]);
  let recovered = false;
  await page.route(/\/portrait\/11\.webp(?:\?.*)?$/, route => recovered ? route.continue() : route.fulfill({ status: 503, body: 'temporarily unavailable' }));
  await openBook(page);
  const scene = await visitScene(page, 11);
  const image = scene.locator('.scene-image');
  await expect(image).toHaveAttribute('data-fallback', 'true');
  await expect(image).toHaveAttribute('src', /\/portrait\/preview\/11\.webp$/);
  expect(await image.evaluate(async (el: HTMLImageElement) => { await el.decode(); return el.naturalWidth; })).toBe(360);
  recovered = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(image).toHaveAttribute('data-fallback', 'false');
  await image.evaluate((el: HTMLImageElement) => el.decode());
  await scene.locator('.portrait-stage').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(scene.locator('.portrait-stage')).toHaveAttribute('data-playback', 'playing');
  const camera = scene.locator('.camera');
  const transform = () => camera.evaluate(node => getComputedStyle(node).transform);
  const entry = await transform();
  await expect.poll(transform).not.toBe(entry);
  await expect(scene.locator('.cinematic-art')).toBeAttached();
  await expect(scene.locator('.portrait-stage')).toHaveAttribute('data-playback', 'complete');
});

test('a transient 503 while online recovers in place and a persistent failure has a bounded retry', async ({ page, baseURL }) => {
  await page.setViewportSize(portrait);
  const failures = [12, 19].flatMap(id => ['portrait', 'portrait/preview'].map(folder => new URL(`${folder}/${id}.webp`, baseURL).href));
  expectImageFailures(page, failures);
  const attempts = new Map<string, Set<string>>();
  const requestCounts = new Map<string, number>();
  let recovered = false;
  await page.route(/\/portrait\/(?:preview\/)?(?:12|19)\.webp(?:\?.*)?$/, route => {
    const url = new URL(route.request().url());
    requestCounts.set(url.pathname, (requestCounts.get(url.pathname) ?? 0) + 1);
    const versions = attempts.get(url.pathname) ?? new Set<string>();
    versions.add(url.search); attempts.set(url.pathname, versions);
    if (url.pathname.endsWith('/12.webp') && recovered) return route.continue();
    return route.fulfill({ status: 503, body: 'temporarily unavailable' });
  });
  const versions = (file: string) => attempts.get(new URL(file, baseURL).pathname)?.size ?? 0;
  await openBook(page);
  const scene = await visitScene(page, 12);
  const picture = scene.locator('.scene-image');
  await expect.poll(() => versions('portrait/preview/12.webp')).toBe(1);
  const y = await page.evaluate(() => scrollY);
  expect(await page.evaluate(() => navigator.onLine)).toBe(true);
  recovered = true;
  // An HTTP 503 does not change navigator.onLine or dispatch an online event.
  await expect.poll(() => picture.evaluate((el: HTMLImageElement) => el.naturalWidth > 0 && el.currentSrc.includes('/portrait/12.webp'))).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  expect(await scene.locator('.passage').textContent()).toBe(oracle.scenes[11].text);
  expect(versions('portrait/19.webp')).toBe(0);
  const end = await visitScene(page, 19);
  await expect.poll(() => versions('portrait/preview/19.webp')).toBe(2);
  await expect(end.locator('.scene-image')).not.toHaveAttribute('src');
  const requestsForScene = () => ['portrait/19.webp', 'portrait/preview/19.webp']
    .map(file => requestCounts.get(new URL(file, baseURL).pathname) ?? 0);
  const settledCounts = requestsForScene();
  expect(settledCounts, 'One initial request and one automatic retry per image').toEqual([2, 2]);
  // Stay with the still-failing illustration across two more retry windows.
  await page.waitForTimeout(3000);
  expect(requestsForScene()).toEqual(settledCounts);
  expect(versions('portrait/19.webp')).toBe(2);
  expect(versions('portrait/preview/19.webp')).toBe(2);
  expect(await end.locator('.passage').textContent()).toBe(oracle.scenes[18].text);
});

test('resizing only the window height keeps the broad-screen reading column on the same paragraph', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openBook(page);
  const passage = page.locator('[data-scene="17"] .beat-text').first();
  await passage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', '17');
  for (const height of [650, 900]) {
    await page.setViewportSize({ width: 1440, height });
    await expect.poll(() => passage.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return Math.abs((rect.top + rect.bottom) / 2 - innerHeight / 2);
    })).toBeLessThan(5);
  }
});

test('an explicit scroll during reflow takes the reader to the requested paragraph', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await openBook(page);
  const first = page.locator('#scene-01 .beat-text');
  await first.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
    document.querySelector('#scene-17 .beat-text')!.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', '17');
  await expect.poll(() => page.locator('#scene-17 .beat-text').first().evaluate(el => {
    const bounds = el.getBoundingClientRect();
    return Math.abs((bounds.top + bounds.bottom - innerHeight) / 2);
  })).toBeLessThan(3);
});

test('a reader can reach a new passage offline and recover its full portrait on reconnection', async ({ page, context, baseURL }) => {
  await openBook(page);
  // These are the local art resources the reader can enter while offline.
  const unreachable = oracle.scenes.flatMap(({ id }) => ['portrait', 'portrait/preview', 'atmosphere']
    .map(folder => new URL(folder + '/' + String(id).padStart(2, '0') + '.webp', baseURL).href));
  for (const name of ['high-valley', 'tea-garden', 'tournament-gate', 'open-court', 'verdict',
    'home-valley', 'pavilion-silk', 'cherry-bough', 'river-egrets', 'first-bell', 'second-echo',
    'water-answer', 'level-rally', 'deciding-moment', 'opening-stare', 'rally-approach', 'last-passage']) {
    unreachable.push(new URL('cinema/' + name + '.webp', baseURL).href);
  }
  expectImageFailures(page, unreachable);
  await context.setOffline(true);
  try {
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
    const scene = await visitScene(page, 17);
    const image = scene.locator('.scene-image');
    const text = scene.locator('.beat-text').first();
    await text.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(image).toHaveAttribute('data-fallback', 'true');
    expect(await scene.locator('.passage').textContent()).toBe(oracle.scenes[16].text);
    const y = await page.evaluate(() => scrollY);
    await context.setOffline(false);
    await expect.poll(() => image.evaluate(async (el: HTMLImageElement) => {
      try { await el.decode(); } catch { return false; }
      return new URL(el.currentSrc).pathname.endsWith('/portrait/17.webp') && el.naturalWidth >= 393;
    })).toBe(true);
    expect(await page.evaluate(() => scrollY)).toBe(y);
  } finally {
    await context.setOffline(false);
  }
});
