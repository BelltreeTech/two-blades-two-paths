import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

type Cutting = { box: readonly [number, number, number, number]; kind: 'spring' | 'maple' | 'flower' }
// Each close foreground is taken from the painting already in the reader.
// The blue gap around each spray allows its irregular outline to move freely.
const cuttings = {
  path: { box: [25, 60, 113, 39], kind: 'spring' },
  maple: { box: [0, 0, 137, 45], kind: 'maple' },
  tea: { box: [2, 11, 149, 97], kind: 'spring' },
  flower: { box: [5, 102, 64, 58], kind: 'flower' },
  invitation: { box: [1, 1, 130, 69], kind: 'spring' },
} as const satisfies Record<string, Cutting>
type Spray = keyof typeof cuttings
type Foliage = { petals: HTMLCanvasElement; shadow: HTMLCanvasElement }
const cutouts = artworkCache<Foliage>()

function liftSpray(source: HTMLImageElement, spray: Spray) {
  const { box: [x, y, w, h], kind } = cuttings[spray]
  const tile = source.ownerDocument.createElement('canvas')
  tile.width = w * 2
  tile.height = h * 2
  const c = tile.getContext('2d', { willReadFrequently: true })
  if (!c) return
  c.drawImage(source, x * source.naturalWidth / 393, y * source.naturalHeight / 698,
    w * source.naturalWidth / 393, h * source.naturalHeight / 698, 0, 0, tile.width, tile.height)
  const sample = c.getImageData(0, 0, tile.width, tile.height)
  let opaque = 0
  for (let row = 0; row < tile.height; row++) for (let col = 0; col < tile.width; col++) {
    const i = (row * tile.width + col) * 4
    const r = sample.data[i], g = sample.data[i + 1], b = sample.data[i + 2]
    const u = col / tile.width, v = row / tile.height
    const edge = between(Math.min(u, 1 - u), 0, .049) * between(Math.min(v, 1 - v), 0, .095)
    let alpha: number
    if (kind === 'maple') {
      alpha = between(r - g, 19, 53) * (1 - between(g, 132, 177)) * between(r - b, 25, 64)
    } else if (kind === 'flower') {
      // Only the backlit five petals of the real hair flower, without hair, ribbon or buds.
      const radius = Math.hypot((u - .50) / .51, (v - .5) / .51)
      alpha = between(r, 96, 148) * between(r - g, 17, 40) * (1 - between(radius, .89, 1))
    } else {
      alpha = between(r - b, -30, 8) * between(r - g, -6, 11)
    }
    const weight = alpha * edge * sample.data[i + 3] / 255
    sample.data[i + 3] = 255 * weight
    // Near foliage is in shade, with warm light still coming through the petals.
    sample.data[i] = r * .86 + 7
    sample.data[i + 1] = g * .77 + 9
    sample.data[i + 2] = b * .84 + 12
    if (weight > .5) opaque++
  }
  if (opaque < 50) return
  c.putImageData(sample, 0, 0)
  const shadow = source.ownerDocument.createElement('canvas')
  shadow.width = tile.width
  shadow.height = tile.height
  const shade = shadow.getContext('2d')
  if (!shade) return
  shade.drawImage(tile, 0, 0)
  shade.globalCompositeOperation = 'source-in'
  shade.fillStyle = '#372d48'
  shade.fillRect(0, 0, shadow.width, shadow.height)
  const foliage = { petals: tile, shadow }
  cutouts.set(source, foliage)
  return foliage
}

export function foregroundSpray(ctx: CanvasRenderingContext2D, source: HTMLImageElement | undefined,
  spray: Spray, x: number, y: number, width: number, angle: number, opacity: number, flip = false, shadow = false) {
  if (!source?.naturalWidth || opacity <= .004) return
  const foliage = cutouts.get(source) ?? liftSpray(source, spray)
  if (!foliage) return
  const tile = shadow ? foliage.shadow : foliage.petals
  const height = width * tile.height / tile.width
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  if (flip) ctx.scale(-1, 1)
  ctx.globalAlpha *= opacity
  ctx.drawImage(tile, 0, -.53 * height, width, height)
  ctx.restore()
}
