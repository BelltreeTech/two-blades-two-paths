import { type CSSProperties, useLayoutEffect, useRef } from 'react'
import { playOnEntry } from '../engine/scenePlayback'
import { between } from '../engine/sceneTransition'
import { useLandscape } from './useLandscape'

// The last two coordinates identify the point in the painting to bring
// toward the centre of the frame. Movement stops at the edge of the paper.
type CameraBeat = readonly [time: number, zoom: number, centreX: number, centreY: number]
interface MatchShot {
  painting: string
  description: string
  duration: number
  camera: CameraBeat[]
  lead?: { painting: string; cutAt: number; camera: CameraBeat[] }
}

const shots: Record<number, MatchShot> = {
  13: {
    painting: 'first-bell', duration: 2500,
    description: 'Seen over Sako’s shoulder, Mine waits. A moment later his black and gold sleeves stream across the court, lifting a trail of dust.',
    lead: { painting: 'opening-stare', cutAt: .27, camera: [[0, 1.08, .54, .49], [.27, 1.38, .70, .42]] },
    camera: [[0, 1.42, .60, .43], [.27, 1.42, .60, .43], [.43, 1.13, .46, .50], [1, 1, .5, .5]],
  },
  14: {
    painting: 'second-echo', duration: 2300,
    description: 'At floor level, Mine’s red-trimmed sandals sweep past Sako’s lavender hem. Pink petals lift from their reflections.',
    camera: [[0, 1.67, .30, .62], [.15, 1.60, .35, .64], [.51, 1.40, .65, .60], [1, 1, .5, .5]],
  },
  15: {
    painting: 'water-answer', duration: 3400,
    description: 'Sako turns into the blue river light, her long sleeve, hair and cherry ribbons flying. Mine looks up across the boards.',
    camera: [[0, 1.45, .40, .35], [.25, 1.43, .42, .37], [.76, 1.13, .56, .51], [1, 1, .5, .5]],
  },
  16: {
    painting: 'level-rally', duration: 2900,
    description: 'The space between the two friends closes. They meet face to face, their wooden practice swords crossed above the court.',
    lead: { painting: 'rally-approach', cutAt: .40, camera: [[0, 1, .5, .5], [.40, 1.23, .52, .49]] },
    camera: [[0, 1.31, .50, .50], [.47, 1.31, .50, .50], [.62, 1.26, .51, .47], [1, 1, .5, .5]],
  },
  17: {
    painting: 'deciding-moment', duration: 3800,
    description: 'The two friends pass in a swirl of petals. Sako exhales, Mine looks back, and the distant judge raises a flag.',
    lead: { painting: 'last-passage', cutAt: .48, camera: [[0, 1.04, .50, .50], [.48, 1.27, .52, .47]] },
    camera: [[0, 1.37, .42, .40], [.57, 1.37, .42, .40], [1, 1, .5, .5]],
  },
}

function frameCamera(beats: CameraBeat[], progress: number) {
  const end = beats.findIndex(beat => beat[0] >= progress)
  const from = beats[end < 0 ? beats.length - 1 : Math.max(0, end - 1)]
  const to = beats[end < 0 ? beats.length - 1 : end]
  const t = from === to ? 0 : between(progress, from[0], to[0])
  const zoom = from[1] + (to[1] - from[1]) * t
  const edge = (zoom - 1) / 2
  const offset = (axis: 2 | 3) => {
    const focus = from[axis] + (to[axis] - from[axis]) * t
    return (100 * Math.max(-edge, Math.min(edge, (.5 - focus) * zoom))).toFixed(3) + '%'
  }
  return 'translate(' + offset(2) + ', ' + offset(3) + ') scale(' + zoom.toFixed(4) + ')'
}

function Painting({ name, near }: { name: string; near: boolean }) {
  const { plate, decoded, url } = useLandscape(near, name)
  return <span className="match-painting" data-match-paint={name}>
    {near && <img ref={plate} alt="" src={url} data-ready={decoded} decoding="async" fetchPriority="low" />}
  </span>
}

export function MatchCut({ id, near, motion, staticBase }: { id: number; near: boolean; motion: boolean; staticBase?: string }) {
  const shot = shots[id]
  const frame = useRef<HTMLSpanElement>(null)
  const main = useRef<HTMLSpanElement>(null)
  const lead = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (!near || !motion || !frame.current || !main.current) return
    const window = frame.current
    const action = main.current
    const anticipation = lead.current
    const stop = playOnEntry(window, {
      duration: shot.duration, focus: .50, focusX: .50,
      paint(progress) {
        if (shot.lead && anticipation) {
          const beforeCut = progress < shot.lead.cutAt
          window.dataset.exposure = beforeCut ? 'approach' : 'point'
          if (beforeCut) anticipation.style.transform = frameCamera(shot.lead.camera, progress)
        }
        action.style.transform = frameCamera(shot.camera, progress)
      },
    })
    return () => {
      stop()
      delete window.dataset.exposure
      action.style.removeProperty('transform')
      anticipation?.style.removeProperty('transform')
    }
  }, [near, motion, shot])
  if (staticBase !== undefined) return <span className="match-cut" role="img" aria-label={shot.description}>
    <span className="match-painting" data-match-paint={shot.painting}>
      <img alt="" loading="lazy" decoding="async" fetchPriority="low" src={staticBase + 'cinema/' + shot.painting + '.webp'} data-ready="true" />
    </span>
  </span>
  const opening = (beats: CameraBeat[]) => ({ '--match-open-camera': frameCamera(beats, 0) } as CSSProperties)
  return <span ref={frame} className="match-cut" data-match-cut={shot.painting} role="img" aria-label={shot.description}>
    <span className="match-frame" ref={main} style={opening(shot.camera)}><Painting name={shot.painting} near={near} /></span>
    {shot.lead && <span className="match-frame match-lead" ref={lead} style={opening(shot.lead.camera)}>
      <Painting name={shot.lead.painting} near={near && motion} />
    </span>}
  </span>
}
