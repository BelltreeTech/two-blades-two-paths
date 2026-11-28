import { expect } from '@playwright/test'
import { sceneAt, test } from './reader-harness'
import { measureReadingContrast } from './readability'

test('the chapter titles look out on a moving strip of the landscape and stay legible', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  for (const id of [5, 9, 13, 17]) {
    await page.goto('./#scene-' + String(id).padStart(2, '0'))
    const scene = sceneAt(page, id)
    const heading = scene.locator('.portrait-heading')
    const art = scene.locator('.portrait-stage')
    const strip = heading.locator('.chapter-pan')
    await expect(strip).toBeVisible()
    await expect.poll(async () => {
      await page.clock.runFor(32)
      return art.evaluate(el => Number(el.style.getPropertyValue('--cinematic-progress')))
    }, { intervals: [0] }).toBeGreaterThan(.006)
    const offset = () => strip.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).e)
    const initial = await offset()
    await page.clock.fastForward(1400)
    await page.clock.runFor(32)
    expect(Math.abs(await offset() - initial)).toBeGreaterThan(6)
    const source = await art.locator('.scene-image').evaluate(el => (el as HTMLImageElement).currentSrc)
    expect(await strip.locator('img').evaluate(async (el: HTMLImageElement) => {
      await el.decode()
      return el.currentSrc
    })).toBe(source)
    const title = heading.locator('h2')
    expect((await measureReadingContrast(page, title, '.portrait-heading h2')).minimum).toBeGreaterThanOrEqual(4.5)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(strip).toHaveCount(0)
    await expect(title).toBeVisible()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  }
})
