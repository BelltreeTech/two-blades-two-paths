import { expect } from '@playwright/test'
import { test, openBook, sceneAt } from './reader-harness'
import { stagePose } from './playback-harness'

for (const sample of [
  { id: 13, area: [600, 820, 950, 1360], poses: [.44, .61] },
  { id: 17, area: [720, 300, 1000, 540], poses: [.77, .84] },
  { id: 19, area: [680, 190, 1000, 352], poses: [.27, .52] },
]) {
  test('scene ' + sample.id + ' retains its painted warm highlights at device resolution', async ({ page }) => {
    await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
    await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
    await openBook(page)
    const stage = sceneAt(page, sample.id).locator('.portrait-stage')
    await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect.poll(async () => {
      await page.clock.runFor(16)
      return stage.getAttribute('data-playback')
    }).toBe('playing')

    for (const target of sample.poses) {
      for (let frame = 0; frame < 180 && await stagePose(stage) < target; frame++) await page.clock.runFor(32)
      expect(await stagePose(stage)).toBeGreaterThanOrEqual(target)
      const bounds = await stage.evaluate((el, [left, top, right, bottom]) => {
        const image = el.querySelector<HTMLImageElement>('.scene-image')!
        const art = image.getBoundingClientRect(), frame = el.getBoundingClientRect()
        return {
          x: (art.x - frame.x + art.width * left / image.naturalWidth) / frame.width,
          y: (art.y - frame.y + art.height * top / image.naturalHeight) / frame.height,
          w: art.width * (right - left) / image.naturalWidth / frame.width,
          h: art.height * (bottom - top) / image.naturalHeight / frame.height,
        }
      }, sample.area)
      const lit = await stage.screenshot({ scale: 'device' })
      const control = await stage.screenshot({ scale: 'device', style: '.weather-canvas { visibility:hidden !important }' })
      const colors = await page.evaluate(async ({ images, bounds }) => {
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')!
        const pixels = []
        for (const encoded of images) {
          const image = new Image()
          image.src = 'data:image/png;base64,' + encoded
          await image.decode()
          canvas.width = Math.floor(image.width * bounds.w)
          canvas.height = Math.floor(image.height * bounds.h)
          ctx.drawImage(image, -Math.round(image.width * bounds.x), -Math.round(image.height * bounds.y))
          pixels.push(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
        }
        const [live, base] = pixels
        let dropouts = 0, warmChanges = 0
        for (let i = 0; i < live.length; i += 4) {
          const r = live[i], g = live[i + 1], b = live[i + 2]
          const dr = base[i] - r, dg = base[i + 1] - g, db = base[i + 2] - b
          // A red-only wrap on warm paint makes a small cyan dot.
          if (base[i] >= 145 && base[i] >= base[i + 1] - 5 && base[i] >= base[i + 2] - 4 &&
              r < 56 && g - r > 28 && dr >= 125 && Math.abs(dg) < 30 && Math.abs(db) < 30) dropouts++
          if (r > 170 && r >= g - 4 && g >= b - 4 && Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db)) > 5) warmChanges++
        }
        return { dropouts, warmChanges }
      }, { images: [lit.toString('base64'), control.toString('base64')], bounds })
      expect(colors.warmChanges, 'Warm light remains visible at ' + target).toBeGreaterThan(8)
      expect(colors.dropouts, 'Saturated warm paint retains its red channel at ' + target).toBe(0)
    }
  })
}
