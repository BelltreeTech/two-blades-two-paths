import { expect, type Locator, type Page } from '@playwright/test'
import { test, openBook, sceneAt, oracle } from './reader-harness'
import { stagePose } from './playback-harness'

async function advanceTo(page: Page, stage: Locator, target: number) {
  const before = await stagePose(stage)
  await page.clock.runFor(64)
  const measured = await stagePose(stage)
  expect(measured, 'Playback advances across four animation frames').toBeGreaterThan(before)
  const duration = 64 / (measured - before)
  const remaining = (target - measured) * duration
  // Skip unsampled frames, then let both the camera and 24 fps canvas draw
  // normally around the requested cue. Read progress back from the stage.
  if (remaining > 64) await page.clock.fastForward(Math.floor(remaining - 64))
  await expect.poll(async () => {
    await page.clock.runFor(16)
    if (target === 1 && await stage.getAttribute('data-playback') !== 'complete') return 0
    return stagePose(stage)
  }, { intervals: [0] }).toBeGreaterThanOrEqual(target)
  expect(await stagePose(stage)).toBeLessThanOrEqual(target + 32 / duration)
}

async function startPainting(page: Page, id: number) {
  const stage = sceneAt(page, id).locator('.portrait-stage')
  await stage.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect.poll(async () => {
    await page.clock.runFor(16)
    return (await stage.getAttribute('data-playback')) === 'playing' && await stage.locator('.weather-canvas').count() === 1
  }).toBe(true)
  await page.clock.runFor(32) // Establish the first animation-frame timestamp.
  return stage
}

// Inspect the actual foreground buffer. The CSS light can be visible even
// when a missing canvas, wrong cue name or stale paint has lost the shot.
function hasLight(canvas: Locator, minimumAlpha = 8) {
  return canvas.evaluate((node: HTMLCanvasElement, minimum) => {
    const ctx = node.getContext('2d')!
    const pixels = ctx.getImageData(0, 0, node.width, node.height).data
    for (let alpha = 3; alpha < pixels.length; alpha += 4) {
      if (pixels[alpha] > minimum) return true
    }
    return false
  }, minimumAlpha)
}

test('directed paintings light up on their cues and leave a clean resting frame', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  for (const { id } of oracle.scenes) {
    await test.step('Scene ' + id, async () => {
      const stage = await startPainting(page, id)
      const canvas = stage.locator('.weather-canvas')

      if (id === 15 || id === 17) {
        await advanceTo(page, stage, .12)
        expect(await hasLight(canvas), 'The arena waits for the memory cut or the judge’s signal').toBe(false)
      }
      await advanceTo(page, stage, .6)
      expect(await hasLight(canvas), 'A localized cue must really reach the foreground').toBe(true)
      if (id === 12) {
        await advanceTo(page, stage, .85)
        expect(await hasLight(canvas), 'The greeting holds still before the first point').toBe(false)
      }
      await advanceTo(page, stage, 1)
      expect(await hasLight(canvas, 0), 'The complete story illustration is clear again').toBe(false)
    })
  }
})

test('the afternoon invitation leads the eye to the tournament sun before the wide shot comes to rest', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  // The sun is 211/393 across the garden painting and 223/393 across the
  // courtyard. Project each landmark through the actual browser camera.
  const sunPosition = (stage: Locator, artX: number) => stage.evaluate((node, x) => {
    const plate = node.querySelector('.scene-image')!.getBoundingClientRect()
    const frame = node.getBoundingClientRect()
    return (plate.left + plate.width * x / 393 - frame.left) / frame.width
  }, artX)
  const garden = await startPainting(page, 8)
  await advanceTo(page, garden, 1)
  const outgoing = await sunPosition(garden, 211)
  const courtyard = await startPainting(page, 9)
  const incoming = await sunPosition(courtyard, 223)
  expect(Math.abs(incoming - outgoing), 'The eye can find the second sun on the same sightline').toBeLessThan(.012)
  const cameraWidth = () => courtyard.locator('.scene-image').evaluate(node => node.getBoundingClientRect().width)
  const openingWidth = await cameraWidth()
  await advanceTo(page, courtyard, .8)
  const restingWidth = await cameraWidth()
  expect(openingWidth / restingWidth).toBeGreaterThan(1.1)
  await advanceTo(page, courtyard, 1)
  expect(await cameraWidth()).toBeCloseTo(restingWidth, 3)
})

test('Sako is still drawing closer after Mine’s brisk opening has come to rest', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  async function practice(id: number) {
    const stage = await startPainting(page, id)
    const width = () => stage.locator('.scene-image').evaluate(el => el.getBoundingClientRect().width)
    const initial = await width()
    const scroll = await page.evaluate(() => scrollY)
    await page.clock.runFor(1700)
    const middle = await width()
    await page.clock.runFor(750)
    const later = await width()
    expect(await page.evaluate(() => scrollY)).toBe(scroll)
    return { initial, middle, later }
  }
  // Sample both shots at the same real elapsed times. Sako keeps moving
  // with the stream while Mine holds a full view as the dust settles.
  const sako = await practice(2)
  const mine = await practice(3)
  expect(sako.middle / sako.initial).toBeGreaterThan(1.008)
  expect(sako.later / sako.middle).toBeGreaterThan(1.008)
  expect(mine.initial / mine.middle).toBeGreaterThan(1.10)
  expect(mine.later).toBeCloseTo(mine.middle, 3)
})

test('the crowd closes in on Mine and the camera tracks both bows at an even pace', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  const lens = (stage: Locator) => stage.evaluate(el => ({
    scale: el.querySelector('.scene-image')!.getBoundingClientRect().width / el.getBoundingClientRect().width,
    time: Number(el.style.getPropertyValue('--cinematic-progress')),
  }))
  const cheers = await startPainting(page, 10)
  const wide = await lens(cheers)
  await advanceTo(page, cheers, .58)
  const close = await lens(cheers)
  expect(close.scale / wide.scale).toBeGreaterThan(1.09)
  await advanceTo(page, cheers, .85)
  expect((await lens(cheers)).scale).toBeCloseTo(close.scale, 4)

  const bow = await startPainting(page, 11)
  await advanceTo(page, bow, .25)
  let previous = await lens(bow)
  const speeds: number[] = []
  for (const pose of [.36, .47, .58, .69, .78]) {
    await advanceTo(page, bow, pose)
    const now = await lens(bow)
    speeds.push((previous.scale - now.scale) / (now.time - previous.time))
    previous = now
  }
  // The bowed figures gradually open into a two-shot. Equal amounts of the
  // measured playback clock should reveal equal amounts of the painting.
  expect(Math.min(...speeds)).toBeGreaterThan(.07)
  expect(Math.max(...speeds) - Math.min(...speeds)).toBeLessThan(.002)
})
