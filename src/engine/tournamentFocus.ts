import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// One focal plane is the valley behind the arena. The other is the very
// near wood grain, below the shoes. The people remain in the original plate.
const width = 393, height = 589.5
type Hole = readonly [x: number, y: number, radiusX: number, radiusY: number, angle?: number]
type Plane = {
  top: number; bottom: number; fadeIn: number; fadeOut: number
  fromLeft: number; clearAt: number; radius: number; holes: Hole[]
}

const breathValley: Plane = {
  top: 99, bottom: 239, fadeIn: 31, fadeOut: 20, fromLeft: 94, clearAt: 145, radius: 2.3,
  holes: [[97, 171, 32, 40], [100, 227, 47, 39], [205, 219, 26, 32], [339, 195, 31, 34],
    [340, 235, 43, 25]],
}
const victoryValley: Plane = {
  top: 115, bottom: 281, fadeIn: 39, fadeOut: 18, fromLeft: 72, clearAt: 130, radius: 1.85,
  holes: [[79, 220, 34, 38], [85, 270, 48, 38], [130, 210, 25, 20], [145, 225, 15, 21],
    [154, 248, 24, 38], [204, 248, 29, 37], [216, 279, 34, 24],
    [326, 240, 32, 30], [332, 276, 40, 24]],
}
const breathBoards: Plane = {
  top: 414, bottom: 589.5, fadeIn: 62, fadeOut: 0, fromLeft: -20, clearAt: -1, radius: 1.75,
  holes: [[69, 438, 89, 72], [95, 507, 55, 29], [174, 424, 8.5, 99, -.28],
    [342, 396, 46, 37], [338, 423, 46, 15], [288, 399, 9, 44, .25]],
}
const victoryBoards: Plane = {
  top: 454, bottom: 589.5, fadeIn: 48, fadeOut: 0, fromLeft: -20, clearAt: -1, radius: 1.75,
  holes: [[59, 468, 69, 49], [83, 516, 42, 19], [137, 447, 8.5, 44, -.38],
    [204, 463, 55, 40], [205, 490, 47, 17], [287, 455, 10, 45, .70],
    [342, 466, 64, 47], [328, 516, 44, 21]],
}

function surface(image: HTMLImageElement, h: number) {
  const tile = image.ownerDocument.createElement('canvas')
  tile.width = width
  tile.height = Math.ceil(h)
  const paint = tile.getContext('2d')
  return paint && { tile, paint }
}

function soften(image: HTMLImageElement, plane: Plane) {
  const h = plane.bottom - plane.top
  const original = surface(image, h), mask = surface(image, h), defocused = surface(image, h)
  if (!original || !mask || !defocused) return
  const m = mask.paint
  m.translate(0, -plane.top)
  const depth = m.createLinearGradient(0, plane.top, 0, plane.bottom)
  depth.addColorStop(0, 'transparent')
  depth.addColorStop(plane.fadeIn / h, '#fff')
  if (plane.fadeOut) depth.addColorStop(1 - plane.fadeOut / h, '#fff')
  depth.addColorStop(1, plane.fadeOut ? 'transparent' : '#fff')
  m.fillStyle = depth
  m.fillRect(0, plane.top, width, h)
  const side = m.createLinearGradient(plane.fromLeft, 0, plane.clearAt, 0)
  side.addColorStop(0, 'transparent')
  side.addColorStop(1, '#fff')
  m.globalCompositeOperation = 'destination-in'
  m.fillStyle = side
  m.fillRect(0, plane.top, width, h)
  // Remove nearer silhouettes *before* sampling the circle of confusion.
  // No colours from an eye, head or raised hand can bleed onto the mountain.
  m.globalCompositeOperation = 'destination-out'
  for (const [x, y, rx, ry, angle = 0] of plane.holes) {
    m.save()
    m.translate(x, y)
    m.rotate(angle)
    m.scale(rx, ry)
    const hole = m.createRadialGradient(0, 0, 0, 0, 0, 1.22)
    hole.addColorStop(0, '#fff')
    hole.addColorStop(.82, '#fff')
    hole.addColorStop(1, 'transparent')
    m.fillStyle = hole
    m.fillRect(-1.22, -1.22, 2.44, 2.44)
    m.restore()
  }

  const source = original.paint, sy = image.naturalHeight / height
  source.drawImage(image, 0, plane.top * sy, image.naturalWidth, h * sy, 0, 0, width, original.tile.height)
  source.globalCompositeOperation = 'destination-in'
  source.drawImage(mask.tile, 0, 0)

  // Sample a small, circular aperture once, at native phone display size.
  // Symmetric weights keep each painted edge in place as its focus changes.
  const lens = defocused.paint
  lens.globalCompositeOperation = 'lighter'
  lens.globalAlpha = .08
  lens.drawImage(original.tile, 0, 0)
  for (const [count, radius, alpha, offset] of [[4, .45, .11, .36], [8, .92, .06, .15]]) {
    lens.globalAlpha = alpha
    for (let i = 0; i < count; i++) {
      const angle = Math.PI * 2 * i / count + offset
      lens.drawImage(original.tile, Math.cos(angle) * radius * plane.radius, Math.sin(angle) * radius * plane.radius)
    }
  }
  lens.globalAlpha = 1
  lens.globalCompositeOperation = 'destination-in'
  lens.drawImage(mask.tile, 0, 0)
  return { tile: defocused.tile, top: plane.top, h }
}

type FocusPlane = ReturnType<typeof soften>
const lenses = artworkCache<{ valley: FocusPlane; boards: FocusPlane }>()
function project(ctx: CanvasRenderingContext2D, plane: FocusPlane, iris: number) {
  if (!plane || iris < .003) return
  ctx.globalAlpha = iris
  ctx.drawImage(plane.tile, 0, plane.top, width, plane.h)
}

export function paintTournamentFocus(ctx: CanvasRenderingContext2D, shot: string, p: number, source?: HTMLImageElement) {
  if (!source?.complete || !source.naturalWidth || !source.naturalHeight) return
  const breath = shot === 'second-point'
  if (!breath && shot !== 'third-point') return
  // The score registers at full sharpness. Sako's breath brings the near
  // plane into focus as the hills soften; the focus opens again on her words.
  const far = breath ? between(p, .22, .48) * (1 - between(p, .64, .90)) :
    between(p, .50, .74) * (1 - between(p, .83, .97))
  // After the judge's signal, a short depth of field puts both friends
  // between the softer foreground and backdrop, above the last silver ripple.
  const front = breath ? between(p, .14, .24) * (1 - between(p, .29, .48)) :
    between(p, .48, .68) * (1 - between(p, .76, .94))
  if (Math.max(far, front) < .003) return
  if (!lenses.has(source)) lenses.set(source, {
    valley: soften(source, breath ? breathValley : victoryValley),
    boards: soften(source, breath ? breathBoards : victoryBoards),
  })
  const lens = lenses.get(source)!
  ctx.save()
  ctx.scale(1000 / width, 1500 / height)
  project(ctx, lens.boards, .75 * front)
  project(ctx, lens.valley, (breath ? .86 : .76) * far)
  ctx.restore()
}
