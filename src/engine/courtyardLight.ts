import { paintCourtyardStandard } from './courtyardStandard'
import { paintArenaExposure } from './arenaExposure'
import { paintArenaWind } from './arenaWind'
import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Coordinates from the four hanging cloths in the native 941 × 1672 plate.
// The lower points are not level: the gold hems meet the posts in a V.
type Banner = {
  left: number; right: number
  top: [number, number]; hem: [number, number, number]
  start: number; end: number; travel: number
  behindRoof?: boolean
}

const banners: Banner[] = [
  { left: 206, right: 240, top: [549, 557], hem: [682, 674, 687], start: .025, end: .60, travel: 10, behindRoof: true },
  { left: 395, right: 421, top: [603, 610], hem: [710, 700, 712], start: .09, end: .66, travel: 7.1 },
  { left: 823, right: 855, top: [581, 572], hem: [708, 694, 702], start: .15, end: .74, travel: 9.2 },
  { left: 868, right: 924, top: [425, 415], hem: [653, 627, 633], start: .22, end: .82, travel: 15.8 },
]

function prepareBanner(image: HTMLImageElement, banner: Banner) {
  const x = banner.left - 13
  const y = Math.min(...banner.top) - 1
  const width = banner.right - banner.left + 27
  const height = Math.max(...banner.hem) - y + 8
  const tile = document.createElement('canvas')
  tile.width = width
  tile.height = height
  const context = tile.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  const sx = image.naturalWidth / 941, sy = image.naturalHeight / 1672
  context.drawImage(image, x * sx, y * sy, width * sx, height * sy, 0, 0, width, height)
  const original = context.getImageData(0, 0, width, height).data
  const output = context.createImageData(width, height)
  const motion = new Float32Array(width * height)
  const silk = new Float32Array(width * height)

  for (let col = 0; col < width; col++) {
    const px = x + col
    const across = Math.min(1, Math.max(0, (px - banner.left) / (banner.right - banner.left)))
    const top = banner.top[0] + (banner.top[1] - banner.top[0]) * across
    const side = across < .5 ? banner.hem[0] : banner.hem[2]
    const hem = banner.hem[1] + (side - banner.hem[1]) * Math.abs(2 * across - 1)
    const edge = Math.min(px - banner.left, banner.right - px)
    const margin = between(edge, -11, -1)
    for (let row = 0; row < height; row++) {
      const py = row + y
      let cover = margin * between(py - top, 1, 17) * between(hem - py, -5, 6)
      // The pavilion eave passes *in front* of the red cloth at the left.
      // Finish each exposed piece against that fixed diagonal foreground.
      if (banner.behindRoof) {
        const roof = 603 + .38 * (px - banner.left)
        const eave = (1 - between(px, 229, 235)) * between(py, roof - 4, roof)
        cover *= 1 - eave * (1 - between(py, roof + 17, roof + 21))
      }
      // Keep the painted post fixed even directly beneath the lifting hem.
      if (Math.abs(across - .5) < .15) cover *= between(hem - py, 1, 10)
      const index = row * width + col
      const hanging = Math.min(1, Math.max(0, (py - top) / (hem - top)))
      motion[index] = cover * hanging * (.70 + .30 * across)
      silk[index] = cover * between(edge, 0, 4) * between(hem - py, 1, 7) * hanging
    }
  }
  return { tile, context, original, output, motion, silk, x, y, width, height }
}

const plates = artworkCache<ReturnType<typeof prepareBanner>[]>()

function billow(ctx: CanvasRenderingContext2D, original: HTMLImageElement, progress: number) {
  let cloths = plates.get(original)
  if (!cloths) {
    cloths = banners.map(banner => prepareBanner(original, banner))
    plates.set(original, cloths)
  }
  for (const [index, cloth] of cloths.entries()) {
    if (!cloth) continue
    const banner = banners[index]
    const wind = between(progress, banner.start, banner.end)
    const strength = Math.sin(Math.PI * wind)
    if (strength < .005) continue
    const { original: source, output, width, height } = cloth
    const pixels = output.data
    // Move real threads and embroidery together. Inverse sampling includes
    // the narrow adjacent background so the gold border has just one edge.
    for (let row = 0; row < height; row++) {
      const down = row / height
      const bend = Math.sin(wind * 8.5 - down * 3.5 + .8)
      const travel = banner.travel * strength * (.33 + .85 * bend)
      const fold = Math.sin(wind * 7.3 - down * 3.1)
      for (let col = 0; col < width; col++) {
        const i = row * width + col
        if (cloth.motion[i] === 0) continue
        const sample = col - travel * cloth.motion[i]
        const left = Math.floor(sample)
        const from = (row * width + left) * 4
        const mix = sample - left
        // A shallow cylindrical fold alternately exposes the lit and shaded
        // sides of the existing mountains embroidered in the fabric.
        const slope = 2 * col / width - 1
        const light = 1 + strength * cloth.silk[i] * (.25 * slope * fold + .10 * bend)
        const dest = i * 4
        for (let channel = 0; channel < 3; channel++) {
          const a = source[from + channel]
          pixels[dest + channel] = light * (a + mix * (source[from + 4 + channel] - a))
        }
        pixels[dest + 3] = 255 * Math.min(1, 6 * cloth.motion[i]) * between(strength, 0, .12)
      }
    }
    cloth.context.putImageData(output, 0, 0)
    ctx.drawImage(cloth.tile, cloth.x, cloth.y)
  }
}

function blossom(ctx: CanvasRenderingContext2D, x: number, y: number, size: number,
  flight: number, phase: number) {
  const arc = Math.sin(Math.PI * flight)
  if (arc < .01) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(phase + flight * 2.8)
  const turn = Math.cos(phase + flight * 5.3)
  ctx.scale(size * (.22 + .78 * Math.abs(turn)), size)
  ctx.globalAlpha = .82 * arc
  ctx.fillStyle = turn > 0 ? '#f5c6cf' : '#c48da8'
  ctx.beginPath()
  ctx.moveTo(0, 1)
  ctx.bezierCurveTo(-.52, .54, -1.02, -.20, -.67, -.73)
  ctx.quadraticCurveTo(-.35, -1.07, 0, -.70)
  ctx.quadraticCurveTo(.61, -1.15, .78, -.59)
  ctx.quadraticCurveTo(.92, -.05, 0, 1)
  ctx.fill()
  ctx.restore()
}

export function paintCourtyardLight(ctx: CanvasRenderingContext2D, shot: string,
  progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (shot !== 'courtyard' || progress <= 0 || progress >= 1 || width <= 0 || height <= 0) return
  paintArenaExposure(ctx, shot, progress, width, source)
  ctx.save()
  ctx.scale(width / 941, height / 1672)
  if (source?.complete && source.naturalWidth && source.naturalHeight) billow(ctx, source, progress)
  // The gust travels from the stand across the arena; a few near blossoms
  // drift down from the tree and across the stone path as the crowd settles.
  for (let i = 0; i < 5; i++) {
    const near = i >= 3
    const flight = between(progress, .025 + .065 * i, .59 + .075 * i)
    const arc = Math.sin(Math.PI * flight)
    const x = near ? -25 + (i - 3) * 80 + 198 * flight + 21 * arc :
      88 + i * 71 + (112 + 16 * i) * flight + 11 * arc
    const y = near ? 1160 + (i - 3) * 129 + 108 * flight - 16 * arc :
      232 + i * 39 + 119 * flight - 24 * arc
    blossom(ctx, x, y, near ? 12.5 : 4.2 + i, flight, i * 1.7)
  }
  ctx.restore()
  paintArenaWind(ctx, shot, progress, width)
  if (source?.complete && source.naturalWidth) paintCourtyardStandard(ctx, source, progress, width)
}
