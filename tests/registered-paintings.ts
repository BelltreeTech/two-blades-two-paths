import { expect, type Locator, type Page } from '@playwright/test'
import { test, openBook, sceneAt } from './reader-harness'
import { stagePose } from './playback-harness'

// Rectangles on the 393px-wide phone artwork. Track them through the
// camera transform into the final composited screenshot at every screen size.
// A rise follows a sloping painted edge from its left side to its right.
type Region = [x: number, y: number, width: number, height: number, rise?: number]
type Landmark = { title: string; box: Region; maxRGBChange?: number }
type Cue = { pose: number; moving: Landmark[] }
export interface RegisteredPainting { id: number; referenceHeight?: number; cues: Cue[]; protectedAreas: Region[] }

type LightLayer = '.weather-canvas' | '.cinematic-art'

async function frameChanges(page: Page, stage: Locator, regions: Region[], referenceHeight: number, layer: LightLayer) {
  const bounds = await stage.locator('.scene-image').boundingBox()
  if (!bounds) throw new Error('The portrait has no rendered bounds')
  expect(393 * bounds.height / bounds.width, 'Landmark reference matches the actual portrait aspect').toBeCloseTo(referenceHeight, 0)
  const lit = await page.screenshot({ scale: 'css' })
  const clean = await page.screenshot({ scale: 'css', style: layer + ' { visibility: hidden !important }' })
  return page.evaluate(async ({ encoded, bounds, regions, referenceHeight }) => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')!
    for (const [i, bytes] of encoded.entries()) {
      const image = new Image()
      image.src = 'data:image/png;base64,' + bytes
      await image.decode()
      if (i === 0) { canvas.width = image.width; canvas.height = image.height }
      else ctx.globalCompositeOperation = 'difference'
      ctx.drawImage(image, 0, 0)
    }
    return regions.map(([x, y, w, h, rise = 0]) => {
      const sx = bounds.width / 393, sy = bounds.height / referenceHeight
      const left = Math.floor(bounds.x + x * sx)
      const top = Math.floor(bounds.y + (y + Math.min(0, rise)) * sy)
      const right = Math.ceil(bounds.x + (x + w) * sx)
      const bottom = Math.ceil(bounds.y + (y + h + Math.max(0, rise)) * sy)
      if (left < 0 || top < 0 || right > canvas.width || bottom > canvas.height) {
        throw new Error('Landmark outside the screenshot')
      }
      const width = right - left
      const data = ctx.getImageData(left, top, width, bottom - top).data
      let sampled = 0, changed = 0, largest = 0
      for (let u = left; u < right; u++) {
        const along = ((u + .5 - bounds.x) / sx - x) / w
        if (along < 0 || along > 1) continue
        const upper = y + along * rise
        for (let v = top; v < bottom; v++) {
          const localY = (v + .5 - bounds.y) / sy
          if (localY < upper || localY > upper + h) continue
          sampled++
          const i = ((v - top) * width + u - left) * 4
          const difference = Math.max(data[i], data[i + 1], data[i + 2])
          largest = Math.max(largest, difference)
          if (difference > 5) changed++
        }
      }
      if (!sampled) throw new Error('No displayed pixel centers inside the painted landmark')
      return { changed, largest }
    })
  }, { encoded: [lit.toString('base64'), clean.toString('base64')], bounds, regions, referenceHeight })
}

export async function checkRegisteredPaintings(page: Page, shots: RegisteredPainting[], layer: LightLayer = '.weather-canvas') {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  await openBook(page)
  for (const { id, cues, protectedAreas, referenceHeight = 698 } of shots) {
    const stage = sceneAt(page, id).locator('.portrait-stage')
    await stage.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect.poll(async () => {
      await page.clock.runFor(16)
      return stage.getAttribute('data-playback')
    }).toBe('playing')
    for (const { pose, moving } of cues) {
      await test.step('Scene ' + id + ' at ' + pose, async () => {
        for (let frame = 0; frame < 165 && await stagePose(stage) < pose; frame++) await page.clock.runFor(32)
        expect(await stagePose(stage)).toBeGreaterThanOrEqual(pose)
        const changes = await frameChanges(page, stage, [...moving.map(item => item.box), ...protectedAreas], referenceHeight, layer)
        for (const [index, item] of moving.entries()) {
          expect(changes[index].changed, item.title + ' visibly changes on the actual painting').toBeGreaterThan(3)
          if (item.maxRGBChange !== undefined) {
            expect(changes[index].largest, item.title + ' keeps the painted highlights within range').toBeLessThanOrEqual(item.maxRGBChange)
          }
        }
        expect(changes.slice(moving.length).map(area => area.changed), 'Protected parts of the artwork retain their painted pixels').toEqual(protectedAreas.map(() => 0))
      })
    }
  }
}
