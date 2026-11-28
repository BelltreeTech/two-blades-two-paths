import { expect } from '@playwright/test'
import { test, openBook, sceneAt } from './reader-harness'
import { enterPainting, waitForPose } from './playback-harness'

declare global {
  interface Window { sampledOpeningSurfaces: number }
}

test('a nearby return reuses the opening painting and a cold return rebuilds its sampled artwork', async ({ page }) => {
  await page.addInitScript(() => {
    const counted = new WeakSet<HTMLCanvasElement>()
    window.sampledOpeningSurfaces = 0
    CanvasRenderingContext2D.prototype.drawImage = new Proxy(CanvasRenderingContext2D.prototype.drawImage, {
      apply(target, ctx: CanvasRenderingContext2D, args) {
        const source = args[0]
        if (source instanceof HTMLImageElement && source.matches('[data-scene="1"] .scene-image') &&
            !ctx.canvas.isConnected && !counted.has(ctx.canvas)) {
          counted.add(ctx.canvas)
          window.sampledOpeningSurfaces++
        }
        return Reflect.apply(target, ctx, args)
      },
    })
  })
  await openBook(page)
  const opening = sceneAt(page, 1)
  const image = opening.locator('.scene-image')
  const samples = () => page.evaluate(() => window.sampledOpeningSurfaces)
  await waitForPose(await enterPainting(page, 1), .13)
  const first = await samples()
  expect(first).toBeGreaterThan(0)

  await enterPainting(page, 2)
  await expect(image).toHaveAttribute('src', /01\.webp$/)
  await waitForPose(await enterPainting(page, 1), .13)
  expect(await samples()).toBe(first)

  await enterPainting(page, 11)
  await expect(image).not.toHaveAttribute('src', /.+/)
  await waitForPose(await enterPainting(page, 1), .13)
  expect(await samples()).toBe(first * 2)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(opening.locator('canvas')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(samples).toBe(first * 3)
})
