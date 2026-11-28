import { paintArenaExposure } from './arenaExposure'
import { paintArenaWind } from './arenaWind'
import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Coordinates in the accepted 393 × 698 courtyard painting.
const plateWidth = 393, plateHeight = 698, sampleScale = 2
type Box = { x: number; y: number; w: number; h: number }
type Pixel = { x: number; y: number; i: number; weight: number; dx: number; dy: number; light: number }

function samplePlate(source: HTMLImageElement, box: Box) {
  const tile = source.ownerDocument.createElement('canvas')
  tile.width = box.w * sampleScale
  tile.height = box.h * sampleScale
  const paint = tile.getContext('2d', { willReadFrequently: true })
  if (!paint) return
  const sx = source.naturalWidth / plateWidth, sy = source.naturalHeight / plateHeight
  paint.drawImage(source, box.x * sx, box.y * sy, box.w * sx, box.h * sy,
    0, 0, tile.width, tile.height)
  return { tile, paint, pixels: paint.getImageData(0, 0, tile.width, tile.height), box }
}

const fanBox = { x: 231, y: 285, w: 49, h: 30 }
const audience = [
  { x: 385.0, y: 316.0, rx: 4.8, ry: 7.0, tilt: -.26, left: 381.0 },
  { x: 359.0, y: 328.8, rx: 6.8, ry: 6.4, tilt: -.14, left: 350.0 },
  { x: 303.2, y: 323.8, rx: 4.7, ry: 6.1, tilt: -.34, left: 300.3 },
]
type Fold = { weight: number; dx: number; dy: number; light: number }
type Profile = (x: number, y: number, r: number, g: number, b: number) => Fold

function prepareFold(source: HTMLImageElement, box: Box, profile: Profile) {
  const patch = samplePlate(source, box)
  if (!patch) return
  const { tile, paint, pixels } = patch
  const samples: Pixel[] = []
  for (let y = 0; y < tile.height; y++) {
    for (let x = 0; x < tile.width; x++) {
      const i = (y * tile.width + x) * 4
      const fold = profile(box.x + (x + .5) / sampleScale, box.y + (y + .5) / sampleScale,
        pixels.data[i], pixels.data[i + 1], pixels.data[i + 2])
      if (fold.weight > .002) samples.push({ x, y, i, ...fold })
    }
  }
  return { ...patch, samples, frame: paint.createImageData(tile.width, tile.height) }
}

function prepareScene(source: HTMLImageElement) {
  const fan = prepareFold(source, fanBox, (x, y, r, g, b) => {
    const angle = Math.atan2(x - 253.8, 313.3 - y)
    const radius = Math.hypot(x - 253.8, 313.3 - y)
    // The narrow wooden guards and the inner ring of ribs stay pinned.
    // Flex the top paper edge along with two pixels of adjacent roof so
    // that no duplicate outline appears when the paper catches the air.
    const weight = between(radius, 8.5, 13) * (1 - between(radius, 23.3, 26.1)) *
      between(angle, -.86, -.65) * (1 - between(angle, 1.05, 1.24))
    return { weight, dx: 1.48 + .60 * Math.sin(angle),
      dy: -1.55 + .20 * Math.cos(18 * angle), light: 19 * between(r, 140, 224) * between(g + b, 225, 353) }
  })
  const sleeves = audience.map(({ x: cx, y: cy, rx, ry, tilt, left }) => {
    const box = { x: Math.floor(cx - rx - 3), y: Math.floor(cy - ry - 3),
      w: Math.ceil(2 * rx + 7), h: Math.ceil(2 * ry + 7) }
    return prepareFold(source, box, (x, y, r, g, b) => {
      const u = x - cx + tilt * (y - cy), v = y - cy
      const shape = (1 - between(Math.hypot(u / rx, v / ry), .34, 1)) * between(x, left, left + 1.5)
      const cloth = between(b - r, -56, -25) * between(g, 77, 133)
      return { weight: shape * cloth, dx: -.45, dy: -1.38, light: 23 * between(g, 106, 169) }
    })
  })

  const floor = samplePlate(source, { x: 220, y: 505, w: 124, h: 100 })
  if (!floor) return { fan, sleeves }
  // Keep the reflections between boards and the scattered red leaves intact.
  // Preserve the local grain even on the most brightly lit piece of timber.
  const { pixels, tile, paint } = floor
  const d = pixels.data
  for (let y = 0; y < tile.height; y++) {
    for (let x = 0; x < tile.width; x++) {
      const i = (y * tile.width + x) * 4
      const r = d[i], g = d[i + 1], b = d[i + 2]
      const appearance = between(.26 * r + .63 * g + .11 * b, 99, 192) *
        between(g - b, -8, 20) * between(g / Math.max(r, 1), .49, .70)
      const edge = between(Math.min(x, y, tile.width - 1 - x, tile.height - 1 - y), 0, 12)
      d[i + 3] = 255 * appearance * edge
      d[i] = r + 52
      d[i + 1] = g + 51
      d[i + 2] = b + 36
    }
  }
  paint.putImageData(pixels, 0, 0)
  const reflection = tile.cloneNode() as HTMLCanvasElement
  return { fan, sleeves, floor: { ...floor, reflection, exposure: reflection.getContext('2d') } }
}
const scenes = artworkCache<ReturnType<typeof prepareScene>>()

function moveFold(ctx: CanvasRenderingContext2D, fold: ReturnType<typeof prepareFold>, lean: number) {
  if (!fold || Math.abs(lean) < .004) return
  const { pixels, frame, paint, tile, samples, box } = fold
  const original = pixels.data, output = frame.data
  for (const { x, y, i, dx, dy, weight, light } of samples) {
    const xx = x - sampleScale * dx * lean * weight, yy = y - sampleScale * dy * lean * weight
    const left = Math.floor(xx), top = Math.floor(yy), fx = xx - left, fy = yy - top
    const from = (top * tile.width + left) * 4, row = tile.width * 4
    for (let c = 0; c < 3; c++) {
      const j = from + c
      const a = original[j] * (1 - fx) + original[j + 4] * fx
      const b = original[j + row] * (1 - fx) + original[j + row + 4] * fx
      output[i + c] = a * (1 - fy) + b * fy + light * lean * (c === 2 ? .58 : 1)
    }
    output[i + 3] = 255 * weight * Math.min(1, 4 * Math.abs(lean))
  }
  paint.putImageData(frame, 0, 0)
  ctx.drawImage(tile, box.x, box.y, box.w, box.h)
}

function reflectCourt(ctx: CanvasRenderingContext2D, floor: ReturnType<typeof prepareScene>['floor'],
  progress: number) {
  if (!floor?.exposure) return
  const { exposure, reflection, tile, box } = floor
  const t = between(progress, .32, .90)
  const brightness = between(progress, .32, .53) * (1 - between(progress, .71, .95))
  if (brightness <= .001) return
  // Follow the painted column below the sun. The reflection spreads over
  // more boards as it comes forwards, then settles before the next scene.
  const x = 308 + 7 * Math.sin(Math.PI * t) - 39 * t * t
  const y = 512 + 75 * t
  exposure.clearRect(0, 0, tile.width, tile.height)
  exposure.drawImage(tile, 0, 0)
  exposure.save()
  exposure.globalCompositeOperation = 'destination-in'
  exposure.scale(sampleScale, sampleScale)
  exposure.translate(x - box.x, y - box.y)
  exposure.rotate(.13 + .16 * t)
  exposure.scale(19 + 40 * t, 18 + 14 * t)
  const light = exposure.createRadialGradient(0, 0, 0, 0, 0, 1)
  light.addColorStop(0, '#fff')
  light.addColorStop(.37, '#fffc')
  light.addColorStop(.73, '#fff5')
  light.addColorStop(1, 'transparent')
  exposure.fillStyle = light
  // Cover the entire offscreen tile so last frame's reflection cannot remain.
  exposure.fillRect(-12, -12, 24, 24)
  exposure.restore()
  ctx.save()
  ctx.globalAlpha = .88 * brightness
  ctx.drawImage(reflection, box.x, box.y, box.w, box.h)
  ctx.restore()
}

export function paintQualifyingCheers(ctx: CanvasRenderingContext2D, shot: string,
  progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (shot !== 'tournament-speed' || progress <= 0 || progress >= 1 ||
    !source?.complete || !source.naturalWidth || !source.naturalHeight) return
  if (!scenes.has(source)) scenes.set(source, prepareScene(source))
  const scene = scenes.get(source)!
  paintArenaExposure(ctx, shot, progress, width, source)
  ctx.save()
  ctx.scale(width / plateWidth, height / plateHeight)
  const rise = between(progress, .055, .25) * (1 - between(progress, .34, .51))
  const release = between(progress, .44, .53) * (1 - between(progress, .55, .68))
  moveFold(ctx, scene.fan, rise - .24 * release)
  scene.sleeves.forEach((sleeve, i) => {
    const start = .17 + i * .073
    const cheer = between(progress, start, start + .13) * (1 - between(progress, start + .16, start + .36))
    moveFold(ctx, sleeve, cheer)
  })
  reflectCourt(ctx, scene.floor, progress)
  ctx.restore()
  paintArenaWind(ctx, shot, progress, width)
}
