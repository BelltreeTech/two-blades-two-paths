import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// The painted ribbons turn at different depths in the opening between the
// students. Shift the silk and its immediate backing together so the old
// edge disappears when a fold lifts. Keep both wooden silhouettes pinned.
const folds = [
  { x: 108, y: 183, w: 90, h: 105, left: true },
  { x: 192, y: 183, w: 85, h: 105, left: false },
] as const
type Fold = (typeof folds)[number]
const density = 1.5

function prepare(image: HTMLImageElement, fold: Fold) {
  const { x, y, w, h, left } = fold
  const tile = image.ownerDocument.createElement('canvas')
  tile.width = Math.ceil(w * density)
  tile.height = Math.ceil(h * density)
  const ctx = tile.getContext('2d')
  if (!ctx) return
  ctx.scale(density, density)
  ctx.translate(-x, -y)
  ctx.lineWidth = 28
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (left) {
    ctx.moveTo(106, 190)
    ctx.bezierCurveTo(143, 202, 187, 220, 191, 235)
    ctx.bezierCurveTo(195, 252, 158, 263, 129, 274)
  } else {
    ctx.moveTo(278, 195)
    ctx.bezierCurveTo(244, 203, 202, 226, 198, 244)
    ctx.bezierCurveTo(196, 257, 242, 272, 269, 276)
  }
  // Roll the surrounding air out to zero displacement before a rail or
  // a background post reaches the edge of the moving fold.
  for (const [lineWidth, alpha] of [
    [38, 0.04],
    [32, 0.09],
    [25, 0.17],
    [19, 0.28],
    [13, 0.5],
    [8, 0.72],
  ]) {
    ctx.lineWidth = lineWidth
    ctx.globalAlpha = alpha
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  const shape = ctx.getImageData(0, 0, tile.width, tile.height).data
  const sx = image.naturalWidth / 393
  ctx.drawImage(image, x * sx, y * sx, w * sx, h * sx, x, y, w, h)
  const original = ctx.getImageData(0, 0, tile.width, tile.height).data
  const frame = ctx.createImageData(tile.width, tile.height)
  const samples: { i: number; column: number; row: number; weight: number }[] = []
  for (let row = 0; row < tile.height; row++) {
    for (let column = 0; column < tile.width; column++) {
      const i = 4 * (row * tile.width + column),
        px = x + column / density,
        py = y + row / density
      // Project each prop's diagonal into this strip to leave its edge fixed.
      const prop = left ? 398 - 1.25 * px : 1.31 * px - 104
      const clearance = between(Math.abs(prop - py), 7, 16)
      const edge = between(Math.min(px - x, x + w - px), 0, 6)
      const weight = (shape[i + 3] / 255) * clearance * edge * between(Math.min(py - y, y + h - py), 0, 9)
      if (weight > 0.01) samples.push({ i, column, row, weight })
    }
  }
  return { tile, ctx, original, frame, samples, fold, shifts: new Float32Array(tile.width) }
}
const textiles = artworkCache<ReturnType<typeof prepare>[]>()

export function paintTournamentSilk(ctx: CanvasRenderingContext2D, image: HTMLImageElement, p: number, width: number) {
  let silk = textiles.get(image)
  if (!silk) {
    silk = folds.map((fold) => prepare(image, fold))
    textiles.set(image, silk)
  }
  ctx.save()
  ctx.scale(width / 393, width / 393)
  for (const panel of silk) {
    if (!panel) continue
    const { tile, original, frame, samples, fold } = panel
    const phase = between(p, fold.left ? 0.06 : 0.18, fold.left ? 0.86 : 0.96)
    if (phase <= 0 || phase >= 1) continue
    const swell = Math.sin(Math.PI * phase)
    const buffer = frame.data
    // The first fold rises while the other gathers. Their crests overlap
    // on the equalizing point and then settle back into the painted curves.
    const sign = fold.left ? -1 : 1
    const shifts = panel.shifts
    for (let col = 0; col < tile.width; col++) {
      const reach = fold.left ? col / tile.width : 1 - col / tile.width
      shifts[col] = sign * density * (9 + 2 * Math.sin(4.8 * phase - 2 * reach)) * swell * (0.28 + 0.72 * reach)
    }
    for (const { i, column, row, weight } of samples) {
      const from = row - shifts[column] * weight
      const prior = Math.floor(from),
        mix = from - prior
      const at = 4 * (prior * tile.width + column)
      for (let c = 0; c < 3; c++) buffer[i + c] = original[at + c] * (1 - mix) + original[at + 4 * tile.width + c] * mix
      buffer[i + 3] = Math.round(255 * weight * between(swell, 0, 0.14))
    }
    panel.ctx.putImageData(frame, 0, 0)
    ctx.drawImage(tile, fold.x, fold.y, fold.w, fold.h)
  }
  ctx.restore()
}
