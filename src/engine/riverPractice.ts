import { beamFan } from './valleySunbeams'
import { lightShaft, petalFlight, swayDetail, windBank } from './springWind'
import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Registered against the 941 × 1672 morning plate, in phone-art coordinates.
const artWidth = 393, artHeight = 698
type Point = readonly [number, number]
type Reach = {
  edge: readonly Point[]
  bounds: readonly [number, number, number, number]
  foam: readonly Point[]
  start: number; end: number; travel: number
}
const river: Reach[] = [
  { edge: [[309,337],[321,336],[334,334],[339,334],[338,338],[334,339],
    [331,344],[326,345],[317,346],[311,344]],
    bounds: [308,333,32,14], foam: [[314,341],[321,341],[328,339]],
    start: .015, end: .57, travel: .70 },
  { edge: [[292,351],[308,349],[320,346],[334,347],[346,348],[355,348],
    [351,353],[341,355],[331,356],[319,358],[312,361],[306,365],
    [301,369],[293,370],[288,372],[281,370],[277,369],[272,366],
    [268,363],[264,361],[281,361],[291,359],[299,358],[298,355]],
    bounds: [263,345,94,28], foam: [[322,351],[308,356],[296,362],[287,366],[282,369]],
    start: .12, end: .79, travel: 1.65 },
  { edge: [[251,375],[268,374],[280,372],[291,371],[300,371],[299,374],
    [303,376],[313,377],[324,376],[334,375],[330,379],[328,385],
    [292,385],[263,385],[255,383],[252,381],[249,381]],
    bounds: [248,370,88,16], foam: [[286,374],[272,378],[295,380],[315,381]],
    start: .25, end: .91, travel: 1.30 },
]

function water(ctx: CanvasRenderingContext2D, reach: Reach, p: number, image?: HTMLImageElement) {
  const time = between(p, reach.start, reach.end)
  const breath = Math.sin(Math.PI * time)
  if (breath < .004) return
  ctx.save()
  ctx.beginPath()
  for (const [i, [x,y]] of reach.edge.entries()) {
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.clip()
  const [left, top, width, height] = reach.bounds
  if (image?.complete && image.naturalWidth && image.naturalHeight) {
    // The painted whitewater itself crests and runs downstream. The mask
    // excludes the dark rocks, bridge supports and veranda rail.
    const sx = image.naturalWidth / artWidth, sy = image.naturalHeight / artHeight
    ctx.globalAlpha = breath * .91
    for (let row = 0; row < height; row += 1.25) {
      const v = row / height
      const wave = Math.sin(v * 6.2 - time * 8.6)
      const slide = reach.travel * breath * (.40 + .82 * wave)
      const fall = reach.travel * breath * (.36 + .66 * Math.cos(v * 5.8 - time * 7.6))
      const h = Math.min(1.25, height - row)
      ctx.drawImage(image, (left + slide) * sx, (top + row - fall) * sy, width * sx, h * sy,
        left, top + row, width, h + .10)
    }
  }
  ctx.lineCap = 'round'
  for (const [i,[x,y]] of reach.foam.entries()) {
    const crest = .5 + .5 * Math.sin(time * 8.1 - i * 1.6)
    const spill = 1.5 * time
    ctx.strokeStyle = '#e7f3fa'
    ctx.globalAlpha = (.20 + .55 * crest) * breath
    ctx.lineWidth = .65 + .52 * crest
    ctx.beginPath()
    ctx.moveTo(x - spill, y + spill * .46)
    ctx.quadraticCurveTo(x - 1.1 - spill, y - .2 + spill * .46,
      x - (2.0 + 3.2 * crest) - spill, y + .7 + spill * .46)
    ctx.stroke()
  }
  ctx.restore()
}

// On the free lower sleeve, the pink floral face turns over a crimson lining.
// Shift those original threads as a single fold; the shoulder, wrist, weapon,
// post and the long kimono skirt remain stationary.
const sleeve = { left: 76, top: 319, width: 90, height: 49, density: 2 }
function prepareSleeve(image: HTMLImageElement) {
  const tile = document.createElement('canvas')
  tile.width = sleeve.width * sleeve.density
  tile.height = sleeve.height * sleeve.density
  const ctx = tile.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const sx = image.naturalWidth / artWidth, sy = image.naturalHeight / artHeight
  ctx.drawImage(image, sleeve.left * sx, sleeve.top * sy, sleeve.width * sx, sleeve.height * sy,
    0, 0, tile.width, tile.height)
  const original = ctx.getImageData(0, 0, tile.width, tile.height).data
  const warped = ctx.createImageData(tile.width, tile.height)
  const weights = new Float32Array(tile.width * tile.height)
  for (let x = 0; x < tile.width; x++) {
    const px = sleeve.left + x / sleeve.density
    const distance = px - 106
    const hem = 352 - .16 * distance - .0045 * Math.max(0, distance) ** 2
    const across = between(px, 76, 91) * (1 - between(px, 125, 161))
    for (let y = 0; y < tile.height; y++) {
      const py = sleeve.top + y / sleeve.density
      weights[y * tile.width + x] = across * (1 - between(Math.abs(py - hem), 3, 14)) *
        between(py, sleeve.top + 2, sleeve.top + 6) * (1 - between(py, 362, 366))
    }
  }
  return { tile, ctx, original, warped, weights }
}
const sleeves = artworkCache<ReturnType<typeof prepareSleeve>>()

function sleeveFold(ctx: CanvasRenderingContext2D, image: HTMLImageElement, p: number) {
  const time = between(p, .06, .73)
  if (time <= 0 || time >= 1) return
  if (!sleeves.has(image)) sleeves.set(image, prepareSleeve(image))
  const patch = sleeves.get(image)
  if (!patch) return
  const { width, height } = patch.tile
  const breath = Math.sin(Math.PI * time)
  const out = patch.warped.data, stride = width * 4
  for (let x = 0; x < width; x++) {
    const lift = sleeve.density * 3.5 * breath * (.55 + .45 * Math.sin(time * 5.3 - x / width * 1.8))
    for (let y = 0; y < height; y++) {
      const i = y * width + x
      const weight = patch.weights[i]
      if (!weight) continue
      const sample = y + weight * lift
      const row = Math.floor(sample), mix = sample - row
      const src = row * stride + x * 4, dst = i * 4
      for (let c = 0; c < 3; c++) {
        const a = patch.original[src + c]
        out[dst + c] = a + mix * (patch.original[src + stride + c] - a)
      }
      out[dst + 3] = Math.min(1, weight * lift) * 255
    }
  }
  patch.ctx.putImageData(patch.warped, 0, 0)
  ctx.drawImage(patch.tile, sleeve.left, sleeve.top, sleeve.width, sleeve.height)
}

function reflection(ctx: CanvasRenderingContext2D, p: number) {
  const time = between(p, .29, .97), breath = Math.sin(Math.PI * time)
  if (breath < .003) return
  // A thin silver-blue glimmer lingers in the existing bands of morning
  // light on the polished boards. It never reaches Sako's feet or hem.
  for (const [i, [x, y, length]] of [[282,474,45],[307,491,48],[290,509,42],[277,534,34]].entries()) {
    ctx.save()
    ctx.translate(x + 5 * Math.sin(time * 4 - i), y + 1.4 * time)
    ctx.rotate(-.045)
    ctx.scale(length, 3.4 + .5 * i)
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    light.addColorStop(0, '#e0e7f6')
    light.addColorStop(.47, 'rgba(239,226,218,.51)')
    light.addColorStop(1, 'rgba(239,226,218,0)')
    ctx.fillStyle = light
    ctx.globalAlpha = breath * (.31 + .13 * Math.sin(time * 5.4 - i * .9))
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
}

export function paintRiverPractice(ctx: CanvasRenderingContext2D, shot: string,
  progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (shot !== 'morning-form' || progress <= 0 || progress >= 1 || width <= 0 || height <= 0) return
  ctx.save()
  ctx.scale(width / artWidth, height / artHeight)
  const breath = between(progress, .025, .88)
  const strength = Math.sin(Math.PI * breath)
  // Wind moves the blossoms through the right-hand opening. The beams
  // resume on the polished floor beyond Sako and stop at the wooden rail.
  swayDetail(ctx, source, [330, 133, 63, 109], -9 * Math.sin(2 * Math.PI * breath), false, true)
  ctx.save()
  ctx.beginPath(); ctx.rect(244, 144, 149, 183); ctx.clip()
  lightShaft(ctx, 287, 183, 162, 47, .72 + .27 * breath, .47 * strength)
  windBank(ctx, 'mist',294 + 53 * breath, 239 - 11 * breath, 147, 32, .53 * strength, -.12)
  ctx.restore()
  ctx.save()
  ctx.beginPath(); ctx.moveTo(251, 449); ctx.lineTo(393, 441); ctx.lineTo(393, 698)
  ctx.lineTo(209, 698); ctx.closePath(); ctx.clip()
  lightShaft(ctx, 383, 419, 334, 63, 2.16 + .17 * breath, .69 * strength)
  lightShaft(ctx, 366, 421, 281, 19, 2.19 + .16 * breath, .62 * strength)
  ctx.restore()
  // Project the open gallery onto the polished boards. The slanted bands
  // widen toward the lens and cross the reflection behind Sako's stance.
  ctx.save()
  ctx.beginPath(); ctx.moveTo(393, 451); ctx.lineTo(267, 455); ctx.lineTo(232, 607)
  ctx.lineTo(121, 640); ctx.lineTo(94, 698); ctx.lineTo(393, 698); ctx.closePath(); ctx.clip()
  beamFan(ctx, 425 - 39 * breath, 395, 506, 157, 2.03 + .38 * breath, .94 * strength)
  ctx.restore()
  petalFlight(ctx, between(progress, .06, .81), [401, 160], [283, 284], 26, 17, 6)
  petalFlight(ctx, between(progress, .24, .94), [416, 460], [248, 595], 25, 26, 3)

  for (const reach of river) water(ctx, reach, progress, source)
  if (source?.complete && source.naturalWidth && source.naturalHeight) sleeveFold(ctx, source, progress)
  const fall = between(progress, .18, .74)
  if (fall > 0 && fall < 1) {
    ctx.save()
    ctx.translate(379 - 21 * fall + 3 * Math.sin(fall * 5), 258 + 39 * fall)
    ctx.rotate(.3 + 3.2 * fall)
    ctx.globalAlpha = .72 * Math.sin(Math.PI * fall)
    ctx.fillStyle = '#f4d0d8'
    ctx.beginPath()
    ctx.moveTo(0, 2.7)
    ctx.bezierCurveTo(-2.8, 0, -2.1, -3.6, 0, -1.5)
    ctx.bezierCurveTo(2.6, -3.7, 2.5, .1, 0, 2.7)
    ctx.fill()
    ctx.restore()
  }
  // The end of Sako's loose hair catches the air spilling in from the valley.
  // The narrower strands trail behind her fixed head and the line of her arm.
  const hair = between(progress, .03, .87)
  swayDetail(ctx, source, [66, 185, 77, 119], 11 * Math.sin(Math.PI * 2 * hair), true)
  reflection(ctx, progress)
  ctx.restore()
}
