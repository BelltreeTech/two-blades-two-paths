import { expect } from '@playwright/test'
import { test, sceneAt } from './reader-harness'

test('the embroidered hems catch separate gusts on the path and turn together on the terrace', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  for (const id of [1, 20]) {
    await page.goto('./#scene-' + String(id).padStart(2, '0'))
    const stage = sceneAt(page, id).locator('.portrait-stage')
    await stage.evaluate(el => el.scrollIntoView({block: 'center', behavior: 'instant'}))
    await expect.poll(async () => {
      await page.clock.runFor(32)
      return stage.evaluate(el => Number(el.style.getPropertyValue('--cinematic-progress')))
    }, { intervals: [0] }).toBeGreaterThanOrEqual(.38)
    const shifts = await stage.evaluate((el, id) => {
      const image = el.querySelector<HTMLImageElement>('.scene-image')!
      const foreground = el.querySelector<HTMLCanvasElement>('.weather-canvas')!
      const frame = document.createElement('canvas')
      frame.width = 393
      frame.height = Math.round(frame.width * image.naturalHeight / image.naturalWidth)
      const ctx = frame.getContext('2d', { willReadFrequently: true })!
      const pixels = () => ctx.getImageData(0, 0, frame.width, frame.height).data
      ctx.drawImage(image, 0, 0, frame.width, frame.height)
      const original = pixels()
      ctx.drawImage(foreground, 0, 0, frame.width, frame.height)
      const moving = pixels()
      const areas = id === 1 ? [[88,506], [252,503], [148,278]] : [[106,408], [244,408], [125,269]]
      return areas.map(([x,y]) => {
        let bestShift = 0, bestError = Infinity
        for (let dx = -7; dx <= 7; dx++) {
          let error = 0
          for (let row = y; row < y + 8; row++) {
            for (let col = x; col < x + 15; col++) {
              const i = (row * frame.width + col) * 4
              for (let c = 0; c < 3; c++) error += Math.abs(original[i + c] - moving[i + c + 4 * dx])
            }
          }
          if (error < bestError) { bestShift = dx; bestError = error }
        }
        return bestShift
      })
    }, id)
    expect(shifts[0]).toBeLessThanOrEqual(-2)
    if (id === 1) expect(shifts[1]).toBeGreaterThanOrEqual(2)
    else expect(shifts[1]).toBeLessThanOrEqual(-2)
    expect(shifts[2], 'Sako’s face stays on the original plate').toBe(0)
  }
})
