import { type portraitDirections } from '../data/portrait'
import { paintOpeningLight } from './openingLight'
import { paintTournamentLight } from './tournamentLight'
import { paintEndingLight } from './endingLight'
import { paintWorkshopLight } from './workshopLight'
import { paintGardenLight } from './gardenLight'
import { paintChallengeLight } from './challengeLight'
import { paintCourtyardLight } from './courtyardLight'
import { paintRiverPractice } from './riverPractice'
import { paintSunPractice } from './sunPractice'
import { paintQualifyingCheers } from './qualifyingCheers'
import { paintQualifyingBow } from './qualifyingBow'
import { paintFinalGreeting } from './finalGreeting'
import { paintAfterMatch } from './afterMatch'
import { paintBookendFabric } from './bookendFabric'

type Shot = (typeof portraitDirections)[number]
type PlatePainter = (ctx: CanvasRenderingContext2D, shot: string, progress: number, width: number, height: number, source?: HTMLImageElement) => void

const platePainters: Record<Shot['weather'], PlatePainter> = {
  opening: paintOpeningLight,
  tournament: paintTournamentLight,
  ending: paintEndingLight,
  workshop: paintWorkshopLight,
  garden: paintGardenLight,
  challenge: paintChallengeLight,
  courtyard: paintCourtyardLight,
  riverPractice: paintRiverPractice,
  sunPractice: paintSunPractice,
  qualifyingCheers: paintQualifyingCheers,
  qualifyingBow: paintQualifyingBow,
  finalGreeting: paintFinalGreeting,
  afterMatch: paintAfterMatch,
}

export function ParticleEngine() {
  return <canvas className="weather-canvas" data-running="false" aria-hidden="true" />
}

// One capped, visibility-aware foreground canvas. The camera supplies its
// finite playback clock, so the particles also stop when the camera settles.
export function attachWeather(canvas: HTMLCanvasElement, stage: HTMLElement, shot: Shot) {
  const context = canvas.getContext('2d')
  if (!context) return
  const ctx = context
  const paintPlate = platePainters[shot.weather]
  // The timeline attaches after full art loads. Sample that same plate when
  // an effect animates a detail so it stays aligned through zoom and rotation.
  const source = stage.querySelector<HTMLImageElement>('.scene-image') ?? undefined
  const frameInterval = 1000 / 24
  let width = 0, height = 0, last = -Infinity, previous = 0
  function clearFrame() {
    // A fractional DPR rounds the backing store up on some devices. Clear
    // its actual pixel bounds, including the final row and column.
    ctx.save()
    ctx.resetTransform()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.restore()
  }
  function paint(progress: number, force = false) {
    previous = progress
    const moving = width > 0 && height > 0 && progress > 0 && progress < 1
    const active = String(moving)
    if (canvas.dataset.running !== active) canvas.dataset.running = active
    const now = performance.now()
    const elapsed = now - last
    if (!force && moving && elapsed < frameInterval) return
    // Preserve the fractional frame on a 60 Hz screen so a 24 fps cue can
    // alternate two and three refreshes instead of always waiting for three.
    last = !force && moving && Number.isFinite(elapsed) ? now - elapsed % frameInterval : now
    clearFrame()
    if (!moving) return
    ctx.save()
    if (source && (shot.name === 'valley-descent' || shot.name === 'shared-morning')) {
      paintBookendFabric(ctx, shot.name, progress, width, source)
    }
    paintPlate(ctx, shot.name, progress, width, height, source)
    ctx.restore()
  }
  function resize() {
    // Measure the stage, never the canvas whose intrinsic dimensions we set.
    // With a delayed stylesheet an inline stage has no drawing area yet.
    width = stage.clientWidth
    height = stage.clientHeight
    if (!width || !height) return
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5, 1024 / width, 2048 / height)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    paint(previous, true)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(stage)
  resize()
  return { paint, stop() {
    observer.disconnect()
    canvas.dataset.running = 'false'
    clearFrame()
  } }
}
