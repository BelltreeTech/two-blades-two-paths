import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Native locations in the 941 × 1672 opening plate. The branch resolves
// more finely than the two banks of mist painted in the distant valley.
interface Area {
  x: number
  y: number
  w: number
  h: number
  density: number
}
const branch = { x: 82, y: 255, w: 335, h: 237, density: .83 }
const lowerBank = { x: 39, y: 612, w: 217, h: 80, density: .65 }
const upperBank = { x: 64, y: 574, w: 154, h: 54, density: .58 }

function prepareArea(image: HTMLImageElement, area: Area) {
  const tile = image.ownerDocument.createElement('canvas')
  const w = tile.width = Math.round(area.w * area.density)
  const h = tile.height = Math.round(area.h * area.density)
  const ctx = tile.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  ctx.drawImage(image, area.x * image.naturalWidth / 941, area.y * image.naturalHeight / 1672,
    area.w * image.naturalWidth / 941, area.h * image.naturalHeight / 1672, 0, 0, w, h)
  const original = ctx.getImageData(0, 0, w, h).data
  const weight = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = area.x + x * area.w / w, py = area.y + y * area.h / h
      const i = y * w + x
      if (area === branch) {
        // Both forks share the thick, still attachment near x=100. The
        // fine outer sprays bow further. The feather falls in open sky.
        const top = 257 + .13 * Math.abs(px - 249)
        weight[i] = between(px, 100, 365) * (1 - between(px, 391, 414)) *
          between(py, top, top + 25) * (1 - between(py, 472, 490))
      } else {
        const lower = area === lowerBank
        const centre = lower
          ? 624 + .44 * (Math.min(px, 173) - 42) - .11 * Math.max(0, px - 173)
          : 601 + 5 * Math.sin((px - 76) / 35)
        const r = original[i * 4], b = original[i * 4 + 2]
        const brightMist = between(r, lower ? 67 : 82, lower ? 145 : 153) * between(b, 123, 193)
        weight[i] = brightMist * (1 - between(Math.abs(py - centre), 7, lower ? 24 : 16)) *
          between(x, 0, 10) * (1 - between(x, w - 14, w - 1)) *
          between(y, 0, 6) * (1 - between(y, h - 8, h - 1))
      }
    }
  }
  return { area, tile, ctx, original, weight, result: ctx.createImageData(w, h), w, h }
}

function prepare(image: HTMLImageElement) {
  return { canopy: prepareArea(image, branch), near: prepareArea(image, lowerBank),
    far: prepareArea(image, upperBank) }
}
const plates = artworkCache<ReturnType<typeof prepare>>()
type Detail = NonNullable<ReturnType<typeof prepareArea>>

function moveBranch(ctx: CanvasRenderingContext2D, piece: Detail, p: number) {
  const bend = Math.sin(Math.PI * between(p, .008, .65))
  const release = Math.sin(Math.PI * between(p, .44, .92))
  if (bend + release < .005) return
  const { original, result, weight, w, h, area } = piece
  for (let x = 0; x < w; x++) {
    const taper = x / w
    const movement = area.density * ((15 + 2.9 * Math.sin(5.1 * p - 2.8 * taper)) * bend
      - (5.5 + 2 * taper) * release)
    for (let y = 0; y < h; y++) {
      const k = y * w + x
      if (!weight[k]) continue
      const dy = movement * weight[k]
      const row = Math.max(0, Math.min(h - 1.001, y - dy)), top = Math.floor(row)
      const from = (top * w + x) * 4, mix = row - top
      for (let c = 0; c < 3; c++) {
        const a = original[from + c]
        result.data[k * 4 + c] = a + mix * (original[from + 4 * w + c] - a)
      }
      result.data[k * 4 + 3] = 255 * Math.min(1, Math.abs(dy))
    }
  }
  piece.ctx.putImageData(result, 0, 0)
  ctx.drawImage(piece.tile, area.x, area.y, area.w, area.h)
}

function carryMist(ctx: CanvasRenderingContext2D, piece: Detail, p: number, near: boolean) {
  const time = between(p, near ? .08 : .025, near ? .91 : .72)
  const breath = Math.sin(Math.PI * time)
  if (breath < .006) return
  const { original, result, weight, w, h, area } = piece
  const drift = (near ? 17 : 6.4) * time * area.density
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const pixel = y * w + x, ink = weight[pixel]
      if (!ink) continue
      const sx = Math.max(0, x - drift * ink), left = Math.floor(sx)
      const from = 4 * (y * w + left), mix = sx - left, to = pixel * 4
      for (let c = 0; c < 3; c++) {
        const a = original[from + c]
        result.data[to + c] = a + mix * (original[from + 4 + c] - a) + (near ? 49 : 34) - c * 5
      }
      result.data[to + 3] = 255 * breath * ink
    }
  }
  piece.ctx.putImageData(result, 0, 0)
  ctx.drawImage(piece.tile, area.x, area.y, area.w, area.h)
}

export function paintOpeningDepth(ctx: CanvasRenderingContext2D, image: HTMLImageElement, p: number) {
  if (!plates.has(image)) plates.set(image, prepare(image))
  const plate = plates.get(image)
  if (!plate || !plate.canopy || !plate.near || !plate.far) return false
  ctx.save()
  ctx.scale(393 / 941, 698 / 1672)
  carryMist(ctx, plate.far, p, false)
  carryMist(ctx, plate.near, p, true)
  moveBranch(ctx, plate.canopy, p)
  ctx.restore()
  return true
}
