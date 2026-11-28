import { expect } from '@playwright/test'
import { sceneAt, test } from './reader-harness'

test('six wide cuts move a near subject independently of the painted landscape', async ({ page }) => {
  test.setTimeout(150_000)
  await page.setViewportSize({ width: 393, height: 852 })
  await page.clock.install({ time: new Date('2026-01-01T10:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T10:01Z'))
  for (const id of [1, 5, 9, 13, 17, 20]) {
    await page.goto('./#scene-' + String(id).padStart(2, '0'))
    const cut = sceneAt(page, id).locator('.panorama-window')
    await cut.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const photo = cut.locator('.panorama-plate')
    await expect(photo).toHaveAttribute('data-ready', 'true')
    const prop = cut.locator('.panorama-foreground')
    await prop.evaluate((im: HTMLImageElement) => im.decode())
    await expect.poll(async () => {
      await page.clock.runFor(16)
      return cut.getAttribute('data-playback')
    }, { intervals: [0] }).toBe('playing')
    const pose = () => cut.evaluate(el => {
      const plate = el.querySelector('.panorama-plate')!.getBoundingClientRect()
      const prop = el.querySelector('.panorama-foreground')!.getBoundingClientRect()
      return { x: plate.left, width: plate.width, prop: prop.left, viewport: el.clientWidth }
    })
    const start = await pose()
    await page.clock.runFor(2100)
    const mid = await pose()
    expect(Math.max(Math.abs(mid.x - start.x), Math.abs(mid.width - start.width))).toBeGreaterThan(start.viewport * .085)
    expect(Math.abs(mid.prop - start.prop)).toBeGreaterThan(18)
    expect(await prop.evaluate(el => Number(getComputedStyle(el).opacity))).toBeGreaterThan(.85)
    await page.clock.runFor(3050)
    await expect(cut).toHaveAttribute('data-playback', 'complete')
    await expect(prop).toHaveCSS('opacity', '0')
    const last = await pose()
    await page.clock.runFor(250)
    expect(await pose()).toEqual(last)
  }
})

test('a missing panorama leaves its illustrated still and the chapter readable', async ({ page }) => {
  await page.route('**/cinema/tournament-gate.webp', route => route.fulfill({ contentType: 'image/webp', body: 'damaged image' }))
  await page.goto('./#scene-09')
  const chapter = sceneAt(page, 9)
  const cut = chapter.locator('.panorama-window')
  await expect(chapter.locator('.scene-image')).toBeVisible()
  await expect(chapter.locator('h2')).toHaveText('The Tournament')
  await expect(cut.locator('.panorama-plate')).toHaveAttribute('data-ready', 'false')
  expect(await cut.locator('.panorama-poster').evaluate(async el => {
    const img = new Image()
    img.src = getComputedStyle(el).backgroundImage.slice(5, -2)
    await img.decode()
    return img.naturalWidth
  })).toBeGreaterThan(40)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(cut.locator('.panorama-foreground')).toHaveCount(0)
  await expect(cut).not.toHaveAttribute('data-playback', /./)
  // The original resource is still damaged. A reconnect asks for fresh bytes.
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  const recovered = cut.locator('.panorama-plate')
  await expect(recovered).toHaveAttribute('src', /tournament-gate\.webp\?retry=1$/)
  await expect(recovered).toHaveAttribute('data-ready', 'true')
})

test('a late valley painting takes over at the live camera position', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/cinema/home-valley.webp', async route => { await gate; await route.continue() })
  try {
    await page.clock.install({ time: new Date('2026-01-01T10:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T10:01Z'))
    await page.goto('./#scene-20', { waitUntil: 'domcontentloaded' })
    const cut = sceneAt(page, 20).locator('.panorama-window')
    await cut.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect.poll(async () => {
      await page.clock.runFor(16)
      return cut.getAttribute('data-playback')
    }, { intervals: [0] }).toBe('playing')
    const camera = () => cut.locator('.panorama-poster').evaluate(el => getComputedStyle(el).transform)
    const opening = await camera()
    await page.clock.runFor(2200)
    const moving = await camera()
    expect(moving).not.toBe(opening)
    release()
    const full = cut.locator('.panorama-plate')
    await expect(full).toHaveAttribute('data-ready', 'true')
    await expect(full).toHaveCSS('transform', moving)
    expect(await camera()).toBe(moving)
    await page.clock.runFor(3000)
    await expect(cut).toHaveAttribute('data-playback', 'complete')
  } finally { release() }
})

test('the egrets cross visible sky below the cover title', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 })
  await page.clock.install({ time: new Date('2026-01-01T10:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T10:01Z'))
  await page.goto('./')
  const stage = sceneAt(page, 1).locator('.portrait-stage')
  const flight = stage.locator('.river-flight')
  await expect(flight).toBeAttached()
  await flight.locator('i').first().evaluate(async el => {
    const image = new Image()
    image.src = getComputedStyle(el).backgroundImage.slice(5, -2)
    await image.decode()
  })
  for (const progress of [.40, .61]) {
    await expect.poll(async () => {
      await page.clock.runFor(32)
      return stage.evaluate(el => Number(el.style.getPropertyValue('--cinematic-progress')))
    }, { intervals: [0] }).toBeGreaterThanOrEqual(progress)
    const on = await page.screenshot({ scale: 'css' })
    await flight.evaluate(el => { el.style.visibility = 'hidden' })
    const off = await page.screenshot({ scale: 'css' })
    await flight.evaluate(el => el.style.removeProperty('visibility'))
    const visibleInk = await page.evaluate(async ([a, b]) => {
      const pixels = async (data: string) => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + data
        await image.decode()
        const tile = document.createElement('canvas')
        tile.width = image.width; tile.height = image.height
        const ctx = tile.getContext('2d')!
        ctx.drawImage(image, 0, 0)
        return ctx.getImageData(0, 0, tile.width, tile.height).data
      }
      const [on, off] = await Promise.all([pixels(a), pixels(b)])
      let count = 0
      for (let i = 0; i < on.length; i += 4) {
        if (Math.max(Math.abs(on[i] - off[i]), Math.abs(on[i + 1] - off[i + 1]), Math.abs(on[i + 2] - off[i + 2])) > 12) count++
      }
      return count
    }, [on.toString('base64'), off.toString('base64')])
    expect(visibleInk).toBeGreaterThan(60)
  }
})
