// A fresh tab starts at the cover. Only the browser history entry that the
// reader actually leaves carries its place when Safari rebuilds the document.
export function preserveReadingHistory(staticStart = false) {
  const entryKey = 'twoBladesReading'
  const address = () => location.pathname + location.search + location.hash
  const sceneFragment = /^#scene-(0[1-9]|1[0-9]|20)$/
  const coverAddress = () => sceneFragment.test(location.hash) ? location.pathname + location.search : address()
  function releaseFragment() {
    if (!sceneFragment.test(location.hash)) return
    try { history.replaceState(history.state, '', coverAddress()) } catch { /* Native history remains available. */ }
  }
  const matchesEntry = (url: string | undefined, y: number | undefined) =>
    url === address() || (y === 0 && url === coverAddress())

  // Browsers may snapshot history.state before pagehide. Associate a tab's
  // final scroll offset with this history entry while the document is active.
  function storageKey() {
    let id = history.state?.twoBladesEntry
    if (typeof id !== 'string') {
      id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
      history.replaceState({ ...history.state, twoBladesEntry: id }, '')
    }
    return 'two-blades:reading:' + id
  }
  function readPlace() {
    try {
      const stored = JSON.parse(sessionStorage.getItem(storageKey()) ?? 'null')
      if (Array.isArray(stored)) {
        const [url, y, scene, beat, progress] = stored
        if (matchesEntry(url, y)) return { address: url, y, scene, beat, progress }
      } else if (stored && matchesEntry(stored.address, stored.y)) return stored
    } catch { /* History still works if session storage is unavailable. */ }
    return history.state?.[entryKey]
  }

  const gestures = new AbortController()
  let inputY: number | undefined
  let readerNavigated = false
  if (staticStart) {
    const engage = (event: Event) => {
      inputY ??= scrollY
      // Resting a finger on a sentence does not ask to leave it. A scroll,
      // keyboard command, or link activation takes control of the viewport.
      if (event.type === 'wheel' || event.type === 'touchmove' || event.type === 'keydown' ||
          (event.type === 'click' && event.target instanceof Element && event.target.closest('a[href]'))) readerNavigated = true
    }
    for (const type of ['pointerdown', 'wheel', 'touchmove', 'keydown', 'focusin', 'click']) {
      window.addEventListener(type, engage, { passive: true, signal: gestures.signal })
    }
  }
  // Find-in-page can move to another passage without sending a key, wheel
  // or pointer event to the document. Keep a visible selection in place.
  function preserveSelection() {
    const selection = getSelection()
    if (!selection) return
    if (!selection.rangeCount) {
      // MobileSafari's Find on Page moves the viewport but exposes no DOM
      // range. Its selection changes precede and accompany that movement.
      document.getElementById('root')?.setAttribute('data-empty-selection', '')
      inputY ??= scrollY
      if (Math.abs(scrollY - inputY) <= 1) return
    } else {
      if (selection.isCollapsed || !selection.anchorNode?.parentElement?.closest('#root')) return
      const rect = selection.getRangeAt(0).getBoundingClientRect()
      if (rect.bottom <= 0 || rect.top >= innerHeight) return
      inputY ??= scrollY
    }
    readerNavigated = true
    cancelRestore()
    if (linkedScene && location.hash) {
      const origin = document.getElementById(linkedScene)
      if (origin && Math.abs(origin.getBoundingClientRect().top) > 1) releaseFragment()
    }
  }
  if (staticStart) document.addEventListener('selectionchange', preserveSelection, { signal: gestures.signal })
  let savedY: number | undefined
  type Place = { address: string; y: number; scene?: string; beat?: string; progress: number }
  function savePlace(place: Place, newAddress?: string) {
    try {
      history.replaceState({ ...history.state, [entryKey]: place }, '', newAddress)
      savedY = place.y
    } catch {
      // If Safari keeps the fragment, its previous address still owns the saved place.
      if (newAddress) return
    }
    try {
      const key = storageKey()
      // Reserve one fixed-size slot per history entry. A larger scroll offset
      // can then replace the cover even if the tab's storage fills up later.
      const entry = [place.address, place.y, place.scene, place.beat, Number(place.progress.toFixed(7))]
      const size = JSON.stringify(place.address).length + 64
      try {
        sessionStorage.setItem(key, JSON.stringify(entry).padEnd(size))
      } catch {
        sessionStorage.removeItem(key)
      }
    } catch { /* The history entry is the fallback when storage is full. */ }
  }
  const movedFromLink = () => staticStart && (!restoringLinkedParagraph || readerNavigated) &&
    sceneFragment.test(location.hash) && inputY !== undefined
    && Math.abs(scrollY - inputY) > 1 && document.readyState !== 'complete'
  function remember() {
    // Font substitution can emit scrollend before the cinematic handoff.
    if (staticStart && inputY === undefined && document.readyState !== 'complete') return
    const middle = innerHeight / 2
    const elements = document.querySelectorAll<HTMLElement>('[data-beat]')
    const anchor = Array.from(elements).find(element => element.getBoundingClientRect().bottom >= middle)
      ?? elements[elements.length - 1]
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const section = anchor.closest<HTMLElement>('[data-scene]')
    // The browser can apply an initial chapter fragment when a delayed
    // module finishes. A reader who has moved on owns the current entry.
    const movedAddress = movedFromLink() ? coverAddress() : undefined
    const place = {
      address: movedAddress ?? (scrollY === 0 ? coverAddress() : address()), y: scrollY, scene: section?.id,
      // A chapter heading or score can occupy the space just outside a beat.
      // Retain that signed distance instead of snapping to the beat boundary.
      beat: anchor.dataset.beat, progress: (middle - rect.top) / Math.max(1, rect.height),
    }
    savePlace(place, movedAddress)
  }

  const saved = readPlace()
  const restoration = new AbortController()
  const cancelRestore = () => restoration.abort()
  const hasPlace = saved && matchesEntry(saved.address, saved.y) && Number.isFinite(saved.y) && saved.y >= 0 && Number.isFinite(saved.progress)
  const linkedScene = sceneFragment.test(location.hash) ? location.hash.slice(1) : ''
  const sceneId = hasPlace ? saved.scene : linkedScene
  const section = sceneId ? document.getElementById(sceneId) : null
  const restoringLinkedParagraph = staticStart && hasPlace && saved.y > 0 && linkedScene === section?.id
  if (section) {
    // A delayed module can let WebKit apply the initial fragment again
    // after a saved passage is already visible. Retire the superseded link
    // on this incoming entry and give both stores the same current address.
    if (hasPlace && linkedScene && section.id !== linkedScene && saved.y > 0) {
      const nextAddress = coverAddress()
      savePlace({ ...saved, address: nextAddress }, nextAddress)
    }
    const anchor = (hasPlace && section.querySelector<HTMLElement>('[data-beat="' + Number(saved.beat) + '"]')) || section
    const restore = () => {
      if (!hasPlace) {
        section.scrollIntoView({ block: 'start', behavior: 'instant' })
        return
      }
      if (saved.y === 0) {
        // Some WebKit loads apply the fragment after pageshow. A reader who
        // returned to the cover should have a cover URL in this history entry.
        releaseFragment()
        window.scrollTo({ top: 0, behavior: 'instant' })
        return
      }
      const rect = anchor.getBoundingClientRect()
      const top = scrollY + rect.top + rect.height * saved.progress - innerHeight / 2
      window.scrollTo({ top, behavior: 'instant' })
    }
    const options = { once: true, passive: true, signal: restoration.signal }
    for (const input of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(input, cancelRestore, options)
    if (restoringLinkedParagraph) {
      // On a failed entry WebKit can align the URL fragment after pageshow
      // and font layout. Preserve the paragraph if it lands at the exact
      // chapter heading again, until the reader starts navigating the page.
      const onFragmentScroll = () => {
        if (!readerNavigated && location.hash === '#' + linkedScene &&
            Math.abs(section.getBoundingClientRect().top) <= 1) restore()
      }
      window.addEventListener('scroll', onFragmentScroll, { passive: true, signal: gestures.signal })
    }
    // A reloaded document may mount before or after pageshow. Both Safari’s
    // fragment handling and font substitution can move the native viewport.
    const settle = (afterLoad: boolean) => requestAnimationFrame(() => {
      if (restoration.signal.aborted) return
      restore()
      void document.fonts.ready.then(() => {
        if (!restoration.signal.aborted) restore()
        // Even a fully laid-out static page can be waiting for its entry
        // module. WebKit still owns a final fragment jump at pageshow.
        if (afterLoad) cancelRestore()
      })
    })
    window.addEventListener('pageshow', event => { if (!event.persisted) settle(true) }, options)
    restore()
    if (staticStart || document.readyState === 'complete') settle(document.readyState === 'complete')
  }
  // Some browsers snapshot the history entry before pagehide. Commit a
  // completed gesture while the document is still active, including a return
  // to the cover immediately before a reload of a chapter link.
  const rememberScroll = () => {
    if (scrollY === 0 && savedY !== 0) {
      cancelRestore()
      remember()
    } else if (movedFromLink()) {
      // A deferred entry can finish during a swipe, before scrollend.
      remember()
    }
  }
  window.addEventListener('scroll', rememberScroll, { passive: true })
  document.addEventListener('scrollend', remember)
  const whenHidden = () => { if (document.hidden) remember() }
  window.addEventListener('pagehide', remember)
  document.addEventListener('visibilitychange', whenHidden)
  return (handoff = false) => {
    if (handoff && inputY !== undefined) remember()
    gestures.abort()
    cancelRestore()
    window.removeEventListener('scroll', rememberScroll)
    document.removeEventListener('scrollend', remember)
    window.removeEventListener('pagehide', remember)
    document.removeEventListener('visibilitychange', whenHidden)
  }
}
