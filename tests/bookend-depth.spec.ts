import { expect } from '@playwright/test'
import { test, openBook, sceneAt } from './reader-harness'
import { stagePose } from './playback-harness'
import { checkRegisteredPaintings, type RegisteredPainting } from './registered-paintings'

const scenes: RegisteredPainting[] = [
  { id: 1, protectedAreas: [[151, 283, 5, 5], [229, 295, 6, 6]], cues: [
    { pose: .371, moving: [
      { title: 'Cherry spray above the path', box: [128, 187, 16, 14] },
      { title: 'Upper bank of mist in the valley', box: [34, 246, 45, 10] },
      { title: 'Lower bank of mist', box: [34, 268, 66, 15] },
    ] },
  ] },
  { id: 20, referenceHeight: 524, protectedAreas: [
    [121, 260, 22, 24], [253, 266, 25, 23], // Sako’s flower and face, and Mine’s face
    [175, 230, 31, 6], [164, 357, 67, 6], [169, 423, 57, 28], // bridge rail, terrace rail and floor
  ], cues: [
    { pose: .52, moving: [
      { title: 'Cascade at the terrace', box: [32, 273, 17, 36] },
      { title: 'Sun on the distant meanders', box: [181, 165, 83, 45] },
    ] },
    { pose: .68, moving: [{ title: 'Reflections in the river between the two friends', box: [169, 313, 59, 37] }] },
  ] },
]

test('the opening mist and final water move within their painted banks', async ({ page }) => {
  await checkRegisteredPaintings(page, scenes)
})

test('the real silhouette of the opening cherry spray bends while the faces and school stay in place', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  const stage = sceneAt(page, 1).locator('.portrait-stage')
  await stage.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect.poll(async () => {
    await page.clock.runFor(32)
    return stagePose(stage)
  }, { intervals: [0] }).toBeGreaterThanOrEqual(.37)

  const shifts = await stage.evaluate(node => {
    const source = node.querySelector<HTMLImageElement>('.scene-image')!
    const overlay = node.querySelector<HTMLCanvasElement>('.weather-canvas')!
    const canvas = document.createElement('canvas')
    canvas.width = 393
    canvas.height = 698
    const ctx = canvas.getContext('2d')!
    const pixels = () => ctx.getImageData(0, 0, canvas.width, canvas.height).data
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    const original = pixels()
    ctx.drawImage(overlay, 0, 0, canvas.width, canvas.height)
    const animated = pixels()

    // Follow the local pattern vertically by matching normalized luminance.
    // A change in overall brightness alone cannot move the best match.
    return [[128,187,15,12], [147,279,14,15], [226,292,13,15], [257,254,78,30]].map(([x,y,w,h]) => {
      const count = w * h
      let best = -Infinity, offset = 0
      for (let dy = -8; dy <= 8; dy++) {
        let a = 0, b = 0, aa = 0, bb = 0, ab = 0
        for (let row = y; row < y + h; row++) {
          for (let col = x; col < x + w; col++) {
            const i = 4 * (row * canvas.width + col), j = i + 4 * dy * canvas.width
            const fixed = original[i] + 2 * original[i + 1] + original[i + 2]
            const live = animated[j] + 2 * animated[j + 1] + animated[j + 2]
            a += fixed; b += live; aa += fixed * fixed; bb += live * live; ab += fixed * live
          }
        }
        const score = (ab - a * b / count) / Math.sqrt((aa - a * a / count) * (bb - b * b / count))
        if (score > best) { best = score; offset = dy }
      }
      return { offset, correlation: best }
    })
  })
  expect(shifts[0].offset, 'The painted tip bends down by a few phone pixels').toBeGreaterThanOrEqual(3)
  expect(shifts[0].offset).toBeLessThanOrEqual(8)
  expect(shifts[0].correlation).toBeGreaterThan(.65)
  expect(shifts.slice(1).map(s => s.offset), 'Both gaze directions and the roof remain registered').toEqual([0, 0, 0])
})

test('the final daylight reaches the valley and water while both faces retain their painted contrast', async ({ page }) => {
  await checkRegisteredPaintings(page, [{
    id: 20, referenceHeight: 524,
    protectedAreas: [
      [125, 259, 9, 7], [139, 266, 4, 3], [138, 271, 5, 6], // Sako’s hair, eye and cheek
      [266, 269, 9, 9], [256, 276, 4, 4], [256, 282, 7, 5], // Mine’s hair, eye and cheek
    ],
    cues: [
      { pose: .35, moving: [{ title: 'Silver undulations in the far river', box: [200, 170, 24, 20] }] },
      { pose: .51, moving: [{ title: 'Morning light along the ridge', box: [219, 83, 34, 25], maxRGBChange: 95 }] },
      { pose: .66, moving: [{ title: 'Daylight reaches the near river', box: [169, 313, 59, 37] }] },
    ],
  }], '.cinematic-art')
})
