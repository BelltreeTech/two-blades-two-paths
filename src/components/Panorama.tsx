import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'
import { asset } from '../data/edition'
import { playOnEntry } from '../engine/scenePlayback'
import { between, steadyTravel } from '../engine/sceneTransition'
import { bindRiverFlight, RiverFlight } from './RiverFlight'

type Pose = readonly [scale: number, x: number, y: number]
type Lens = {
  plate: string
  foreground: 'cherry-bough' | 'pavilion-silk'
  start: Pose
  end: Pose
  focus: string
  sweep: number
  duration: number
}

// The terrace in the last shot is already present in the landscape.
// Pull away from it until both friends become small against the valley.
const lenses: Record<number, Lens> = {
  1: { plate: 'high-valley', foreground: 'cherry-bough', start: [1.62, -14, 6], end: [1.03, 0, 0], focus: '61% 40%', sweep: -65, duration: 4800 },
  5: { plate: 'tea-garden', foreground: 'cherry-bough', start: [1.55, -12, 7], end: [1.25, 9, -2], focus: '48% 54%', sweep: -76, duration: 4500 },
  9: { plate: 'tournament-gate', foreground: 'pavilion-silk', start: [1.61, 15, -3], end: [1.08, -2, 1], focus: '51% 47%', sweep: 94, duration: 3900 },
  13: { plate: 'open-court', foreground: 'pavilion-silk', start: [1.57, -13, -2], end: [1.26, 8, 1], focus: '56% 42%', sweep: -94, duration: 3300 },
  17: { plate: 'verdict', foreground: 'cherry-bough', start: [1.56, 12, 1], end: [1.09, -2, 0], focus: '54% 41%', sweep: 65, duration: 4500 },
  20: { plate: 'home-valley', foreground: 'cherry-bough', start: [2.24, -5, 0], end: [1, 0, 0], focus: '74% 71%', sweep: -102, duration: 5000 },
}

export function Panorama({ id, near = false, motion = false }: { id: number; near?: boolean; motion?: boolean }) {
  const shot = lenses[id]
  const frame = useRef<HTMLSpanElement>(null)
  const plate = useRef<HTMLImageElement>(null)
  const [decoded, setDecoded] = useState(false)
  const [retry, setRetry] = useState(0)
  useLayoutEffect(() => {
    if (!near) { setDecoded(false); return }
    let mounted = true
    let failed = false
    const reconnect = () => { if (failed) setRetry(n => n + 1) }
    window.addEventListener('online', reconnect)
    void plate.current?.decode().then(() => { if (mounted) setDecoded(true) }).catch(() => { failed = true })
    return () => { mounted = false; window.removeEventListener('online', reconnect) }
  }, [near, shot, retry])
  useLayoutEffect(() => {
    if (!near || !motion || !frame.current || !plate.current) return
    const stage = frame.current
    const photo = plate.current
    const poster = stage.querySelector<HTMLElement>('.panorama-poster')!
    const foreground = stage.querySelector<HTMLImageElement>('.panorama-foreground')!
    const mist = stage.querySelector<HTMLElement>('.panorama-air')!
    const flight = bindRiverFlight(stage, true)
    let foregroundReady = false
    const stop = playOnEntry(stage, {
      focus: .5, focusX: .5, duration: shot.duration,
      paint(progress) {
        // A prop that arrives in the middle of a camera move can join on
        // the next visit. The landscape runs on its own if the prop is slow.
        if (progress === 0) foregroundReady = false
        if (progress < .12 && foreground.complete && foreground.naturalWidth) foregroundReady = true
        const travel = steadyTravel(progress, 0, .96)
        const [scale, x, y] = shot.start.map((a, i) => a + (shot.end[i] - a) * travel)
        const camera = 'translate(' + x.toFixed(3) + '%, ' + y.toFixed(3) + '%) scale(' + scale.toFixed(4) + ')'
        photo.style.transform = camera
        poster.style.transform = camera
        const pass = between(progress, .02, .89)
        foreground.style.transform = 'translateX(' + (shot.sweep * pass).toFixed(2) + '%) rotate(' +
          (-3 + 7 * pass).toFixed(2) + 'deg)'
        foreground.style.opacity = foregroundReady ?
          (between(progress, 0, .12) * (1 - between(progress, .74, 1))).toFixed(3) : '0'
        mist.style.transform = 'translateX(' + (-15 + 30 * travel).toFixed(3) + '%)'
        mist.style.opacity = (.56 * Math.sin(Math.PI * progress)).toFixed(3)
        flight?.(progress)
      },
    })
    return () => {
      stop()
      photo.style.removeProperty('transform')
      poster.style.removeProperty('transform')
      foreground.style.removeProperty('transform')
      foreground.style.removeProperty('opacity')
      mist.style.removeProperty('transform')
      mist.style.removeProperty('opacity')
    }
  }, [near, motion, shot])
  const [scale, x, y] = shot.start
  const firstPose = 'translate(' + x + '%, ' + y + '%) scale(' + scale + ')'
  return <span ref={frame} className="panorama-window" data-panorama={shot.plate} aria-hidden="true"
    style={{ '--panorama-first-pose': firstPose, '--panorama-focus': shot.focus } as CSSProperties}>
    <span className="panorama-poster" style={{ backgroundPosition: shot.focus }} />
    {near && <img className="panorama-plate" ref={plate} alt="" decoding="async" fetchPriority="low"
      src={asset('cinema/' + shot.plate + '.webp') + (retry ? '?retry=' + retry : '')} data-ready={decoded}
      style={{ objectPosition: shot.focus, transformOrigin: shot.focus }} />}
    <span className="panorama-air" />
    {id === 20 && near && motion && <RiverFlight />}
    {near && motion && <img className={'panorama-foreground ' + shot.foreground}
      alt="" decoding="async" fetchPriority="low" src={asset('cinema/' + shot.foreground + '.webp')} />}
  </span>
}
