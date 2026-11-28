import { paintArenaDaylight } from './arenaDaylight'
import { paintArenaCloud } from './arenaCloud'
import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

type Point = readonly [number, number]
type Palette = 'amber' | 'silver'
type Plane = {
  edge: Point[]
  depth: number
  colour: Palette
  start: number
  end: number
  reverse?: boolean
}
const ridge = (edge: Point[], depth: number, colour: Palette, start: number, end: number, reverse = false): Plane => ({
  edge,
  depth,
  colour,
  start,
  end,
  reverse,
})
const ground = (
  left: Point,
  right: Point,
  depth: number,
  colour: Palette,
  start: number,
  end: number,
  reverse = false,
): Plane => ({ edge: [left, right], depth, colour, start, end, reverse })

// Skyline and courtyard contours on the 393px-wide paintings. Reflections
// occupy empty ground beyond the shoes. In the memory shot the boards wait
// for the present-day arena; the greeting ends on an unlit, still frame.
const settings: Record<string, Plane[]> = {
  courtyard: [
    ridge(
      [
        [79, 198],
        [150, 196],
        [198, 181],
        [236, 177],
        [284, 153],
        [342, 168],
      ],
      36,
      'amber',
      0.01,
      0.7,
      true,
    ),
    ground([76, 653], [330, 620], 68, 'amber', 0.26, 0.87),
  ],
  'tournament-speed': [
    ridge(
      [
        [134, 214],
        [189, 218],
        [242, 196],
        [279, 207],
        [322, 209],
        [375, 190],
      ],
      33,
      'amber',
      0.01,
      0.5,
    ),
    ground([96, 612], [385, 549], 88, 'amber', 0.17, 0.8, true),
  ],
  'tournament-form': [
    ridge(
      [
        [51, 95],
        [109, 92],
        [164, 80],
        [212, 75],
        [235, 71],
      ],
      36,
      'silver',
      0.045,
      0.79,
      true,
    ),
  ],
  'face-to-face': [
    ridge(
      [
        [117, 123],
        [167, 122],
        [216, 135],
        [260, 130],
        [315, 114],
        [356, 104],
      ],
      23,
      'amber',
      0.02,
      0.66,
      true,
    ),
    ground([111, 537], [314, 512], 48, 'silver', 0.18, 0.71),
  ],
  'first-point': [
    ridge(
      [
        [136, 152],
        [181, 164],
        [224, 161],
        [266, 145],
        [303, 153],
        [357, 159],
      ],
      22,
      'amber',
      0.015,
      0.43,
    ),
    ground([32, 567], [374, 541], 60, 'amber', 0.075, 0.61),
  ],
  'second-point': [
    ridge(
      [
        [128, 142],
        [177, 146],
        [237, 149],
        [298, 141],
        [359, 122],
      ],
      21,
      'silver',
      0.18,
      0.86,
      true,
    ),
    ground([55, 547], [318, 522], 58, 'silver', 0.25, 0.94, true),
  ],
  'remembered-dawn': [ground([12, 543], [364, 499], 82, 'silver', 0.61, 0.99)],
  'two-to-two': [
    ridge(
      [
        [116, 104],
        [166, 116],
        [205, 99],
        [245, 99],
        [293, 93],
        [313, 84],
        [352, 101],
      ],
      19,
      'amber',
      0.1,
      0.7,
      true,
    ),
    ground([24, 478], [366, 460], 96, 'silver', 0.29, 0.86),
    ground([26, 514], [369, 492], 83, 'amber', 0.34, 0.89, true),
  ],
  'third-point': [
    ridge(
      [
        [126, 168],
        [169, 180],
        [219, 184],
        [268, 173],
        [313, 178],
        [359, 158],
      ],
      22,
      'amber',
      0.59,
      0.98,
      true,
    ),
    ground([28, 546], [366, 534], 71, 'silver', 0.26, 0.78),
  ],
}

// Sample highlights in the *actual* snow, rock and wood. As the exposure
// crosses the ridge, the bright snow catches it before the dark forest.
function sample(image: HTMLImageElement, plane: Plane) {
  const { edge, depth } = plane
  const x = edge[0][0],
    y = Math.floor(Math.min(...edge.map((point) => point[1])))
  const w = edge[edge.length - 1][0] - x,
    h = Math.ceil(Math.max(...edge.map((point) => point[1])) + depth - y)
  const tile = image.ownerDocument.createElement('canvas')
  tile.width = w
  tile.height = h
  const ctx = tile.getContext('2d')
  if (!ctx) return
  const ratio = image.naturalWidth / 393
  ctx.drawImage(image, x * ratio, y * ratio, w * ratio, h * ratio, 0, 0, w, h)
  const pixels = ctx.getImageData(0, 0, w, h),
    data = pixels.data
  const cool = plane.colour === 'silver',
    snow = edge.length > 2
  let segment = 1
  for (let col = 0; col < w; col++) {
    const at = x + col
    while (segment < edge.length - 1 && at > edge[segment][0]) segment++
    const a = edge[segment - 1],
      b = edge[segment]
    const top = a[1] + ((b[1] - a[1]) * (at - a[0])) / (b[0] - a[0])
    for (let row = 0; row < h; row++) {
      const i = (row * w + col) * 4,
        into = y + row - top
      const feather =
        between(into, 0, snow ? 3.5 : 13) *
        (1 - between(into, depth * 0.66, depth)) *
        between(col, 0, 14) *
        (1 - between(col, w - 18, w))
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2],
        luma = 0.24 * r + 0.63 * g + 0.13 * b
      const grain = 0.17 + 0.83 * between(luma, snow ? 47 : 44, snow ? 158 : 180)
      data[i + 3] = Math.round(255 * feather * grain)
      data[i] = r + Math.max(0, 243 - r) * (cool ? 0.33 : 0.69)
      data[i + 1] = g + Math.max(0, 233 - g) * (cool ? 0.62 : 0.53)
      data[i + 2] = b + Math.max(0, (cool ? 248 : 193) - b) * (cool ? 0.76 : 0.39)
    }
  }
  ctx.putImageData(pixels, 0, 0)
  const exposure = tile.cloneNode() as HTMLCanvasElement
  const mask = exposure.getContext('2d')
  return mask && { tile, exposure, mask, x, y, w, h, plane }
}
const landscapes = artworkCache<ReturnType<typeof sample>[]>()

export function paintArenaExposure(
  ctx: CanvasRenderingContext2D,
  shot: string,
  p: number,
  width: number,
  source?: HTMLImageElement,
) {
  paintArenaDaylight(ctx, shot, p, width, source)
  paintArenaCloud(ctx, shot, p, width, source)
  const planes = settings[shot]
  if (!planes || !source?.complete || !source.naturalWidth || !planes.some((plane) => p > plane.start && p < plane.end))
    return
  let layers = landscapes.get(source)
  if (!layers) {
    layers = planes.map((plane) => sample(source, plane))
    landscapes.set(source, layers)
  }
  ctx.save()
  ctx.scale(width / 393, width / 393)
  for (const layer of layers) {
    if (!layer) continue
    const { plane, tile, exposure, mask, x, y, w, h } = layer
    const phase = between(p, plane.start, plane.end)
    if (phase <= 0 || phase >= 1) continue
    const band = w * (plane.edge.length > 2 ? 0.33 : 0.26)
    const centre = -band * 0.76 + (w + band * 1.52) * (plane.reverse ? 1 - phase : phase)
    mask.globalCompositeOperation = 'copy'
    mask.drawImage(tile, 0, 0)
    mask.globalCompositeOperation = 'destination-in'
    const slit = mask.createLinearGradient(centre - band, h * 0.51, centre + band, h * 0.51 - 0.36 * band)
    slit.addColorStop(0, 'transparent')
    slit.addColorStop(0.3, 'rgba(255,255,255,.34)')
    slit.addColorStop(0.55, 'white')
    slit.addColorStop(0.68, 'rgba(255,255,255,.88)')
    slit.addColorStop(1, 'transparent')
    mask.fillStyle = slit
    mask.fillRect(0, 0, w, h)
    ctx.globalAlpha = Math.min(1, Math.sin(Math.PI * phase) * 3)
    ctx.drawImage(exposure, x, y)
  }
  ctx.restore()
}
