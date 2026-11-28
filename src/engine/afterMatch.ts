import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'
import { paintCourtyardDusk } from './valleyWeather'

// The seated portrait uses a 2:3 plate. These are positions on the whole
// illustration at iPhone reading width, before the camera pushes in.
const plateWidth = 393, plateHeight = 589.5, density = 2
type Rect = { x: number; y: number; w: number; h: number }
type Point = { x: number; y: number; i: number; cover: number }
type Mask = (x: number, y: number, red: number, green: number, blue: number) => number

function preparePatch(source: HTMLImageElement, rect: Rect, mask: Mask) {
  const tile = source.ownerDocument.createElement('canvas')
  tile.width = rect.w * density
  tile.height = rect.h * density
  const paint = tile.getContext('2d', { willReadFrequently: true })
  if (!paint) return
  const sx = source.naturalWidth / plateWidth, sy = source.naturalHeight / plateHeight
  paint.drawImage(source, rect.x * sx, rect.y * sy, rect.w * sx, rect.h * sy,
    0, 0, tile.width, tile.height)
  const pixels = paint.getImageData(0, 0, tile.width, tile.height).data
  const points: Point[] = []
  for (let row = 0; row < tile.height; row++) {
    for (let col = 0; col < tile.width; col++) {
      const x = rect.x + (col + .5) / density, y = rect.y + (row + .5) / density
      const i = 4 * (row * tile.width + col)
      const cover = mask(x, y, pixels[i], pixels[i + 1], pixels[i + 2])
      if (cover > .002) points.push({ x, y, i, cover })
    }
  }
  return { tile, paint, rect, points, pixels, frame: paint.createImageData(tile.width, tile.height) }
}

function prepareBanner(source: HTMLImageElement, left: number, top: number, right: number, bottom: number) {
  return preparePatch(source, { x: left - 7, y: top - 2, w: right - left + 12, h: bottom - top + 7 },
    (x, y) => {
      const depth = between(y, top, bottom)
      // Both pennants lean to the left at the hem. The attachment loops,
      // top cord and posts sit outside this moving strip.
      const lowEdge = bottom - .18 * (x - left)
      return between(y, top + .8, top + 12) * (1 - between(y, lowEdge + .7, lowEdge + 3.1)) *
        between(x, left - 3.1, left - 1.5) *
        between(x, left - 3.8 * depth - 1.6, left - 3.8 * depth + .5) *
        (1 - between(x, right - 2.6 * depth, right - 2.6 * depth + 2))
    })
}

function prepareScene(source: HTMLImageElement) {
  return {
    far: prepareBanner(source, 350, 126, 361, 148),
    near: prepareBanner(source, 328, 128, 339, 151),
    // Sako's pale hem pools on the shared step. The vertical fold at its
    // left carries her weight; only the little loose fold to its right settles.
    silk: preparePatch(source, { x: 161, y: 340, w: 40, h: 32 }, (x, y) =>
      between(x, 164, 174) * (1 - between(x, 191, 198)) *
      between(y, 343, 353) * (1 - between(y, 363.5, 368))),
    wood: preparePatch(source, { x: 160, y: 365, w: 48, h: 20 }, (x, y, r, g, b) => {
      const grain = between(.27 * r + .61 * g + .12 * b, 62, 160) * between(g - b, 4, 24)
      return grain * between(x, 162, 168) * (1 - between(x, 200, 206)) *
        between(y, 365.8, 369.2) * (1 - between(y, 377.5, 383))
    }),
  }
}
const scenes = artworkCache<ReturnType<typeof prepareScene>>()
type Patch = ReturnType<typeof preparePatch>

function lay(ctx: CanvasRenderingContext2D, patch: NonNullable<Patch>) {
  const { rect, tile, paint, frame } = patch
  paint.putImageData(frame, 0, 0)
  ctx.drawImage(tile, rect.x, rect.y, rect.w, rect.h)
}

function settleFabric(ctx: CanvasRenderingContext2D, patch: Patch, travel: number, vertical: boolean) {
  if (!patch || Math.abs(travel) < .004) return
  const { tile, pixels, frame, points } = patch
  const stride = vertical ? tile.width * 4 : 4
  const alpha = Math.min(1, Math.abs(travel) * 4)
  for (const { x, i, cover } of points) {
    // Inverse sampling moves the actual fold and a narrow sliver of its
    // backdrop together, so there is never a second outline.
    const offset = -density * travel * cover
    const whole = Math.floor(offset), fraction = offset - whole
    const base = i + whole * stride
    const sideLight = vertical ? 0 : 4 * travel * Math.sin(x * .53) * cover
    for (let c = 0; c < 3; c++) {
      frame.data[i + c] = pixels[base + c] * (1 - fraction) + pixels[base + stride + c] * fraction + sideLight
    }
    frame.data[i + 3] = 255 * alpha * Math.min(1, 4 * cover)
  }
  lay(ctx, patch)
}

function eveningOnStep(ctx: CanvasRenderingContext2D, wood: Patch, progress: number) {
  if (!wood) return
  const light = between(progress, .35, .56) * (1 - between(progress, .70, .91))
  if (light < .001) return
  const retreat = between(progress, .50, .90)
  const center = 179 + 17 * retreat, span = 32 - 16 * retreat
  for (const { x, y, i, cover } of wood.points) {
    const along = (x - center) / span
    // A thin lip of sunset is already painted into this piece of wood.
    // Let it withdraw towards Mine while dark knots and the board seam hold.
    const across = (y - 372.1 + .033 * (x - 184)) / (6.2 - 2.2 * retreat)
    const weight = Math.max(0, 1 - along * along - across * across)
    wood.frame.data[i] = wood.pixels[i] + 46
    wood.frame.data[i + 1] = wood.pixels[i + 1] + 38
    wood.frame.data[i + 2] = wood.pixels[i + 2] + 27
    wood.frame.data[i + 3] = 255 * cover * light * weight * weight
  }
  lay(ctx, wood)
}

export function paintAfterMatch(ctx: CanvasRenderingContext2D, shot: string,
  progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (shot !== 'after-the-match' || progress <= 0 || progress >= 1 ||
    !source?.complete || !source.naturalWidth || !source.naturalHeight) return
  if (!scenes.has(source)) scenes.set(source, prepareScene(source))
  const scene = scenes.get(source)!
  ctx.save()
  ctx.scale(width / plateWidth, height / plateHeight)
  // The last breeze recedes across the empty stands. Each cloth makes
  // one shallow return before the conversation takes the whole frame.
  paintCourtyardDusk(ctx, progress, source)
  const wind = (t: number) => 2.0 * between(t, .04, .19) * (1 - between(t, .22, .35)) -
    .47 * between(t, .30, .39) * (1 - between(t, .40, .52))
  settleFabric(ctx, scene.far, wind(progress), false)
  settleFabric(ctx, scene.near, .90 * wind(progress - .054), false)

  const lift = between(progress, .20, .43) * (1 - between(progress, .49, .70))
  const rest = between(progress, .58, .69) * (1 - between(progress, .70, .78))
  settleFabric(ctx, scene.silk, -2.15 * lift + .34 * rest, true)
  eveningOnStep(ctx, scene.wood, progress)
  ctx.restore()
}
