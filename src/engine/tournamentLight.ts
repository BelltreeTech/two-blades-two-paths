import { paintMatchAtmosphere } from './matchAtmosphere'
import { paintArenaCascade } from './arenaCascade'
import { paintTournamentSilk } from './tournamentSilk'
import { paintArenaExposure } from './arenaExposure'
import { paintArenaWind } from './arenaWind'
import { between } from './sceneTransition'
import { paintTournamentFocus } from './tournamentFocus'

// The five tournament plates share a 2:3 frame. Coordinates below use a
// 1000 × 1500 artboard so a lighting cue stays registered to its floor or sky.
type Canvas = CanvasRenderingContext2D
type Colour = readonly [number, number, number]
const copper: Colour = [249, 158, 78]
const honey: Colour = [255, 219, 157]
// These two cues cross sunlit parts of the painting while the camera pulls
// in. Leave red-channel headroom when WebKit resamples their warm light.
const sunlitGold: Colour = [242, 207, 149]
const water: Colour = [154, 209, 238]
const pearl: Colour = [234, 242, 248]
const violet: Colour = [151, 143, 210]
const tau = Math.PI * 2

function rgba(colour: Colour, opacity: number) {
  return 'rgba(' + colour.join(',') + ',' + opacity + ')'
}

function envelope(p: number, start: number, crest: number, release: number, end: number) {
  return between(p, start, crest) * (1 - between(p, release, end))
}

// Elliptical feathering gives the photographic light pools a soft shoulder.
function lightPool(ctx: Canvas, x: number, y: number, rx: number, ry: number, colour: Colour, alpha: number) {
  if (alpha <= .001) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(rx, ry)
  const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  wash.addColorStop(0, rgba(colour, alpha))
  wash.addColorStop(.37, rgba(colour, alpha * .65))
  wash.addColorStop(.72, rgba(colour, alpha * .19))
  wash.addColorStop(1, rgba(colour, 0))
  ctx.fillStyle = wash
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

function shaft(ctx: Canvas, x: number, y: number, footX: number, footY: number, spread: number, colour: Colour, opacity: number) {
  if (opacity < .002) return
  // Nested, tapering exposures give the shaft a feathered edge without a blur
  // filter or a full-screen intermediate canvas.
  const length = Math.hypot(footX - x, footY - y)
  const normalX = (footY - y) / length
  const normalY = -(footX - x) / length
  const band = ctx.createLinearGradient(x, y, footX, footY)
  band.addColorStop(0, rgba(colour, .26 * opacity))
  band.addColorStop(.38, rgba(colour, .88 * opacity))
  band.addColorStop(1, rgba(colour, 0))
  ctx.fillStyle = band
  for (const width of [1, .78, .54, .32, .16]) {
    const dx = normalX * spread * width, dy = normalY * spread * width
    ctx.beginPath()
    ctx.moveTo(x - dx * .06, y - dy * .06)
    ctx.lineTo(footX - dx, footY - dy)
    ctx.lineTo(footX + dx, footY + dy)
    ctx.lineTo(x + dx * .06, y + dy * .06)
    ctx.closePath()
    ctx.fill()
  }
}

function firstPoint(ctx: Canvas, p: number) {
  const run = between(p, .025, .53)
  const head = -70 + 1280 * run
  const flare = envelope(p, .025, .22, .38, .65)
  // A rake of sunlight crosses the packed earth beneath the judge's gesture.
  // Its front is narrow; the softer copper exposure lingers behind it.
  shaft(ctx, 1080, 140, 673 + 138 * run, 1460, 115, sunlitGold, .20 * flare)
  shaft(ctx, 1089, 140, 940 + 60 * run, 1180, 44, copper, .14 * flare)
  lightPool(ctx, head - 95, 1240 - 140 * run, 360, 148, copper, flare * .52)
  lightPool(ctx, 880, 1110, 370, 290, sunlitGold, envelope(p, .25, .46, .52, .93) * .31)
  const edge = ctx.createLinearGradient(head - 540, 0, head + 60, 0)
  edge.addColorStop(0, rgba(copper, 0))
  edge.addColorStop(.36, rgba(copper, .31))
  edge.addColorStop(.79, rgba(sunlitGold, .95))
  edge.addColorStop(1, rgba(sunlitGold, 0))
  ctx.strokeStyle = edge
  ctx.lineCap = 'round'
  const groundLine = (offset: number) => {
    ctx.beginPath()
    ctx.moveTo(-140, 1385 + offset)
    ctx.bezierCurveTo(210, 1078 + offset, 495, 1262 + offset, 1140, 1040 + offset)
    ctx.stroke()
  }
  ctx.globalAlpha = flare * .27
  ctx.lineWidth = 27
  groundLine(0)
  ctx.globalAlpha = flare
  ctx.lineWidth = 4.5
  groundLine(0)
  ctx.lineWidth = 1.5
  groundLine(14)
  ctx.globalAlpha = 1
  for (let i = 0; i < 11; i++) {
    const t = between(p, .09 + i * .026, .52 + i * .031)
    const alpha = Math.sin(Math.PI * t)
    const x = 80 + i * 75 + t * (42 + i % 3 * 19)
    const y = 1300 - i * 11 - Math.sin(t * Math.PI * .75) * (21 + i % 4 * 13)
    ctx.fillStyle = rgba(sunlitGold, alpha * .68)
    ctx.beginPath()
    ctx.ellipse(x, y, 2 + i % 3, 1.1 + i % 2, -.28, 0, tau)
    ctx.fill()
  }
}

function secondPoint(ctx: Canvas, p: number) {
  const exhale = envelope(p, .12, .44, .57, .96)
  const warmth = envelope(p, 0, .075, .12, .49)
  // Mine's bright side recedes first. One cool reflection opens and closes
  // below Sako, while the upper third containing the three faces stays clear.
  lightPool(ctx, 1000, 1040, 540, 470, copper, warmth * .42)
  lightPool(ctx, -75 + 55 * exhale, 1120, 440 + 180 * exhale, 355, water, exhale * .45)
  lightPool(ctx, 480, 1400, 610, 130 + exhale * 95, violet, exhale * .28)
  const shade = ctx.createLinearGradient(690, 0, 1040, 0)
  shade.addColorStop(0, 'rgba(33,35,61,0)')
  shade.addColorStop(1, rgba([33, 35, 61], .24 * exhale))
  ctx.fillStyle = shade
  ctx.fillRect(690, 0, 310, 1500)
}

function floorRipples(ctx: Canvas, p: number, x: number, y: number, span: number, colour: Colour) {
  // Partial, offset ellipses catch different parts of the varnished floor.
  // The broken highlights prevent a target-like set of concentric rings.
  for (let i = 0; i < 3; i++) {
    const t = between(p, .075 * i, .84 + .075 * i)
    const light = Math.sin(Math.PI * t)
    if (light < .002) continue
    const radius = 24 + span * t
    const depth = 5 + 97 * t
    const reflected = ctx.createLinearGradient(x - radius, y, x + radius, y)
    reflected.addColorStop(0, rgba(colour, 0))
    reflected.addColorStop(.22, rgba(colour, .85 * light))
    reflected.addColorStop(.48, rgba(pearl, .46 * light))
    reflected.addColorStop(.64, rgba(colour, .12 * light))
    reflected.addColorStop(.86, rgba(pearl, .71 * light))
    reflected.addColorStop(1, rgba(colour, 0))
    ctx.strokeStyle = reflected
    ctx.beginPath()
    ctx.ellipse(x, y + i * 4, radius, depth, -.055, .04, Math.PI * 1.80)
    ctx.lineWidth = 12 - 2 * i
    ctx.globalAlpha = .23
    ctx.stroke()
    ctx.lineWidth = 3.9 - .6 * i
    ctx.globalAlpha = .96
    ctx.stroke()
    ctx.globalAlpha = 1
  }
}

function rememberedDawn(ctx: Canvas, p: number) {
  // Let the earlier morning and its sky dissolve play alone. Once the arena
  // returns, a reflection reaches out from Sako's place on the polished boards.
  const waterBeat = between(p, .47, 1)
  const swell = Math.sin(Math.PI * waterBeat)
  lightPool(ctx, 285, 1250, 180 + 410 * waterBeat, 155, water, swell * .46)
  lightPool(ctx, 565, 1370, 470, 100, violet, swell * .28)
  floorRipples(ctx, waterBeat, 275, 1240, 685, water)
  // The three shallow, broken caustics fan out under the boards' warm
  // reflection. The near edge arrives later and crosses more of the frame.
  for (let i = 0; i < 3; i++) {
    const current = between(p, .62 + .035 * i, .91 + .04 * i)
    const light = Math.sin(Math.PI * current)
    if (light < .005) continue
    const head = 44 + current * (675 + 93 * i)
    const trace = ctx.createLinearGradient(head - 275, 0, head + 165, 0)
    trace.addColorStop(0, rgba(water, 0))
    trace.addColorStop(.34, rgba(water, .29 * light))
    trace.addColorStop(.64, rgba(pearl, .91 * light))
    trace.addColorStop(1, rgba(water, 0))
    const base = 1264 + i * 55 + 29 * current
    ctx.strokeStyle = trace
    ctx.beginPath()
    ctx.moveTo(-90, base + 42)
    ctx.bezierCurveTo(102, base - 55, 262, base + 29, 442, base - 8)
    ctx.bezierCurveTo(611, base - 40, 745, base + 19, 1050, base - 50)
    ctx.lineWidth = 17 + 4 * i
    ctx.globalAlpha = .26
    ctx.stroke()
    ctx.lineWidth = 3 + i
    ctx.globalAlpha = 1
    ctx.stroke()
  }
}

function reflectedSilk(ctx: Canvas, left: boolean, alpha: number, progress: number) {
  ctx.save()
  if (!left) { ctx.translate(1000, 0); ctx.scale(-1, 1) }
  // The plate already has two ribbons. Expose only the visible inner folds
  // in the space between the uniforms, with a wider, softer reflection below.
  const tint = left ? water : copper
  const shine = ctx.createLinearGradient(270, 0, 500, 0)
  shine.addColorStop(0, rgba(tint, 0))
  shine.addColorStop(.41, rgba(tint, .59 * alpha))
  shine.addColorStop(.82, rgba(left ? pearl : honey, alpha))
  shine.addColorStop(1, rgba(tint, 0))
  ctx.strokeStyle = shine
  ctx.beginPath()
  ctx.moveTo(271, 528)
  ctx.bezierCurveTo(394, 554, 552, 618, 464, 655)
  ctx.bezierCurveTo(432, 669, 385, 674, 339, 680)
  ctx.lineWidth = 14
  ctx.globalAlpha = .22
  ctx.stroke()
  ctx.lineWidth = 2.7
  ctx.globalAlpha = .82
  ctx.stroke()
  const tip = 266 + 252 * between(progress, left ? .04 : .18, left ? .64 : .72)
  const glint = ctx.createLinearGradient(tip - 95, 0, tip + 34, 0)
  glint.addColorStop(0, rgba(pearl, 0))
  glint.addColorStop(.70, rgba(left ? pearl : honey, alpha))
  glint.addColorStop(1, rgba(pearl, 0))
  ctx.strokeStyle = glint
  ctx.lineWidth = 5
  ctx.stroke()
  lightPool(ctx, 280, 1200, 385, 210, tint, alpha * .48)
  ctx.restore()
}

function twoToTwo(ctx: Canvas, p: number) {
  const cool = envelope(p, .05, .38, .71, .99)
  const warm = envelope(p, .16, .55, .71, .99)
  reflectedSilk(ctx, true, cool, p)
  reflectedSilk(ctx, false, warm, p)
  // The coloured edges meet in a neutral reflection on the centre floorboards.
  lightPool(ctx, 501, 1270, 245, 59, pearl, Math.min(cool, warm) * .38)
}

const petals = [
  [36, 189, 12, .00], [114, 94, 5, .035], [4, 468, 10, .015],
  [729, 92, 9, .065], [892, 272, 4, .025], [943, 566, 13, .048],
  [32, 790, 17, .032], [132, 1010, 6, .07], [791, 990, 7, .0],
  [384, 80, 9, .02], [824, 770, 9, .04], [18, 295, 7, .06],
  [455, 1028, 4, .058], [626, 307, 5, .044], [259, 122, 5, .075],
] as const

function victoryPetals(ctx: Canvas, p: number) {
  for (const [i, [x, y, size, delay]] of petals.entries()) {
    const flutter = between(p, .48 + delay, .98 + delay * .25)
    const alpha = Math.sin(Math.PI * flutter)
    if (alpha < .004) continue
    ctx.save()
    const sway = Math.sin(flutter * 3.8 + i) - Math.sin(i)
    ctx.translate(x + flutter * 70 + sway * (11 + size), y + flutter * (105 + size * 10))
    ctx.rotate(i * 1.31 + flutter * (i % 2 ? -2.3 : 2.6))
    ctx.scale(size * (.64 + .27 * Math.cos(flutter * 5 + i)), size)
    ctx.fillStyle = rgba(i % 3 ? [245, 202, 215] : [255, 230, 224], .91 * alpha)
    ctx.beginPath()
    ctx.moveTo(0, 1.55)
    ctx.bezierCurveTo(-.75, .74, -1.08, -.25, -.67, -.98)
    ctx.quadraticCurveTo(-.35, -1.28, -.11, -.87)
    ctx.quadraticCurveTo(.26, -1.47, .64, -1.02)
    ctx.bezierCurveTo(1.05, -.24, .68, .78, 0, 1.55)
    ctx.fill()
    ctx.restore()
  }
}

function thirdPoint(ctx: Canvas, p: number) {
  // Quiet → the floor catches silver light → petals enter → morning returns.
  const ripple = between(p, .22, .76)
  const crest = Math.sin(Math.PI * ripple)
  lightPool(ctx, 395, 1297, 180 + 480 * ripple, 156, pearl, crest * .43)
  floorRipples(ctx, ripple, 399, 1295, 770, pearl)
  const reflected = envelope(p, .29, .44, .49, .69)
  const edge = -120 + 1410 * between(p, .29, .67)
  const silver = ctx.createLinearGradient(edge - 540, 0, edge + 110, 0)
  silver.addColorStop(0, rgba(water, 0))
  silver.addColorStop(.58, rgba(water, reflected * .72))
  silver.addColorStop(.87, rgba(pearl, reflected))
  silver.addColorStop(1, rgba(pearl, 0))
  ctx.strokeStyle = silver
  ctx.beginPath()
  ctx.moveTo(-80, 1260)
  ctx.bezierCurveTo(254, 1074, 721, 1290, 1090, 1107)
  ctx.lineWidth = 21
  ctx.globalAlpha = .27
  ctx.stroke()
  ctx.lineWidth = 3.4
  ctx.globalAlpha = 1
  ctx.stroke()
  victoryPetals(ctx, p)
  const dawn = envelope(p, .61, .84, .89, 1)
  // As the silver reflection subsides, the low sun above the distant
  // right-hand ridge breaks through. Its widening fan passes over open
  // sky, above the referee's raised hand and both students' eyelines.
  const opening = between(p, .61, .94)
  ctx.save()
  ctx.translate(882, 425)
  ctx.rotate(-2.73 + .08 * opening)
  lightPool(ctx, 332 + 41 * opening, 0, 489, 54 + 15 * opening, sunlitGold, .27 * dawn)
  ctx.rotate(.27 + .06 * opening)
  lightPool(ctx, 274, 0, 358, 38, honey, .17 * dawn)
  ctx.restore()
  shaft(ctx, 978, 380, 900, 1440, 180, sunlitGold, dawn * .105)
  lightPool(ctx, 916, 417, 405, 214, sunlitGold, dawn * .49)
  lightPool(ctx, 570, 1370, 620, 186, copper, dawn * .30)
}

const cues: Record<string, (ctx: Canvas, progress: number) => void> = {
  'first-point': firstPoint,
  'second-point': secondPoint,
  'remembered-dawn': rememberedDawn,
  'two-to-two': twoToTwo,
  'third-point': thirdPoint,
}

export function paintTournamentLight(
  ctx: CanvasRenderingContext2D, shot: string, progress: number, width: number, height: number, source?: HTMLImageElement,
): void {
  const cue = cues[shot]
  if (!cue || progress <= 0 || progress >= 1 || width <= 0 || height <= 0) return
  ctx.save()
  paintArenaExposure(ctx, shot, progress, width, source)
  if (shot === 'remembered-dawn') paintArenaCascade(ctx, progress, width, source)
  if (shot === 'two-to-two' && source?.complete && source.naturalWidth) paintTournamentSilk(ctx, source, progress, width)
  ctx.scale(width / 1000, height / 1500)
  paintTournamentFocus(ctx, shot, progress, source)
  cue(ctx, progress)
  ctx.restore()
  paintArenaWind(ctx, shot, progress, width)
  paintMatchAtmosphere(ctx, shot, progress, width, height, source)
}
