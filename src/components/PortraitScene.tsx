import { releaseArtwork } from '../engine/artworkCache'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import story from '../data/story.json'
import { ScenePage } from './ScenePage'
import { RiverFlight } from './RiverFlight'
import { asset, type Scene } from '../data/edition'
import { ParticleEngine } from '../engine/ParticleEngine'
import { attachPortraitTimeline } from '../engine/portraitTimeline'
import { observeEmphasis } from '../engine/typographyReveal'
import { portraitDirections } from '../data/portrait'

// Retry only a failed image, at a meaningful opportunity. An attempt-specific
// URL avoids reusing an undecodable response held in the browser image cache.
function useImageRecovery(near: boolean, failedFallbackAt?: number) {
  const [attempt, setAttempt] = useState(0)
  const [failedAt, setFailedAt] = useState(-1)
  const wasNear = useRef(near)
  const usedTimedRetry = useRef(false)
  const failed = attempt === failedAt
  const needsPixels = failedFallbackAt === undefined || failedFallbackAt === attempt
  const markFailed = useCallback(() => setFailedAt(attempt), [attempt])
  useEffect(() => {
    const returning = near && !wasNear.current
    wasNear.current = near
    if (!near) { usedTimedRetry.current = false; return }
    if (!failed) return
    const retry = () => setAttempt(value => value === attempt ? value + 1 : value)
    if (returning) { retry(); return }
    window.addEventListener('online', retry)
    // A server can recover from an HTTP error without the device going offline.
    // Give a blank illustration one extra chance during this visit. A working
    // preview stays visible until the reader returns or reconnects.
    const timer = needsPixels && !usedTimedRetry.current && navigator.onLine
      ? window.setTimeout(() => { usedTimedRetry.current = true; retry() }, 1000) : undefined
    return () => {
      clearTimeout(timer)
      window.removeEventListener('online', retry)
    }
  }, [near, failed, attempt, needsPixels])
  return { attempt, failed, markFailed }
}

function imageURL(file: string, attempt: number) {
  return asset(file) + (attempt ? '?retry=' + attempt : '')
}

function DecodedExposure({ file, className, near, alt = '' }: {
  file: string; className: string; near: boolean; alt?: string
}) {
  const image = useRef<HTMLImageElement>(null)
  const { attempt, failed, markFailed } = useImageRecovery(near)
  const [decodedAt, setDecodedAt] = useState(-1)
  const url = imageURL(file, attempt)
  useEffect(() => {
    if (!near || failed) { setDecodedAt(-1); return }
    const element = image.current!
    let mounted = true
    // Reveal an optional exposure only when its pixels are available.
    void element.decode().then(() => {
      if (mounted) setDecodedAt(attempt)
    }).catch(() => { if (mounted) markFailed() })
    return () => { mounted = false }
  }, [near, failed, url, attempt, markFailed])
  return <img ref={image} className={className} data-ready={near && decodedAt === attempt && !failed}
    alt={alt} aria-hidden={alt ? undefined : true} src={near && !failed ? url : undefined} decoding="async" />
}

// A quick transfer needs only the original. If the reader is still looking
// at an unloaded page, paint its own soft atmosphere and then its preview
// underneath. The original stays in flight and owns the sole accessible img.
function useWaitingArtwork(pending: boolean, sceneId: number) {
  const [painted] = useState(() => {
    const image = document.querySelector<HTMLImageElement>('[data-scene="' + sceneId + '"] img[data-static-src]')
    return Boolean(image?.complete && image.naturalWidth)
  })
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!pending) { setSlow(false); return }
    const timer = window.setTimeout(() => setSlow(true), 320)
    return () => clearTimeout(timer)
  }, [pending])
  return pending && (painted || slow)
}

export function PortraitScene({ scene, near, animate, current }: { scene: Scene; near: boolean; animate: boolean; current: boolean }) {
  const [loadedSource, setLoadedSource] = useState('')
  useEffect(() => { if (!near) setLoadedSource('') }, [near])
  const [unavailableAt, setUnavailableAt] = useState(-1)
  const { attempt, failed: fallback, markFailed } = useImageRecovery(near, unavailableAt)
  const { width, height, image, preview } = scene.portrait
  const shot = portraitDirections[scene.id]
  const bothFailed = fallback && unavailableAt === attempt
  const src = imageURL(fallback ? preview : image, fallback && unavailableAt < 0 ? 0 : attempt)
  const waiting = useWaitingArtwork(near && current && !bothFailed && loadedSource !== src, scene.id)
  const previewURL = asset(preview)
  const atmosphereURL = asset('atmosphere/' + String(scene.id).padStart(2, '0') + '.webp')
  const stage = useRef<HTMLSpanElement>(null)
  const [decodedSource, setDecodedSource] = useState('')
  const needsAnimation = animate && near && !fallback && loadedSource === src
  useLayoutEffect(() => {
    if (!needsAnimation) { setDecodedSource(''); return }
    const image = stage.current!.querySelector<HTMLImageElement>('.scene-image')!
    let current = true
    // Async images can dispatch load while canvas still reads transparent
    // pixels. The painters cache pieces of this plate for the entire visit.
    void image.decode().then(() => {
      if (current && image.getAttribute('src') === src) setDecodedSource(src)
    }).catch(() => { /* Keep the loaded illustration visible without motion. */ })
    return () => { current = false }
  }, [needsAnimation, src])
  const animateFullArt = needsAnimation && decodedSource === src
  useLayoutEffect(() => {
    if (!animateFullArt) return
    const image = stage.current?.querySelector<HTMLImageElement>('.scene-image')
    if (image) return () => releaseArtwork(image)
  }, [animateFullArt, src])
  useLayoutEffect(() => {
    if (!animateFullArt || !stage.current) return
    return attachPortraitTimeline(stage.current.closest<HTMLElement>('[data-scene]')!, scene.id)
  }, [animateFullArt, scene.id, current])
  useEffect(() => {
    if (animate && stage.current) return observeEmphasis(stage.current.closest<HTMLElement>('[data-scene]')!)
  }, [animate])
  const memory = shot.memory ? story.scenes.find(item => item.id === shot.memory) : undefined
  const art = <span ref={stage} className="portrait-stage" data-shot={shot.name} data-light={shot.light}
    style={{ '--portrait-ratio': width / height, '--focus': shot.focus } as CSSProperties}>
    <span className="portrait-camera camera">
      <span className="portrait-sheet">
        {waiting && <span className="waiting-artwork" aria-hidden="true" style={{
          backgroundImage: fallback ? 'url("' + atmosphereURL + '")' :
            'url("' + previewURL + '"), url("' + atmosphereURL + '")',
        }} />}
        <img className="scene-image" src={near && !bothFailed ? src : undefined} width={width} height={height} alt={scene.alt}
          data-fallback={fallback} decoding="async" fetchPriority={current ? 'high' : 'low'}
          onLoad={event => { if (event.currentTarget.naturalWidth) setLoadedSource(src) }}
          onError={() => {
            if (!near) return
            if (fallback) setUnavailableAt(attempt)
            else markFailed()
          }} />
        {animateFullArt && <span className="cinematic-art" aria-hidden="true">
          {shot.name === 'valley-descent' && <span className="opening-ridgeline">
            <i style={{ backgroundImage: 'url("' + src + '")' }} />
          </span>}
          {shot.name === 'valley-descent' && <RiverFlight />}
          {memory && <>
            <DecodedExposure file={memory.portrait.image} className="memory-exposure" near={near} />
            <DecodedExposure file={story.scenes[0].portrait.image} className="memory-sky" near={near} />
          </>}
          <i className="shot-light" /><i className="shot-light-secondary" />
          {current && <ParticleEngine />}
        </span>}
      </span>
    </span>
  </span>

  // The farewell samples the portrait the reader has already loaded,
  // including its preview if the full image is temporarily unavailable.
  const displayed = loadedSource === src ? src : waiting ? previewURL : undefined
  const closingSky = scene.effect === 'ending' && near && !bothFailed ? displayed : undefined
  return <ScenePage scene={scene} art={art} closingSky={closingSky}
    panoramaReady={near && !fallback && loadedSource === src}
    matchReady={near && (loadedSource === src || fallback)} motion={animate} />
}
