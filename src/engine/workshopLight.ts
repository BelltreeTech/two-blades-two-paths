import { beamFan } from './valleySunbeams'
import { lightShaft, swayDetail } from './springWind'
import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Native coordinates of the accepted workshop portrait. Both the wing
// deformation and its reflections stay registered as the parent camera moves.
const plateWidth = 941
const plateHeight = 1672

function glint(ctx: CanvasRenderingContext2D, x: number, y: number,
  radiusX: number, radiusY: number, rotation: number, alpha: number, color: string) {
  if (alpha <= .001) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)
  ctx.scale(radiusX, radiusY)
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  light.addColorStop(0, 'rgba(' + color + ',.95)')
  light.addColorStop(.44, 'rgba(' + color + ',.55)')
  light.addColorStop(1, 'rgba(' + color + ',0)')
  ctx.fillStyle = light
  ctx.globalAlpha = alpha
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

// The root is fixed beside the small gear. Travel increases toward the
// outer feather, then falls back to zero in the painted window behind it.
function wingTravel(x: number) {
  return between(x, 474, 551) * (1 - between(x, 551, 578))
}

// Only this 108 × 147 source patch is read. Resample the original colour
// continuously so individual feathers stay sharp without seams or duplicates.
const patch = { x: 472, y: 492, width: 108, height: 147 }
const columnHeights = Array.from({ length: patch.width }, (_, column) => {
  const x = patch.x + column
  const center = 613 - .70 * (x - 474) - patch.y
  return {
    top: center - 43, innerTop: center - 16,
    innerBottom: Math.min(center + 20, 627 - patch.y),
    bottom: Math.min(center + 46, 635 - patch.y), weight: wingTravel(x),
  }
})

function prepareWing(source: HTMLImageElement) {
  const tile = document.createElement('canvas')
  tile.width = patch.width
  tile.height = patch.height
  const context = tile.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  const sx = source.naturalWidth / plateWidth
  const sy = source.naturalHeight / plateHeight
  context.drawImage(source, patch.x * sx, patch.y * sy, patch.width * sx, patch.height * sy,
    0, 0, patch.width, patch.height)
  return {
    tile, context, original: context.getImageData(0, 0, patch.width, patch.height).data,
    warped: context.createImageData(patch.width, patch.height),
  }
}

const preparedWings = artworkCache<ReturnType<typeof prepareWing>>()

function liftWing(ctx: CanvasRenderingContext2D, source: HTMLImageElement, lift: number) {
  if (Math.abs(lift) < .15 || !source.complete || !source.naturalWidth || !source.naturalHeight) return
  if (!preparedWings.has(source)) preparedWings.set(source, prepareWing(source))
  const wing = preparedWings.get(source)
  if (!wing) return
  const pixels = wing.warped.data
  const stride = patch.width * 4
  for (let x = 0; x < patch.width; x++) {
    const { top, innerTop, innerBottom, bottom, weight } = columnHeights[x]
    const offset = lift * weight
    const upperRatio = (innerTop - top) / (innerTop + offset - top)
    const lowerRatio = (bottom - innerBottom) / (bottom - innerBottom - offset)
    for (let y = Math.ceil(top); y < bottom; y++) {
      // Inverse lookup interpolates the stationary background into each
      // displaced pixel. The inner band moves as one piece with the brass.
      const sampleY = y < innerTop + offset ? top + (y - top) * upperRatio :
        y < innerBottom + offset ? y - offset :
          innerBottom + (y - innerBottom - offset) * lowerRatio
      const row = Math.floor(sampleY)
      const fraction = sampleY - row
      const from = row * stride + x * 4
      const dest = y * stride + x * 4
      for (let channel = 0; channel < 3; channel++) {
        const first = wing.original[from + channel]
        pixels[dest + channel] = first + fraction * (wing.original[from + stride + channel] - first)
      }
      pixels[dest + 3] = 255 * Math.min(1, (y - top) / 4, (bottom - y) / 4, Math.abs(offset))
    }
  }
  wing.context.putImageData(wing.warped, 0, 0)
  ctx.drawImage(wing.tile, patch.x, patch.y)
}

// Isolate the actual gilded feathers against the blue window. The projected
// shape carries the notches and varying translucency of the miniature.
const wingShadows = artworkCache<HTMLCanvasElement>()
function wingShadow(ctx: CanvasRenderingContext2D, source: HTMLImageElement | undefined, progress: number) {
  const lift = between(progress, .075, .35) * (1 - between(progress, .37, .66))
  if (!source?.naturalWidth || lift < .004) return
  let shadow = wingShadows.get(source)
  if (!shadow) {
    shadow = source.ownerDocument.createElement('canvas')
    shadow.width = 41; shadow.height = 37
    const sample = shadow.getContext('2d')
    if (!sample) return
    sample.beginPath()
    sample.moveTo(0, 30); sample.lineTo(6, 16); sample.lineTo(36, 1)
    sample.lineTo(40, 0); sample.lineTo(37, 13); sample.lineTo(27, 26)
    sample.lineTo(14, 35); sample.lineTo(4, 36); sample.closePath(); sample.clip()
    sample.drawImage(source, 192 * source.naturalWidth / 393, 226 * source.naturalHeight / 698,
      41 * source.naturalWidth / 393, 37 * source.naturalHeight / 698, 0, 0, 41, 37)
    const ink = sample.getImageData(0, 0, 41, 37)
    let visible = 0
    for (let i = 0; i < ink.data.length; i += 4) {
      const r = ink.data[i], g = ink.data[i + 1], b = ink.data[i + 2]
      const alpha = between(r - b, 18, 85) * between(r, 99, 194) * (.4 + .6 * between(g, 85, 202))
      ink.data[i + 3] *= alpha
      if (ink.data[i + 3] > 60) visible++
      ink.data[i] = 72; ink.data[i + 1] = 51; ink.data[i + 2] = 61
    }
    if (!visible) return
    sample.putImageData(ink, 0, 0)
    wingShadows.set(source, shadow)
  }
  ctx.save()
  ctx.translate(143 + 18 * lift, 507 - 12 * lift)
  ctx.rotate(-.12 + .22 * lift)
  ctx.globalAlpha = .66 * lift
  ctx.drawImage(shadow, -6, -32, 73 + 17 * lift, 34 + 8 * lift)
  ctx.restore()
}

export function paintWorkshopLight(ctx: CanvasRenderingContext2D, shot: string,
  progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (shot !== 'workbench' || progress <= 0 || progress >= 1) return
  ctx.save()
  ctx.scale(width / plateWidth, height / plateHeight)

  ctx.save()
  ctx.scale(plateWidth / 393, plateHeight / 698)
  // The little lamp is suspended by a chain. The draught from the open
  // gallery sends it and its pool of light out together, then back once.
  const swing = between(progress, .015, .86)
  const arc = Math.sin(2 * Math.PI * swing) * (1 - .43 * swing)
  swayDetail(ctx, source, [0, 9, 91, 125], 12 * arc, true)
  const lamp = Math.sin(Math.PI * between(progress, .04, .91))
  glint(ctx, 48 + 7 * arc, 83, 33, 39, -.10, .48 * lamp, '255, 202, 119')
  lightShaft(ctx, 47 + 7 * arc, 97, 111, 17, 1.54 - .12 * arc, .53 * lamp)
  const draft = between(progress, .10, .96)
  // The work beneath their hands: daylight spreads across the unoccupied
  // drawings and catches filings in the air above the edge of the bench.
  ctx.save()
  ctx.beginPath(); ctx.rect(0, 462, 393, 214); ctx.clip()
  beamFan(ctx, 397, 423, 425, 108, 2.66 - .27 * draft, .85 * Math.sin(Math.PI * draft))
  lightShaft(ctx, 374, 410, 408, 105, 2.54 - .18 * draft, .60 * Math.sin(Math.PI * draft))
  lightShaft(ctx, 357, 428, 350, 24, 2.59 - .22 * draft, .64 * Math.sin(Math.PI * draft))
  ctx.restore()
  wingShadow(ctx, source, progress)
  for (let i = 0; i < 11; i++) {
    const time = between(progress, .05 + i * .012, .70 + i * .018)
    const beam = Math.sin(Math.PI * time)
    if (beam < .01) continue
    const x = 62 + (i * 59) % 237 + 37 * time + 9 * Math.sin(5 * time + i)
    const y = 558 + (i * 31) % 81 - 53 * time
    glint(ctx,x,y, 1.2 + i % 3, .8 + i % 2, -.65, .82 * beam, '255, 225, 159')
  }
  ctx.restore()

  // Wind, lift, release and a small settling bounce. The second hand tool
  // catches the window light a beat later across the same working table.
  const rise = between(progress, .075, .34)
  const release = between(progress, .36, .50)
  const settle = between(progress, .51, .66)
  const lift = -22.5 * rise * (1 - release) + 4.4 * release * (1 - settle)
  if (source) liftWing(ctx, source, lift)
  const brass = Math.sin(Math.PI * between(progress, .035, .64))
  const tip = between(progress, .10, .44)
  const x = 480 + 65 * tip
  const shift = source ? lift * wingTravel(x) : 0
  glint(ctx, x, 608 - .81 * (x - 480) + shift, 17, 4, -.68, brass * .91, '255,230,170')
  glint(ctx, 456, 620, 16, 13, -.32, brass * .44, '255,201,119')

  const bench = Math.sin(Math.PI * between(progress, .28, .98))
  const turn = between(progress, .42, .80)
  glint(ctx, 684 + 30 * turn, 990 - 13 * turn, 18, 3.8, -.42, bench * .92, '255,232,177')
  glint(ctx, 669, 1025, 7, 6, -.4, bench * .70, '255,220,148')
  // A stretch of reflected window light crosses the paper beneath the
  // two devices, along the same diagonal already painted on the bench.
  glint(ctx, 352 + 92 * turn, 1196 - 18 * turn, 202, 27, -.24, bench * .43, '255,222,174')
  ctx.restore()
}
