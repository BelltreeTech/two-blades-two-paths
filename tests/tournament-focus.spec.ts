import { expect, type Locator, type Page } from '@playwright/test'
import { test, openBook, sceneAt } from './reader-harness'
import { stagePose } from './playback-harness'

type Box = [x: number, y: number, width: number, height: number]

async function sharpness(page: Page, stage: Locator, minimum: number, boxes: Box[]) {
  for (let i = 0; i < 165 && await stagePose(stage) < minimum; i++) await page.clock.runFor(32)
  expect(await stagePose(stage)).toBeGreaterThanOrEqual(minimum)
  const art = await stage.locator('.scene-image').boundingBox()
  if (!art) throw new Error('The tournament plate has no visible bounds')
  const displayed = await page.screenshot({ scale: 'css' })
  const original = await page.screenshot({ scale: 'css', style: '.weather-canvas { visibility: hidden !important }' })
  // Changes in average brightness also occur in the original dramatic
  // lighting. Measure fine painted texture from neighbouring pixel pairs.
  return page.evaluate(async ({ art, boxes, shots }) => {
    const samples: number[][] = []
    for (const png of shots) {
      const image = new Image()
      image.src = 'data:image/png;base64,' + png
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(image, 0, 0)
      samples.push(boxes.map(([x, y, w, h]) => {
        const left = Math.round(art.x + x * art.width / 393)
        const top = Math.round(art.y + y * art.height / 589.5)
        const width = Math.round(w * art.width / 393)
        const height = Math.round(h * art.height / 589.5)
        if (left < 0 || top < 0 || left + width > canvas.width || top + height > canvas.height) {
          throw new Error('Focus sample leaves the viewport')
        }
        const data = ctx.getImageData(left, top, width, height).data
        const luminance = (i: number) => .25 * data[i] + .63 * data[i + 1] + .12 * data[i + 2]
        let energy = 0
        for (let row = 1; row < height; row++) {
          for (let col = 1; col < width; col++) {
            const i = (row * width + col) * 4
            const luma = luminance(i)
            energy += (luma - luminance(i - 4)) ** 2 + (luma - luminance(i - 4 * width)) ** 2
          }
        }
        return Math.sqrt(energy)
      }))
    }
    return samples[0].map((energy, i) => energy / samples[1][i])
  }, { art, boxes, shots: [displayed.toString('base64'), original.toString('base64')] })
}

async function enter(page: Page, id: number) {
  const stage = sceneAt(page, id).locator('.portrait-stage')
  await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect.poll(async () => {
    await page.clock.runFor(16)
    return stage.getAttribute('data-playback')
  }).toBe('playing')
  return stage
}

test('focus follows Sako’s breath and returns to the two students after the verdict', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  const breath = await enter(page, 14)
  const breathPlanes: Box[] = [[159, 149, 142, 44], [205, 470, 61, 29], [89, 152, 23, 21]]
  const early = await sharpness(page, breath, .26, breathPlanes)
  const exhale = await sharpness(page, breath, .56, breathPlanes)
  expect(early[1]).toBeLessThan(.85)
  expect(exhale[1]).toBeGreaterThan(early[1] + .12)
  expect(exhale[0]).toBeLessThan(early[0] - .12)
  expect(exhale[2]).toBeCloseTo(1, 1)

  const victory = await enter(page, 17)
  const verdictPlanes: Box[] = [[221, 183, 74, 33], [115, 198, 25, 20], [69, 203, 20, 19]]
  const signal = await sharpness(page, victory, .26, verdictPlanes)
  const response = await sharpness(page, victory, .76, verdictPlanes)
  expect(signal[0]).toBeCloseTo(1, 1)
  expect(response[0]).toBeLessThan(signal[0] - .12)
  expect(response[1]).toBeCloseTo(1, 1)
  expect(response[2]).toBeCloseTo(1, 1)
})
