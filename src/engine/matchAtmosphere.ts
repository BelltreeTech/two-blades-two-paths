import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

type Canvas = CanvasRenderingContext2D
type Material = 'indigo' | 'vermilion' | 'pollen' | 'mist' | 'water' | 'amber'
const tiles = new Map<Material, HTMLCanvasElement>()
const tau = Math.PI * 2

function hash(x: number, y: number) {
  const n = Math.imul(x + 91, 374761393) ^ Math.imul(y + 17, 668265263)
  return (Math.imul(n ^ (n >>> 13), 1274126177) >>> 0) / 4294967296
}

function noise(x: number, y: number) {
  const col = Math.floor(x), row = Math.floor(y)
  const u = between(x - col, 0, 1), v = between(y - row, 0, 1)
  const a = hash(col, row) * (1 - u) + hash(col + 1, row) * u
  const b = hash(col, row + 1) * (1 - u) + hash(col + 1, row + 1) * u
  return a * (1 - v) + b * v
}

// Six small fixed textures shared by all visits. No texture holds a portrait. The soft sides of the dust and reflected light are
// part of the texture, so a travelling bank never exposes a rectangle.
function material(ctx: Canvas, kind: Material) {
  const previous = tiles.get(kind)
  if (previous) return previous
  const cloth = kind === 'indigo' || kind === 'vermilion'
  const airborne = kind === 'pollen' || kind === 'mist'
  const tile = ctx.canvas.ownerDocument.createElement('canvas')
  tile.width = cloth ? 62 : 200
  tile.height = cloth ? 155 : 100
  const c = tile.getContext('2d')
  if (!c) return
  const buffer = c.createImageData(tile.width, tile.height)
  const ink = kind === 'indigo' ? [59, 57, 100] : [151, 58, 41]
  for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++) {
    const i = (y * tile.width + x) * 4
    const u = (x + .5) / tile.width, v = (y + .5) / tile.height
    if (cloth) {
      const weave = 4 * Math.sin(x * 2) + 4 * Math.cos(y * 1.7) + 7 * hash(x, y)
      // Double-bound silk with a repeating scalloped (seigaiha) thread.
      const band = Math.min(x, tile.width - x)
      const wave = Math.hypot(((x + (Math.floor(y / 11) % 2) * 8) % 16) - 8, (y % 11) + 1)
      const gilt = band > 1 && band < 3 || band > 6 && band < 7.6 ? .92 :
        wave > 7 && wave < 8.5 || wave > 4 && wave < 5 ? .23 : 0
      for (let k = 0; k < 3; k++) buffer.data[i + k] = ink[k] + ([236, 188, 119][k] - ink[k]) * gilt + weave
      const end = .94 + .055 * Math.abs(2 * u - 1)
      buffer.data[i + 3] = 255 * (1 - between(v, end, end + .006))
    } else {
      const dx = u * 2 - 1, dy = v * 2 - 1
      const soft = 1 - between(Math.hypot(dx, dy), .49, 1)
      const cloud = noise(5 * u + 1.3 * noise(8 * u, 7 * v), 4 * v + .7 * Math.sin(9 * u))
      if (airborne) {
        const density = .36 * cloud + .38 * noise(11 * u + cloud, 8 * v) + .26 * noise(31 * u, 19 * v)
        buffer.data[i] = kind === 'mist' ? 196 + 47 * density : 217 + 27 * density
        buffer.data[i + 1] = kind === 'mist' ? 207 + 42 * density : 157 + 64 * density
        buffer.data[i + 2] = kind === 'mist' ? 221 + 29 * density : 107 + 68 * density
        buffer.data[i + 3] = 255 * soft * between(density, .28, .78) * (.69 + .31 * hash(x, y))
      } else {
        // A shallow reflection breaks into long intermittent threads of light.
        // Their uneven spacing and taper preserve the directional grain of
        // the wood even when the warm and cool bands overlap.
        const warp = .08 * Math.sin(9 * u + 1.8 * Math.sin(6 * v)) + .095 * noise(7 * u, 6 * v)
        const waves = 33 * (v + warp) + .39 * Math.sin(27 * u + 5 * v)
        const crest = .5 + .5 * Math.cos(waves)
        const fine = .5 + .5 * Math.cos(55 * v - 4 * u + 2.4 * Math.sin(9 * u))
        const light = Math.max(crest ** 7 * (.48 + .52 * cloud), fine ** 15 * .43)
        const amber = kind === 'amber'
        buffer.data[i] = (amber ? 236 : 136) + (amber ? 17 : 95) * light
        buffer.data[i + 1] = (amber ? 135 : 194) + (amber ? 86 : 53) * light
        buffer.data[i + 2] = amber ? 75 + 90 * light : 244
        buffer.data[i + 3] = 255 * soft * (.095 + .70 * light) * (.55 + .45 * cloud)
      }
    }
  }
  c.putImageData(buffer, 0, 0)
  tiles.set(kind, tile)
  return tile
}

function pulse(p: number, start: number, crest: number, release: number, end: number) {
  return between(p, start, crest) * (1 - between(p, release, end))
}

// Long split-ended entrance streamers pivot from above the side galleries.
// Render the silk in cross-sections: gravity pulls the free end down as the
// moving fold travels from the fixed end to the embroidered tip.
function streamer(ctx: Canvas, p: number, right: boolean, reach: number, depth: number) {
  if (reach < .005) return
  const silk = material(ctx, right ? 'vermilion' : 'indigo')
  if (!silk) return
  ctx.save()
  if (right) { ctx.translate(393, 0); ctx.scale(-1, 1) }
  const phase = p * 9 + (right ? 1.7 : 0)
  const point = (s: number) => {
    const bend = Math.sin(s * Math.PI)
    return {
      x: -57 + (20 + depth * reach) * s + 10 * bend * Math.sin(phase - s * 5),
      y: -23 + (116 - 17 * reach) * s + 23 * bend * Math.sin(phase - 4 * s),
    }
  }
  const count = 38
  for (let j = 0; j < count; j++) {
    const s = j / count, a = point(s), b = point((j + 1) / count)
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy)
    const fold = Math.cos(phase - 6.4 * s)
    const w = (28 + 12 * s) * (.79 + .21 * fold)
    const ux = -dy / len, uy = dx / len
    ctx.save()
    ctx.transform(ux, uy, dx / len, dy / len, a.x, a.y)
    ctx.drawImage(silk, 0, s * silk.height, silk.width, silk.height / count, -w / 2, 0, w, len + .65)
    // The local sheen follows the fold rather than the fixed screen.
    if (j < count - 3) {
      ctx.fillStyle = fold > 0 ? `rgba(255,217,169,${.12 * fold})` : `rgba(25,16,34,${-.22 * fold})`
      ctx.fillRect(-w / 2, 0, w, len + .25)
    }
    ctx.restore()
  }
  ctx.restore()
}

function suspendedDust(ctx: Canvas, p: number) {
  const opacity = pulse(p, .115, .218, .33, .56)
  if (!opacity) return
  const tile = material(ctx, 'pollen')
  if (!tile) return
  const travel = between(p, .119, .51)
  // The exposed boards form a wedge between the silhouettes. Keep the airborne
  // grains and their long trail below its near edge as the camera pushes in.
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(-5, 554)
  ctx.lineTo(131, 547)
  ctx.lineTo(174, 474)
  ctx.lineTo(229, 459)
  ctx.lineTo(258, 504)
  ctx.lineTo(287, 541)
  ctx.lineTo(398, 541)
  ctx.lineTo(398, 600)
  ctx.lineTo(-5, 600)
  ctx.closePath()
  ctx.clip()
  const front = 155 + 265 * travel
  for (let i = 0; i < 4; i++) {
    const x = front - i * (28 + 7 * travel)
    const y = 487 + 87 * travel + 7 * Math.sin(i * 2.4 + 4 * p)
    const w = 138 + i * 19, h = 23 + i * 3
    ctx.globalAlpha = opacity * (.83 - .09 * i)
    ctx.drawImage(tile, x - w / 2, y - h / 2, w, h)
  }
  ctx.fillStyle = '#ffe4b6'
  for (let i = 0; i < 22; i++) {
    const age = hash(i, 3)
    const x = front - 112 * age + 10 * Math.sin(8 * p + i)
    const y = 491 + 84 * travel - (5 + 17 * hash(i, 6)) * Math.sin(Math.PI * age) - 3 * travel
    ctx.globalAlpha = opacity * (.36 + .55 * hash(i, 4))
    ctx.beginPath()
    ctx.ellipse(x, y, .65 + 1.7 * (1 - age), .36 + .55 * age, -.16, 0, tau)
    ctx.fill()
  }
  ctx.restore()
  // Detached blossoms from the upper left tree travel several times faster
  // than the dust on the boards. Their paths stay in clear sky above the ridge.
  for (let i = 0; i < 13; i++) {
    const t = between(p, .087 + .072 * hash(i, 13), .395 + .13 * hash(i, 17))
    if (!t || t === 1) continue
    const near = hash(i, 8)
    const x = -69 - 118 * hash(i, 5) + (444 + 140 * near) * t
    const y = 35 + 58 * hash(i, 7) + 27 * t + 15 * Math.sin(5 * t + i)
    const roll = Math.sin(8 * t + i * 2.2)
    const size = .27 + .61 * near
    petal(ctx, x, y, -.3 + .9 * Math.sin(t * 6 + i), size * (.26 + .74 * Math.abs(roll)),
      size * .78, roll, Math.min(1, 5 * t, 6 * (1 - t)) * .92)
  }
}

// A near blossom turns edge-on, nearly stalls in still air, then falls.
// The soft patch on the boards contracts as it approaches its own shadow.
function settlingBlossom(ctx: Canvas, p: number, final: boolean) {
  const start = final ? .423 : .135, end = final ? .737 : .81
  const u = between(p, start, end)
  const alpha = pulse(p, start, start + .06, end - .035, end + .06)
  if (!alpha) return
  const x = (final ? 236 : 337) - (final ? 60 : 108) * u + 8 * Math.sin(u * tau)
  const y = (final ? 542 : 452) + (final ? 26 : 119) * (.25 * u + .75 * u * u)
  const distance = (1 - u) * (final ? 24 : 109)
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(x - 3 - .23 * distance, y + distance)
  ctx.scale(1, .25)
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 14 + 12 * (1 - u))
  shade.addColorStop(0, `rgba(58,36,50,${.18 + .29 * u})`)
  shade.addColorStop(1, 'rgba(58,36,50,0)')
  ctx.fillStyle = shade
  ctx.fillRect(-28, -28, 56, 56)
  ctx.restore()
  const turn = Math.sin(u * 2.8 * Math.PI + .7)
  petal(ctx, x, y, -.48 + .83 * Math.sin(1.3 + 4.7 * u), .3 + .7 * Math.abs(turn),
    (final ? .82 : 1) * (1 - .35 * u), turn, alpha)
}

function petal(ctx: Canvas, x: number, y: number, angle: number, w: number, h: number, turn: number, alpha: number) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(w, h)
  const pink = ctx.createLinearGradient(-11, -7, 8, 7)
  pink.addColorStop(0, '#fff1e9')
  pink.addColorStop(.43, turn > 0 ? '#edc1c8' : '#d6a7b9')
  pink.addColorStop(.49, '#c08fa3')
  pink.addColorStop(1, '#deacb9')
  ctx.fillStyle = pink
  ctx.beginPath()
  ctx.moveTo(-11, 1)
  ctx.bezierCurveTo(-5, -5, 2, -12, 9, -6)
  ctx.quadraticCurveTo(11, -4, 8.7, -1.4)
  ctx.quadraticCurveTo(13, -.5, 9, 3.4)
  ctx.bezierCurveTo(3, 9, -3, 5.5, -11, 1)
  ctx.fill()
  ctx.restore()
}

// The focus holds on the students while one large shadow crosses the sunset.
// Restrict the veil to the sky above the pitched roof, mountains and heads.
function passingShade(ctx: Canvas, p: number) {
  const strength = pulse(p, .145, .32, .46, .795)
  if (!strength) return
  const travel = between(p, .145, .795)
  ctx.save()
  ctx.translate(236 - 148 * travel, 83 + 6 * travel)
  ctx.rotate(-.11)
  ctx.scale(179, 43)
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  shade.addColorStop(0, 'rgba(35,35,70,.74)')
  shade.addColorStop(.48, 'rgba(44,43,78,.59)')
  shade.addColorStop(.78, 'rgba(52,49,83,.24)')
  shade.addColorStop(1, 'rgba(52,49,83,0)')
  ctx.globalAlpha = strength
  ctx.fillStyle = shade
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

// A gap in the clouds above the judge's raised hand transmits the last sun.
// Its painted source colours and the gaps in the cloud bank modulate the fan:
// the illumination shares detail with the sky, without striping the blossoms.
const sunlight = artworkCache<HTMLCanvasElement>()
function verdictLight(source: HTMLImageElement) {
  const tile = source.ownerDocument.createElement('canvas')
  tile.width = 393
  tile.height = 178
  const c = tile.getContext('2d')
  if (!c) return
  const ratio = source.naturalWidth / 393
  c.drawImage(source, 0, 0, source.naturalWidth, 178 * ratio, 0, 0, 393, 178)
  const pixels = c.getImageData(0, 0, 393, 178)
  for (let y = 0; y < 178; y++) for (let x = 0; x < 393; x++) {
    const i = 4 * (y * 393 + x)
    const dx = 351 - x, dy = 165 - y, distance = Math.hypot(dx, dy)
    const angle = Math.atan2(dy, dx)
    const lanes = .40 + .60 * (.5 + .5 * Math.cos(23 * angle + .7 * Math.sin(13 * angle))) ** 2
    const spread = between(angle, -.01, .09) * (1 - between(angle, .77, 1.28))
    const falloff = (1 - between(distance, 9, 320)) * between(x, 80, 141)
    const cloud = .75 + .25 * noise(.025 * x, .048 * y)
    const colour = [255, 217, 167]
    for (let k = 0; k < 3; k++) pixels.data[i + k] += .80 * Math.max(0, colour[k] - pixels.data[i + k])
    pixels.data[i + 3] = 255 * falloff * spread * lanes * cloud
  }
  c.putImageData(pixels, 0, 0)
  sunlight.set(source, tile)
  return tile
}

function partingSun(ctx: Canvas, p: number, source?: HTMLImageElement) {
  const strength = pulse(p, .423, .54, .57, .79)
  if (!strength || !source?.naturalWidth) return
  const sky = sunlight.get(source) ?? verdictLight(source)
  if (!sky) return
  ctx.save()
  ctx.globalAlpha = .87 * strength
  ctx.drawImage(sky, 0, 0)
  ctx.restore()
}

function reflection(ctx: Canvas, kind: 'water' | 'amber', x: number, y: number,
  width: number, height: number, angle: number, opacity: number) {
  if (opacity < .003) return
  const tile = material(ctx, kind)
  if (!tile) return
  ctx.save()
  ctx.globalAlpha = opacity
  ctx.translate(x, y)
  ctx.transform(1, angle, -.38, 1, 0, 0)
  ctx.drawImage(tile, -width / 2, -height / 2, width, height)
  ctx.restore()
}

export function paintMatchAtmosphere(ctx: Canvas, shot: string, p: number, width: number, height: number, source?: HTMLImageElement) {
  ctx.save()
  ctx.scale(width / 393, height / 589.5)
  switch (shot) {
    case 'face-to-face':
      streamer(ctx, p, false, pulse(p, .012, .19, .24, .56), 183)
      streamer(ctx, p, true, pulse(p, .065, .25, .3, .65), 155)
      break
    case 'first-point':
      suspendedDust(ctx, p)
      break
    case 'second-point':
      passingShade(ctx, p)
      settlingBlossom(ctx, p, false)
      break
    case 'remembered-dawn': {
      const travel = between(p, .535, .94)
      const energy = pulse(p, .535, .645, .76, .965)
      // The waterfall is visible between the two figures; its reflection
      // first catches behind the front boards and rolls beneath the lens.
      const mist = energy && material(ctx, 'mist')
      if (mist) {
        // Wind carries the silver spray upstream through the gap between
        // their shoulders. It clears the faces, clothing and gallery rail.
        const rise = between(p, .54, .86)
        ctx.save()
        ctx.globalAlpha = energy * .85
        ctx.drawImage(mist, 194 - 18 * rise, 216 - 60 * rise, 59 + 46 * rise, 23 + 23 * rise)
        ctx.globalAlpha = energy * .57
        ctx.drawImage(mist, 201 - 30 * rise, 223 - 42 * rise, 42 + 53 * rise, 21 + 7 * rise)
        ctx.restore()
      }
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(-3, 526); ctx.lineTo(153, 521); ctx.lineTo(193, 453)
      ctx.lineTo(192, 370); ctx.lineTo(239, 365); ctx.lineTo(243, 452)
      ctx.lineTo(396, 457); ctx.lineTo(396, 594); ctx.lineTo(-3, 594)
      ctx.closePath()
      ctx.clip()
      reflection(ctx, 'water', 210 - 21 * travel, 397 + 126 * travel,
        75 + 230 * travel, 27 + 87 * travel, -.077, energy)
      reflection(ctx, 'water', 215 + 9 * travel, 478 + 67 * travel,
        123 + 180 * travel, 33 + 55 * travel, -.042, energy * .68)
      ctx.restore()
      break
    }
    case 'two-to-two': {
      const travel = between(p, .30, .71)
      const energy = pulse(p, .30, .438, .54, .76)
      reflection(ctx, 'amber', 387 - 445 * travel, 474 + 20 * travel, 266, 62, .10, energy * .97)
      reflection(ctx, 'water', 9 + 447 * travel, 489 - 14 * travel, 280, 63, -.070, energy)
      // The same colours meet in front of the lens, higher than their
      // reflections and on a different beat. The centre stays open for the two faces.
      streamer(ctx, p + .14, false, pulse(p, .28, .439, .451, .60), 163)
      streamer(ctx, p - .07, true, pulse(p, .357, .49, .513, .66), 154)
      break
    }
    case 'third-point':
      partingSun(ctx, p, source)
      settlingBlossom(ctx, p, true)
      break
  }
  ctx.restore()
}
