import { foregroundSpray } from './foregroundBranches'
import { beamFan } from './valleySunbeams'
import { lightShaft, petalFlight, swayDetail, windBank } from './springWind'
import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Coordinates in the accepted 393 × 698 portrait. The source sun sits
// between the upturned eave and the mountain, just left of Mine's profile.
const widthOfPlate = 393
const heightOfPlate = 698

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number,
  rotation: number, opacity: number, color: string) {
  if (opacity < .001) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)
  ctx.scale(rx, ry)
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  gradient.addColorStop(0, 'rgba(' + color + ',1)')
  gradient.addColorStop(.36, 'rgba(' + color + ',.75)')
  gradient.addColorStop(.72, 'rgba(' + color + ',.19)')
  gradient.addColorStop(1, 'rgba(' + color + ',0)')
  ctx.globalAlpha = opacity
  ctx.fillStyle = gradient
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

type Surface = { x: number; y: number; width: number; height: number }
const veranda: Surface = { x: 195, y: 418, width: 50, height: 39 }
const path: Surface = { x: 10, y: 579, width: 354, height: 62 }

// Borrow the existing sunlit shapes from the wood grain and paving. One
// small alpha matte per surface is enough for every frame of this shot.
function prepareSurface(source: HTMLImageElement, box: Surface) {
  const tile = source.ownerDocument.createElement('canvas')
  tile.width = box.width
  tile.height = box.height
  const mask = tile.cloneNode() as HTMLCanvasElement
  const sample = mask.getContext('2d', { willReadFrequently: true })
  const paint = tile.getContext('2d')
  if (!sample || !paint) return
  const sx = source.naturalWidth / widthOfPlate, sy = source.naturalHeight / heightOfPlate
  sample.drawImage(source, box.x * sx, box.y * sy, box.width * sx, box.height * sy,
    0, 0, box.width, box.height)
  const pixels = sample.getImageData(0, 0, box.width, box.height)
  const data = pixels.data
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const i = (y * box.width + x) * 4
      const light = .25 * data[i] + .63 * data[i + 1] + .12 * data[i + 2]
      const warm = between(data[i + 1] - data[i + 2], -14, 12)
      const edge = between(Math.min(x, y, box.width - x - 1, box.height - y - 1), 0, 5)
      data[i + 3] = 255 * edge * between(light, 53, 174) * (.15 + .85 * warm)
    }
  }
  sample.putImageData(pixels, 0, 0)
  return { box, tile, mask, paint }
}

function prepareGarden(source: HTMLImageElement) {
  return { deck: prepareSurface(source, veranda), paving: prepareSurface(source, path) }
}
const gardens = artworkCache<ReturnType<typeof prepareGarden>>()

function expose(ctx: CanvasRenderingContext2D, surface: ReturnType<typeof prepareSurface>,
  draw: (paint: CanvasRenderingContext2D) => void) {
  if (!surface) return
  const { box, tile, mask, paint } = surface
  paint.clearRect(0, 0, box.width, box.height)
  paint.save()
  paint.translate(-box.x, -box.y)
  draw(paint)
  paint.restore()
  paint.save()
  paint.globalCompositeOperation = 'destination-in'
  paint.drawImage(mask, 0, 0)
  paint.restore()
  ctx.drawImage(tile, box.x, box.y)
}

export function paintChallengeLight(ctx: CanvasRenderingContext2D, shot: string,
  progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (shot !== 'garden-challenge' || progress <= 0 || progress >= 1) return
  ctx.save()
  ctx.scale(width / widthOfPlate, height / heightOfPlate)

  // A gust crosses the open sky between the roof and the mountain. The
  // nearer blossoms sweep across the stones in the direction of invitation.
  const gust = between(progress, .035, .87)
  const breath = Math.sin(Math.PI * gust)
  const near = between(progress, .015, .84)
  const crossing = Math.sin(Math.PI * near)
  foregroundSpray(ctx, source, 'invitation', -201 + crossing * 137, 54 + 55 * near,
    277, -.11 + .39 * near, .94 * crossing)
  // The same moving leaves throw broad shadows across the flagstones.
  ctx.save()
  ctx.translate(0, 578); ctx.scale(1, .32)
  foregroundSpray(ctx, source, 'invitation', 487 - 89 * crossing, 100 + 94 * near,
    466, -.14 + .24 * near, .68 * crossing, true, true)
  ctx.restore()
  beamFan(ctx, 212, 218, 151, 44, 3.23 - .19 * near, .79 * crossing)
  swayDetail(ctx,source, [0, 0, 167, 151], 14 * Math.sin(2 * Math.PI * gust))
  windBank(ctx, 'mist',150 + 48 * gust, 252 - 7 * gust, 123, 30, .57 * breath, -.15)
  lightShaft(ctx, 212, 218, 115, 30, 3.02 - .15 * gust, .55 * breath)
  petalFlight(ctx,gust, [-20, 32], [314, 140], 49, 23, 11)
  petalFlight(ctx,between(progress, .17, .98), [-31, 567], [362, 641], 41, 37, 8)

  const sunlight = between(progress, .035, .34) * (1 - between(progress, .46, .91))
  const opening = between(progress, .08, .64)
  glow(ctx, 212, 218.5, 25 + 19 * opening, 14 + 9 * opening, -.13, .32 * sunlight, '255,218,165')
  glow(ctx, 212, 218.5, 12.5, 5, -.16, .79 * sunlight, '255,255,246')
  // Rake the two existing rays along the ridge without dimming the white solar disc.
  glow(ctx, 208 - 4 * opening, 224 + 6 * opening, 12 + 6 * opening, 1.3,
    2.18, .42 * sunlight, '255,228,167')
  glow(ctx, 216 + 4 * opening, 223 + 5 * opening, 10 + 6 * opening, 1.45,
    .90, .43 * sunlight, '255,231,173')
  glow(ctx, 212, 218.5, 4.7, 3.9, -.10, .91 * sunlight, '255,255,250')
  // The thin cloud immediately above the ridge catches the light from left to right.
  glow(ctx, 206 + 18 * opening, 207 - 3 * opening, 31, 3.4, -.18, .29 * sunlight, '255,204,158')

  if (source?.complete && source.naturalWidth && source.naturalHeight) {
    if (!gardens.has(source)) gardens.set(source, prepareGarden(source))
    const garden = gardens.get(source)!
    const reflection = between(progress, .18, .49) * (1 - between(progress, .58, .87))
    if (reflection > .001) expose(ctx, garden.deck, paint => {
      // Stay on the empty sliver of polished wood between Sako's sleeve and Mine.
      const slide = between(progress, .22, .74)
      glow(paint, 213 + 14 * slide, 438 - 4 * slide, 24, 14, -.18,
        .51 * reflection, '255,226,170')
      glow(paint, 207 + 27 * slide, 440 - 7 * slide, 17, 2.6, -.18,
        .76 * reflection, '255,247,210')
      glow(paint, 213 + 18 * slide, 447 - 4 * slide, 13, 1.8, -.17,
        .49 * reflection, '255,237,181')
    })

    const breeze = between(progress, .33, .61) * (1 - between(progress, .73, .98))
    const travel = between(progress, .34, .88)
    if (breeze > .001) expose(ctx, garden.paving, paint => {
      // Open and close the gaps in the cherry canopy over the painted
      // dapples. The stone joints and fallen pink petals keep their colours.
      glow(paint, 75 + 29 * travel, 616 - 7 * travel, 51, 12, -.24,
        .60 * breeze * (1 - .45 * travel), '255,231,178')
      glow(paint, 168 + 43 * travel, 603 - 10 * travel, 65, 17, -.21,
        .67 * breeze, '255,233,179')
      glow(paint, 253 + 25 * travel, 590 + 7 * travel, 40, 9, .27,
        .58 * breeze * (.48 + .52 * travel), '255,229,178')
      // A pair of soft, foreshortened leaf shadows crosses those same lit stones.
      glow(paint, 125 + 50 * travel, 611 - 9 * travel, 20, 4.3, -.31,
        .30 * breeze, '81,66,88')
      glow(paint, 199 + 40 * travel, 590 + 5 * travel, 24, 5, .20,
        .36 * breeze, '81,66,88')
    })
  }
  ctx.restore()
}
