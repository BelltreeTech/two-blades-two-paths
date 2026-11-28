import { expect } from '@playwright/test'
import { deployPath, expectImageFailures, sceneAt, test } from './reader-harness'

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
  const scene = sceneAt(page, 20), image = scene.locator('.scene-image')
  await expect(image).toHaveAttribute('src', /portrait\/20\.webp$/)
  await image.evaluate(img => (img as HTMLImageElement).decode())
  await page.clock.runFor(800)
  await expect(scene.locator('.waiting-artwork')).toHaveCount(0)
  expect(extra).toEqual([])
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
