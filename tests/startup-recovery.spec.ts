import { expect, test, type Page } from '@playwright/test'
import { oracle } from './reader-harness'

async function entryURL(page: Page) {
  const response = await page.request.get('./')
  const src = (await response.text()).match(/<script\b(?=[^>]*\bid="reader-entry")[^>]*\bsrc="([^"]+)"/)?.[1]
  expect(src, 'The build identifies its own module entry').toBeTruthy()
  return new URL(src!, response.url()).href
}

test('an unavailable entry opens the selectable static chapter; a reload brings back the camera', async ({ page }) => {
  const entry = await entryURL(page)
  await page.route(entry, route => route.fulfill({ status: 503, body: '' }), { times: 1 })
  await page.goto('./#scene-17')

  const book = page.getByRole('main')
  await expect(book).toHaveCount(1)
  await expect(book.locator('.passage')).toHaveText(oracle.scenes.map(scene => scene.text))
  const scores = oracle.scenes.slice(11, 17).map(scene => scene.score || [0, 0])
  await expect(book.locator('[data-score]')).toHaveCount(6)
  for (const [i, [sako, mine]] of scores.entries()) {
    await expect(book.locator('[data-score]').nth(i)).toHaveAccessibleName('Score: Sako ' + sako + ', Mine ' + mine)
  }
  await expect(book.locator('[id^="scene-"]')).toHaveCount(20)
  await expect(page.locator('canvas, [data-current-scene]')).toHaveCount(0)
  const victory = book.locator('#scene-17')
  await expect(victory.locator('.scene-image')).toBeInViewport()
  await expect.poll(() => victory.locator('.scene-image').evaluate((im: HTMLImageElement) => im.complete && im.naturalWidth > 0)).toBe(true)
  const verdict = victory.locator('.match-cut img')
  await expect(verdict).toHaveAttribute('src', /deciding-moment\.webp$/)
  await expect.poll(() => verdict.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThanOrEqual(980)
  const selected = await victory.locator('.beat-text').last().evaluate(el => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const selection = getSelection()!
    selection.removeAllRanges()
    selection.addRange(range)
    return selection.toString()
  })
  expect(selected).toBe(oracle.scenes[16].beats[1])

  await page.reload()
  await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', '17')
  await expect(victory.locator('canvas')).toHaveCount(1)
  await expect(page.getByRole('main')).toHaveCount(1)
  await expect(page.locator('#scene-17')).toHaveCount(1)
})

test('an entry error received before body parsing is shown once when the book is available', async ({ page }) => {
  const entry = await entryURL(page)
  await page.route(entry, route => route.fulfill({ status: 503, body: '' }))
  await page.route('**/?early-entry', async route => {
    const response = await route.fetch()
    // Deliver the same native resource event at a known parser boundary.
    // The real failed request delivers it again after the body exists.
    const signal = `<script>
      if (!document.body && document.readyState === 'loading') {
        document.documentElement.dataset.earlyError = 'true'
        document.getElementById('reader-entry').dispatchEvent(new Event('error'))
      }
    </script>`
    const html = (await response.text()).replace('</head>', signal + '</head>')
    await route.fulfill({ response, body: html })
  })
  await page.goto('./?early-entry#scene-06')
  await expect(page.locator('html')).toHaveAttribute('data-early-error', 'true')
  await expect(page.getByRole('main')).toHaveCount(1)
  await expect(page.locator('#root .passage')).toHaveCount(20)
  await expect(page.locator('#scene-06 .scene-image')).toBeInViewport()
  await expect(page.locator('#scene-06')).toHaveCount(1)
})

test('errors from an illustration and a different module leave the cinematic reader in place', async ({ page }) => {
  await page.route('**/portrait/01.webp', route => route.fulfill({ status: 503, body: '' }))
  await page.route('**/unrelated-module.js', route => route.fulfill({ status: 503, body: '' }))
  await page.goto('./')
  await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', '1')
  await expect(page.locator('#scene-01 .scene-image')).toHaveAttribute('data-fallback', 'true')
  await page.evaluate(() => new Promise<void>(resolve => {
    const other = document.createElement('script')
    other.type = 'module'
    other.src = new URL('unrelated-module.js', location.href).href
    other.addEventListener('error', () => resolve(), { once: true })
    document.head.append(other)
  }))
  await expect(page.locator('[data-current-scene]')).toHaveCount(1)
  await expect(page.getByRole('main')).toHaveCount(1)
  await expect(page.locator('#root .passage')).toHaveCount(20)
  await expect(page.locator('#scene-01')).toHaveCount(1)
  await expect(page.locator('#scene-20 .scene-image')).not.toHaveAttribute('src', /./)
})

test('a failed entry reopens the saved passage even when the initial link named another scene', async ({ page, hasTouch }) => {
  const entry = await entryURL(page)
  for (const { query, fragment, scene } of [
    { query: 'cover', fragment: '', scene: '13' },
    { query: 'linked', fragment: '#scene-06', scene: '13' },
    { query: 'same', fragment: '#scene-06', scene: '06' },
  ]) {
    await page.goto('./?restore=' + query + fragment)
    await expect(page.locator('[data-current-scene]')).toHaveCount(1)
    await page.evaluate(() => document.fonts.ready)
    const section = page.locator('#scene-' + scene)
    const words = section.locator('.beat-text').last()
    // A reader's first gesture cancels pending alignment to the chapter link.
    if (hasTouch) await page.touchscreen.tap(55, 145)
    else await page.mouse.click(55, 145)
    await words.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect.poll(() => page.evaluate(() => {
      const place = history.state?.twoBladesReading
      return place?.y === scrollY ? place.scene : null
    })).toBe('scene-' + scene)
    const before = await words.evaluate(el => el.getBoundingClientRect().top)
    const restoredURL = new URL(page.url())
    expect(restoredURL.hash).toBe(fragment)
    if (fragment !== '#scene-' + scene) restoredURL.hash = ''
    const restoredAddress = restoredURL.pathname + restoredURL.search + restoredURL.hash
    const entryId = await page.evaluate(() => {
      history.replaceState({ ...history.state, readerBookmark: true }, '')
      return history.state.twoBladesEntry
    })
    const image = section.locator('.scene-image')
    const previewURL = new RegExp('/portrait/preview/' + scene + '\\.webp$')
    let release!: () => void
    const held = new Promise<void>(resolve => { release = resolve })
    await page.route(entry, async route => {
      if (fragment) await held
      await route.fulfill({ status: 503, body: '' })
    }, { times: 1 })
    // An in-flight request from the outgoing document can arrive during reload.
    // Keep the original unavailable until the restored document paints its fallback.
    const original = '**/portrait/' + scene + '.webp'
    await page.route(original, route => route.fulfill({ status: 503, body: '' }))
    try {
      await page.reload({ waitUntil: 'commit' })
      if (fragment) {
        // Restore the static passage and allow WebKit to paint it before the
        // late module error completes navigation and reapplies a stale link.
        await expect(image).toHaveAttribute('src', previewURL)
        await image.evaluate(img => (img as HTMLImageElement).decode())
        await expect(words).toBeInViewport()
        if (restoredURL.hash) {
          // The reader can tap the visible sentence while its camera is loading.
          if (hasTouch) await words.tap()
          else await words.click()
        }
      }
    } finally { release() }
    await page.waitForLoadState('load')
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
    })
    await expect(page.locator('[data-current-scene]')).toHaveCount(0)
    await expect.poll(async () => Math.abs(await words.evaluate(el => el.getBoundingClientRect().top) - before)).toBeLessThan(3)
    expect(await page.evaluate(() => {
      const state = history.state
      const stored = JSON.parse(sessionStorage.getItem('two-blades:reading:' + state.twoBladesEntry)!)
      return [location.pathname + location.search + location.hash, state.twoBladesEntry,
        state.readerBookmark, state.twoBladesReading.address, stored[0]]
    })).toEqual([restoredAddress, entryId, true, restoredAddress, restoredAddress])
    if (restoredURL.hash) {
      // WebKit can perform this native fragment alignment after the last
      // layout frame. The saved paragraph wins until the reader intervenes.
      const alignChapter = () => section.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
      await alignChapter()
      await expect.poll(async () => Math.abs(await words.evaluate(el => el.getBoundingClientRect().top) - before)).toBeLessThan(3)
      await section.evaluate(el => {
        const link = document.createElement('a')
        link.href = '#' + el.id
        link.textContent = 'Return to this chapter heading'
        link.style.cssText = 'position: fixed; inset: 40% auto auto 1rem; z-index: 100'
        document.body.append(link)
      })
      const link = page.getByRole('link', { name: 'Return to this chapter heading' })
      if (hasTouch) await link.tap()
      else await link.click()
      await section.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      expect(Math.abs(await section.evaluate(el => el.getBoundingClientRect().top))).toBeLessThan(2)
    }
    await image.scrollIntoViewIfNeeded()
    await expect(image).toHaveAttribute('src', previewURL)
    await image.evaluate(img => (img as HTMLImageElement).decode())
    await page.unroute(original)
  }
})

test('finishing a failed entry preserves a reader’s in-progress page scroll', async ({ page, hasTouch }) => {
  const entry = await entryURL(page)
  await page.goto('./?swipe#scene-06')
  await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', '6')
  await page.evaluate(() => document.fonts.ready)
  if (hasTouch) await page.touchscreen.tap(55, 145)
  else await page.mouse.click(55, 145)
  await page.locator('#scene-06 .beat-text').last().evaluate(el => el.scrollIntoView({ block: 'center' }))
  await expect.poll(() => page.evaluate(() => history.state?.twoBladesReading?.y === scrollY)).toBe(true)

  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  let firstMove = 0
  let linkAtFirstMove: string | undefined
  await page.exposeFunction('releaseDuringScroll', (y: number, hash: string) => {
    firstMove = y
    linkAtFirstMove = hash
    release()
  })
  await page.route(entry, async route => { await held; await route.fulfill({ status: 503, body: '' }) })
  try {
    await page.reload({ waitUntil: 'commit' })
    const image = page.locator('#scene-06 .scene-image')
    await expect(image).toHaveAttribute('src', /portrait\/preview\/06\.webp/)
    await image.evaluate(img => (img as HTMLImageElement).decode())
    await page.evaluate(() => {
      // MobileSafari can complete the module before the finger lifts and
      // scrollend is delivered. Preserve that order on every tested device.
      window.addEventListener('scrollend', event => {
        if (document.readyState !== 'complete') event.stopImmediatePropagation()
      }, { capture: true })
      window.addEventListener('keydown', event => {
        if (!event.isTrusted || event.key !== 'PageDown') return
        const start = scrollY
        const onScroll = () => {
          if (scrollY <= start + 2) return
          window.removeEventListener('scroll', onScroll)
          const server = window as unknown as { releaseDuringScroll(y: number, hash: string): Promise<void> }
          void server.releaseDuringScroll(scrollY, location.hash)
        }
        window.addEventListener('scroll', onScroll, { passive: true })
      }, { once: true })
      window.addEventListener('load', () => { document.body.dataset.loadedY = String(scrollY) }, { once: true })
    })
    // A real PageDown remains in flight when the server answers. The browser
    // must not go back to the initial chapter, even for the frame at load.
    await page.keyboard.down('PageDown')
    await expect.poll(() => firstMove).toBeGreaterThan(0)
    await page.waitForLoadState('load')
    const loadedY = await page.locator('body').getAttribute('data-loaded-y')
    expect(Number(loadedY)).toBeGreaterThanOrEqual(firstMove - 1)
    expect(linkAtFirstMove).toBe('')
    await expect(page).toHaveURL(/\?swipe$/)
  } finally {
    release()
    await page.keyboard.up('PageDown')
  }
})

test('the complete chapter is readable before the module arrives and keeps an active selection', async ({ page }) => {
  const entry = await entryURL(page)
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route(entry, async route => { await held; await route.continue() })
  try {
    await page.goto('./#scene-06', { waitUntil: 'commit' })
    await expect(page.locator('.passage')).toHaveText(oracle.scenes.map(s => s.text))
    await expect(page.locator('[data-current-scene]')).toHaveCount(0)
    const preview = page.locator('#scene-06 .scene-image')
    await expect(preview).toHaveAttribute('src', /portrait\/preview\/06\.webp/)
    await preview.evaluate(im => (im as HTMLImageElement).decode())
    await expect(preview).toBeInViewport()
    await page.mouse.click(55, 145)
    const words = page.locator('#scene-13 .beat-text').first()
    await words.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expect.poll(() => page.evaluate(() => history.state?.twoBladesReading?.scene)).toBe('scene-13')
    const before = await words.evaluate(el => {
      const range = new Range()
      range.selectNodeContents(el)
      getSelection()!.removeAllRanges()
      getSelection()!.addRange(range)
      return el.getBoundingClientRect().top
    })
    release()
    await page.waitForLoadState('load')
    expect(await page.evaluate(() => getSelection()?.toString())).toBe(oracle.scenes[12].beats[0])
    await expect(page.locator('[data-current-scene]')).toHaveCount(0)
    await page.evaluate(() => getSelection()!.removeAllRanges())
    await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', '13')
    await expect.poll(async () => Math.abs(await words.evaluate(el => el.getBoundingClientRect().top) - before)).toBeLessThan(3)
  } finally { release() }
})

test('a stalled static preview does not block the original painting after an entry failure', async ({ page }) => {
  const entry = await entryURL(page)
  let releasePreview!: () => void
  const held = new Promise<void>(resolve => { releasePreview = resolve })
  const previewURL = '**/portrait/preview/06.webp'
  const previewRequested = page.waitForRequest(previewURL)
  await page.route(previewURL, async route => { await held; await route.continue() })
  await page.route(entry, async route => {
    await previewRequested
    await route.fulfill({ status: 503, body: '' })
  })
  try {
    await page.goto('./#scene-06', { waitUntil: 'commit' })
    const painting = page.locator('#scene-06 .scene-image')
    await expect(painting).toHaveAttribute('src', /\/portrait\/06\.webp$/)
    await painting.evaluate(img => (img as HTMLImageElement).decode())
    await expect(painting).toBeInViewport()
    await expect(page.locator('[data-current-scene]')).toHaveCount(0)
  } finally { releasePreview() }
})

test('a search result stays in view when a chapter link finishes loading', async ({ page }) => {
  const entry = await entryURL(page)
  const cases = [
    { phrase: 'Sako wins!', scene: '17' },
    { phrase: 'want to be one of a kind', scene: '6' },
    { phrase: 'One of a Kind', scene: '5' },
  ]
  for (const { phrase, scene } of cases) {
    let release!: () => void
    const held = new Promise<void>(resolve => { release = resolve })
    await page.route(entry, async route => { await held; await route.continue() }, { times: 1 })
    try {
      await page.goto('./?find=' + scene + '#scene-06', { waitUntil: 'commit' })
      await expect(page.locator('#scene-06 .scene-image')).toHaveAttribute('src', /preview/)
      const before = await page.evaluate(query => {
        // Both target browser engines expose their text search through window.find.
        const browser = window as unknown as { find(text: string): boolean }
        if (!browser.find(query)) throw new Error('No result for ' + query)
        return getSelection()!.getRangeAt(0).getBoundingClientRect().top
      }, phrase)
      release()
      await page.waitForLoadState('load')
      const result = await page.evaluate(() => {
        const selection = getSelection()!
        return { text: selection.toString(), top: selection.getRangeAt(0).getBoundingClientRect().top }
      })
      expect(result.text).toBe(phrase)
      expect(Math.abs(result.top - before)).toBeLessThan(3)
      await page.evaluate(() => getSelection()!.removeAllRanges())
      await expect(page.locator('[data-current-scene]')).toHaveAttribute('data-current-scene', scene)
    } finally { release() }
  }
})

test('Safari can keep an unfocused native search result until the reader returns to the page', async ({ page }) => {
  const entry = await entryURL(page)
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route(entry, async route => { await held; await route.continue() })
  try {
    await page.goto('./#scene-06', { waitUntil: 'commit' })
    await expect(page.locator('#scene-06 .scene-image')).toHaveAttribute('src', /preview/)
    const words = page.locator('#scene-17 .beat-text').last()
    await words.evaluate(el => {
      // The Safari search HUD owns focus and the highlight. Its DOM event
      // sequence was captured separately from the iPhone simulator's actual UI.
      Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => false })
      document.dispatchEvent(new Event('selectionchange'))
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
      document.dispatchEvent(new Event('selectionchange'))
    })
    const original = await words.elementHandle()
    release()
    await page.waitForLoadState('load')
    expect(await original!.evaluate(el => el.isConnected)).toBe(true)
    await expect(page.locator('[data-current-scene]')).toHaveCount(0)
    await page.evaluate(() => Reflect.deleteProperty(document, 'hasFocus'))
    await page.mouse.click(40, 85)
    await expect(page.locator('[data-current-scene]')).toHaveCount(1)
    await expect(words).toBeInViewport()
  } finally { release() }
})
