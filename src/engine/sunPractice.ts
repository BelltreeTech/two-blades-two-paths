import { foregroundSpray } from './foregroundBranches'
import { lightShaft, petalFlight, swayDetail, windBank } from './springWind'
import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Plate coordinates at the iPhone reading width. All three cues travel
// with the existing camera, including the fine pattern on Mine's robe.
const plateWidth = 393, plateHeight = 698

function sunlight(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number,
  angle: number, opacity: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(rx, ry)
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  light.addColorStop(0, 'rgba(' + color + ',1)')
  light.addColorStop(.40, 'rgba(' + color + ',.57)')
  light.addColorStop(1, 'rgba(' + color + ',0)')
  ctx.fillStyle = light
  ctx.globalAlpha = opacity
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

const hem = { x: 72, y: 340, w: 112, h: 78 }
function prepareSilk(source: HTMLImageElement) {
  const mask = source.ownerDocument.createElement('canvas')
  mask.width = hem.w * 2
  mask.height = hem.h * 2
  const tile = mask.cloneNode() as HTMLCanvasElement
  const sample = mask.getContext('2d', { willReadFrequently: true })
  const paint = tile.getContext('2d')
  if (!sample || !paint) return
  const sx = source.naturalWidth / plateWidth, sy = source.naturalHeight / plateHeight
  sample.drawImage(source, hem.x * sx, hem.y * sy, hem.w * sx, hem.h * sy,
    0, 0, mask.width, mask.height)
  const pixels = sample.getImageData(0, 0, mask.width, mask.height)
  const d = pixels.data
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2]
    // The peaks are a gold weave on black cloth. Preserve the individual
    // dark threads and red lining even when the moving reflection is brightest.
    d[i + 3] = 255 * between(r - b, 33, 98) * between(g - b, 9, 38) * between(r, 87, 187)
    d[i] = r + 67
    d[i + 1] = g + 78
    d[i + 2] = b + 79
  }
  sample.putImageData(pixels, 0, 0)
  return { mask, tile, paint }
}
const silks = artworkCache<ReturnType<typeof prepareSilk>>()

function shineOnMountain(ctx: CanvasRenderingContext2D, source: HTMLImageElement, phase: number) {
  if (!silks.has(source)) silks.set(source, prepareSilk(source))
  const silk = silks.get(source)
  if (!silk) return
  const { mask, tile, paint } = silk
  const lead = -67 + 255 * phase
  const sweep = paint.createLinearGradient(lead * 2, 0, (lead + 47) * 2, 27)
  sweep.addColorStop(0, 'transparent')
  sweep.addColorStop(.35, '#fffc')
  sweep.addColorStop(.60, '#fff')
  sweep.addColorStop(1, 'transparent')
  paint.clearRect(0, 0, tile.width, tile.height)
  paint.drawImage(mask, 0, 0)
  paint.save()
  paint.globalCompositeOperation = 'destination-in'
  paint.fillStyle = sweep
  paint.fillRect(0, 0, tile.width, tile.height)
  paint.restore()

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(73, 408)
  ctx.lineTo(109, 373)
  ctx.lineTo(132, 342)
  ctx.lineTo(166, 378)
  ctx.lineTo(178, 414)
  ctx.lineTo(155, 408)
  ctx.lineTo(132, 396)
  ctx.lineTo(102, 413)
  ctx.lineTo(75, 417)
  ctx.closePath()
  ctx.clip()
  ctx.globalAlpha = .92 * Math.sin(Math.PI * phase)
  ctx.drawImage(tile, hem.x, hem.y, hem.w, hem.h)
  ctx.restore()
}

// A single translucent veil of displaced earth. Interpolating stationary
// noise on three scales gives it ragged edges without changing its grain
// from frame to frame. This small tile is generated only once.
let dust: HTMLCanvasElement | undefined
function groundDust(doc: Document) {
  if (dust) return dust
  const tile = doc.createElement('canvas')
  tile.width = 112
  tile.height = 39
  const paint = tile.getContext('2d')
  if (!paint) return
  const pixels = paint.createImageData(tile.width, tile.height)
  const random = (x: number, y: number) => {
    const value = Math.sin(x * 61.17 + y * 17.35) * 45671.8
    return value - Math.floor(value)
  }
  const noise = (x: number, y: number) => {
    const ix = Math.floor(x), iy = Math.floor(y)
    const fx = between(x - ix, 0, 1), fy = between(y - iy, 0, 1)
    const a = random(ix, iy) * (1 - fx) + random(ix + 1, iy) * fx
    const b = random(ix, iy + 1) * (1 - fx) + random(ix + 1, iy + 1) * fx
    return a * (1 - fy) + b * fy
  }
  for (let y = 0; y < tile.height; y++) {
    for (let x = 0; x < tile.width; x++) {
      const u = x / (tile.width - 1), v = y / (tile.height - 1)
      const contour = Math.sin(Math.PI * u)
      const center = .81 - u * .38 - .14 * contour + .12 * (noise(u * 5, 4) - .5)
      const edge = Math.max(0, 1 - Math.abs(v - center) / (.035 + .38 * contour))
      const body = .53 * noise(u * 7.1, v * 4.4) + .31 * noise(u * 16, v * 9) + .16 * noise(u * 42, v * 19)
      const i = (y * tile.width + x) * 4
      // The high edge is backlit; the underside hangs closer to the
      // darker soil. Both colours belong to this sunlit training yard.
      const sun = 1 - between(v - center, -.01, .23)
      pixels.data[i] = 163 + sun * 78 + body * 12
      pixels.data[i + 1] = 116 + sun * 94 + body * 26
      pixels.data[i + 2] = 84 + sun * 89 + body * 33
      pixels.data[i + 3] = 230 * edge * contour * between(body, .20, .80)
    }
  }
  paint.putImageData(pixels, 0, 0)
  dust = tile
  return dust
}

function passingGust(ctx: CanvasRenderingContext2D, p: number) {
  const t = between(p, .22, .89)
  const opacity = between(p, .22, .46) * (1 - between(p, .51, .91))
  if (opacity <= .001) return
  const tile = groundDust(ctx.canvas.ownerDocument)
  ctx.save()
  if (tile) {
    ctx.globalAlpha = .92 * opacity
    ctx.drawImage(tile, 162 + 13 * t, 487 - 23 * t, 53 + 32 * t, 23 + 22 * t)
  }
  // Heavier grains rise and fall separately near the ground. Their
  // positions follow the same one-way gust on every replay.
  for (let i = 0; i < 16; i++) {
    const start = .22 + ((i * 7) % 19) / 145
    const age = (p - start) / (.32 + (i % 4) * .055)
    if (age <= 0 || age >= 1) continue
    const arc = 4 * age * (1 - age)
    const x = 164 + (i * 11) % 21 + age * (21 + i % 6 * 4)
    const y = 505 - (i * 3) % 9 - arc * (6 + i % 7 * 1.8) - age * (i % 4)
    ctx.globalAlpha = .72 * Math.sin(Math.PI * age)
    ctx.fillStyle = i % 4 === 0 ? '#825d41' : '#ffe1ad'
    ctx.beginPath()
    ctx.ellipse(x, y, .54 + (i % 4) * .19, .4 + (i % 3) * .14, -.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

export function paintSunPractice(ctx: CanvasRenderingContext2D, shot: string,
  progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (shot !== 'morning-speed' || progress <= 0 || progress >= 1) return
  ctx.save()
  ctx.scale(width / plateWidth, height / plateHeight)

  const kick = between(progress, .06, .75)
  const gust = Math.sin(Math.PI * kick)
  swayDetail(ctx, source, [0, 0, 151, 91], 9 * Math.sin(2 * Math.PI * kick))
  lightShaft(ctx, 53, 49, 94, 17, .43 + .24 * kick, .72 * gust)
  // Red maple leaves tumble into the training yard ahead of the practice
  // step; the nearer dust rolls past the shadow only after the foot lands.
  petalFlight(ctx,kick, [-19, 20], [248, 67], 31, 22, 6,true)
  const roll = between(progress, .20, .93)
  const dust = Math.sin(Math.PI * roll)
  windBank(ctx, 'dust',194 + 100 * roll, 502 - 15 * roll, 99 + 94 * roll, 33 + 29 * roll, .73 * dust, -.09)
  windBank(ctx, 'dust',213 + 137 * roll, 525 + 26 * roll, 108 + 90 * roll, 50, .55 * dust, .075)
  petalFlight(ctx,between(progress, .24, .98), [-22, 555], [330, 623], 30, 31, 6,true)

  const dawn = between(progress, .025, .22) * (1 - between(progress, .33, .68))
  if (dawn > .001) {
    const travel = between(progress, .03, .49)
    // The rays already drawn under the maple fall diagonally into the
    // distant valley; they end well above the students in the yard.
    sunlight(ctx, 64 + 5 * travel, 62 + 9 * travel, 30 + 9 * travel, 5.9,
      .97, .35 * dawn, '255,220,165')
    sunlight(ctx, 56 + 3 * travel, 60 + 7 * travel, 23, 2.8,
      1.21, .39 * dawn, '255,232,178')
    sunlight(ctx, 52.6, 47, 15, 11, .76, .44 * dawn, '255,247,211')
    sunlight(ctx, 52.6, 47, 5.1, 4.8, .76, .90 * dawn, '255,255,247')
  }
  const silk = between(progress, .17, .64)
  if (silk > 0 && silk < 1 && source?.complete && source.naturalWidth && source.naturalHeight) {
    shineOnMountain(ctx, source, silk)
  }
  const sweep = between(progress, .01, .79)
  const advance = Math.sin(Math.PI * sweep)
  foregroundSpray(ctx, source, 'maple', -193 + 150 * advance, 18 + 22 * sweep,
    257 + 25 * sweep, .10 - .22 * sweep, .96 * advance)
  // A second, much larger silhouette crosses the bare foreground after the step.
  ctx.save()
  ctx.translate(0, 535); ctx.scale(1, .32)
  foregroundSpray(ctx, source, 'maple', 478 - 113 * advance, 143 + 72 * sweep,
    435, -.09 + .26 * sweep, .62 * advance, true, true)
  ctx.restore()
  windBank(ctx, 'dust', 187 + 68 * sweep, 569 + 7 * sweep, 179 + 69 * sweep, 43, .62 * advance, .045)
  passingGust(ctx, progress)
  ctx.restore()
}
