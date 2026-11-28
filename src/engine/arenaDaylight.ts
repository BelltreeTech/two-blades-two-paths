import { artworkCache } from './artworkCache'
import { between, steadyTravel } from './sceneTransition'

type Tone = 'gold' | 'shade' | 'pearl'
type Tree = { y: number; width: number; height: number; maple?: boolean }
type Journey = {
  sun: [number, number]
  sky: number
  floor: [number, number, number, number, number]
  tone: Tone
  start: number
  end: number
  reverse?: boolean
  branch?: Tree
  foreground?: 'left' | 'right'
}

// All landmarks are in the original painting at 393 CSS pixels wide.
// Five floor ordinates follow the empty boards in front of the students.
const journeys: Record<string, Journey> = {
  courtyard: { sun: [218, 173], sky: 162, floor: [601, 636, 627, 628, 601], tone: 'gold', start: 0, end: .91,
    branch: { y: 62, width: 139, height: 97 } },
  'tournament-speed': { sun: [303, 204], sky: 177, floor: [608, 610, 602, 566, 565], tone: 'gold', start: 0, end: .79,
    branch: { y: 1, width: 136, height: 74, maple: true }, foreground: 'right' },
  'tournament-form': { sun: [292, 54], sky: 81, floor: [495, 495, 510, 522, 483], tone: 'shade', start: .03, end: .89, reverse: true,
    branch: { y: 0, width: 236, height: 62 } },
  'face-to-face': { sun: [330, 102], sky: 104, floor: [511, 508, 472, 513, 514], tone: 'gold', start: .01, end: .72,
    branch: { y: 0, width: 141, height: 84 } },
  'first-point': { sun: [334, 152], sky: 130, floor: [562, 556, 499, 548, 547], tone: 'gold', start: 0, end: .54,
    branch: { y: 23, width: 117, height: 94 }, foreground: 'left' },
  'second-point': { sun: [347, 123], sky: 107, floor: [537, 535, 510, 472, 471], tone: 'shade', start: .17, end: .91, reverse: true,
    branch: { y: 0, width: 141, height: 82 } },
  'remembered-dawn': { sun: [339, 97], sky: 0, floor: [509, 521, 474, 458, 458], tone: 'pearl', start: .57, end: .985 },
  'two-to-two': { sun: [301, 63], sky: 81, floor: [458, 459, 425, 457, 457], tone: 'pearl', start: .09, end: .9,
    branch: { y: 0, width: 184, height: 63 } },
  'third-point': { sun: [351, 169], sky: 176, floor: [545, 541, 502, 527, 536], tone: 'gold', start: .31, end: .985, reverse: true,
    branch: { y: 53, width: 121, height: 104 }, foreground: 'right' },
}

function surface(image: HTMLImageElement, w: number, h: number) {
  const canvas = image.ownerDocument.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')
}

function foliage(image: HTMLImageElement, tree: Tree) {
  const density = 2
  const tile = surface(image, tree.width * density, tree.height * density)
  if (!tile) return
  const ratio = image.naturalWidth / 393
  tile.drawImage(image, 0, tree.y * ratio, tree.width * ratio, tree.height * ratio,
    0, 0, tile.canvas.width, tile.canvas.height)
  const pixels = tile.getImageData(0, 0, tile.canvas.width, tile.canvas.height)
  const data = pixels.data
  for (let row = 0; row < tile.canvas.height; row++) {
    for (let col = 0; col < tile.canvas.width; col++) {
      const i = (row * tile.canvas.width + col) * 4
      const r = data[i], g = data[i + 1], b = data[i + 2]
      const pigment = tree.maple ? between(r - b, 36, 79) * between(r - g, 9, 29)
        : between(r - .94 * b, 9, 31) * between(r - g, 3, 15)
      const edge = between(Math.min(row / density, (tile.canvas.height - row) / density,
        (tile.canvas.width - col) / density), 0, 9)
      data[i + 3] = Math.round(255 * pigment * edge)
    }
  }
  tile.putImageData(pixels, 0, 0)
  return tile.canvas
}

function grade(image: HTMLImageElement, j: Journey, sky: boolean, tone: Tone) {
  const y = sky ? 0 : Math.min(...j.floor)
  const h = sky ? j.sky : Math.round(393 * image.naturalHeight / image.naturalWidth) - y
  if (!h) return
  const tile = surface(image, 393, h), mask = surface(image, 393, h)
  if (!tile || !mask) return
  const ratio = image.naturalWidth / 393
  tile.drawImage(image, 0, y * ratio, 393 * ratio, h * ratio, 0, 0, 393, h)
  const pixels = tile.getImageData(0, 0, 393, h)
  const data = pixels.data
  const colour = tone === 'gold' ? [255, 225, 165] : [209, 231, 252]
  for (let col = 0; col < 393; col++) {
    const segment = Math.min(3, Math.floor(col / 98))
    const floor = j.floor[segment] + (j.floor[segment + 1] - j.floor[segment]) * (col / 98 - segment)
    for (let row = 0; row < h; row++) {
      const i = 4 * (row * 393 + col)
      const light = (data[i] * .24 + data[i + 1] * .59 + data[i + 2] * .17) / 255
      const edge = sky ? 1 - between(row, j.sky - 33, j.sky) : between(y + row - floor, 0, 21)
      const value = sky ? .13 + .42 * Math.sqrt(light) : .78 * Math.sqrt(light)
      for (let channel = 0; channel < 3; channel++) {
        const v = data[i + channel]
        data[i + channel] = tone === 'shade'
          ? v * [.57, .64, .79][channel] + [3, 5, 12][channel]
          : v + (colour[channel] - v) * value
      }
      data[i + 3] = Math.round(255 * edge)
    }
  }
  tile.putImageData(pixels, 0, 0)
  return { image: tile.canvas, mask, y }
}

function castShadow(image: HTMLImageElement, branch: HTMLCanvasElement) {
  const width = 108, height = Math.round(width * branch.height / branch.width)
  const shade = surface(image, width, height)
  if (!shade) return
  // The soft penumbra falls well in front of the tree. Separate leaf shapes
  // merge in projection but the open spaces between the sprays survive.
  shade.globalAlpha = .13
  for (const x of [-2.5, 0, 2.5]) for (const y of [-1.3, 0, 1.3]) {
    shade.drawImage(branch, x, y, width, height)
  }
  return shade.canvas
}

function prepare(image: HTMLImageElement, j: Journey, shot: string) {
  const branch = j.branch && foliage(image, j.branch)
  const floor = grade(image, j, false, shot === 'third-point' ? 'pearl' : j.tone)
  return {
    sky: grade(image, j, true, j.tone), floor, branch,
    shadow: branch && castShadow(image, branch),
    opposite: shot === 'two-to-two' || shot === 'third-point' ? grade(image, j, false, 'gold') : undefined,
    water: shot === 'remembered-dawn' && floor ? surface(image, 393, floor.image.height) ?? undefined : undefined,
  }
}

const scenes = artworkCache<ReturnType<typeof prepare>>()
type Plane = ReturnType<typeof grade>

function sunlight(ctx: CanvasRenderingContext2D, plane: Plane, j: Journey, t: number, opacity: number) {
  if (!plane || opacity <= 0) return
  const mask = plane.mask
  mask.globalCompositeOperation = 'copy'
  mask.drawImage(plane.image, 0, 0)
  mask.globalCompositeOperation = 'destination-in'
  // Rays share the painted sun. Their distant tips describe a long arc while
  // the summit remains fixed. A wide shaft is followed by a slit of clear sky.
  const angle = (j.reverse ? .05 - t * .85 : -.8 + t * .85) - Math.PI
  const fan = mask.createConicGradient(angle, j.sun[0], j.sun[1])
  for (const [at, alpha] of [[0, 0], [.028, 0], [.085, .88], [.12, .72], [.16, .08],
    [.182, .04], [.21, .58], [.25, .34], [.29, 0], [1, 0]]) {
    fan.addColorStop(at, 'rgba(255,255,255,' + alpha + ')')
  }
  mask.fillStyle = fan
  mask.fillRect(0, 0, 393, plane.image.height)
  ctx.globalAlpha = opacity
  ctx.drawImage(mask.canvas, 0, 0)
}

function reflectedWater(ink: CanvasRenderingContext2D, t: number) {
  const h = ink.canvas.height
  ink.clearRect(0, 0, 393, h)
  ink.fillStyle = 'rgba(255,255,255,.13)'
  ink.fillRect(0, 0, 393, h)
  for (const [i, offset] of [.06, .19, .36, .45, .69, .87, 1.04].entries()) {
    const v = h * offset + 12 * Math.sin(t * 3 - i * .6)
    const bob = 11 * Math.sin(.9 * i + 4 * t), bend = i % 2 ? -1 : 1
    ink.beginPath()
    ink.moveTo(-12, v + 13 * bend)
    ink.bezierCurveTo(40 + bob, v + (16 + bob) * bend, 93, v - 17, 153 + bob, v - 2)
    ink.bezierCurveTo(220, v + 25 * bend, 247 - 2 * bob, v - 17, 286, v + bob)
    ink.quadraticCurveTo(344 + bob, v + 10 * bend, 412, v - 4)
    // A soft silver body with a narrow broken crest. Its neighbouring
    // reflection sometimes joins it rather than forming parallel stripes.
    const crest = ink.createLinearGradient(0, 0, 393, 0)
    for (const [at, value] of [[0, .07], [.21, .67], [.45, .14], [.69, .94], [1, .23]]) {
      crest.addColorStop(at, 'rgba(255,255,255,' + value + ')')
    }
    ink.strokeStyle = crest
    for (const [w, alpha] of [[18, .12], [8, .27], [2.3, .59]]) {
      ink.globalAlpha = alpha
      ink.lineWidth = w
      ink.stroke()
    }
    ink.globalAlpha = 1
  }
}

function acrossBoards(ctx: CanvasRenderingContext2D, plane: Plane, branch: HTMLCanvasElement | undefined,
  t: number, alpha: number, reverse: boolean, water?: CanvasRenderingContext2D) {
  if (!plane || alpha <= 0) return
  const mask = plane.mask, h = plane.image.height
  const travel = reverse ? 1 - t : t
  const centre = -134 + 664 * travel
  mask.globalCompositeOperation = 'copy'
  mask.drawImage(plane.image, 0, 0)
  mask.globalCompositeOperation = 'destination-in'
  const opening = mask.createLinearGradient(centre - 136, h * .37, centre + 136, h * .37 + 66)
  for (const [position, light] of [[0, 0], [.14, .12], [.32, .85], [.48, 1], [.73, .9], [.85, .32], [1, 0]]) {
    opening.addColorStop(position, 'rgba(255,255,255,' + light + ')')
  }
  mask.fillStyle = opening
  mask.fillRect(0, 0, 393, h)
  mask.globalCompositeOperation = 'destination-out'
  if (branch) {
    // Cast the actual blossom or maple silhouette across the boards. Its
    // projection grows and stretches toward the camera as the sun emerges.
    mask.globalAlpha = .83
    mask.drawImage(branch, centre - 205, 9 + 12 * travel, 292 + 85 * travel, h * 1.08)
    mask.globalAlpha = 1
  } else if (water) {
    reflectedWater(water, t)
    mask.globalCompositeOperation = 'destination-in'
    mask.drawImage(water.canvas, 0, 0)
  }
  ctx.globalAlpha = alpha
  ctx.drawImage(mask.canvas, 0, plane.y)
}

function nearBough(ctx: CanvasRenderingContext2D, branch: HTMLCanvasElement, j: Journey, t: number) {
  const rise = between(t, 0, .28)
  const exit = between(t, .29, .83)
  const wave = Math.sin(Math.PI * t)
  ctx.save()
  if (j.foreground === 'right') { ctx.translate(393, 0); ctx.scale(-1, 1) }
  // Its rooting point stays well beyond the lens. Only the outer spray
  // enters; a gust tilts a whole mass of painted blossoms past the top edge.
  ctx.translate(-143 + 106 * rise - 174 * exit, -53 + 44 * wave - 25 * exit)
  ctx.rotate(-.14 + .23 * rise - .29 * exit)
  const scale = j.branch!.maple ? 2.0 : 1.68
  ctx.scale(scale, scale * .67)
  ctx.globalAlpha = Math.min(1, t * 12) * (1 - between(t, .65, .89)) * .96
  ctx.drawImage(branch, 0, 0, branch.width / 2, branch.height / 2)
  ctx.restore()
}

export function paintArenaDaylight(ctx: CanvasRenderingContext2D, shot: string, p: number, width: number, source?: HTMLImageElement) {
  const j = journeys[shot]
  if (!j || !source?.complete || !source.naturalWidth || p <= j.start || p >= j.end) return
  const balanced = shot === 'two-to-two'
  let layers = scenes.get(source)
  if (!layers) { layers = prepare(source, j, shot); scenes.set(source, layers) }
  const phase = (p - j.start) / (j.end - j.start)
  const travel = steadyTravel(p, j.start, j.end)
  const fade = between(phase, 0, .13) * (1 - between(phase, .77, 1))
  ctx.save()
  ctx.scale(width / 393, width / 393)
  if (shot === 'third-point') {
    const silver = steadyTravel(p, .31, .7)
    const sunrise = steadyTravel(p, .60, .985)
    const sunlit = between(p, .60, .69) * (1 - between(p, .9, .985))
    acrossBoards(ctx, layers.floor, undefined, silver, Math.sin(Math.PI * silver) * .71, false)
    sunlight(ctx, layers.sky, j, sunrise, sunlit)
    acrossBoards(ctx, layers.opposite, layers.shadow, sunrise, sunlit, true)
    if (layers.branch && p > .52) nearBough(ctx, layers.branch, j, (p - .52) / .465)
  } else {
    sunlight(ctx, layers.sky, j, travel, fade)
    acrossBoards(ctx, layers.floor, layers.shadow, balanced ? travel * .67 : travel, fade * (balanced ? .78 : 1), !!j.reverse, layers.water)
    if (balanced) acrossBoards(ctx, layers.opposite, layers.shadow, travel * .67, fade * .81, true)
    if (layers.branch && j.foreground) nearBough(ctx, layers.branch, j, phase)
  }
  ctx.restore()
}
