import { StrictMode, useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import story from './data/story.json'
import { SceneRenderer } from './components/SceneRenderer'
import { ReadingHeader } from './components/ReadingHeader'
import { useMotionEnabled, useScrollController } from './engine/scrollController'
import { preserveReadingHistory } from './engine/readingHistory'
import { observeSceneLayout } from './engine/animationTimeline'

// Reserve the first transfer for the illustration in the restored viewport.
// At a chapter link the cover and its neighbours are outside this window.
function useEntryArtwork() {
  const [priority, setPriority] = useState<number | null>()
  useLayoutEffect(() => {
    const atCentre = () => document.elementFromPoint(innerWidth / 2, innerHeight / 2)
      ?.closest<HTMLElement>('[data-scene]')
    const entry = atCentre()
    const id = Number(entry?.dataset.scene) || 1
    const image = document.querySelector<HTMLImageElement>('[data-scene="' + id + '"] .scene-image')
    const startY = scrollY
    setPriority(id)
    const watching = new AbortController()
    const release = () => { watching.abort(); setPriority(null) }
    if (!image || (image.complete && image.naturalWidth)) { release(); return }
    let readerInput = false
    const input = () => { readerInput = true }
    for (const type of ['pointerdown', 'wheel', 'keydown']) {
      window.addEventListener(type, input, { passive: true, once: true, signal: watching.signal })
    }
    const onScroll = () => {
      if (Math.abs(scrollY - startY) < 2) return
      if (id === 1 || readerInput || Number(atCentre()?.dataset.scene) !== id) release()
    }
    image.addEventListener('load', release, { signal: watching.signal })
    image.addEventListener('error', release, { signal: watching.signal })
    window.addEventListener('scroll', onScroll, { passive: true, signal: watching.signal })
    return () => watching.abort()
  }, [])
  return priority
}

function App() {
  // Restore the requested scene before measuring which painting is current.
  useLayoutEffect(preserveReadingHistory, [])
  const place = useScrollController()
  const current = place.scene
  const motion = useMotionEnabled()
  const priority = useEntryArtwork()
  useEffect(() => {
    const strip = document.querySelector<HTMLElement>('main.portrait-reader')!
    return observeSceneLayout(strip)
  }, [])
  return <>
    <ReadingHeader current={current} total={story.scenes.length} />
    <main className="portrait-reader">{story.scenes.map(scene => <SceneRenderer key={scene.id} scene={scene} current={current === scene.id} motion={motion} priority={priority} />)}</main>
  </>
}

const root = document.getElementById('root')!
function openCinematicReader() {
  const selection = getSelection()
  if (selection && !selection.isCollapsed && root.contains(selection.anchorNode)) {
    document.addEventListener('selectionchange', openCinematicReader, { once: true })
    return
  }
  // Safari owns its Find highlight while the page is unfocused. Hiding
  // the keyboard can leave Find open. Return the text on real page input
  // or focus, preserving the native result until the reader resumes.
  if (root.hasAttribute('data-empty-selection') && !document.hasFocus()) {
    const waiting = new AbortController()
    const resume = () => {
      waiting.abort()
      requestAnimationFrame(() => {
        root.removeAttribute('data-empty-selection')
        openCinematicReader()
      })
    }
    for (const type of ['focus', 'pointerup', 'touchend', 'wheel', 'keydown']) {
      window.addEventListener(type, resume, { passive: true, signal: waiting.signal })
    }
    return
  }
  root.removeAttribute('data-empty-selection')
  root.dispatchEvent(new Event('reader-ready'))
  createRoot(root).render(<StrictMode><App /></StrictMode>)
}
openCinematicReader()
