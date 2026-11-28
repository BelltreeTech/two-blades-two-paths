import { expect, type Locator, type Page } from '@playwright/test'
import { stagePose } from './playback-harness'
import { openBook, sceneAt, test } from './reader-harness'

async function frame(page: Page, stage: Locator, target: number) {
  await expect.poll(async () => {
    await page.clock.runFor(32)
    return stage.getAttribute('data-playback')
  }, { intervals: [0] }).toBe('playing')
  let p = await stagePose(stage)
  for (let i = 0; i < 150 && p < target; i++) {
    await page.clock.runFor(32)
    p = await stagePose(stage)
  }
  expect(p).toBeGreaterThanOrEqual(target)
  expect(p).toBeLessThan(target + .025)
}

async function photograph(stage: Locator, box: [number, number, number, number]) {
  return stage.evaluate((el, [x, y, w, h]) => {
    const image = el.querySelector<HTMLImageElement>('.scene-image')!
    const screen = el.querySelector<HTMLCanvasElement>('.weather-canvas')!
    const plate = document.createElement('canvas')
    plate.width = 393
    plate.height = Math.round(393 * image.naturalHeight / image.naturalWidth)
    const ctx = plate.getContext('2d')!
    ctx.drawImage(image, 0, 0, plate.width, plate.height)
    const still = ctx.getImageData(x, y, w, h).data
    ctx.drawImage(screen, 0, 0, plate.width, plate.height)
    const lit = ctx.getImageData(x, y, w, h).data
    let changed = 0, silk = 0
    for (let i = 0; i < lit.length; i += 4) {
      if (Math.max(Math.abs(lit[i] - still[i]), Math.abs(lit[i + 1] - still[i + 1]),
        Math.abs(lit[i + 2] - still[i + 2])) > 18) changed++
      if (lit[i] > 1.42 * lit[i + 1] && lit[i] > 1.28 * lit[i + 2] && lit[i] > 75) silk++
    }
    return { changed: changed / (w * h), silk }
  }, box)
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
})

async function enter(page: Page, id: number) {
  const stage = sceneAt(page, id).locator('.portrait-stage')
  await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  return stage
}

test('a near embroidered standard opens the view of the courtyard', async ({ page }) => {
  const opening = await enter(page, 9)
  await frame(page, opening, .24)
  const sky: [number, number, number, number] = [170, 0, 223, 115]
  expect((await photograph(opening, sky)).silk, 'The near standard unfurls its crimson silk into the clear sky').toBeGreaterThan(3300)
  await frame(page, opening, .72)
  expect((await photograph(opening, sky)).silk, 'The standard has cleared the view of the ridge').toBeLessThan(200)
})

test('daylight crosses and meets on the polished boards in time with the score', async ({ page }) => {
  const first = await enter(page, 13)
  await frame(page, first, .23)
  expect((await photograph(first, [99, 560, 96, 29])).changed, 'Copper light reaches the middle boards with the first point').toBeGreaterThan(.43)
  await frame(page, first, .405)
  expect((await photograph(first, [296, 560, 96, 29])).changed, 'The same gust has crossed to the far boards').toBeGreaterThan(.5)

  const level = await enter(page, 16)
  await frame(page, level, .53)
  expect((await photograph(level, [98, 471, 196, 110])).changed, 'The silver and amber reflections converge on the painted wood').toBeGreaterThan(.77)

  const verdict = await enter(page, 17)
  await frame(page, verdict, .17)
  expect((await photograph(verdict, [0, 548, 98, 40])).changed, 'The arena holds its breath before the decision').toBe(0)
  await frame(page, verdict, .85)
  expect((await photograph(verdict, [1, 548, 97, 40])).changed, 'Warm light reaches the foreground after the award').toBeGreaterThan(.44)
})
