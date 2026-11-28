import { expect, type Locator, type Page } from '@playwright/test'
import { openBook, sceneAt, test } from './reader-harness'
import { stagePose } from './playback-harness'

async function ribbonAt(page: Page, art: Locator, target: number) {
  for (let n = 0; n < 165 && await stagePose(art) < target; n++) await page.clock.runFor(32)
  expect(await stagePose(art)).toBeGreaterThanOrEqual(target)
  return art.evaluate(stage => {
    const original = stage.querySelector<HTMLImageElement>('.scene-image')!
    const movement = stage.querySelector<HTMLCanvasElement>('.weather-canvas')!
    const comparison = document.createElement('canvas')
    comparison.width = 393
    comparison.height = 698
    const ctx = comparison.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(original, 0, 0, 393, 698)
    const base = ctx.getImageData(0, 0, 393, 698).data
    ctx.drawImage(movement, 0, 0, 393, 698)
    const present = ctx.getImageData(0, 0, 393, 698).data
    // The violet threads have more blue than green; the dark hair and
    // warm skin do not. Follow their centre across each measured band.
    function centre(data: Uint8ClampedArray, y1: number, y2: number) {
      let sum = 0, moment = 0
      const bound = (v: number) => Math.max(0, Math.min(1, v))
      for (let y = y1; y < y2; y++) {
        for (let x = 6; x < 49; x++) {
          const i = (y * 393 + x) * 4
          const r = data[i], g = data[i + 1], b = data[i + 2]
          const silk = bound((b - g - 8) / 14) * bound((r - 65) / 70) * bound((b / Math.max(1, r) - .76) / .14)
          sum += silk
          moment += (x + .5) * silk
        }
      }
      return moment / sum
    }
    const displacement = (a: number, b: number) => centre(present, a, b) - centre(base, a, b)
    const protectedBoxes = [[27, 191, 46, 217], [51, 282, 97, 331], [166, 175, 298, 239], [214, 295, 295, 339]]
    let changed = 0
    for (const [x1, y1, x2, y2] of protectedBoxes) {
      for (let y = y1; y < y2; y++) {
        for (let x = x1; x < x2; x++) {
          const i = (y * 393 + x) * 4
          if (base[i] !== present[i] || base[i + 1] !== present[i + 1] || base[i + 2] !== present[i + 2]) changed++
        }
      }
    }
    return { root: displacement(228, 244), short: displacement(282, 303),
      end: displacement(351, 371), changed }
  })
}

test('Sako’s silk follows the breeze below its fixed flower and rests for her answer', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  const scene = sceneAt(page, 6), art = scene.locator('.portrait-stage')
  await art.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect.poll(async () => {
    await page.clock.runFor(16)
    return art.getAttribute('data-playback')
  }).toBe('playing')
  const drift = await ribbonAt(page, art, .25)
  const returning = await ribbonAt(page, art, .50)
  const resting = await ribbonAt(page, art, .72)
  expect(drift.end).toBeGreaterThan(2.5)
  expect(drift.end).toBeGreaterThan(drift.short + 1.2)
  expect(Math.abs(drift.root)).toBeLessThan(.45)
  expect(returning.end).toBeLessThan(-.9)
  expect(resting.end).toBeCloseTo(0, 3)
  expect([drift.changed, returning.changed, resting.changed]).toEqual([0, 0, 0])
  await expect(scene.locator('.reading-beat em')).toHaveText('“Not really. I want to be one of a kind, not number one.”')
})
