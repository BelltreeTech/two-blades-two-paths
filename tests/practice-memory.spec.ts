import { expect, type Locator, type Page } from '@playwright/test'
import { test, sceneAt, oracle } from './reader-harness'

const skyURL = /\/portrait\/01\.webp(?:\?|$)/
const practiceURL = /\/portrait\/02\.webp(?:\?|$)/

async function start(page: Page) {
  await page.setViewportSize({ width: 393, height: 852 })
  await page.clock.install({ time: new Date('2026-01-01T10:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T10:01Z'))
  await page.goto('./#scene-15', { waitUntil: 'domcontentloaded' })
  const art = sceneAt(page, 15).locator('.portrait-stage')
  await art.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  // Entry priority can release the source before the near-scene observer reports.
  // Start the cut only after the current cinematic reader has decoded its arena.
  const arena = art.locator('.scene-image')
  await expect.poll(() => arena.evaluate(async (image: HTMLImageElement) => {
    if (image.dataset.fallback !== 'false' || !image.complete || !image.naturalWidth) return ''
    try {
      await image.decode()
      return image.isConnected ? image.currentSrc : ''
    } catch { return '' }
  }), { message: 'Decoded arena artwork for scene 15' }).toMatch(/\/portrait\/15\.webp(?:\?|$)/)
  return art
}

async function advance(page: Page, art: Locator, target: number) {
  await expect.poll(async () => {
    await page.clock.runFor(32)
    return art.evaluate(el => Number(el.style.getPropertyValue('--cinematic-progress')))
  }, { intervals: [0, 0, 0, 1] }).toBeGreaterThanOrEqual(target)
}

// Measure texture in the composited painting. A decoded underlying image
// alone cannot establish that an opaque placeholder did not cover it.
async function paintedColours(page: Page, art: Locator) {
  const png = await art.screenshot({ scale: 'css' })
  return page.evaluate(async encoded => {
    const im = new Image()
    im.src = 'data:image/png;base64,' + encoded
    await im.decode()
    const tile = document.createElement('canvas')
    tile.width = 48
    tile.height = 40
    const ctx = tile.getContext('2d')!
    ctx.drawImage(im, im.width * .1, im.height * .18, im.width * .8, im.height * .55, 0, 0, 48, 40)
    const pixels = ctx.getImageData(0, 0, 48, 40).data
    const bins = new Set<number>()
    for (let i = 0; i < pixels.length; i += 4) {
      bins.add((pixels[i] >> 4) * 256 + (pixels[i + 1] >> 4) * 16 + (pixels[i + 2] >> 4))
    }
    return bins.size
  }, png.toString('base64'))
}

test('the decoded mountain fills the interval between the two different poses', async ({ page }) => {
  const art = await start(page)
  const training = art.locator('.memory-exposure'), sky = art.locator('.memory-sky')
  await expect(art.locator('.cinematic-art img')).toHaveCount(2)
  await expect(training).toHaveAttribute('src', practiceURL)
  await expect(sky).toHaveAttribute('src', skyURL)
  await expect(training).toHaveAttribute('data-ready', 'true')
  await expect(sky).toHaveAttribute('data-ready', 'true')
  await advance(page, art, .12)
  await expect(training).toHaveCSS('opacity', '1')
  await expect(sky).toHaveCSS('opacity', '0')
  const camera = (layer: Locator) => layer.evaluate(el => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform)
    return { scale: matrix.a, x: matrix.e }
  })
  const openingPractice = await camera(training)
  expect(openingPractice.scale).toBeGreaterThan(1.09)
  await advance(page, art, .409)
  await expect(sky).toHaveCSS('opacity', '1')
  expect((await camera(training)).scale).toBeLessThan(openingPractice.scale - .05)
  const firstSummit = await camera(sky)
  expect(await paintedColours(page, art)).toBeGreaterThan(25)
  await advance(page, art, .445)
  await expect(training).toHaveCSS('opacity', '0')
  await expect(sky).toHaveCSS('opacity', '1')
  const secondSummit = await camera(sky)
  expect(secondSummit.scale).toBeLessThan(firstSummit.scale)
  expect(secondSummit.x).toBeLessThan(firstSummit.x)
  await advance(page, art, .68)
  await expect(sky).toHaveCSS('opacity', '0')
  await expect(sceneAt(page, 15).locator('[data-score]')).toHaveAccessibleName('Score: Sako 1, Mine 2')
  expect(await sceneAt(page, 15).locator('.passage').textContent()).toBe(oracle.scenes[14].text)
})

test('a corrupt dawn cannot put a flat frame over the remembered practice or arena', async ({ page }) => {
  await page.route(skyURL, r => r.fulfill({ contentType: 'image/webp', body: 'damaged image' }))
  const art = await start(page)
  const training = art.locator('.memory-exposure'), sky = art.locator('.memory-sky')
  await expect(training).toHaveAttribute('data-ready', 'true')
  await advance(page, art, .416)
  await expect(training).toHaveCSS('opacity', '1')
  await expect(sky).toHaveCSS('opacity', '0')
  expect(await paintedColours(page, art)).toBeGreaterThan(25)
  await advance(page, art, .445)
  await expect(training).toHaveCSS('opacity', '0')
  expect(await paintedColours(page, art)).toBeGreaterThan(25)
})

for (const delayed of ['sky', 'practice'] as const) {
  test('a late ' + delayed + ' waits for the next visit without changing the current cut', async ({ page }) => {
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    await page.route(delayed === 'sky' ? skyURL : practiceURL, async route => {
      await gate
      await route.continue()
    })
    try {
      const art = await start(page)
      const training = art.locator('.memory-exposure'), sky = art.locator('.memory-sky')
      if (delayed === 'sky') {
        await expect(training).toHaveAttribute('data-ready', 'true')
        await page.clock.runFor(100)
        await expect(art).toHaveAttribute('data-playback', 'playing')
      }
      await advance(page, art, .39)
      await expect(training).toHaveCSS('opacity', delayed === 'sky' ? '1' : '0')
      await expect(sky).toHaveCSS('opacity', '0')
      release()
      await expect(delayed === 'sky' ? sky : training).toHaveAttribute('data-ready', 'true')
      await advance(page, art, .415)
      await expect(training).toHaveCSS('opacity', delayed === 'sky' ? '1' : '0')
      await expect(sky).toHaveCSS('opacity', '0')
      expect(await paintedColours(page, art)).toBeGreaterThan(25)
      if (delayed === 'sky') {
        await page.evaluate(() => {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
          document.dispatchEvent(new Event('visibilitychange'))
        })
        await page.clock.runFor(32)
        await page.evaluate(() => {
          Reflect.deleteProperty(document, 'hidden')
          document.dispatchEvent(new Event('visibilitychange'))
        })
        await expect(sky).toHaveAttribute('data-ready', 'true')
        await advance(page, art, .448)
        await expect(sky).toHaveCSS('opacity', '0')
      }
      await sceneAt(page, 19).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await expect(art.locator('.cinematic-art')).toHaveCount(0)
      await art.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await expect(training).toHaveAttribute('data-ready', 'true')
      await expect(sky).toHaveAttribute('data-ready', 'true')
      await advance(page, art, .12)
      await expect(training).toHaveCSS('opacity', '1')
      await advance(page, art, .415)
      await expect(sky).toHaveCSS('opacity', '1')
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(art.locator('.cinematic-art')).toHaveCount(0)
      await expect(art.locator('.scene-image')).toBeVisible()
    } finally { release() }
  })
}

test.describe('static memory scene', () => {
  test.use({ javaScriptEnabled: false })
  test('the present-day picture, passage and score open directly with script disabled', async ({ page }) => {
    await page.goto('./#scene-15')
    const scene = sceneAt(page, 15)
    await expect(scene.locator('.cinematic-art')).toHaveCount(0)
    await scene.locator('.scene-image').evaluate(el => (el as HTMLImageElement).decode())
    await expect(scene.locator('.scene-image')).toHaveAttribute('src', /\/portrait\/15\.webp$/)
    await expect(scene.locator('[data-score]')).toHaveAccessibleName('Score: Sako 1, Mine 2')
    expect(await scene.locator('.passage').textContent()).toBe(oracle.scenes[14].text)
  })
})
