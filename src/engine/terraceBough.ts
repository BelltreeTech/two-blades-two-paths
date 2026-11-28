import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Outline of the fine tip below the large existing cherry limb. Coordinates
// are on the 393 × 524 closing plate. The internal blue gaps must stay open
// when this branch passes the camera over an entirely different background.
const outline = [
  [81,58],[92,56],[97,47],[108,44],[120,45],[124,50],[136,52],[143,62],
  [147,62],[149,69],[161,67],[170,70],[173,78],[175,83],[169,86],
  [159,84],[158,90],[162,94],[148,95],[141,92],[134,92],[132,86],
  [129,81],[123,82],[122,88],[120,93],[112,92],[107,86],[104,81],
  [100,81],[100,74],[94,74],[90,69],[84,68],[80,66],
]

function isolate(source: HTMLImageElement) {
  const left = 79, top = 43, width = 98, height = 54, density = 2.5
  const sprite = source.ownerDocument.createElement('canvas')
  sprite.width = Math.round(width * density)
  sprite.height = Math.round(height * density)
  const ctx = sprite.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  ctx.scale(density, density)
  ctx.translate(-left, -top)
  ctx.beginPath()
  outline.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
  ctx.closePath()
  ctx.clip()
  ctx.drawImage(source, 0, 0, 393, 524)
  const cut = ctx.getImageData(0, 0, sprite.width, sprite.height)
  for (let i = 0; i < cut.data.length; i += 4) {
    const r = cut.data[i], g = cut.data[i + 1], b = cut.data[i + 2]
    const occlude = between(r - b, -38, -2)
    cut.data[i + 3] *= occlude
    // The near bough is backlit: retain the painted copper bark and shaded
    // pinks, including the darker underside that gives the foreground weight.
    cut.data[i] = r * .93 + 4
    cut.data[i + 1] = g * .89 + 4
    cut.data[i + 2] = b * .94 + 6
  }
  ctx.putImageData(cut, 0, 0)
  return sprite
}

const boughs = artworkCache<ReturnType<typeof isolate>>()
export function paintTerraceBough(ctx: CanvasRenderingContext2D, p: number, source?: HTMLImageElement) {
  if (!source?.complete || !source.naturalWidth || p <= .01 || p >= .86) return
  if (!boughs.has(source)) boughs.set(source, isolate(source))
  const bough = boughs.get(source)
  if (!bough) return
  const sweep = between(p, .015, .32) * (1 - between(p, .39, .85))
  const settle = between(p, .32, .71)
  ctx.save()
  ctx.translate(-249 + 222 * sweep, 65 + 16 * sweep - 8 * settle)
  ctx.rotate(-.12 + .29 * sweep - .09 * settle)
  ctx.drawImage(bough, 0, -47, 228, 125.6)
  ctx.restore()
}
