import { expect, type Locator } from '@playwright/test'
import { measureReadingContrast } from './readability'
import { test, oracle, sceneAt } from './reader-harness'

function light(score: Locator) {
  return score.locator('.scored').evaluate(digit => getComputedStyle(digit, '::before').animationName)
}

test('each point lights with its painting and only the scorer carries the lasting mark', async ({ page, hasTouch }) => {
  await page.setViewportSize({ width: 393, height: 852 })
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T10:01:00Z'))
  for (const [index, cue] of [.23, .095, .64, .48, .42].entries()) {
    const id = index + 13
    const scorer = index < 2 ? 'Mine' : 'Sako'
    const points = oracle.scenes[id - 1].score!
    await page.goto('./#scene-' + id)
    const scene = sceneAt(page, id), score = scene.locator('[data-score]')
    const stage = scene.locator('.portrait-stage')
    await expect(page.locator('[data-current-scene]')).toHaveCount(1)
    await page.evaluate(() => document.fonts.ready)
    // A reader engages the page before scrolling from the chapter panorama
    // to the score. This ends the browser's pending initial chapter alignment.
    if (hasTouch) await page.touchscreen.tap(55, 145)
    else await page.mouse.click(55, 145)
    const frameScore = () => score.evaluate(el => scrollBy({ top: el.getBoundingClientRect().bottom - innerHeight + 42, behavior: 'instant' }))
    await frameScore()
    await stage.locator('.scene-image[src]').evaluate(img => (img as HTMLImageElement).decode())
    for (let frame = 0; frame < 25; frame++) {
      await page.clock.runFor(16)
      if (await stage.getAttribute('data-playback') === 'playing' && await score.getAttribute('data-in-view') !== null) break
      await frameScore()
    }
    await expect(score).toBeInViewport({ ratio: .8 })
    await expect(score).toHaveAttribute('data-in-view', '')
    await expect(score).not.toHaveAttribute('data-score-alone', '')
    await expect(score).toHaveAccessibleName('Score: Sako ' + points[0] + ', Mine ' + points[1])
    await expect(score).toHaveAccessibleDescription('Point for ' + scorer + '.')
    await expect(score.locator('.scored')).toHaveText(String(points[scorer === 'Sako' ? 0 : 1]))
    expect(await light(score)).toBe('none')
    let progress = 0
    for (let step = 0; progress < cue && step < 110; step++) {
      expect(await score.getAttribute('data-point-cued')).toBeNull()
      await page.clock.runFor(48)
      progress = await stage.evaluate(el => Number(el.style.getPropertyValue('--cinematic-progress')))
    }
    expect(progress).toBeGreaterThanOrEqual(cue)
    expect(progress).toBeLessThan(cue + .035)
    expect(await light(score)).toBe('point-light')
    await expect(score.locator('b:not(.scored)')).toHaveCSS('opacity', '1')
    await expect(score.locator('.scored')).toHaveCSS('opacity', '1')
    await expect(score.locator('.scored')).toHaveCSS('color', scorer === 'Mine' ? 'rgb(255, 221, 167)' : 'rgb(220, 242, 255)')
  }
})

test('a later reading position and a return to the same score each receive a finite local cue', async ({ page }) => {
  await page.goto('./#scene-17')
  const scene = sceneAt(page, 17), score = scene.locator('[data-score]')
  // A real reader's input ends the initial fragment restoration. A script-only
  // scroll issued during pageshow can still be moved back to the painting.
  await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', '17')
  await scene.locator('.portrait-heading').click()
  const enter = () => score.evaluate(el => scrollBy({ top: el.getBoundingClientRect().top - 38, behavior: 'instant' }))
  await enter()
  await expect(score).toHaveAttribute('data-score-alone', '')
  await expect.poll(() => light(score)).toBe('point-light')
  await expect.poll(() => score.evaluate(el => el.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length)).toBe(0)
  await expect(score.locator('.scored')).toHaveText('3')
  await sceneAt(page, 19).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(score).not.toHaveAttribute('data-in-view', '')
  // The top hairline at the edge of the viewport must not spend the
  // reading emphasis before the number itself comes into view.
  await score.evaluate(el => scrollBy({ top: el.getBoundingClientRect().top - innerHeight + 3, behavior: 'instant' }))
  await expect(score).toBeInViewport()
  await expect(score).not.toHaveAttribute('data-in-view', '')
  await score.evaluate(el => scrollBy({ top: el.getBoundingClientRect().top + 10, behavior: 'instant' }))
  await expect(score).toBeInViewport()
  await expect(score).not.toHaveAttribute('data-in-view', '')
  await enter()
  await expect(score).toHaveAttribute('data-in-view', '')
  await expect.poll(() => score.evaluate(el => el.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length)).toBeGreaterThan(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(() => light(score)).toBe('none')
  await expect(score).toHaveAccessibleDescription('Point for Sako.')
  const position = () => score.evaluate(el => el.getBoundingClientRect().top)
  const pausedAt = await position()
  await page.goto(new URL('paths.svg', page.url()).href)
  await page.goBack()
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(async () => Math.abs(await position() - pausedAt)).toBeLessThan(3)
  await expect(score).toHaveAccessibleName('Score: Sako 3, Mine 2')
  await expect(score.locator('.scored')).toHaveText('3')
})

test.describe('static scoring', () => {
  test.use({ javaScriptEnabled: false })
  test('the still score identifies the point without script, including at large text sizes', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 })
    await page.goto('./#scene-16')
    await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%', 'important'))
    const zero = sceneAt(page, 12).locator('[data-score]')
    await expect(zero).toHaveAccessibleName('Score: Sako 0, Mine 0')
    await expect(zero.locator('.scored')).toHaveCount(0)
    for (const [id, state] of [[16, 'level'], [17, 'final']] as const) {
      const score = sceneAt(page, id).locator('[data-score]')
      await expect(score).toHaveAttribute('data-result', state)
      await expect(score).toHaveAccessibleDescription('Point for Sako.')
      expect(await light(score)).toBe('none')
      const display = await score.evaluate(el => {
        const mark = getComputedStyle(el.querySelector('.scored')!, '::after')
        return { stroke: parseFloat(mark.height), fits: [...el.querySelectorAll('span,b')].every(item => {
          const bounds = item.getBoundingClientRect()
          return bounds.width > 0 && bounds.left >= 0 && bounds.right <= innerWidth
        }) }
      })
      expect(display.fits).toBe(true)
      expect(display.stroke).toBeGreaterThanOrEqual(1)
    }
  })
})

test('the awarded digit stays legible at the brightest moment of its point light', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 658 })
  await page.goto('./')
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await page.evaluate(() => document.fonts.ready)
  // The underline identifies the scorer. It is outside the ink of the digit
  // but inside WebKit's typographic range, so exclude it from the backdrop.
  await page.addStyleTag({ content: '.scored::after { visibility: hidden }' })
  for (const id of [13, 17]) {
    const score = sceneAt(page, id).locator('.match-score')
    await score.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect.poll(() => light(score)).toBe('point-light')
    await score.evaluate(el => {
      for (const animation of el.getAnimations({ subtree: true })) {
        animation.pause()
        animation.currentTime = Number(animation.effect!.getTiming().duration) * .32
      }
    })
    const digit = score.locator('b.scored')
    expect((await measureReadingContrast(page, digit, '.scored')).minimum).toBeGreaterThanOrEqual(4.5)
  }
})
