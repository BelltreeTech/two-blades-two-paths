import { paintArenaExposure } from './arenaExposure'
import { paintArenaWind } from './arenaWind'
import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Scene 11 has its own 2:3 composition. All coordinates below belong to the
// 1024 × 1536 painting, including the small pink petal lying on the sand.
const plateWidth = 1024, plateHeight = 1536
const twig = { x: 490, y: 63, width: 172, height: 93 }
const petal = { x: 702, y: 1339 }

function sourceTile(image: HTMLImageElement, x: number, y: number, width: number, height: number) {
  const tile = image.ownerDocument.createElement('canvas')
  tile.width = width
  tile.height = height
  const ctx = tile.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const sx = image.naturalWidth / plateWidth, sy = image.naturalHeight / plateHeight
  ctx.drawImage(image, x * sx, y * sy, width * sx, height * sy, 0, 0, width, height)
  return { tile, ctx }
}

function prepare(image: HTMLImageElement) {
  const flowers = sourceTile(image, twig.x, twig.y, twig.width, twig.height)
  // Reconstruct just the tiny footprint left when the petal lifts, with
  // adjacent grains from the same sunlit patch. Its feather ends on sand.
  const ground = sourceTile(image, 718, 1330, 36, 22)
  const loose = sourceTile(image, 688, 1330, 30, 18)
  if (!flowers || !ground || !loose) return null
  const grains = ground.ctx
  grains.save()
  grains.translate(18, 11)
  grains.scale(18, 11)
  const feather = grains.createRadialGradient(0, 0, 0, 0, 0, 1)
  feather.addColorStop(0, '#000')
  feather.addColorStop(.66, '#000')
  feather.addColorStop(1, 'transparent')
  grains.globalCompositeOperation = 'destination-in'
  grains.fillStyle = feather
  grains.fillRect(-1, -1, 2, 2)
  grains.restore()

  // Trace the pale, turning edge of the petal from the source rather than
  // placing another blossom beside it. The surrounding earth stays still.
  const c = loose.ctx
  c.globalCompositeOperation = 'destination-in'
  c.beginPath()
  c.moveTo(3.2, 8.2)
  c.bezierCurveTo(7.8, 9.2, 14.6, 7, 23.9, 3.4)
  c.bezierCurveTo(24.5, 7.5, 22.6, 11.8, 17.4, 13.4)
  c.bezierCurveTo(11.8, 15.2, 5.1, 13.4, 3.2, 8.2)
  c.fill()

  const original = flowers.ctx.getImageData(0, 0, twig.width, twig.height).data
  const warped = flowers.ctx.createImageData(twig.width, twig.height)
  const weight = new Float32Array(twig.width * twig.height)
  for (let x = 0; x < twig.width; x++) {
    const px = x + twig.x
    const reach = between(px, 500, 626) * (1 - between(px, 636, 656))
    const stem = 91 + .17 * (px - 504)
    for (let y = 0; y < twig.height; y++) {
      const py = y + twig.y
      weight[y * twig.width + x] = reach * (1 - between(Math.abs(py - stem), 19, 35)) *
        between(y, 1, 8) * (1 - between(y, twig.height - 10, twig.height - 1))
    }
  }
  return { flowers, original, warped, weight, ground: ground.tile, loose: loose.tile }
}

const prepared = artworkCache<ReturnType<typeof prepare>>()
type Details = NonNullable<ReturnType<typeof prepare>>

function cherryTip(ctx: CanvasRenderingContext2D, detail: Details, p: number) {
  const wind = between(p, .025, .59)
  const envelope = Math.sin(Math.PI * wind)
  if (envelope < .003) return
  const { original, warped, weight } = detail
  const pixels = warped.data, stride = twig.width * 4
  for (let x = 0; x < twig.width; x++) {
    const sway = 8.6 * envelope * Math.sin(6.05 * wind - .80 * x / twig.width)
    for (let y = 0; y < twig.height; y++) {
      const i = y * twig.width + x
      if (!weight[i]) continue
      const shift = weight[i] * sway
      const sample = y - shift, row = Math.floor(sample), mix = sample - row
      const from = row * stride + x * 4, dest = i * 4
      for (let c = 0; c < 3; c++) {
        const a = original[from + c]
        pixels[dest + c] = a + mix * (original[from + stride + c] - a)
      }
      pixels[dest + 3] = 255 * Math.min(1, Math.abs(shift))
    }
  }
  detail.flowers.ctx.putImageData(warped, 0, 0)
  ctx.drawImage(detail.flowers.tile, twig.x, twig.y)
}

function valleyRiver(ctx: CanvasRenderingContext2D, p: number) {
  const passage = between(p, .10, .75), envelope = Math.sin(Math.PI * passage)
  if (envelope < .003) return
  const x = 365 + 170 * passage
  const light = ctx.createLinearGradient(x - 72, 0, x + 72, 0)
  light.addColorStop(0, 'rgba(201,225,247,0)')
  light.addColorStop(.48, 'rgba(226,240,254,.88)')
  light.addColorStop(1, 'rgba(207,230,251,0)')
  ctx.strokeStyle = light
  ctx.lineCap = 'round'
  ctx.globalAlpha = envelope
  ctx.lineWidth = 4.2
  ctx.beginPath()
  ctx.moveTo(365, 368)
  ctx.bezierCurveTo(385, 365, 402, 368, 420, 375)
  ctx.bezierCurveTo(444, 386, 477, 388, 491, 394)
  ctx.bezierCurveTo(511, 395, 530, 397, 527, 400)
  ctx.bezierCurveTo(518, 403, 503, 404, 485, 407)
  ctx.stroke()
  ctx.globalAlpha = 1
}

function settlingPetal(ctx: CanvasRenderingContext2D, detail: Details, p: number) {
  const time = between(p, .33, .83)
  const lift = Math.sin(Math.PI * time)
  if (lift < .003) return
  ctx.save()
  ctx.globalAlpha = between(lift, 0, .075)
  ctx.drawImage(detail.ground, petal.x - 18, petal.y - 11)
  const dx = -41 * lift + 8 * lift * Math.sin(2 * Math.PI * time)
  const dy = -38 * lift
  // The shadow remains on the sand as the blossom rises, then tightens
  // under the actual petal as it settles back into its painted footprint.
  ctx.save()
  ctx.translate(petal.x + dx + lift * 10, petal.y + 4 + 3 * lift)
  ctx.scale(9 + 4 * lift, 2.5 + 2 * lift)
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  shadow.addColorStop(0, 'rgba(56,46,71,.27)')
  shadow.addColorStop(1, 'rgba(56,46,71,0)')
  ctx.fillStyle = shadow
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
  ctx.translate(petal.x + dx, petal.y + dy)
  ctx.rotate(lift * (-.86 + .55 * Math.sin(2 * Math.PI * time)))
  ctx.scale(1, 1 - .59 * lift * (.56 + .44 * Math.cos(4.8 * time)))
  ctx.drawImage(detail.loose, 688 - petal.x, 1330 - petal.y)
  ctx.restore()
}

export function paintQualifyingBow(ctx: CanvasRenderingContext2D, shot: string,
  progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (shot !== 'tournament-form' || progress <= 0 || progress >= 1 || width <= 0 || height <= 0) return
  paintArenaExposure(ctx, shot, progress, width, source)
  ctx.save()
  ctx.scale(width / plateWidth, height / plateHeight)
  valleyRiver(ctx, progress)
  if (source?.complete && source.naturalWidth && source.naturalHeight) {
    if (!prepared.has(source)) prepared.set(source, prepare(source))
    const detail = prepared.get(source)
    if (detail) {
      cherryTip(ctx, detail, progress)
      settlingPetal(ctx, detail, progress)
    }
  }
  ctx.restore()
  paintArenaWind(ctx, shot, progress, width)
}
