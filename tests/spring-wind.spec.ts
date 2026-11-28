import { expect, type Locator, type Page } from '@playwright/test'
import { openBook, sceneAt, test } from './reader-harness'
import { stagePose } from './playback-harness'

type Shot = {
  id: number
  landmark: string
  area: [number, number, number, number]
  poses: [number, number]
  minimum: number
}

// The areas are on the 393px portrait. Count substantial colour changes
// across the landmark and between poses, irrespective of the camera pan.
const shots: Shot[] = [
  { id: 1, landmark: 'falling blossoms over the path', area: [20, 405, 327, 161], poses: [.36, .56], minimum: 300 },
  { id: 2, landmark: 'daylight on the dojo boards', area: [231, 459, 158, 177], poses: [.36, .62], minimum: 1400 },
  { id: 3, landmark: 'the wake across the practice yard', area: [147, 466, 233, 144], poses: [.41, .60], minimum: 550 },
  { id: 4, landmark: 'the suspended workshop lantern', area: [4, 28, 84, 98], poses: [.32, .57], minimum: 1300 },
  { id: 5, landmark: 'the real blossom canopy over tea', area: [8, 4, 185, 135], poses: [.33, .66], minimum: 4000 },
  { id: 6, landmark: 'the upper petals of Sako’s hair flower', area: [1, 96, 73, 86], poses: [.25, .50], minimum: 950 },
  { id: 7, landmark: 'near flowers on the veranda', area: [234, 579, 154, 114], poses: [.28, .62], minimum: 3300 },
  { id: 8, landmark: 'the cherry branch over the invitation', area: [3, 4, 147, 126], poses: [.29, .60], minimum: 3800 },
]

async function sample(page: Page, stage: Locator, area: Shot['area'], target: number) {
  const before = await stagePose(stage)
  await page.clock.runFor(64)
  const measured = await stagePose(stage)
  expect(measured).toBeGreaterThan(before)
  const remaining = 64 * (target - measured) / (measured - before)
  if (remaining > 64) await page.clock.fastForward(Math.floor(remaining) - 64)
  await page.clock.runFor(80)
  expect(await stagePose(stage)).toBeCloseTo(target, 1)
  return stage.evaluateHandle((node, area) => {
    const source = node.querySelector<HTMLImageElement>('.scene-image')!
    const foreground = node.querySelector<HTMLCanvasElement>('.weather-canvas')!
    const canvas = document.createElement('canvas')
    canvas.width = 393
    canvas.height = 698
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    const original = ctx.getImageData(...area).data
    ctx.drawImage(foreground, 0, 0, canvas.width, canvas.height)
    return { original, live: ctx.getImageData(...area).data }
  }, area)
}

for (const sequence of [shots.slice(0, 4), shots.slice(4)]) {
  test('the weather and painted details travel through scenes ' + sequence[0].id + '–' + sequence.at(-1)!.id, async ({ page }) => {
    await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
    await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
    await openBook(page)
    for (const shot of sequence) await test.step(shot.landmark, async () => {
      const stage = sceneAt(page, shot.id).locator('.portrait-stage')
      await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await expect.poll(async () => {
        await page.clock.runFor(16)
        return stage.getAttribute('data-playback')
      }, { intervals: [0] }).toBe('playing')
      await page.clock.runFor(32)
      const a = await sample(page, stage, shot.area, shot.poses[0])
      const b = await sample(page, stage, shot.area, shot.poses[1])
      const changes = await page.evaluate(([a, b]) => {
        function count(one: Uint8ClampedArray, two: Uint8ClampedArray) {
          let changed = 0
          for (let i = 0; i < one.length; i += 4) {
            if (Math.max(Math.abs(one[i] - two[i]), Math.abs(one[i + 1] - two[i + 1]),
              Math.abs(one[i + 2] - two[i + 2])) > 14) changed++
          }
          return changed
        }
        return [count(a.original, a.live), count(b.original, b.live), count(a.live, b.live)]
      }, [a, b])
      await a.dispose()
      await b.dispose()
      expect(changes[0]).toBeGreaterThan(shot.minimum)
      expect(changes[1]).toBeGreaterThan(shot.minimum)
      expect(changes[2], 'The landmark continues moving between cues').toBeGreaterThan(shot.minimum / 2)
    })
  })
}
