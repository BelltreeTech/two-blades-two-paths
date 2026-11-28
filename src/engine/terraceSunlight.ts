import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// The low sun sends light through two layers of cloud. Cache the transverse
// profile of a fan of rays so their edges remain soft at phone resolution.
function sunFan(doc: Document) {
  const fan = doc.createElement('canvas')
  fan.width = 176
  fan.height = 132
  const ink = fan.getContext('2d')!
  const image = ink.createImageData(fan.width, fan.height)
  for (let x = 0; x < fan.width; x++) {
    const distance = (x + .5) / fan.width
    const envelope = between(distance, .15, .39) * (1 - between(distance, .62, 1))
    for (let y = 0; y < fan.height; y++) {
      const angle = (((y + .5) / fan.height - .5) * 2) / Math.max(.015, distance)
      const beam = (center: number, width: number) => Math.exp(-(((angle - center) / width) ** 2))
      const light = .70 * beam(-.64, .21) + .28 * beam(-.37, .043) +
        .98 * beam(-.17, .089) + .47 * beam(.28, .26) + .29 * beam(.67, .08)
      const at = (y * fan.width + x) * 4
      image.data[at] = 249
      image.data[at + 1] = 213 + 15 * (1 - distance)
      image.data[at + 2] = 159 + 24 * (1 - distance)
      image.data[at + 3] = 255 * Math.min(1, light) * envelope
    }
  }
  ink.putImageData(image, 0, 0)
  return fan
}

function groundLight(doc: Document) {
  const tile = doc.createElement('canvas')
  tile.width = 320
  tile.height = 91
  const ink = tile.getContext('2d')!
  const paint = ink.createImageData(tile.width, tile.height)
  for (let y = 0; y < tile.height; y++) {
    for (let x = 0; x < tile.width; x++) {
      const u = x / tile.width, v = y / tile.height
      const across = (v - .57 + .28 * (u - .5)) / .30
      const along = (u - .52) / .47
      const falloff = Math.max(0, 1 - across * across - along * along)
      // Elongated gaps among the leaves throw overlapping, soft-edged pools
      // across the earth. They share one direction with the painted shadows.
      const foliage = Math.sin(19.2*u + 8.1*v + .6*Math.sin(15*v)) +
        .66*Math.sin(42*u - 6*v + .8*Math.cos(13*u)) + .34*Math.sin(31*v + 13*u)
      const sun = between(foliage, -.80, .8)
      const at = (y * tile.width + x) * 4
      paint.data[at] = 242
      paint.data[at + 1] = 173 + 29 * sun
      paint.data[at + 2] = 112 + 25 * sun
      paint.data[at + 3] = 255 * falloff * (.065 + .85 * sun)
    }
  }
  ink.putImageData(paint, 0, 0)
  return tile
}

const cache = new WeakMap<Document, { fan: HTMLCanvasElement; ground: HTMLCanvasElement }>()
function brushes(doc: Document) {
  let set = cache.get(doc)
  if (!set) {
    set = { fan: sunFan(doc), ground: groundLight(doc) }
    cache.set(doc, set)
  }
  return set
}

function rays(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number,
  length: number, width: number, opacity: number) {
  if (opacity <= .002) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.globalAlpha *= opacity
  ctx.drawImage(brushes(ctx.canvas.ownerDocument).fan, 0, -width / 2, length, width)
  ctx.restore()
}

function courtyardLight(source: HTMLImageElement) {
  const surface = source.ownerDocument.createElement('canvas')
  surface.width = 393
  surface.height = 90
  const paint = surface.getContext('2d')!
  // Amplify the painted grit, boards and small fallen petals. A flat ochre
  // glaze would replace the grain with opaque pools of colour.
  paint.drawImage(source, 0, -482, 393, 589.5)
  const earth = paint.getImageData(0, 0, 393, 90)
  for (let i = 0; i < earth.data.length; i += 4) {
    earth.data[i] = 7 + 1.88 * earth.data[i]
    earth.data[i + 1] = 4 + 1.70 * earth.data[i + 1]
    earth.data[i + 2] = 2 + 1.42 * earth.data[i + 2]
  }
  paint.putImageData(earth, 0, 0)
  const mask = source.ownerDocument.createElement('canvas')
  mask.width = surface.width
  mask.height = surface.height
  const sky = source.ownerDocument.createElement('canvas')
  sky.width = 251
  sky.height = 77
  const skyInk = sky.getContext('2d')!
  skyInk.drawImage(source, -142, 0, 393, 589.5)
  const clouds = skyInk.getImageData(0, 0, sky.width, sky.height)
  for (let y = 0; y < sky.height; y++) {
    for (let x = 0; x < sky.width; x++) {
      const i = (y * sky.width + x) * 4
      const r = clouds.data[i], g = clouds.data[i + 1], b = clouds.data[i + 2]
      const coverage = between(r-b, -1, 50) * between(r-g, 15, 57) *
        between(x, 0, 40) * (1 - between(y, 54, 75)) * (1 - between(r, 222, 251))
      clouds.data[i] = 250
      clouds.data[i + 1] = 184 + .20 * g
      clouds.data[i + 2] = 131 + .21 * b
      clouds.data[i + 3] *= coverage
    }
  }
  skyInk.putImageData(clouds, 0, 0)
  return {surface, mask, ink: mask.getContext('2d')!, sky}
}

const courtyards = artworkCache<ReturnType<typeof courtyardLight>>()
export function paintGroundSun(ctx: CanvasRenderingContext2D, p: number, source?: HTMLImageElement) {
  if (!source?.complete || !source.naturalWidth) return
  const opening = between(p, .07, .38) * (1 - between(p, .48, .89))
  if (opening < .002) return
  if (!courtyards.has(source)) courtyards.set(source, courtyardLight(source))
  const {surface, mask, ink, sky} = courtyards.get(source)!
  const travel = between(p, .07, .80)
  ink.globalCompositeOperation = 'copy'
  ink.drawImage(surface, 0, 0)
  ink.globalCompositeOperation = 'destination-in'
  ink.drawImage(brushes(ctx.canvas.ownerDocument).ground, 97 - 154 * travel, -9 + 8 * travel, 430, 73)
  ctx.save()
  ctx.globalAlpha *= .87 * opening
  ctx.drawImage(mask, 0, 482)
  ctx.globalAlpha *= .76
  // A last strip of warm light travels across the actual cloud undersides;
  // blue sky, distant mountains and the sun itself do not move.
  ctx.drawImage(sky, 142 - 5 * travel, -1.2 * travel)
  ctx.restore()
}

export function paintVerandaSun(ctx: CanvasRenderingContext2D, p: number) {
  const answer = between(p, .18, .50) * (1 - between(p, .66, .94))
  const turn = between(p, .18, .86)
  // These fan out ABOVE the rooftops, originating at the visible sunset on
  // the right. The cooler voice is already moving across the low blue ridge.
  rays(ctx, 345, 117, -2.86 + .125 * turn, 312, 136, .44 * answer)
}

function mountainPass(doc: Document) {
  const tile = doc.createElement('canvas')
  tile.width = 295
  tile.height = 174
  const ink = tile.getContext('2d')!
  ink.scale(tile.width / 393, tile.height / 228)
  const depth = ink.createLinearGradient(0, 177, 0, 227)
  depth.addColorStop(0, 'rgba(255,255,255,1)')
  depth.addColorStop(.42, 'rgba(255,255,255,.88)')
  depth.addColorStop(1, 'rgba(255,255,255,0)')
  return {tile, ink, depth}
}
const passes = new WeakMap<Document, ReturnType<typeof mountainPass>>()

export function paintMorningSun(ctx: CanvasRenderingContext2D, p: number) {
  const first = between(p, .09, .40) * (1 - between(p, .63, .91))
  const second = between(p, .23, .55) * (1 - between(p, .77, .98))
  if (Math.max(first, second) < .002) return
  const doc = ctx.canvas.ownerDocument
  if (!passes.has(doc)) passes.set(doc, mountainPass(doc))
  const {tile, ink, depth} = passes.get(doc)!
  const tilt = between(p, .12, .86)
  ink.clearRect(0, 0, 393, 228)
  ink.globalCompositeOperation = 'source-over'
  rays(ink, 236.5, 95.5, 2.46 - .17 * tilt, 270, 114, .60 * first)
  rays(ink, 236.5, 95.5, 1.84 - .16 * tilt, 147, 61, .32 * second)
  // Both fans end in the far valley. The bridge in front of it, the cherry
  // ornament in Sako's hair and the terrace are nearer than the lit haze.
  ink.globalCompositeOperation = 'destination-in'
  ink.fillStyle = depth
  ink.fillRect(0, 0, 393, 228)
  ctx.drawImage(tile, 0, 0, 393, 228)
}
