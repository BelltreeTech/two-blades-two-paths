import { expect } from '@playwright/test';
import { oracle, test } from './reader-harness';

test('nearby artwork waits for the cover or the reader’s first scroll', async ({ page, context }) => {
  const cover = /\/portrait\/01\.webp$/;
  let allowCover!: () => void;
  const hold = new Promise<void>(resolve => { allowCover = resolve; });
  await page.route(cover, async route => {
    await hold;
    await route.continue();
  });
  try {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.opening .passage')).toContainText('Between a quiet valley and a high mountain');
    await expect(page.locator('.opening img.scene-image')).toHaveAttribute('src',cover);
    expect(await page.locator('[data-scene="2"] .scene-image').getAttribute('src')).toBeNull();
    await page.evaluate(() => scrollBy({top:90,behavior:'instant'}));
    await expect(page.locator('[data-scene="2"] .scene-image')).toHaveAttribute('src', /\/portrait\/02\.webp$/);
  } finally {
    allowCover();
  }
  await page.locator('.opening img.scene-image').evaluate(img => (img as HTMLImageElement).decode());
  const fresh = await context.newPage();
  try {
    await fresh.goto(page.url());
    await fresh.locator('.opening .scene-image[src]').evaluate(img => (img as HTMLImageElement).decode());
    await expect(fresh.locator('[data-scene="2"] .scene-image')).toHaveAttribute('src', /\/portrait\/02\.webp$/);
    expect(await fresh.evaluate(() => scrollY)).toBe(0);
  } finally {
    await fresh.close();
  }
});

test('only the requested edition owns its history and page landmarks', async ({ page }) => {
  await page.addInitScript(() => {
    history.replaceState({ ...history.state, oneSkyEntry: 'old-entry', oneSkyReading: { scene: 'scene-18' } }, '')
  })
  await page.goto('./#scene-06')
  await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', '6')
  const chapters = page.locator('.chapter-opening');
  await expect(chapters).toHaveCount(5);
  for (const [index, chapter] of oracle.chapters.entries()) {
    const opening = chapters.nth(index);
    await expect(opening).toHaveAttribute('data-scene', String(index * 4 + 1));
    await expect(opening.locator('.portrait-heading')).toContainText(chapter.name);
  }
  await expect(page.getByText(/Luna|Matariki|Subaru|One Sky, Many Stories/i)).toHaveCount(0)
  expect(await page.evaluate(() => history.state.oneSkyEntry)).toBe('old-entry')
  expect(await page.evaluate(() => history.state.twoBladesEntry)).toBeTruthy()
})
