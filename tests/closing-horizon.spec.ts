import { expect, type Locator, type Page } from '@playwright/test'
import { test, oracle, openBook, readAt, sceneAt } from './reader-harness'
import { measureReadingContrast } from './readability'

async function readEnding(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const scene = sceneAt(page, 20)
  await expect(scene.locator('.scene-image[src]')).toHaveCount(1)
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  return scene
}

async function seamDifference(page: Page, scene: Locator, sky: Locator) {
  // The last beat can extend below a resized tablet viewport. Capture its
  // containing scene so the painting and the page on both sides are present.
  const png = await scene.screenshot({ scale: 'css' })
  const bounds = await sky.evaluate(node => {
    const rect = node.getBoundingClientRect()
    const container = node.closest('[data-scene]')!.getBoundingClientRect()
    return { x: rect.x - container.x, y: rect.y - container.y, width: rect.width, height: rect.height }
  })
  return page.evaluate(async ({ bounds, encoded }) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + encoded
    await image.decode()
    const tile = document.createElement('canvas')
    tile.width = image.width
    tile.height = image.height
    const ctx = tile.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const pixels = ctx.getImageData(0, 0, tile.width, tile.height).data
    let worst = 0
    for (const x of [bounds.x + 3, bounds.x + 8, bounds.x + bounds.width - 8, bounds.x + bounds.width - 3]) {
      for (const edge of [bounds.y, bounds.y + bounds.height]) {
        const referenceY = Math.floor(edge + (edge === bounds.y ? -3 : 3))
        if (Math.floor(x) < 0 || Math.floor(x) >= tile.width || referenceY < 0 || referenceY >= tile.height) {
          throw new Error('The scene capture must include both sides of each horizon seam')
        }
        for (let y = Math.floor(edge) - 1; y <= Math.ceil(edge) + 1; y++) {
          for (let c = 0; c < 3; c++) {
            const ink = pixels[(y * tile.width + Math.floor(x)) * 4 + c]
            const ground = pixels[(referenceY * tile.width + Math.floor(x)) * 4 + c]
            worst = Math.max(worst, Math.abs(ink - ground))
          }
        }
      }
    }
    return worst
  }, { bounds, encoded: png.toString('base64') })
}

test('only the final beat borrows the already-loaded sky, with readable lines and seamless edges', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const requests: string[] = []
  page.on('request', request => { if (request.url().endsWith('/portrait/20.webp')) requests.push(request.url()) })
  await openBook(page)
  expect(requests).toHaveLength(0)
  await expect(sceneAt(page, 19).locator('.closing-horizon')).toHaveCount(0)
  const scene = await readEnding(page)
  const sky = scene.locator('.closing-horizon')
  await expect(sky).toHaveAttribute('style', /portrait\/20\.webp/)
  const words = scene.locator('[data-beat="2"] .beat-text')
  const sentences = words.locator('em > span')
  expect(await words.textContent()).toBe(oracle.scenes[19].beats[1])
  for (const width of [320, 393]) {
    await page.setViewportSize({ width, height: 852 })
    for (const size of [100, 200]) {
      await page.evaluate(size => document.documentElement.style.setProperty('font-size', size + '%'), size)
      await readEnding(page)
      // Resizing restores the previous reading anchor on a rendering frame.
      // Position both farewell sentences before sampling their screen pixels.
      await readAt(words)
      const separate = await sentences.evaluateAll(nodes => {
        const begin = document.createRange(), end = document.createRange()
        begin.selectNodeContents(nodes[1].firstChild!)
        begin.setEnd(nodes[1].firstChild!, 3)
        end.selectNodeContents(nodes[0].firstChild!)
        const previous = [...end.getClientRects()].at(-1)!
        return { next: begin.toString(), below: begin.getBoundingClientRect().y > previous.y + 1 }
      })
      expect(separate).toEqual({ next: 'And', below: true })
      expect((await measureReadingContrast(page, words)).minimum).toBeGreaterThanOrEqual(4.5)
      expect(await seamDifference(page, scene, sky)).toBeLessThanOrEqual(3)
      const [left, right, bottom] = await sky.evaluate(el => {
        const style = getComputedStyle(el, '::before')
        const scale = parseFloat(style.backgroundSize) / 1086
        const x = parseFloat(style.backgroundPositionX), y = parseFloat(style.backgroundPositionY)
        return [-x / scale, (el.clientWidth - x) / scale, (el.clientHeight - y) / scale]
      })
      expect(left).toBeGreaterThan(315)
      expect(right, 'Sun centre is at x≈650').toBeLessThan(605)
      expect(bottom, 'Figures begin below y≈725').toBeLessThan(410)
    }
  }
  expect(requests).toHaveLength(1)
})

test('a failed full portrait can use its preview and a missing preview leaves the closing words readable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const broken = { contentType: 'image/webp', body: 'damaged image' }
  await page.route(/\/portrait\/20\.webp(?:\?|$)/, r => r.fulfill(broken))
  await page.goto('./#scene-20', { waitUntil: 'domcontentloaded' })
  const scene = await readEnding(page), sky = scene.locator('.closing-horizon')
  await expect(sky).toHaveAttribute('style', /portrait\/preview\/20\.webp/)
  await page.route(/\/portrait\/preview\/20\.webp(?:\?|$)/, r => r.fulfill(broken))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(scene.locator('.scene-image')).toHaveAttribute('data-fallback', 'true')
  await expect(sky).not.toHaveAttribute('style', /url/)
  expect(await scene.locator('.passage').textContent()).toBe(oracle.scenes[19].text)
  expect((await measureReadingContrast(page, scene.locator('[data-beat="2"] .beat-text'))).minimum).toBeGreaterThanOrEqual(4.5)
})

test.describe('static closing page', () => {
  test.use({ javaScriptEnabled: false })
  test('the farewell sentences still read in order without script', async ({ page }) => {
    await page.goto('./#scene-20')
    const scene = sceneAt(page, 20)
    await expect(scene.locator('.farewell-lines > span').last()).toHaveText('And together, they became stronger.')
    expect(await scene.locator('.passage').textContent()).toBe(oracle.scenes[19].text)
    await expect(scene.locator('.closing-horizon')).not.toHaveAttribute('style', /url/)
  })
})
