import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// A pocket of sky without branches, roof or people. Clouds move more
// slowly than the flags and petals in front of them. The original sun
// disk remains outside each sample so it stays fixed on its summit.
type Sky = readonly [
  x: number,
  y: number,
  w: number,
  h: number,
  dx: number,
  dy: number,
  start: number,
  end: number,
  warm: boolean,
]
const skies: Record<string, Sky> = {
  courtyard: [85, 78, 271, 92, 33, -5, 0.01, 0.81, true],
  'tournament-speed': [148, 102, 230, 87, -35, 3, 0.01, 0.69, true],
  'tournament-form': [84, 44, 151, 35, -18, 2, 0.02, 0.91, false],
  'face-to-face': [100, 42, 203, 66, 20, -3, 0.012, 0.7, true],
  'first-point': [136, 68, 214, 69, 38, -5, 0.015, 0.57, true],
  'second-point': [123, 75, 189, 63, -21, 5, 0.17, 0.94, false],
  'two-to-two': [123, 27, 124, 70, 18, -4, 0.04, 0.82, true],
  'third-point': [70, 58, 239, 100, 31, -4, 0.53, 0.985, true],
}

function develop(image: HTMLImageElement, [x, y, w, h, , , , , warm]: Sky) {
  const tile = image.ownerDocument.createElement('canvas')
  tile.width = w * 2
  tile.height = h * 2
  const paint = tile.getContext('2d')
  if (!paint) return
  const ratio = image.naturalWidth / 393
  paint.drawImage(image, x * ratio, y * ratio, w * ratio, h * ratio, 0, 0, tile.width, tile.height)
  const sky = paint.getImageData(0, 0, tile.width, tile.height)
  for (let v = 0; v < tile.height; v++) {
    const ey = (v + 0.5) / h - 1
    for (let u = 0; u < tile.width; u++) {
      const ex = (u + 0.5) / w - 1,
        i = 4 * (v * tile.width + u)
      const falloff = 1 - between(Math.hypot(ex, ey), 0.54, 1)
      const r = sky.data[i],
        g = sky.data[i + 1],
        b = sky.data[i + 2]
      // Ivory cloud rims accept the sun. The clear blue still carries a
      // dimmer moving patch of daylight while the local pigment survives.
      const rim = 0.19 + 0.81 * between(0.28 * r + 0.57 * g + 0.15 * b, 60, 180)
      sky.data[i] = r + Math.max(0, 244 - r) * rim * (warm ? 0.43 : 0.22)
      sky.data[i + 1] = g + Math.max(0, 235 - g) * rim * (warm ? 0.27 : 0.29)
      sky.data[i + 2] = b + Math.max(0, (warm ? 210 : 248) - b) * rim * 0.31
      sky.data[i + 3] = 255 * falloff
    }
  }
  paint.putImageData(sky, 0, 0)
  return tile
}
const cloudBanks = artworkCache<ReturnType<typeof develop>>()

export function paintArenaCloud(
  ctx: CanvasRenderingContext2D,
  shot: string,
  p: number,
  width: number,
  source?: HTMLImageElement,
) {
  const sky = skies[shot]
  if (!sky || !source?.complete || !source.naturalWidth) return
  const [x, y, w, h, dx, dy, start, end] = sky
  const passage = between(p, start, end)
  if (!passage || passage === 1) return
  if (!cloudBanks.has(source)) cloudBanks.set(source, develop(source, sky))
  const cloud = cloudBanks.get(source)
  if (!cloud) return
  ctx.save()
  const scale = width / 393
  ctx.scale(scale, scale)
  ctx.globalAlpha = between(passage, 0, 0.2) * (1 - between(passage, 0.72, 1))
  ctx.drawImage(cloud, x + dx * passage, y + dy * passage, w, h)
  ctx.restore()
}
