import { expect, type Locator, type Page } from '@playwright/test'
import { openBook, sceneAt, test } from './reader-harness'
import { stagePose } from './playback-harness'
import { changedPixels } from './visible-pixels'

// Landmark coordinates are relative to the accepted 393px-wide paintings.
// Judge the composited pixels at the browser's actual camera transform.
const views = [
  { id: 9, pose: 0.4, region: [119, 99, 162, 55], title: 'opening above the courtyard standards' },
  { id: 10, pose: 0.38, region: [177, 123, 135, 53], title: 'evening sky behind the cheering gallery' },
  { id: 11, pose: 0.48, region: [125, 54, 70, 13], title: 'quiet sky between the blossom and eave' },
  { id: 12, pose: 0.4, region: [129, 63, 118, 35], title: 'daylight above the two finalists' },
  { id: 13, pose: 0.3, region: [170, 80, 130, 42], title: 'warm wind over Mine’s first point' },
  { id: 14, pose: 0.54, region: [156, 92, 105, 31], title: 'cool cloud bank during Sako’s breath' },
  { id: 15, pose: 0.77, region: [211, 225, 27, 15], title: 'open water above the railing after the memory' },
  { id: 16, pose: 0.46, region: [167, 230, 26, 30], title: 'turn of the blue ribbon at the equalizer' },
  { id: 17, pose: 0.82, region: [173, 55, 101, 57], title: 'opening sky after the verdict' },
]

// Read the running lens clock, skip unsampled time, then draw the final
// refreshes normally. This follows both the camera and its throttled canvas.
async function seek(page: Page, stage: Locator, pose: number) {
  await expect.poll(async () => {
    await page.clock.runFor(32)
    return stage.getAttribute('data-playback')
  }, { intervals: [0] }).toBe('playing')
  let sampled = await stagePose(stage)
  for (let i = 0; i < 64 && sampled < pose; i++) {
    // Even the quickest 2.7-second shot advances less than .12 on this
    // skip. Draw individual refreshes when approaching the sampled frame.
    if (pose - sampled > .16) await page.clock.fastForward(300)
    else await page.clock.runFor(32)
    sampled = await stagePose(stage)
  }
  expect(sampled).toBeGreaterThanOrEqual(pose)
  expect(sampled).toBeLessThan(pose + .04)
}

test('the tournament moves visibly across the actual mountain, water and ribbon planes', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  for (const {
    id,
    pose,
    region: [x, y, w, h],
    title,
  } of views) {
    await test.step(title, async () => {
      const stage = sceneAt(page, id).locator('.portrait-stage')
      await stage.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await seek(page, stage, pose)
      const image = await stage.locator('.scene-image').boundingBox()
      if (!image) throw new Error('Missing tournament painting')
      const scale = image.width / 393
      const clip = {
        x: Math.round(image.x + x * scale),
        y: Math.round(image.y + y * scale),
        width: Math.round(w * scale),
        height: Math.round(h * scale),
      }
      const frame = await page.screenshot({ clip, scale: 'css' })
      const base = await page.screenshot({
        clip,
        scale: 'css',
        style: '.weather-canvas { visibility: hidden !important }',
      })
      const fraction = (await changedPixels(page, frame, base, 12)) / (clip.width * clip.height)
      expect(fraction, 'A visible area of the painted landmark moves: ' + title).toBeGreaterThan(0.09)
    })
  }
})

test('the courtyard cloud moves across the far sky as the students hold their places', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  const stage = sceneAt(page, 9).locator('.portrait-stage')
  await stage.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const offsets: number[] = []
  for (const pose of [0.28, 0.55]) {
    await seek(page, stage, pose)
    const shift = await stage.evaluate((el) => {
      const source = el.querySelector<HTMLImageElement>('.scene-image')!
      const overlay = el.querySelector<HTMLCanvasElement>('.weather-canvas')!
      const tile = document.createElement('canvas')
      tile.width = 393
      tile.height = 698
      const ctx = tile.getContext('2d')!
      ctx.drawImage(source, 0, 0, tile.width, tile.height)
      const original = ctx.getImageData(0, 0, tile.width, 180).data
      ctx.drawImage(overlay, 0, 0, tile.width, tile.height)
      const live = ctx.getImageData(0, 0, tile.width, 180).data
      // Match the rendered cloud texture along the wind direction. Removing
      // the mean luminance keeps exposure changes from faking a displacement.
      let best = -1,
        offset = 0
      for (let dx = 0; dx <= 34; dx++) {
        const dy = Math.round(-0.15 * dx)
        let a = 0,
          b = 0,
          aa = 0,
          bb = 0,
          ab = 0
        for (let y = 112; y < 130; y++) {
          for (let x = 201; x < 231; x++) {
            const i = 4 * (y * tile.width + x),
              j = i + 4 * (dy * tile.width + dx)
            const fixed = original[i] + 2 * original[i + 1] + original[i + 2]
            const moved = live[j] + 2 * live[j + 1] + live[j + 2]
            a += fixed
            b += moved
            aa += fixed * fixed
            bb += moved * moved
            ab += fixed * moved
          }
        }
        const n = 30 * 18
        const correlation = (ab - (a * b) / n) / Math.sqrt((aa - (a * a) / n) * (bb - (b * b) / n))
        if (correlation > best) {
          best = correlation
          offset = dx
        }
      }
      return { offset, correlation: best }
    })
    expect(shift.correlation, 'The displaced cloud still carries the original painted texture').toBeGreaterThan(0.8)
    offsets.push(shift.offset)
  }
  expect(offsets[0]).toBeGreaterThanOrEqual(5)
  expect(offsets[1] - offsets[0], 'The same cloud advances across the sky').toBeGreaterThanOrEqual(12)
})
