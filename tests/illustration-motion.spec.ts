import { expect } from '@playwright/test'
import { test, openBook, oracle, sceneAt } from './reader-harness'
import { enterPainting, waitForPose } from './playback-harness'

test('each painting moves over verbatim English and releases its effects outside the reading area', async ({ page }) => {
  await page.clock.install()
  await openBook(page)
  const shots = new Set<string>();
  for (const { id, text, effect } of oracle.scenes) {
    const scene = sceneAt(page, id)
    const stage = await enterPainting(page, id)
    await waitForPose(stage, .005)
    const shot = await stage.getAttribute('data-shot')
    expect(shot).toBeTruthy()
    shots.add(shot!)
    const overlay = stage.locator('.cinematic-art')
    await expect(overlay).toHaveAttribute('aria-hidden', 'true')
    await expect(scene).toHaveAttribute('data-effect', effect)
    expect(await scene.locator('.passage').textContent()).toBe(text)
    const capture = () => stage.evaluate(art => ({
      camera: getComputedStyle(art.querySelector('.camera')!).transform,
      light: getComputedStyle(art.querySelector('.shot-light')!).opacity,
      y: scrollY,
      paragraph: art.closest('section')!.querySelector('.beat-text')!.getBoundingClientRect().top,
    }))
    const before = await capture()
    await page.clock.fastForward(1600)
    await expect(stage).toHaveAttribute('data-playback', 'playing')
    const middle = await capture()
    await page.clock.fastForward(5500)
    await expect(stage).toHaveAttribute('data-playback', 'complete')
    const after = await capture()
    expect(new Set([before, middle, after].map(s => s.camera + '/' + s.light)).size, 'Camera or light changes in scene ' + id).toBeGreaterThan(1)
    expect([middle.y, after.y]).toEqual([before.y, before.y])
    expect([middle.paragraph, after.paragraph]).toEqual([before.paragraph, before.paragraph])
    expect(await page.locator('.cinematic-art').count()).toBeLessThanOrEqual(4)
  }
  expect(shots.size, 'Each storyboard scene has its own camera direction').toBe(20)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.cinematic-art, [data-playback]')).toHaveCount(0)
  await expect(page.locator('#scene-20 .passage')).toHaveText(oracle.scenes[19].text)
})
