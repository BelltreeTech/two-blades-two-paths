import { expect } from '@playwright/test'
import { test } from './reader-harness'
import { measureReadingContrast } from './readability'

test('the cover subtitle stays readable against the cherry bough at large and small text sizes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 658 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.locator('#scene-01 .scene-image[src]').evaluate(img => (img as HTMLImageElement).decode())
  const subtitle = page.locator('.opening .subtitle')
  for (const size of ['100%', '200%']) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size }, size)
    await page.evaluate(() => document.fonts.ready)
    await subtitle.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    expect((await measureReadingContrast(page, subtitle, '.opening .subtitle')).minimum).toBeGreaterThanOrEqual(4.5)
  }
})
