import { portraitDirections } from '../data/portrait'
import { attachWeather } from './ParticleEngine'
import { attachChapterVista } from './chapterVista'
import { playOnEntry } from './scenePlayback'
import { between, steadyTravel } from './sceneTransition'

// An optional plate that arrives after its entrance can take part on the
// next visit. Keep the current cut continuous across a tab or layer pause.
const memoryVisits = new WeakMap<HTMLElement, { practice: boolean; dawn: boolean }>()

export function attachPortraitTimeline(scene: HTMLElement, id: number) {
  const camera = scene.querySelector<HTMLElement>('.camera')!
  const stage = scene.querySelector<HTMLElement>('.portrait-stage')!
  const shot = portraitDirections[id]
  const score = shot.pointAt !== undefined ? scene.querySelector<HTMLElement>('.match-score[data-point]') : null
  const canvas = stage.querySelector<HTMLCanvasElement>('.weather-canvas')
  const weather = canvas && attachWeather(canvas, stage, shot)
  const vista = attachChapterVista(scene, id)
  const practice = shot.memory && stage.querySelector<HTMLImageElement>('.memory-exposure')
  const dawn = shot.memory && stage.querySelector<HTMLImageElement>('.memory-sky')
  const [focusX, focus] = shot.focus.split(' ').map(part => Number.parseFloat(part) / 100)
  const cameraEase = shot.steadyTravel ? steadyTravel : between
  const stop = playOnEntry(stage, {
    duration: shot.duration, focus, focusX,
    paint(progress) {
      const ease = cameraEase(progress, shot.hold ?? 0, shot.settle ?? 1)
      const scale = shot.start + (shot.end - shot.start) * ease
      // Finish pulls at the native frame. Drift starts on the opposite side
      // for pushes so the face at the transform origin stays in its safe area.
      const travel = shot.start > shot.end ? 1 - ease : -ease
      camera.style.transform = 'translate(' + (shot.pan[0] * travel).toFixed(3) + '%, ' +
        (shot.pan[1] * travel).toFixed(3) + '%) scale(' + scale.toFixed(5) + ')'
      stage.style.setProperty('--cinematic-progress', progress.toFixed(5))
      vista?.paint(progress)
      const light = Math.sin(Math.PI * between(progress, shot.hold ?? 0, 1))
      stage.style.setProperty('--light', light.toFixed(4))
      if (practice && dawn) {
        if (stage.dataset.playback === 'waiting') memoryVisits.delete(stage)
        let take = memoryVisits.get(stage)
        if (!take && stage.dataset.playback === 'playing') {
          take = { practice: practice.dataset.ready === 'true', dawn: false }
          memoryVisits.set(stage, take)
        }
        if (take?.practice && progress <= .26 && dawn.dataset.ready === 'true') take.dawn = true
        // Keep either the remembered pose or the arena fully painted. If
        // the sky could not decode, this is a clean cut between those plates.
        stage.toggleAttribute('data-memory-practice', !!take?.practice && progress < .43)
        const sky = take?.dawn ? between(progress, .26, .40) * (1 - between(progress, .47, .64)) : 0
        stage.style.setProperty('--memory-dawn', sky.toFixed(4))
      }
      if (score && shot.pointAt !== undefined) score.toggleAttribute('data-point-cued', progress >= shot.pointAt)
      weather?.paint(progress)
    },
  })
  return () => {
    stop()
    weather?.stop()
    vista?.stop()
    score?.removeAttribute('data-point-cued')
    stage.removeAttribute('data-memory-practice')
    for (const property of ['--cinematic-progress', '--light', '--memory-dawn']) stage.style.removeProperty(property)
    camera.style.removeProperty('transform')
  }
}
