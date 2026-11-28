import { artworkCache } from './artworkCache'

// The pale silk hangs from the small blossom below Sako's larger hair
// ornament. Positions trace the silhouette on the 393 × 698 portrait.
const edges = [
  [222, 25, 37], [237, 20, 40], [249, 16, 44], [274, 7, 47],
  [278, 6, 45], [281, 5, 32], [292, 1, 32], [300, 0, 33],
  [305, 4, 34], [309, 17, 34], [313, 23, 35], [326, 22, 37],
  [346, 18, 40], [361, 15, 41], [368, 14, 41], [371, 20, 30], [377, 20, 30],
] as const

function ease(t: number, from: number, to: number) {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)))
  return u * u * (3 - 2 * u)
}

function prepare(source: HTMLImageElement) {
  // Keep the native colour and detail of the thin folds. This small strip
  // ends to the left of the ear and contains no part of the face.
  const sx = source.naturalWidth / 393, sy = source.naturalHeight / 698
  const top = Math.floor(219 * sy)
  const tile = source.ownerDocument.createElement('canvas')
  tile.width = Math.ceil(50 * sx)
  tile.height = Math.ceil(379 * sy) - top
  const ctx = tile.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  ctx.drawImage(source, 0, top, tile.width, tile.height, 0, 0, tile.width, tile.height)
  const paint = ctx.getImageData(0, 0, tile.width, tile.height).data
  const image = ctx.createImageData(tile.width, tile.height)
  const mask = new Float32Array(tile.width * tile.height)
  const weave = new Float32Array(mask.length)
  const rows = []
  let segment = 0
  for (let row = 0; row < tile.height; row++) {
    const y = (top + row + .5) / sy
    if (y <= edges[0][0] || y >= edges[edges.length - 1][0]) continue
    while (segment < edges.length - 2 && y > edges[segment + 1][0]) segment++
    const [y1, l1, r1] = edges[segment], [y2, l2, r2] = edges[segment + 1]
    const f = (y - y1) / (y2 - y1), left = l1 + (l2 - l1) * f, right = r1 + (r2 - r1) * f
    const depth = Math.min(1, (y - 222) / (369 - 222))
    const vertical = ease(y, 223, 240) * (1 - ease(y, 371.5, 376.5))
    const center = (left + right) / 2
    const beginning = Math.max(0, Math.floor((left - 10) * sx))
    const end = Math.min(tile.width - 1, Math.ceil((right + 8) * sx))
    const nearEar = ease(y, 278, 287) * (1 - ease(y, 303, 320))
    for (let col = beginning; col <= end; col++) {
      const x = (col + .5) / sx, i = row * tile.width + col, offset = 4 * i
      const clearance = 1 - ease(x, 47.3 - nearEar * 4.5, 49.4 - nearEar * 4)
      // One shorter strip meets the left edge of the painting. Fade its
      // travel at that crop; nothing outside the source has to be invented.
      mask[i] = vertical * clearance * ease(x, 1.3, 5.5) *
        ease(x, left - 9, left - 1.2) * (1 - ease(x, right + .8, right + 7.7))
      const r = paint[offset], g = paint[offset + 1], b = paint[offset + 2]
      weave[i] = ease(b - g, 7, 23) * ease(b / Math.max(1, r), .75, .89)
    }
    rows.push({ row, depth, center, half: Math.max(5, (right - left) / 2), beginning, end })
  }
  return { tile, ctx, top, rows, sx, sy, mask, weave, paint, image }
}
const ornaments = artworkCache<ReturnType<typeof prepare>>()

// A small breeze reaches the attachment first. The long tail follows a
// moment later, turns past its resting place once and settles on the hair.
export function paintSignatureRibbon(ctx: CanvasRenderingContext2D, source: HTMLImageElement | undefined, p: number) {
  if (!source?.complete || !source.naturalWidth || !source.naturalHeight || p <= .065 || p >= .66) return
  if (!ornaments.has(source)) ornaments.set(source, prepare(source))
  const ribbon = ornaments.get(source)
  if (!ribbon) return
  const { tile, rows, sx, mask, weave, paint, image } = ribbon
  for (const { row, depth, center, half, beginning, end } of rows) {
    const t = Math.min(1, Math.max(0, (p - .065 - .087 * depth) / .495))
    const swing = Math.sin(Math.PI * 2 * t) * Math.exp(-1.59 * t) *
      ease(t, 0, .10) * (1 - ease(t, .78, 1))
    const bend = 7.45 * depth ** 1.48 * swing
    const opacity = ease(Math.abs(bend), 0, .45)
    for (let col = beginning; col <= end; col++) {
      const i = row * tile.width + col, out = 4 * i
      // Inverse sampling also moves a few pixels of dark hair at the edge:
      // the receding contour reveals the background, never a second ribbon.
      const side = ((col + .5) / sx - center) / half
      const offset = (bend - .13 * Math.abs(bend) * side) * mask[i]
      const fromX = Math.max(0, Math.min(tile.width - 1.001, col - sx * offset))
      const left = Math.floor(fromX), fraction = fromX - left, from = (row * tile.width + left) * 4
      const light = 1 + .035 * swing * Math.max(-1, Math.min(1, side)) * weave[i]
      for (let c = 0; c < 3; c++) {
        image.data[out + c] = (paint[from + c] * (1 - fraction) + paint[from + c + 4] * fraction) * light
      }
      image.data[out + 3] = 255 * Math.min(1, mask[i] * 3) * opacity
    }
  }
  ribbon.ctx.putImageData(image, 0, 0)
  ctx.drawImage(tile, 0, ribbon.top / ribbon.sy, tile.width / sx, tile.height / ribbon.sy)
}
