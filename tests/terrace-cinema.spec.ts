import { expect } from '@playwright/test'
import { openBook, sceneAt, test } from './reader-harness'
import { stagePose } from './playback-harness'

type Landmark = [string, number, number, number, number, number]
interface Shot {
  id: number
  active: Landmark[]
  still: Landmark[]
}

// These are areas on the phone-sized illustration, before its camera transform.
// Counts measure real painted coverage against the decoded image under the canvas.
const shots: Shot[] = [
  { id: 18, active: [
    ['Sun through the canopy on the earth', 48, 504, 274, 25, 1000],
    ['Painted late clouds catch the last sunlight', 188, 25, 161, 38, 550],
  ], still: [['Sako listening', 131, 132, 21, 21, 0]] },
  { id: 19, active: [
    ['Sunset rays spread above the roof', 116, 28, 129, 55, 1800],
  ], still: [['Both voices stay within the composition', 289, 192, 20, 14, 0]] },
  { id: 20, active: [
    ['An actual painted cherry bough occupies the near plane', 24, 64, 131, 79, 1900],
    ['Daylight reaches the bank of the valley', 62, 144, 92, 64, 850],
  ], still: [
    ['Sako’s hair and face', 121, 260, 22, 24, 0],
    ['Mine’s forehead and cheek', 253, 266, 25, 23, 0],
    ['The wooden arch and its railing', 175, 230, 31, 6, 0],
  ] },
]

test('sunlight reaches the earth, sunset clouds and open valley at normal reading size', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  for (const shot of shots) {
    await test.step('Scene ' + shot.id, async () => {
      const stage = sceneAt(page, shot.id).locator('.portrait-stage')
      await stage.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await expect.poll(async () => {
        await page.clock.runFor(32)
        return stagePose(stage)
      }, { intervals: [0] }).toBeGreaterThan(0)
      const earlier = await stagePose(stage)
      await page.clock.runFor(64)
      const current = await stagePose(stage)
      expect(current).toBeGreaterThan(earlier)
      const progressPerFrame = (current - earlier) / 4
      // Render the approach in one browser call, then sample the first frame at the cue.
      const approachFrames = Math.floor((.45 - current) / progressPerFrame) - 1
      if (approachFrames > 0) await page.clock.runFor(approachFrames * 16)
      await expect.poll(async () => {
        await page.clock.runFor(16)
        return stagePose(stage)
      }, { intervals: [0] }).toBeGreaterThanOrEqual(.45)
      expect(await stagePose(stage)).toBeLessThanOrEqual(.45 + progressPerFrame + .00001)
      const regions = [...shot.active, ...shot.still]
      const changes = await stage.evaluate((el, boxes) => {
        const source = el.querySelector<HTMLImageElement>('.scene-image')!
        const overlay = el.querySelector<HTMLCanvasElement>('canvas')!
        const plate = document.createElement('canvas')
        plate.width = 393
        plate.height = Math.round(393 * source.naturalHeight / source.naturalWidth)
        const ctx = plate.getContext('2d')!
        ctx.drawImage(source, 0, 0, plate.width, plate.height)
        const pixels = () => ctx.getImageData(0, 0, plate.width, plate.height).data
        const still = pixels()
        ctx.drawImage(overlay, 0, 0, plate.width, plate.height)
        const painted = pixels()
        return boxes.map(([, x, y, width, height]) => {
          let count = 0
          for (let line = y; line < y + height; line++) {
            for (let col = x; col < x + width; col++) {
              const offset = (line * plate.width + col) * 4
              const difference = Math.max(...[0, 1, 2].map(c => Math.abs(still[offset + c] - painted[offset + c])))
              if (difference > 12) count++
            }
          }
          return count
        })
      }, regions)
      regions.forEach(([title, , , , , minimum], i) => {
        if (minimum) expect(changes[i], title).toBeGreaterThan(minimum)
        else expect(changes[i], title).toBe(0)
      })
    })
  }
})
