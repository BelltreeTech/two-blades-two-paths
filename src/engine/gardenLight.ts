import { foregroundSpray } from './foregroundBranches'
import { beamFan } from './valleySunbeams'
import { lightShaft, petalFlight, swayDetail, windBank } from './springWind'
import { between } from './sceneTransition'

// Both garden portraits have a native 941 × 1672 composition. Coordinates
// here were picked from the paintings at the phone's 393 × 698 reading size.
const artWidth = 393
const artHeight = 698
const tau = Math.PI * 2
type Point = readonly [x: number, y: number]
type Cup = {
  rim: Point
  rise: number
  lean: number
  curl: number
  start: number
  end: number
  paintedSteam: boolean
}
type Pond = {
  edge: readonly Point[]
  bounds: readonly [left: number, top: number, width: number, height: number]
  glints: readonly Point[]
  ripple: Point
  reach: number
}
type Garden = { cups: readonly Cup[]; water: Pond; waterStart: number }

const tea: Garden = {
  cups: [
    { rim: [132, 414], rise: 31, lean: -4, curl: 4, start: .025, end: .71, paintedSteam: false },
    { rim: [307, 388], rise: 48, lean: 3, curl: 6, start: .16, end: .94, paintedSteam: true },
  ],
  water: {
    // Trace the actual open water behind Sako's sleeve and Mine's hand.
    edge: [[162,322],[180,320],[196,317],[216,319],[235,322],[248,321],[253,325],
      [248,335],[240,337],[231,334],[224,330],[220,331],[219,334],[227,341],
      [221,345],[214,345],[210,342],[207,344],[208,348],[218,357],[223,364],
      [218,367],[199,365],[187,364],[173,367],[169,348]],
    bounds: [161, 316, 95, 54],
    glints: [[190,324],[199,329],[189,334],[193,340],[183,347],[193,355],[206,324],[237,328]],
    ripple: [192, 334], reach: 51,
  },
  waterStart: .17,
}

const answer: Garden = {
  cups: [
    { rim: [173, 473], rise: 43, lean: 1, curl: 5.5, start: .015, end: .70, paintedSteam: true },
    { rim: [249, 474], rise: 31, lean: 4, curl: 4, start: .11, end: .84, paintedSteam: true },
  ],
  water: {
    // The small indentation at the left follows Sako's open palm. The
    // opposite bank, Mine's cheek and the foreground rocks stay outside.
    edge: [[122,315],[138,315],[152,313],[171,313],[195,311],[209,308],[225,312],
      [237,318],[250,323],[271,323],[279,326],[279,334],[273,346],[268,359],
      [261,376],[254,392],[251,403],[240,410],[235,417],[227,418],
      [221,414],[209,415],[198,405],[189,401],[178,398],[167,397],[150,399],
      [150,365],[157,355],[174,347],[184,339],[188,333],[184,331],[173,334],
      [162,339],[161,336],[165,326],[163,322],[159,322],[153,331],
      [145,342],[138,349],[128,355],[124,355]],
    bounds: [121, 306, 160, 113],
    glints: [[216,314],[225,323],[239,341],[226,353],[246,359],[235,367],
      [248,374],[234,381],[229,387],[215,393],[205,382],[188,372],[172,361]],
    ripple: [246, 378], reach: 88,
  },
  waterStart: .055,
}

function pondLight(ctx: CanvasRenderingContext2D, pond: Pond, p: number, onset: number, source?: HTMLImageElement) {
  const passage = between(p, onset, .95)
  const strength = Math.sin(Math.PI * passage)
  if (strength < .003) return
  ctx.save()
  ctx.beginPath()
  for (const [index, [x, y]] of pond.edge.entries()) {
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.clip()

  // Shift narrow horizontal pieces of the decoded painting within the water
  // silhouette. The sunlight and blossoms already reflected there move with
  // the surface. No pixels are read back and no second image is requested.
  if (source?.complete && source.naturalWidth > 0 && source.naturalHeight > 0) {
    const sx = source.naturalWidth / artWidth
    const sy = source.naturalHeight / artHeight
    const [left, top, width, height] = pond.bounds
    const strips = 23
    const row = height / strips
    ctx.globalAlpha = .88 * strength
    for (let i = 0; i < strips; i++) {
      const y = top + i * row
      const wave = Math.sin(i * .85 - passage * 6.4)
      const drift = (wave + .42 * Math.sin(i * 1.61 + passage * 4.5)) *
        (.65 + 3.5 * i / strips) * strength
      const lift = Math.sin(i * .76 - passage * 4.6) * 1.55 * strength
      ctx.drawImage(source, (left - drift) * sx, (y - lift) * sy, width * sx, row * sy,
        left, y, width, row + .12)
    }
  }
  ctx.globalAlpha = 1
  ctx.lineCap = 'round'
  for (const [i, [x, y]] of pond.glints.entries()) {
    const flicker = .5 + .5 * Math.sin(i * 1.81 + passage * 7.4)
    const half = 1.2 + flicker * (2.4 + i % 3)
    const slide = 2.2 * Math.sin(i + passage * 5)
    const glint = ctx.createLinearGradient(x + slide - half, y, x + slide + half, y)
    glint.addColorStop(0, 'rgba(255,231,191,0)')
    glint.addColorStop(.55, 'rgba(255,237,202,' + (.26 + .62 * flicker) * strength + ')')
    glint.addColorStop(1, 'rgba(246,214,178,0)')
    ctx.strokeStyle = glint
    ctx.lineWidth = .75 + .70 * flicker
    ctx.beginPath()
    ctx.moveTo(x + slide - half, y)
    ctx.quadraticCurveTo(x + slide, y - .6, x + slide + half, y + .1)
    ctx.stroke()
  }

  // A shallow wave breaks into two highlights as it passes the sun's path.
  const run = between(p, onset + .08, .97)
  for (const lag of [0, .16]) {
    const wave = between(run, lag, 1)
    const gleam = Math.sin(Math.PI * wave) * strength
    if (gleam < .003) continue
    const radius = 3 + pond.reach * wave
    const [x, y] = pond.ripple
    const reflection = ctx.createLinearGradient(x - radius, y, x + radius, y)
    reflection.addColorStop(0, 'rgba(225,222,245,0)')
    reflection.addColorStop(.29, 'rgba(231,218,239,' + .42 * gleam + ')')
    reflection.addColorStop(.55, 'rgba(255,239,202,' + .73 * gleam + ')')
    reflection.addColorStop(.78, 'rgba(225,222,245,' + .18 * gleam + ')')
    reflection.addColorStop(1, 'rgba(225,222,245,0)')
    ctx.strokeStyle = reflection
    ctx.lineWidth = .8
    ctx.setLineDash([12, 3.5, 7, 4.5])
    ctx.lineDashOffset = 3 * wave
    ctx.beginPath()
    ctx.ellipse(x, y + lag * 6, radius, 1 + 8.9 * wave, -.025, -.18, Math.PI * 1.3)
    ctx.stroke()
  }
  ctx.restore()
}

function teacupSteam(ctx: CanvasRenderingContext2D, cup: Cup, p: number, source?: HTMLImageElement) {
  const flight = between(p, cup.start, cup.end)
  const strength = Math.sin(Math.PI * flight)
  if (strength < .003) return
  const [x, y] = cup.rim
  const length = cup.rise * (.61 + .39 * between(flight, 0, .72))
  const bend = (t: number, phase: number) =>
    cup.lean * t + cup.curl * t * Math.sin(t * tau * 1.06 - flight * 5.2 + phase)

  ctx.save()
  // Three of the painted cups already have a translucent curl. Move only
  // its interior, above the rim, so the hands, cup decoration and the edges
  // of the kimono do not turn into a second moving silhouette.
  if (cup.paintedSteam && source?.complete && source.naturalWidth > 0 && source.naturalHeight > 0) {
    const sx = source.naturalWidth / artWidth
    const sy = source.naturalHeight / artHeight
    const strips = 10
    const row = cup.rise / strips
    for (let i = 0; i < strips; i++) {
      const t = (i + .5) / strips
      const plume = Math.sin(Math.PI * t)
      const half = 1.8 + 6.4 * plume
      const left = x + cup.lean * t + 2 * Math.sin(t * tau) - half
      const top = y - 1.6 - (i + 1) * row
      const shift = strength * plume * Math.sin(t * 5.4 - flight * 4.1) * (1 + 2.4 * t)
      ctx.globalAlpha = .73 * plume * strength
      ctx.drawImage(source, (left - shift) * sx, (top + 1.65 * plume * strength) * sy, 2 * half * sx, row * sy,
        left, top, 2 * half, row + .08)
    }
  }
  ctx.globalAlpha = 1
  for (let layer = 0; layer < 3; layer++) {
    const feather = [1.85, 1, .35][layer]
    const phase = (layer - 1) * .34
    const opacity = [.11, .18, .19][layer] * strength
    const vapor = ctx.createLinearGradient(x, y, x, y - length)
    vapor.addColorStop(0, 'rgba(255,237,213,0)')
    vapor.addColorStop(.14, 'rgba(255,237,213,' + opacity + ')')
    vapor.addColorStop(.47, 'rgba(245,234,224,' + opacity + ')')
    vapor.addColorStop(.76, 'rgba(221,226,240,' + opacity * .76 + ')')
    vapor.addColorStop(1, 'rgba(221,226,240,0)')
    ctx.fillStyle = vapor
    ctx.beginPath()
    const steps = 19
    for (let side = -1; side <= 1; side += 2) {
      for (let j = 0; j <= steps; j++) {
        const t = side < 0 ? j / steps : 1 - j / steps
        const spread = (.55 + 2.8 * t) * Math.sin(Math.PI * (.09 + .90 * t))
        const px = x + bend(t, phase) + side * feather * spread
        const py = y - 1.5 - length * t
        if (side < 0 && j === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
    }
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

export function paintGardenLight(
  ctx: CanvasRenderingContext2D, shot: string, progress: number, width: number, height: number, source?: HTMLImageElement,
): void {
  const garden = shot === 'tea-garden' ? tea : shot === 'pond-answer' ? answer : undefined
  if (!garden || progress <= 0 || progress >= 1 || width <= 0 || height <= 0) return
  ctx.save()
  ctx.scale(width / artWidth, height / artHeight)
  const teaTime = shot === 'tea-garden'
  const time = between(progress, teaTime ? .06 : .025, teaTime ? .93 : .84)
  const breath = Math.sin(Math.PI * time)
  // Over tea the upper bough bends before its blossoms come loose. In
  // Mine's answer the breeze reaches the near flowers across the table.
  if (teaTime) {
    // A second, near bough frames the conversation from the opposite side.
    // Its shadow reaches the bare deck several beats after the foliage.
    foregroundSpray(ctx, source, 'tea', 618 - 192 * breath, 91 + 43 * time,
      274, .36 - .34 * time, .94 * breath, true)
    const shade = between(progress, .17, .91)
    ctx.save()
    ctx.translate(0, 558); ctx.scale(1, .34)
    foregroundSpray(ctx, source, 'tea', -198 + 148 * Math.sin(Math.PI * shade), 145 + 64 * shade,
      411, -.22 + .24 * shade, .62 * Math.sin(Math.PI * shade), false, true)
    ctx.restore()
    swayDetail(ctx,source, [0, 0, 209, 156], 11 * Math.sin(2 * Math.PI * time))
    lightShaft(ctx, 148, 187, 137, 34, -.28 + .30 * time, .51 * breath)
    windBank(ctx, 'mist',175 + 57 * time, 215 - 8 * time, 175, 28, .50 * breath, -.09)
    petalFlight(ctx,time, [-21, 71], [276, 182], 38, 23, 10)
    petalFlight(ctx,between(progress, .19, .96), [-31, 571], [287, 669], 40, 36, 6)
  } else {
    beamFan(ctx, 239, 204, 152, 42, 3.10 - .10 * time, .85 * breath)
    swayDetail(ctx,source, [216, 550, 177, 148], -31 * Math.sin(2 * Math.PI * time),false,true)
    lightShaft(ctx, 238, 203, 130, 36, 3.01 - .10 * time, .48 * breath)
    windBank(ctx, 'mist',129 + 58 * time, 247 - 7 * time, 157, 30, .56 * breath, -.075)
    petalFlight(ctx,time, [30, 89], [300, 173], 32, 17, 7)
    petalFlight(ctx,between(progress, .14, .96), [414, 590], [118, 663], 51, 35, 8)
  }
  pondLight(ctx, garden.water, progress, garden.waterStart, source)
  if (!teaTime) {
    // Her wrist lifts as she asks the question; the open fingertips carry
    // farther than the sleeve, then settle back on the painted shoreline.
    const gesture = between(progress, .06, .44) * (1 - between(progress, .50, .87))
    swayDetail(ctx, source, [120, 308, 82, 70], -13 * gesture)
  }
  for (const cup of garden.cups) teacupSteam(ctx, cup, progress, source)
  ctx.restore()
}
