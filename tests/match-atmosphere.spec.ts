import { expect, type Locator } from '@playwright/test'
import { stagePose } from './playback-harness'
import { openBook, sceneAt, test } from './reader-harness'

type Picture = 'silk' | 'blossoms' | 'shade' | 'water' | 'sun'
type Box = [number, number, number, number]
type Cue = { id: number; title: string; phase: number; picture: Picture; box: Box; minimum: number }
const cues: Cue[] = [
  { id: 12, title: 'the red entrance silk opens above the gallery', phase: .23, picture: 'silk', box: [280, 21, 100, 55], minimum: .27 },
  { id: 13, title: 'sunlit blossoms blow off the tree at the first point', phase: .31, picture: 'blossoms', box: [70, 22, 217, 74], minimum: .017 },
  { id: 14, title: 'the valley sky darkens during the long breath', phase: .44, picture: 'shade', box: [123, 55, 152, 55], minimum: .74 },
  { id: 15, title: 'cold reflected water reaches the boards beneath the waterfall', phase: .72, picture: 'water', box: [180, 424, 58, 66], minimum: .12 },
  { id: 16, title: 'the warm and cool sides answer each other at two points each', phase: .51, picture: 'silk', box: [291, 19, 92, 71], minimum: .14 },
  { id: 17, title: 'the summit throws warm rays into the sky at the verdict', phase: .56, picture: 'sun', box: [166, 67, 101, 59], minimum: .64 },
]

// Sample the actual, DPR-scaled canvas over the decoded original at native
// painting coordinates. This preserves registration through the camera moves.
async function developedColour(stage: Locator, cue: Cue) {
  return stage.evaluate((el, { picture, box: [x, y, width, height] }) => {
    const original = el.querySelector<HTMLImageElement>('.scene-image')!
    const exposure = el.querySelector<HTMLCanvasElement>('.weather-canvas')!
    const surface = document.createElement('canvas')
    surface.width = 393
    surface.height = 590
    const c = surface.getContext('2d')!
    c.drawImage(original, 0, 0, 393, 590)
    const before = c.getImageData(x, y, width, height).data
    c.drawImage(exposure, 0, 0, 393, 590)
    const after = c.getImageData(x, y, width, height).data
    let coloured = 0
    for (let i = 0; i < after.length; i += 4) {
      const r = after[i], g = after[i + 1], b = after[i + 2]
      const dr = r - before[i], dg = g - before[i + 1], db = b - before[i + 2]
      switch (picture) {
        case 'silk': coloured += Number(r > 1.31 * g && r > 1.2 * b && r > 86 && dr > 15); break
        case 'blossoms': coloured += Number(r > 151 && g > 119 && b > 127 && dr > 43 && dg > 33); break
        case 'shade': coloured += Number(dr < -13 && dg < -6); break
        case 'water': coloured += Number(db - dr > 25 && db > 19); break
        case 'sun': coloured += Number(dr > 24 && dg > 17 && dr > db + 9); break
      }
    }
    return coloured / (width * height)
  }, cue)
}

for (const cue of cues) {
  test(cue.title, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
    await openBook(page)
    const stage = sceneAt(page, cue.id).locator('.portrait-stage')
    await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect(stage).toBeInViewport()
    await expect.poll(async () => {
      await page.clock.runFor(32)
      return stagePose(stage)
    }, { intervals: [0] }).toBeGreaterThanOrEqual(cue.phase)
    expect(await stagePose(stage)).toBeLessThan(cue.phase + .024)
    expect(await developedColour(stage, cue), cue.title).toBeGreaterThan(cue.minimum)
  })
}
