import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// The red mountain standard at the far right of the courtyard supplies the
// actual silk, gold edging and embroidery of the nearer school standard.
function cutSilk(image: HTMLImageElement) {
  const scale = image.naturalWidth / 393
  const tile = image.ownerDocument.createElement('canvas')
  tile.width = Math.round(25 * scale)
  tile.height = Math.round(102 * scale)
  const ctx = tile.getContext('2d')
  if (!ctx) return
  ctx.drawImage(image, 361 * scale, 169 * scale, 25 * scale, 102 * scale, 0, 0, tile.width, tile.height)
  const pixels = ctx.getImageData(0, 0, tile.width, tile.height)
  for (let row = 0; row < tile.height; row++) {
    const y = 169 + 102 * (row + .5) / tile.height
    for (let col = 0; col < tile.width; col++) {
      const x = 361 + 25 * (col + .5) / tile.width
      const top = 174.5 - .24 * (x - 362)
      const tip = x < 374 ? 270.0 - .83 * (x - 362) : 260.0 + .29 * (x - 374)
      const edge = Math.min(y - top, tip - y, x - 362.2, 385.1 - x)
      pixels.data[4 * (row * tile.width + col) + 3] = 255 * between(edge, -.35, .46)
    }
  }
  ctx.putImageData(pixels, 0, 0)
  return tile
}

const standards = artworkCache<HTMLCanvasElement>()

export function paintCourtyardStandard(ctx: CanvasRenderingContext2D, image: HTMLImageElement, progress: number, width: number) {
  if (progress <= .012 || progress >= .69) return
  let silk = standards.get(image)
  if (!silk) {
    silk = cutSilk(image)
    if (!silk) return
    standards.set(image, silk)
  }
  const gust = between(progress, .012, .26) * (1 - between(progress, .29, .69))
  const reach = 16 + 220 * gust
  const phase = 8 * progress
  const centre = (s: number) => {
    const wave = Math.sin(Math.PI * s)
    return {
      x: 441 - reach * s + 9 * wave * Math.sin(phase - s * 3.1),
      y: -8 + 89 * s + (17 * Math.sin(phase - s * 5.2) + 9 * gust) * wave,
    }
  }
  ctx.save()
  ctx.scale(width / 393, width / 393)
  const strips = 34
  const row = silk.height / strips
  const crossSection = (i: number) => {
    const s = i / strips
    const at = centre(s), ahead = centre(s + .001)
    const dx = ahead.x - at.x, dy = ahead.y - at.y
    const length = Math.hypot(dx, dy)
    const turn = .67 + .33 * Math.cos(phase * 1.3 - s * 7.2)
    const radius = (49 + 15 * s) * turn * .5 / length
    return { left: [at.x - dy * radius, at.y + dx * radius], right: [at.x + dy * radius, at.y - dx * radius] }
  }
  // A continuous outline keeps the outer binding smooth even when neighbouring
  // strips are viewed almost edge-on; each end of a fold shares its vertices.
  const sections = Array.from({ length: strips + 1 }, (_, i) => crossSection(i))
  ctx.beginPath()
  ctx.moveTo(sections[0].left[0], sections[0].left[1])
  for (const s of sections) ctx.lineTo(s.left[0], s.left[1])
  for (let i = strips; i >= 0; i--) ctx.lineTo(sections[i].right[0], sections[i].right[1])
  ctx.closePath()
  ctx.clip()
  const triangle = (corners: number[][], along: number[], down: number[], origin: number[], sourceY: number) => {
    const cx = (corners[0][0] + corners[1][0] + corners[2][0]) / 3
    const cy = (corners[0][1] + corners[1][1] + corners[2][1]) / 3
    ctx.save()
    ctx.beginPath()
    for (const [i, point] of corners.entries()) {
      const dx = point[0] - cx, dy = point[1] - cy, distance = Math.hypot(dx, dy)
      // Extend the inside seams only. The complete cloth outline is already
      // clipped, and adjacent triangles sample the same weave along the seam.
      const x = point[0] + dx / distance, y = point[1] + dy / distance
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.clip()
    const bx = down[0] / row, by = down[1] / row
    ctx.transform(along[0] / silk.width, along[1] / silk.width, bx, by,
      origin[0] - bx * sourceY, origin[1] - by * sourceY)
    ctx.drawImage(silk, 0, 0)
    ctx.restore()
  }
  const vector = (a: number[], b: number[]) => [b[0] - a[0], b[1] - a[1]]
  for (let i = 0; i < strips; i++) {
    const a = sections[i], b = sections[i + 1]
    triangle([a.left, a.right, b.left], vector(a.left, a.right), vector(a.left, b.left), a.left, i * row)
    triangle([b.left, b.right, a.right], vector(b.left, b.right), vector(a.right, b.right), b.left, (i + 1) * row)
  }
  ctx.restore()
}
