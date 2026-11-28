import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

const x = 203,
  y = 217,
  width = 49,
  height = 58,
  density = 2

function prepare(image: HTMLImageElement) {
  const tile = image.ownerDocument.createElement('canvas')
  tile.width = width * density
  tile.height = height * density
  const ctx = tile.getContext('2d')
  if (!ctx) return
  const ratio = image.naturalWidth / 393
  ctx.drawImage(image, x * ratio, y * ratio, width * ratio, height * ratio, 0, 0, tile.width, tile.height)
  const source = ctx.getImageData(0, 0, tile.width, tile.height).data
  const output = ctx.createImageData(tile.width, tile.height)
  const spray: { index: number; row: number; col: number; foam: number }[] = []
  for (let row = 0; row < tile.height; row++) {
    const py = y + row / density
    // The waterfall appears in two openings. The railing occludes it
    // between them; its uninterrupted dark and gold edges stay still.
    const upper = between(py, 220, 225) * (1 - between(py, 239, 244))
    const lower = between(py, 255, 259) * (1 - between(py, 265, 269))
    const streamX = upper > 0 ? 223 + 0.42 * (py - 224) : 219 - 0.19 * (py - 256)
    for (let col = 0; col < tile.width; col++) {
      const i = 4 * (row * tile.width + col)
      const r = source[i],
        g = source[i + 1],
        b = source[i + 2]
      const water = between(b - r, 3, 27) * between(g, 61, 126)
      const foam = Math.max(upper, lower) * water * (1 - between(Math.abs(x + col / density - streamX), 9, 18))
      if (foam > 0.01) spray.push({ index: i, row, col, foam })
    }
  }
  return { tile, ctx, source, output, spray }
}
const falls = artworkCache<ReturnType<typeof prepare>>()

export function paintArenaCascade(
  ctx: CanvasRenderingContext2D,
  p: number,
  stageWidth: number,
  image?: HTMLImageElement,
) {
  if (p <= 0.59 || p >= 0.97 || !image?.complete || !image.naturalWidth) return
  if (!falls.has(image)) falls.set(image, prepare(image))
  const fall = falls.get(image)
  if (!fall) return
  const { tile, source, output, spray } = fall
  const t = between(p, 0.59, 0.97)
  const swell = between(t, 0, 0.18) * (1 - between(t, 0.75, 1))
  for (const { index, row, col, foam } of spray) {
    const phase = (t * 2.4 + 0.12 * Math.sin(col / 11)) * 2 * Math.PI
    const drift = 4 + 2.7 * Math.sin(phase)
    const sy = Math.max(0, row - drift),
      prior = Math.floor(sy)
    const from = 4 * (prior * tile.width + col),
      mix = sy - prior
    for (let c = 0; c < 3; c++) {
      const pigment = source[from + c] * (1 - mix) + source[from + 4 * tile.width + c] * mix
      output.data[index + c] = pigment + Math.max(0, 243 - pigment) * (0.25 + 0.13 * Math.cos(phase))
    }
    output.data[index + 3] = 255 * foam * swell
  }
  fall.ctx.putImageData(output, 0, 0)
  const scale = stageWidth / 393
  ctx.drawImage(tile, x * scale, y * scale, width * scale, height * scale)
}
