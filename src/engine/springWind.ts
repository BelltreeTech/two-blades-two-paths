import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// These instruments use 393 × 698 painting coordinates. Each shot supplies its
// own landmarks and finite clock; nothing here starts a timer or loads an image.
type Rect = readonly [x: number, y: number, width: number, height: number]
type Point = readonly [x: number, y: number]
type Brush = 'sun' | 'mist' | 'dust'
const brushes = new Map<Brush, HTMLCanvasElement>()

function brush(document: Document, kind: Brush) {
  const existing = brushes.get(kind)
  if (existing) return existing
  const tile = document.createElement('canvas')
  const w = tile.width = 192, h = tile.height = 64
  const ctx = tile.getContext('2d')
  if (!ctx) return
  const ink = ctx.createImageData(w, h)
  const rgb = kind === 'sun' ? [255, 225, 167] : kind === 'mist' ? [217, 223, 238] : [224, 177, 122]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + .5) / w, v = 2 * (y + .5) / h - 1
    const length = Math.sin(Math.PI * u)
    let alpha: number
    if (kind === 'sun') {
      // A narrow opening at the source fans out in the dusty air.
      const side = v / (.035 + .96 * u)
      alpha = Math.pow(length, .62) * Math.exp(-4.3 * side * side)
    } else {
      const spine = .15 * Math.sin(13 * u) + .09 * Math.sin(29 * u + .9)
      const width = .18 + .30 * Math.sin(5 * u + .7) ** 2 + .16 * Math.sin(21 * u) ** 2
      const roll = (v - spine) / width
      const curl = Math.sin(16 * u + 4.5 * v + .9 * Math.sin(13 * u))
      alpha = length ** .75 * Math.exp(-2.4 * roll * roll) * (.78 + .22 * curl)
    }
    const i = 4 * (y * w + x)
    ink.data[i] = rgb[0]; ink.data[i + 1] = rgb[1]; ink.data[i + 2] = rgb[2]
    ink.data[i + 3] = 255 * alpha
  }
  ctx.putImageData(ink, 0, 0)
  brushes.set(kind, tile)
  return tile
}

export function lightShaft(ctx: CanvasRenderingContext2D, x: number, y: number,
  length: number, spread: number, angle: number, opacity: number) {
  if (opacity < .003) return
  const tile = brush(ctx.canvas.ownerDocument, 'sun')
  if (!tile) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.globalAlpha = opacity
  ctx.drawImage(tile, 0, -spread, length, 2 * spread)
  ctx.restore()
}

export function windBank(ctx: CanvasRenderingContext2D, kind: 'mist' | 'dust',
  x: number, y: number, width: number, height: number, opacity: number, angle = 0) {
  if (opacity < .003) return
  const tile = brush(ctx.canvas.ownerDocument, kind)
  if (!tile) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.globalAlpha = opacity
  ctx.drawImage(tile, -width / 2, -height / 2, width, height)
  ctx.restore()
}

const scraps = new Map<string, HTMLCanvasElement>()
function fallingLeaf(owner: Document, maple: boolean, back: boolean) {
  const key = (maple ? 'maple' : 'cherry') + (back ? '-back' : '-face')
  const existing = scraps.get(key)
  if (existing) return existing
  const tile = owner.createElement('canvas')
  tile.width = tile.height = 48
  const c = tile.getContext('2d')
  if (!c) return
  c.translate(24, 24)
  const colors = maple
    ? back ? ['#d3a47a', '#ad6346', '#653e36'] : ['#ffdc97', '#d77e43', '#843c32']
    : back ? ['#e0b3c9', '#c48ea9', '#906581'] : ['#fff1e4', '#e6b9c9', '#b97f99']
  const wash = c.createLinearGradient(-12, -14, 13, 19)
  wash.addColorStop(0, colors[0]); wash.addColorStop(.50, colors[1]); wash.addColorStop(1, colors[2])
  c.fillStyle = wash
  c.beginPath()
  if (maple) {
    const lobes = [[0, 21], [-2, 10], [-13, 7], [-8, 4], [-20, -2], [-9, -2], [-15, -13], [-4, -7],
      [-1, -22], [4, -8], [14, -17], [11, -4], [21, -6], [12, 3], [17, 5], [4, 10]]
    c.moveTo(lobes[0][0], lobes[0][1])
    for (const [x, y] of lobes.slice(1)) c.lineTo(x, y)
  } else {
    c.moveTo(-1, 20)
    c.bezierCurveTo(-7, 12, -21, 2, -18, -10)
    c.bezierCurveTo(-17, -19, -8, -23, -2, -15)
    c.bezierCurveTo(2, -20, 8, -22, 14, -16)
    c.bezierCurveTo(23, -6, 13, 8, -1, 20)
  }
  c.closePath()
  c.fill()
  c.strokeStyle = colors[0]; c.globalAlpha = .58; c.lineWidth = 1.15
  c.beginPath(); c.moveTo(-1, 17); c.quadraticCurveTo(6, 1, maple ? -1 : -3, -13); c.stroke()
  scraps.set(key, tile)
  return tile
}

// A pocket of wind carries a handful of blossoms through a particular space.
// Each has a separate launch, plane of focus, falling arc and changing face.
export function petalFlight(ctx: CanvasRenderingContext2D, progress: number,
  start: Point, end: Point, spread: number, size: number, count: number, maple = false) {
  if (progress <= 0 || progress >= 1) return
  const face = fallingLeaf(ctx.canvas.ownerDocument, maple, false)
  const back = fallingLeaf(ctx.canvas.ownerDocument, maple, true)
  if (!face || !back) return
  for (let i = 0; i < count; i++) {
    const age = (progress - .32 * i / count) / (.66 + (i % 3) * .05)
    if (age <= 0 || age >= 1) continue
    const depth = .45 + .55 * ((i * 7 + 3) % 11) / 10
    const roll = (i * 2.4 + age * (5.7 + 3 * depth))
    const arc = Math.sin(Math.PI * age)
    const x = start[0] + (end[0] - start[0]) * age + spread * .32 * Math.sin(i * 1.9 + age * 4) * arc
    const y = start[1] + (end[1] - start[1]) * age + spread * (.62 * Math.sin(i * 2.32) - .58 * arc) +
      spread * .23 * Math.sin(1.8 * i + age * 7)
    const diameter = size * depth * (1 + .35 * age)
    ctx.save()
    ctx.translate(x, y); ctx.rotate(i * .89 + age * (i % 2 ? 2.6 : -2.1))
    ctx.scale(.23 + .77 * Math.abs(Math.cos(roll)), 1)
    ctx.globalAlpha = between(age, 0, .11) * (1 - between(age, .79, 1)) * (.68 + .32 * depth)
    ctx.drawImage(Math.cos(roll) < 0 ? back : face, -diameter / 2, -diameter / 2, diameter, diameter)
    ctx.restore()
  }
}

// A small patch of the real painting supplies the complete moving silhouette.
// Two elastic halves keep the outside of every scanline registered, so a
// branch or lantern can sway without exposing an echo of its original pose.
const cuttings = artworkCache<Map<string, HTMLCanvasElement>>()
export function swayDetail(ctx: CanvasRenderingContext2D, source: HTMLImageElement | undefined,
  area: Rect, displacement: number, horizontal = false, reverse = false) {
  if (!source?.complete || !source.naturalWidth || Math.abs(displacement) < .09) return
  const [x, y, w, h] = area
  let patches = cuttings.get(source)
  if (!patches) {
    patches = new Map()
    cuttings.set(source, patches)
  }
  const key = area.join(',')
  let tile = patches.get(key)
  if (!tile) {
    tile = source.ownerDocument.createElement('canvas')
    tile.width = Math.ceil(w * 1.75); tile.height = Math.ceil(h * 1.75)
    const c = tile.getContext('2d')
    if (!c) return
    c.drawImage(source, x * source.naturalWidth / 393, y * source.naturalHeight / 698,
      w * source.naturalWidth / 393, h * source.naturalHeight / 698, 0, 0, tile.width, tile.height)
    // Feather the resampled edges into the original full-resolution sheet.
    c.globalCompositeOperation = 'destination-in'
    for (const gradient of [c.createLinearGradient(0, 0,tile.width, 0), c.createLinearGradient(0, 0, 0,tile.height)]) {
      gradient.addColorStop(0, 'transparent'); gradient.addColorStop(.035, 'black')
      gradient.addColorStop(.965, 'black'); gradient.addColorStop(1, 'transparent')
      c.fillStyle = gradient
      c.fillRect(0, 0,tile.width,tile.height)
    }
    patches.set(key, tile)
  }
  ctx.save()
  ctx.globalAlpha *= Math.min(1, Math.abs(displacement) / 1.4)
  const wScale = tile.width / w, hScale = tile.height / h
  const strips = 28
  for (let i = 0; i < strips; i++) {
    const along = (i + .5) / strips
    const lever = reverse ? 1 - along : along
    const shift = displacement * Math.sin(Math.PI * along) * (.28 + .95 * lever)
    if (horizontal) {
      const sy = h * i / strips, band = h / strips
      const half = w * .5
      ctx.drawImage(tile, 0, sy * hScale, half * wScale, band * hScale, x, y + sy, half + shift, band + .10)
      ctx.drawImage(tile, half * wScale, sy * hScale, half * wScale, band * hScale,
        x + half + shift, y + sy, half - shift, band + .10)
    } else {
      const sx = w * i / strips, band = w / strips
      const half = h * .5
      ctx.drawImage(tile, sx * wScale, 0, band * wScale, half * hScale, x + sx, y, band + .10, half + shift)
      ctx.drawImage(tile, sx * wScale, half * hScale, band * wScale, half * hScale,
        x + sx, y + half + shift, band + .10, half - shift)
    }
  }
  ctx.restore()
}
