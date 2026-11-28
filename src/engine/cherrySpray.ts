import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Only one branch projects into open sky in each portrait. Warp a small
// window of the real painting, including the sky between individual flowers.
const windows = {
  courtyard: { x: 91, y: 33, w: 110, h: 60, tip: 85 },
  veranda: { x: 74, y: 37, w: 102, h: 58, tip: 76 },
}
type Spray = keyof typeof windows

function prepare(source: HTMLImageElement, key: Spray) {
  const bounds = windows[key], density = 1.5
  const tile = source.ownerDocument.createElement('canvas')
  tile.width = Math.ceil(bounds.w * density)
  tile.height = Math.ceil(bounds.h * density)
  const ctx = tile.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  ctx.drawImage(source, bounds.x * source.naturalWidth / 393, bounds.y * source.naturalHeight / 589.5,
    bounds.w * source.naturalWidth / 393, bounds.h * source.naturalHeight / 589.5,
    0, 0, tile.width, tile.height)
  const pixels = ctx.getImageData(0, 0, tile.width, tile.height).data
  const weight = new Float32Array(tile.width * tile.height)
  for (let row = 0; row < tile.height; row++) {
    const y = (row + .5) / density
    for (let col = 0; col < tile.width; col++) {
      const x = (col + .5) / density
      // The thin wood is anchored at the left and lowers towards the tip.
      const branch = .25 * bounds.h + .43 * x
      const across = between(y, 3, 14) * (1 - between(y, bounds.h - 13, bounds.h - 2))
      const along = between(x, 6, bounds.tip) * (1 - between(x, bounds.w - 14, bounds.w - 2))
      weight[row * tile.width + col] = across * along * Math.exp(-(((y - branch) / 29) ** 2))
    }
  }
  return { bounds, density, tile, ctx, pixels, weight, frame: ctx.createImageData(tile.width, tile.height) }
}

const sprays = artworkCache<ReturnType<typeof prepare>>()
export function swayCherrySpray(ctx: CanvasRenderingContext2D, key: Spray, p: number, source?: HTMLImageElement) {
  if (!source?.complete || !source.naturalWidth || !source.naturalHeight) return
  const distance = key === 'courtyard'
    ? 7.8 * between(p, .035, .27) * (1 - between(p, .29, .47)) -
      2.5 * between(p, .39, .51) * (1 - between(p, .54, .72))
    : -7.2 * between(p, .015, .25) * (1 - between(p, .32, .54)) +
      3.9 * between(p, .45, .61) * (1 - between(p, .65, .86))
  if (Math.abs(distance) < .025) return
  if (!sprays.has(source)) sprays.set(source, prepare(source, key))
  const patch = sprays.get(source)
  if (!patch) return
  const { tile, weight, pixels, frame } = patch
  const stride = tile.width * 4
  const amplitude = -distance * patch.density
  const opacity = Math.min(1, Math.abs(distance) * 2)
  for (let pos = 0; pos < weight.length; pos++) {
    const amount = weight[pos]
    if (amount < .003) continue
    const dy = amount * amplitude, row = Math.floor(dy), mix = dy - row
    const i = pos * 4, j = i + row * stride
    for (let c = 0; c < 3; c++) {
      frame.data[i + c] = pixels[j + c] * (1 - mix) + pixels[j + stride + c] * mix
    }
    frame.data[i + 3] = 255 * opacity * Math.min(1, 6 * amount)
  }
  patch.ctx.putImageData(frame, 0, 0)
  ctx.drawImage(tile, patch.bounds.x, patch.bounds.y, patch.bounds.w, patch.bounds.h)
}
