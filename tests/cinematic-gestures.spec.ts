import { expect } from '@playwright/test'
import { test, openBook, oracle, readAt, sceneAt } from './reader-harness'
import { enterPainting, waitForPose } from './playback-harness'
import { changedPixels } from './visible-pixels'

test('the tournament opens at zero, the five points are scored in order, and Sako wins three to two', async ({ page }) => {
  const points = [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [3, 2]]
  await openBook(page)
  for (const motion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion: motion })
    await expect(page.locator('[data-score]')).toHaveCount(6)
    for (const [index, [sako, mine]] of points.entries()) {
      const scene = sceneAt(page, index + 12)
      const score = scene.locator('[data-score]')
      await score.scrollIntoViewIfNeeded()
      await expect(score).toBeInViewport()
      await expect(score).toHaveAttribute('data-score', sako + '–' + mine)
      await expect(score).toHaveAccessibleName('Score: Sako ' + sako + ', Mine ' + mine)
      // A score can retain its accessible name even if a passage gradient
      // covers its top half. Compare its normal pixels with an unoccluded layer.
      if (motion === 'reduce') {
        const normal = await score.screenshot({ scale: 'css' })
        const lift = await page.addStyleTag({ content: '.match-score { position: relative !important; z-index: 9999 !important; }' })
        let exposed: Buffer
        try { exposed = await score.screenshot({ scale: 'css' }) }
        finally { await lift.evaluate(style => style.parentNode?.removeChild(style)) }
        const different = await changedPixels(page, normal, exposed, 16)
        expect(different, 'No score text or rule is obscured in scene ' + (index + 12)).toBeLessThan(3)
      }
      await expect(scene.locator('.passage [data-score]')).toHaveCount(0)
      expect(await scene.locator('.passage').textContent()).toBe(oracle.scenes[index + 11].text)
    }
  }
  const motto = sceneAt(page, 6).locator('em')
  await expect(motto).toContainText('I want to be one of a kind, not number one.')
  await expect(sceneAt(page, 17).locator('.passage')).toContainText('Three points! Sako wins!')
})

test('the flashback may fail to decode without delaying the main portrait, score or passage', async ({ page }) => {
  await page.route(/\/portrait\/02\.webp(?:\?.*)?$/, route => route.fulfill({
    status: 200, contentType: 'image/webp', body: 'corrupt WebP',
  }))
  await page.goto('./#scene-15')
  const stage = await enterPainting(page, 15)
  await stage.locator('.scene-image').evaluate((img: HTMLImageElement) => img.decode())
  await waitForPose(stage, .05)
  await expect(stage).toHaveAttribute('data-playback', 'complete')
  expect(await sceneAt(page, 15).locator('.passage').textContent()).toBe(oracle.scenes[14].text)
  await expect(sceneAt(page, 15).locator('[data-score]')).toHaveAccessibleName('Score: Sako 1, Mine 2')
})

test('a delayed flashback leaves the reading position and final painting intact', async ({ page }) => {
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route(/\/portrait\/02\.webp(?:\?.*)?$/, async route => {
    await pending
    await route.continue()
  })
  try {
    await page.goto('./#scene-15', { waitUntil: 'domcontentloaded' })
    const stage = await enterPainting(page, 15)
    await waitForPose(stage, .06)
    const y = await page.evaluate(() => scrollY)
    release()
    await stage.locator('.memory-exposure').evaluate(async el => {
      const image = (el.matches('img') ? el : el.querySelector('img')) as HTMLImageElement
      await image.decode()
    })
    await expect(stage).toHaveAttribute('data-playback', 'complete')
    expect(await page.evaluate(() => scrollY)).toBe(y)
    const closing = sceneAt(page, 20)
    const ending = await enterPainting(page, 20)
    await expect(ending).toHaveAttribute('data-playback', 'complete')
    await readAt(closing.locator('.beat-text').last())
    await expect(closing.locator('.beat-text').last()).toContainText('And together, they became stronger.')
  } finally { release() }
})
