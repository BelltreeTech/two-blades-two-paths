import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Coordinates at 393 × 524 in the accepted valley portrait. The bank
// samples follow the actual bends; gaps leave the arched bridge and rocks still.
type Bank = readonly [y: number, left: number, right: number]
const far: Bank[] = [
  [163, 187, 202], [168, 217, 229], [172, 209, 225], [176, 188, 207],
  [180, 200, 216], [185, 225, 242], [191, 244, 262], [196, 238, 256],
  [201, 211, 239], [205, 191, 225], [209, 191, 211], [213, 197, 216],
  [218, 218, 239], [222, 242, 264], [226, 250, 276], [231, 231, 262],
  [235, 216, 245], [240, 207, 231],
]
const middle: Bank[] = [
  [242, 207, 224], [245, 202, 226], [249, 182, 211], [254, 178, 204],
  [259, 172, 198], [263, 157, 197], [268, 153, 179], [272, 150, 174],
  [276, 153, 189], [280, 176, 206], [284, 192, 223],
]
const near: Bank[] = [
  [285, 198, 227], [290, 202, 237], [295, 205, 243], [300, 199, 235],
  [305, 182, 221], [310, 163, 210], [315, 163, 209], [320, 166, 219],
  [328, 171, 234], [335, 171, 231], [342, 169, 230], [350, 166, 229], [354, 168, 228],
]
const upperFall: Bank[] = [
  [264, 11, 24], [268, 15, 30], [272, 20, 34], [279, 22, 37], [288, 26, 41],
  [298, 29, 44], [305, 31, 49], [310, 30, 58], [314, 38, 61],
]
const lowerFall: Bank[] = [
  [317, 48, 69], [321, 50, 77], [327, 51, 76], [332, 53, 77],
  [337, 53, 74], [342, 54, 68], [346, 54, 65],
]

type Row = { y: number; left: number; right: number; cells: { x: number; i: number; cover: number; shine: number }[] }

function prepareReach(source: HTMLImageElement, banks: Bank[], cascade = false) {
  const x0 = Math.floor(Math.min(...banks.map(k => k[1]))) - 4, y0 = banks[0][0] - 5
  const w = Math.ceil(Math.max(...banks.map(k => k[2]))) - x0 + 5
  const h = banks[banks.length - 1][0] - y0 + 6
  const scale = 1.5
  const tile = source.ownerDocument.createElement('canvas')
  tile.width = Math.round(w * scale)
  tile.height = Math.round(h * scale)
  const paint = tile.getContext('2d', { willReadFrequently: true })
  if (!paint) return
  const sx = source.naturalWidth / 393, sy = source.naturalHeight / 524
  paint.drawImage(source, x0 * sx, y0 * sy, w * sx, h * sy, 0, 0, tile.width, tile.height)
  const original = paint.getImageData(0, 0, tile.width, tile.height).data
  const rows: Row[] = []
  let k = 0
  for (let yy = 0; yy < tile.height; yy++) {
    const y = y0 + (yy + .5) * h / tile.height
    if (y < banks[0][0] || y > banks[banks.length - 1][0]) continue
    while (k < banks.length - 2 && banks[k + 1][0] < y) k++
    const [ay, al, ar] = banks[k], [by, bl, br] = banks[k + 1]
    const f = (y - ay) / (by - ay), left = al + (bl - al) * f, right = ar + (br - ar) * f
    const row: Row = { y, left, right, cells: [] }
    const ends = between(y - banks[0][0], 0, 2.4) * (1 - between(y - banks[banks.length - 1][0], -2.4, 0))
    for (let xx = 0; xx < tile.width; xx++) {
      const x = x0 + (xx + .5) * w / tile.width
      if (x < left || x > right) continue
      const i = (yy * tile.width + xx) * 4
      const r = original[i], g = original[i + 1], b = original[i + 2]
      const luma = .25 * r + .63 * g + .12 * b
      const blue = between(b - r, -8, 30) * between(b - g, -20, 2)
      const reflectedSun = between(luma, 140, 222) * between(g / Math.max(r, 1), .67, .89)
      const cover = ends * between(Math.min(x - left, right - x), 0, Math.min(3.3, (right - left) * .19)) *
        Math.max(blue * between(luma, 68, 125), reflectedSun)
      if (cover > .005) row.cells.push({ x, i, cover, shine: .28 + .72 * between(luma, 94, 223) })
    }
    if (row.cells.length) rows.push(row)
  }
  return { tile, paint, original, rows, frame: paint.createImageData(tile.width, tile.height),
    x0, y0, w, h, cascade }
}

function prepareWater(source: HTMLImageElement) {
  return [prepareReach(source, upperFall, true), prepareReach(source, lowerFall, true),
    prepareReach(source, far), prepareReach(source, middle), prepareReach(source, near)]
}
const water = artworkCache<ReturnType<typeof prepareWater>>()

export function paintClosingRiver(ctx: CanvasRenderingContext2D, p: number, source?: HTMLImageElement) {
  if (!source?.complete || !source.naturalWidth || !source.naturalHeight || p <= 0 || p >= 1) return
  if (!water.has(source)) water.set(source, prepareWater(source))
  const silver = between(p, .025, .23) * (1 - between(p, .58, .95))
  const confluence = between(p, .24, .73)
  for (const reach of water.get(source)!) {
    if (!reach) continue
    const { original, tile, rows, frame, cascade } = reach
    const stride = tile.width * 4
    for (const { y, left, right, cells } of rows) {
      const depth = between(y, 161, 354)
      const warm = between(p, .065 + .34 * depth, .24 + .34 * depth) * (1 - between(p, .75, .99))
      const moon = silver * (cascade ? 1 : .27 + .73 * depth)
      const strength = cascade ? moon : Math.max(moon, warm)
      // Distant water is barely displaced. The ridges of foam close
      // to the veranda move several times farther over the same interval.
      const wave = Math.sin(y * (cascade ? .23 : .35) - p * (cascade ? 23 : 15) + depth * 4)
      const shear = Math.sin(.12 * y - p * 9)
      const dx = cascade ? .38 * wave + .36 : (.15 + 1.75 * depth) * (.70 * shear + .30 * wave)
      const dy = cascade ? 1.38 + 2.35 * wave : (.18 + 1.02 * depth) * (.18 + .82 * wave)
      const xx = -dx * strength * tile.width / reach.w, yy = -dy * strength * tile.height / reach.h
      const ix = Math.floor(xx), iy = Math.floor(yy), fx = xx - ix, fy = yy - iy
      const offset = stride * iy + 4 * ix
      const span = right - left, middle = (left + right) / 2
      for (const { x, i, cover, shine } of cells) {
        const u = (x - middle) / span
        const coolSide = cascade ? 1 : 1 - between(u, -.29 + .22 * confluence, -.03 + .31 * confluence)
        const goldSide = cascade ? 0 : between(u, -.03 - .22 * confluence, .25 - .20 * confluence)
        const blue = moon * coolSide * (.59 + .25 * wave + .16 * shine)
        const gold = warm * goldSide * (.70 + .21 * wave + .09 * shine)
        const mix = Math.min(blue, gold) * confluence
        const j = i + offset
        for (let c = 0; c < 3; c++) {
          const a = original[j + c] * (1 - fx) + original[j + c + 4] * fx
          const b = original[j + c + stride] * (1 - fx) + original[j + c + stride + 4] * fx
          const tint = c === 0 ? -7 * blue + 62 * gold + 19 * mix :
            c === 1 ? 28 * blue + 36 * gold + 16 * mix : 53 * blue - 11 * gold + 23 * mix
          frame.data[i + c] = a * (1 - fy) + b * fy + tint * shine
        }
        frame.data[i + 3] = 255 * cover * Math.min(1, 3.5 * strength)
      }
    }
    reach.paint.putImageData(frame, 0, 0)
    ctx.drawImage(tile, reach.x0, reach.y0, reach.w, reach.h)
  }
}
