import { expect, type Locator, type Page } from '@playwright/test'
import { expectImageFailures, sceneAt, test } from './reader-harness'
import { changedPixels } from './visible-pixels'

async function stillClock(page: Page) {
  await page.setViewportSize({ width: 393, height: 852 })
  await page.clock.install({ time: new Date('2026-01-01T10:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T10:01Z'))
}

async function watchCut(page: Page, id: number) {
  await page.goto('./#scene-' + id, { waitUntil: 'domcontentloaded' })
  const cut = sceneAt(page, id).locator('.match-cut')
  await cut.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect.poll(async () => {
    await page.clock.runFor(16)
    return cut.getAttribute('data-playback')
  }, { intervals: [0] }).toBe('playing')
  return cut
}

function frame(cut: Locator) {
  return cut.locator('.match-frame').first().evaluate(el => {
    const rect = el.getBoundingClientRect()
    return [rect.x, rect.y, rect.width, rect.height]
  })
}

test('each point has its own moving painting and the approach cuts change the visible action', async ({ page }) => {
  await stillClock(page)
  const shots = [
    { id: 13, split: 675, duration: 2500 }, { id: 14, duration: 2300 },
    { id: 15, duration: 3400 }, { id: 16, split: 1160, duration: 2900 },
    { id: 17, split: 1824, duration: 3800 },
  ]
  for (const { id, split, duration } of shots) {
    await test.step('Point in scene ' + id, async () => {
      const cut = await watchCut(page, id)
      for (const img of await cut.locator('img').all()) {
        await expect(img).toHaveAttribute('data-ready', 'true')
        expect(await img.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThanOrEqual(980)
      }
      if (split) {
        const lead = cut.locator('.match-lead')
        await page.clock.runFor(split - 100)
        await expect(lead).toBeVisible()
        const before = await cut.screenshot({ scale: 'css' })
        await page.clock.runFor(180)
        await expect(lead).toBeHidden()
        const after = await cut.screenshot({ scale: 'css' })
        // A new painted pose fills the frame on the cut, even without the zoom.
        expect(await changedPixels(page, before, after, 36)).toBeGreaterThan(20000)
      } else {
        const opening = await frame(cut)
        await page.clock.runFor(duration * .60)
        const moving = await frame(cut)
        expect(Math.abs(opening[0] - moving[0]) + Math.abs(opening[2] - moving[2])).toBeGreaterThan(20)
      }
      await page.clock.runFor(duration)
      await expect(cut).toHaveAttribute('data-playback', 'complete')
      const rest = await frame(cut)
      expect(rest[2]).toBeCloseTo((await cut.boundingBox())!.width, 1)
      await page.clock.runFor(300)
      expect(await frame(cut)).toEqual(rest)
    })
  }
})

test('a slow equalizer holds its painted preview at the live camera position', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/cinema/level-rally.webp', async route => { await gate; await route.continue() })
  try {
    await stillClock(page)
    const cut = await watchCut(page, 16)
    await page.clock.runFor(1480)
    await expect(cut.locator('.match-lead')).toBeHidden()
    const painting = cut.locator('[data-match-paint="level-rally"]')
    const full = painting.locator('img')
    await expect(full).toHaveAttribute('data-ready', 'false')
    expect(await painting.evaluate(async el => {
      const preview = new Image()
      preview.src = getComputedStyle(el).backgroundImage.slice(5, -2)
      await preview.decode()
      return preview.naturalWidth
    })).toBeGreaterThan(100)
    const waiting = await frame(cut)
    release()
    await expect(full).toHaveAttribute('data-ready', 'true')
    expect(await frame(cut)).toEqual(waiting)
    await expect(sceneAt(page, 16).locator('.match-score')).toHaveAccessibleName('Score: Sako 2, Mine 2')
  } finally { release() }
})

test('reduced motion shows five stills and downloads no anticipation paintings', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const leads: string[] = []
  page.on('request', req => {
    if (/\/(opening-stare|rally-approach|last-passage)\.webp/.test(req.url())) leads.push(req.url())
  })
  await page.goto('./#scene-13')
  for (const id of [13, 14, 15, 16, 17]) {
    const cut = sceneAt(page, id).locator('.match-cut')
    await cut.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect(cut.locator('img')).toHaveCount(1)
    await expect(cut.locator('img')).toHaveAttribute('data-ready', 'true')
    await expect(cut.locator('.match-frame').first()).toHaveCSS('transform', 'none')
    await expect(cut.locator('.match-lead')).toBeHidden()
  }
  expect(leads).toEqual([])
})

test.describe('the static edition of the final', () => {
  test.use({ javaScriptEnabled: false })
  test('scrolling to a point loads its full still and the score remains readable', async ({ page }) => {
    await page.goto('./#scene-16')
    const scene = sceneAt(page, 16)
    const image = scene.locator('.match-cut img')
    await image.scrollIntoViewIfNeeded()
    await expect(image).toHaveAttribute('src', /\/level-rally\.webp$/)
    await expect.poll(() => image.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThanOrEqual(980)
    await expect(scene.locator('.match-lead')).toHaveCount(0)
    await expect(scene.locator('.match-score')).toHaveAccessibleName('Score: Sako 2, Mine 2')
  })
})

test('a failed portrait cannot hold back the independent match insert', async ({ page, baseURL }) => {
  expectImageFailures(page, [new URL('portrait/16.webp', baseURL).href])
  await page.route('**/portrait/16.webp', route => route.fulfill({ status: 503, body: '' }))
  await stillClock(page)
  const cut = await watchCut(page, 16)
  await expect(sceneAt(page, 16).locator('.scene-image')).toHaveAttribute('data-fallback', 'true')
  await expect(cut.locator('[data-match-paint="level-rally"] img')).toHaveAttribute('data-ready', 'true')
  await page.clock.runFor(1480)
  await expect(cut).toHaveAttribute('data-exposure', 'point')
  await expect(sceneAt(page, 16).locator('.match-score')).toHaveAccessibleName('Score: Sako 2, Mine 2')
})
