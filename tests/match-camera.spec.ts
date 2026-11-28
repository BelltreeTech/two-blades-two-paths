import { expect } from '@playwright/test'
import { openBook, sceneAt, test } from './reader-harness'
import { stagePose } from './playback-harness'

// Coordinates enclose the painted faces and the judge's hand in a 393px
// rendering. Each sample is a distinct edit beat, in normalized scene time.
const scenes = [
  { id: 12, duration: 4450, at: [.03, .46, .93], people: [78, 129, 346, 285] },
  { id: 13, duration: 2700, at: [.05, .23, .49], people: [80, 157, 345, 258] },
  { id: 14, duration: 4300, at: [.095, .56, .96], people: [72, 142, 353, 235] },
  { id: 15, duration: 4700, at: [.44, .62, .88], people: [84, 72, 338, 185] },
  { id: 16, duration: 4000, at: [.04, .31, .48], people: [58, 117, 337, 204] },
  { id: 17, duration: 4900, at: [.03, .24, .42, .92], people: [49, 188, 345, 272] },
] as const

for (const group of [scenes.slice(0, 3), scenes.slice(3)]) {
  test('the portrait camera frames the finalists in scenes ' + group[0].id + '–' + group[2].id, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T00:01Z'))
    await openBook(page)
    for (const { id, duration, at, people: [left, top, right, bottom] } of group) {
      await test.step('Scene ' + id, async () => {
        const stage = sceneAt(page, id).locator('.portrait-stage')
        await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await expect.poll(async () => {
          await page.clock.runFor(16)
          return stagePose(stage)
        }, { intervals: [0] }).toBeGreaterThan(0)

        const poses = []
        for (const cue of at) {
          const remaining = (cue - await stagePose(stage)) * duration
          if (remaining > 0) await page.clock.runFor(16 * Math.ceil(remaining / 16))
          const shown = await stagePose(stage)
          expect(shown).toBeGreaterThanOrEqual(cue - .00001)
          expect(shown).toBeLessThanOrEqual(cue + 16 / duration + .00001)
          const frame = await stage.evaluate(el => {
            const crop = el.getBoundingClientRect()
            const art = el.querySelector('.scene-image')!.getBoundingClientRect()
            const unit = 393 / crop.width
            return { x: (art.x - crop.x) * unit, y: (art.y - crop.y) * unit, scale: art.width / crop.width }
          })
          poses.push(frame)
          const { x, y, scale } = frame
          // No exposed edge; the students' profiles remain inside the crop.
          expect(Math.max(x, y, 393 - (x + 393 * scale), 589.5 - (y + 589.5 * scale))).toBeLessThan(.1)
          expect(Math.min(x + left * scale, 393 - (x + right * scale),
            y + top * scale, 589.5 - (y + bottom * scale))).toBeGreaterThan(5)
        }
        const [a, b, c, d] = poses
        switch (id) {
          case 12:
            expect(b.x - a.x, 'Mine asks and Sako answers across the frame').toBeGreaterThan(35)
            expect(c.scale).toBeCloseTo(1, 4)
            break
          case 13:
            expect(b.scale - a.scale, 'Mine receives his point').toBeGreaterThan(.20)
            expect(c.scale).toBeCloseTo(b.scale, 4)
            break
          case 14:
            expect(b.x - a.x, 'The camera crosses to Sako on her breath').toBeGreaterThan(40)
            expect(c.scale).toBeLessThan(b.scale)
            break
          case 15:
            expect(c.y + 105 * c.scale - (b.y + 105 * b.scale), 'The view rises from the river to Sako').toBeGreaterThan(22)
            break
          case 16:
            expect(b.x - a.x, 'The view passes from Mine to Sako').toBeGreaterThan(30)
            expect(c.scale, 'Both students share the equalizer').toBeLessThan(b.scale - .1)
            break
          case 17:
            expect(b).toEqual(a)
            expect(c.scale - b.scale, 'The silent hold ends on the verdict').toBeGreaterThan(.16)
            expect(d.scale, 'Both friends return to view').toBeLessThan(c.scale - .20)
            break
        }
      })
    }
  })
}
