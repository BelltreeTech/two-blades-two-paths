import { expect } from '@playwright/test'
import { deployPath, expectImageFailures, sceneAt, test, visitScene } from './reader-harness'

test('a slow chapter link shows its own preview while its original stays first', async ({ page }) => {
  const requested: string[] = []
  page.on('request', request => requested.push(new URL(request.url()).pathname))
  let release!: () => void
  const original = new Promise<void>(resolve => { release = resolve })
  await page.route('**/portrait/06.webp', async route => { await original; await route.continue() })
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('./#scene-06', { waitUntil: 'domcontentloaded' })
    const scene = sceneAt(page, 6), stage = scene.locator('.portrait-stage')
    const image = stage.getByRole('img')
    await expect(image).toHaveCount(1)
    await expect(image).toHaveAttribute('src', /portrait\/06\.webp$/)
    await expect(image).toHaveAttribute('fetchpriority', 'high')
    await expect(scene.locator('.beat-text em')).toContainText('I want to be one of a kind, not number one.')
    await expect.poll(() => page.evaluate(() => performance.getEntriesByType('resource')
      .some(entry => entry.name.endsWith('/portrait/preview/06.webp')))).toBe(true)
    expect(requested.filter(path => /\/portrait\/\d+\.webp$/.test(path))).toEqual([deployPath + 'portrait/06.webp'])
    await expect(stage.locator('.waiting-artwork')).toHaveAttribute('aria-hidden', 'true')
    await expect(stage.locator('.cinematic-art')).toHaveCount(0)

    const preview = stage.locator('.waiting-artwork')
    await expect(preview).toBeVisible()
    await expect(preview).toHaveCSS('background-image', /portrait\/preview\/06\.webp/)
    expect((await preview.boundingBox())?.height).toBeCloseTo((await stage.boundingBox())!.height, 0)
    const reservedHeight = (await stage.boundingBox())!.height
    release()
    await image.evaluate(img => (img as HTMLImageElement).decode())
    await expect(stage.locator('.waiting-artwork')).toHaveCount(0)
    await expect(stage.locator('.cinematic-art')).toHaveCount(0)
    expect((await stage.boundingBox())!.height).toBeCloseTo(reservedHeight, 0)
  } finally { release() }
})

test('a fast original never starts an extra preview when the waiting time elapses', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2025-02-01T00:10:00Z'))
  const extra: string[] = []
  page.on('request', request => {
    if (/\/(portrait\/preview|atmosphere)\/\d+\.webp/.test(request.url())) extra.push(request.url())
  })
  await page.goto('./#scene-20', { waitUntil: 'domcontentloaded' })
  const scene = sceneAt(page, 20), image = scene.locator('.scene-image[data-fallback="false"]')
  await expect(image).toHaveAttribute('src', /portrait\/20\.webp$/)
  await image.evaluate(img => (img as HTMLImageElement).decode())
  await page.clock.runFor(800)
  await expect(scene.locator('.closing-horizon')).toHaveAttribute('style', /portrait\/20\.webp/)
  await expect(scene.locator('.waiting-artwork')).toHaveCount(0)
  expect(extra).toEqual([])
})

test('the current original stays available while the prefetch observer is pending', async ({ page, hasTouch }) => {
  // Hold only the positive-margin prefetch window. Viewport observations,
  // real image transfers, decode, and the reader's scroll updates run normally.
  await page.addInitScript(() => {
    const ready = new Promise<void>(resolve =>
      window.addEventListener('release-prefetch', () => resolve(), { once: true }))
    window.IntersectionObserver = class extends IntersectionObserver {
      observe(target: Element) {
        if (parseFloat(this.rootMargin) > 0) void ready.then(() => super.observe(target))
        else super.observe(target)
      }
    }
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const originals: string[] = []
  page.on('request', request => {
    const file = new URL(request.url()).pathname.match(/\/portrait\/(\d+)\.webp$/)
    if (file) originals.push(file[1])
  })
  await page.goto('./#scene-20', { waitUntil: 'domcontentloaded' })
  const ending = sceneAt(page, 20)
  // This reflection uses the original only once the load handler releases
  // first-transfer priority and the cinematic reader still owns that image.
  await expect(ending.locator('.closing-horizon')).toHaveAttribute('style', /portrait\/20\.webp/)
  await ending.locator('.scene-image').evaluate(img => (img as HTMLImageElement).decode())
  expect(new Set(originals)).toEqual(new Set(['20']))

  // Give the reader control before moving away from the initial fragment.
  if (hasTouch) await page.touchscreen.tap(55, 145)
  else await page.mouse.click(55, 145)
  const next = await visitScene(page, 10)
  const image = next.locator('.scene-image')
  await expect(image).toHaveAttribute('src', /portrait\/10\.webp$/)
  await image.evaluate(img => (img as HTMLImageElement).decode())
  await expect(ending.locator('.scene-image')).not.toHaveAttribute('src')
  expect(new Set(originals)).toEqual(new Set(['20', '10']))

  await page.evaluate(() => window.dispatchEvent(new Event('release-prefetch')))
  await expect(sceneAt(page, 11).locator('.scene-image')).toHaveAttribute('src', /portrait\/11\.webp$/)
  await expect(ending.locator('.scene-image')).not.toHaveAttribute('src')
  await expect(sceneAt(page, 1).locator('.scene-image')).not.toHaveAttribute('src')
})

test('a delayed failure keeps the ending readable through its preview and recovery', async ({ page, baseURL }) => {
  expectImageFailures(page, [new URL('portrait/20.webp', baseURL).href])
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/portrait/20.webp', async route => {
    await held
    await route.fulfill({ status: 503, body: 'Temporarily unavailable' })
  })
  try {
    await page.goto('./#scene-20', { waitUntil: 'domcontentloaded' })
    const scene = sceneAt(page, 20), image = scene.locator('.scene-image'), sky = scene.locator('.closing-horizon')
    await expect(sky).toHaveAttribute('style', /portrait\/preview\/20\.webp/)
    await expect(scene.locator('.farewell-lines')).toContainText('And together, they became stronger.')
    release()
    await expect(image).toHaveAttribute('data-fallback', 'true')
    await image.evaluate(img => (img as HTMLImageElement).decode())
    await expect(sky).toHaveAttribute('style', /portrait\/preview\/20\.webp/)
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(image).toHaveAttribute('src', /portrait\/20\.webp\?retry=1/)
    await image.evaluate(img => (img as HTMLImageElement).decode())
    await expect(sky).toHaveAttribute('style', /portrait\/20\.webp\?retry=1/)
  } finally { release() }
})
