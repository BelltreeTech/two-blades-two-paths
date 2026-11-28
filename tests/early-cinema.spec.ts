import { expect } from '@playwright/test'
import { openBook, sceneAt, test } from './reader-harness'
import { stagePose } from './playback-harness'
import { changedPixels } from './visible-pixels'

const shots = [
  { id: 1, name: 'Cherry bough in front of the walkers', box: [18, 383, 148, 110], minimum: .28 },
  { id: 2, name: 'Reflected gallery light on the boards', box: [242, 492, 118, 127], minimum: .29 },
  { id: 3, name: 'Maple canopy above the yard', box: [118, 18, 85, 42], minimum: .27 },
  { id: 4, name: 'Wing shadow on the drawings', box: [139, 465, 110, 55], minimum: .12 },
  { id: 5, name: 'Near blossom bough above tea', box: [251, 76, 108, 90], minimum: .24 },
  { id: 6, name: 'Near flower crossing the silk collar', box: [130, 442, 124, 119], minimum: .09 },
  { id: 7, name: 'Sako raises her open hand over the pond', box: [136, 321, 52, 38], minimum: .35 },
  { id: 8, name: 'Leaf shadows and daylight on the flagstones', box: [215, 586, 133, 74], minimum: .10 },
] as const

for (const group of [shots.slice(0, 4), shots.slice(4)]) {
  test('the painted foreground and light occupy the phone frame in scenes ' +
    group[0].id + '–' + group[group.length - 1].id, async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 852 })
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
    await openBook(page)
    for (const { id, name, box: [x, y, w, h], minimum } of group) {
      await test.step(name, async () => {
        const stage = sceneAt(page, id).locator('.portrait-stage')
        await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await expect.poll(async () => {
          await page.clock.runFor(32)
          return stagePose(stage)
        }, { intervals: [0] }).toBeGreaterThan(.023)
        const earlier = await stagePose(stage)
        await page.clock.runFor(64)
        const current = await stagePose(stage)
        expect(current).toBeGreaterThan(earlier)
        const duration = 64 / (current - earlier)
        await page.clock.fastForward(Math.max(1, Math.floor((.42 - current) * duration) - 48))
        await page.clock.runFor(64)
        expect(await stagePose(stage)).toBeCloseTo(.42, 1)
        const art = await stage.locator('.scene-image').boundingBox()
        if (!art) throw new Error('The painting must be visible')
        const scale = art.width / 393
        const clip = { x: Math.round(art.x + x * scale), y: Math.round(art.y + y * scale),
          width: Math.round(w * scale), height: Math.round(h * scale) }
        const live = await page.screenshot({ clip, scale: 'css' })
        const still = await page.screenshot({ clip, scale: 'css', style: '.weather-canvas { visibility: hidden !important }' })
        const changed = await changedPixels(page, live, still, 25)
        expect(changed / (clip.width * clip.height), name).toBeGreaterThan(minimum)
      })
    }
  })
}
