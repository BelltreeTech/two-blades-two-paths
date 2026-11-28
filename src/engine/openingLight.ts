import { foregroundSpray } from './foregroundBranches'
import { beamFan } from './valleySunbeams'
import { lightShaft, petalFlight, swayDetail, windBank } from './springWind'
import { paintOpeningDepth } from './openingDepth'
import { paintSignatureRibbon } from './signatureRibbon'

// Coordinates follow the two approved portrait paintings at 393 × 698.
// The host owns the clock, pixel ratio, clearing and offscreen lifecycle.
const frameWidth = 393
const frameHeight = 698

function phase(time: number, start: number, end: number) {
  const t = Math.max(0, Math.min(1, (time - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

function softLight(ctx: CanvasRenderingContext2D, x: number, y: number,
  radiusX: number, radiusY: number, angle: number, color: string, opacity: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(radiusX, radiusY)
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  light.addColorStop(0, 'rgba(' + color + ',1)')
  light.addColorStop(.45, 'rgba(' + color + ',.56)')
  light.addColorStop(1, 'rgba(' + color + ',0)')
  ctx.globalAlpha = opacity
  ctx.fillStyle = light
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

// The notch, folded side and changing apparent width keep the blossom
// recognisable even when the petal turns almost edge-on to the camera.
function petal(ctx: CanvasRenderingContext2D, x: number, y: number, size: number,
  angle: number, tilt: number, opacity: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(size * (.2 + .8 * Math.abs(Math.cos(tilt))), size)
  ctx.globalAlpha = opacity
  ctx.fillStyle = Math.cos(tilt) > 0 ? '#f5c7d5' : '#bb7c99'
  ctx.beginPath()
  ctx.moveTo(0, 1)
  ctx.bezierCurveTo(-.48, .67, -1.03, -.16, -.78, -.70)
  ctx.bezierCurveTo(-.59, -1.13, -.14, -1.07, .02, -.72)
  ctx.bezierCurveTo(.38, -1.13, .88, -.93, .84, -.41)
  ctx.bezierCurveTo(.85, .14, .45, .74, 0, 1)
  ctx.fill()
  ctx.fillStyle = '#ffe4dc'
  ctx.globalAlpha = opacity * .63
  ctx.beginPath()
  ctx.moveTo(.02, -.72)
  ctx.quadraticCurveTo(.55, -1.1, .64, -.68)
  ctx.quadraticCurveTo(.54, -.2, .03, .73)
  ctx.quadraticCurveTo(.23, -.13, .02, -.72)
  ctx.fill()
  ctx.restore()
}

function valley(ctx: CanvasRenderingContext2D, t: number, envelope: number, source?: HTMLImageElement) {
  const registered = source?.complete && source.naturalWidth && source.naturalHeight &&
    paintOpeningDepth(ctx, source, t)
  // The sun in the painting sits just left of the summit. Its two shafts
  // travel down different terrain planes as the camera descends.
  const dawn = Math.sin(Math.PI * phase(t, 0, .77))
  const mist = phase(t, .08, .82)
  // As the camera clears the dark cherry canopy the exposure advances from
  // cool shade to warm backlight. The gradient ends above the two walkers.
  const shade = Math.sin(Math.PI * phase(t, 0, .49))
  ctx.save()
  const shadeWash = ctx.createLinearGradient(0, 0, 55, 310)
  shadeWash.addColorStop(0, 'rgba(18,22,56,.86)')
  shadeWash.addColorStop(.70, 'rgba(38,51,89,.40)')
  shadeWash.addColorStop(1, 'rgba(43,57,92,0)')
  ctx.globalAlpha = .80 * shade
  ctx.fillStyle = shadeWash
  ctx.fillRect(0, 0, frameWidth, 310)
  ctx.restore()
  softLight(ctx, 175 + 12 * dawn, 207, 124, 29, -.16, '255,186,135', .38 * dawn)
  softLight(ctx, 178, 220, 49 + 32 * dawn, 23, -.12, '255,212,154', .60 * dawn)
  softLight(ctx, 155 - 16 * dawn, 239, 65 + 17 * dawn, 5, -.62,
    '255,222,174', .41 * dawn)
  softLight(ctx, 206 + 9 * dawn, 240, 60, 4, .63, '255,217,156', .32 * dawn)

  // The low mountain sun opens across the ravine. The lower bank runs
  // faster under it while the two walkers remain on the still path.
  const sky = phase(t, .07, .70)
  const openSky = Math.sin(Math.PI * sky)
  windBank(ctx, 'mist', 26 + 78 * sky, 256 - 11 * sky, 183, 37, .57 * openSky, -.09)
  windBank(ctx, 'mist', -16 + 104 * sky, 279 - 8 * sky, 171, 30, .61 * openSky, .045)
  lightShaft(ctx, 175, 218, 144, 29, 2.79 - .17 * sky, .60 * openSky)
  lightShaft(ctx, 177, 218, 107, 17, .37 + .27 * sky, .40 * openSky)
  petalFlight(ctx, phase(t, .025, .80), [-28, 117], [287, 187], 41, 15, 11)
  petalFlight(ctx, phase(t, .12, .95), [-39, 419], [400, 560], 53, 36, 9)

  // The lens travels beneath a nearer branch; its real outline wipes across
  // the robes while the backlit valley remains visible between the blossoms.
  const crossing = phase(t, .008, .88)
  const bow = Math.sin(Math.PI * crossing)
  foregroundSpray(ctx, source, 'path', -265 + 230 * bow, 367 + 123 * crossing,
    267 + 54 * crossing, .40 - .64 * crossing, .95 * phase(t, .008, .19) * (1 - phase(t, .64, .88)))
  beamFan(ctx, 181, 219, 211, 58, 2.93 - .28 * sky, .90 * openSky)

  if (!registered) {
    softLight(ctx, 58 + 28 * mist, 269 - 7 * mist, 65, 9, .19,
      '204,224,238', .60 * envelope * (1 - .45 * mist))
    softLight(ctx, 121 - 21 * mist, 263 - 9 * mist, 54, 7, -.30,
      '220,228,238', .48 * envelope)
    softLight(ctx, 26 - 15 * mist, 291 - 4 * mist, 68, 12, -.07,
      '182,206,222', .40 * envelope)
  }

  // A small flurry detaches from the upper-left bough. Further petals slip
  // slowly along the sky; nearer ones turn faster below the main faces.
  for (let i = 0; i < 7; i++) {
    const flight = phase(t, .045 * i, .76 + .035 * i)
    const arc = Math.sin(Math.PI * flight)
    const near = i > 3
    const x = near ? -8 + (58 + 9 * i) * flight + 19 * arc :
      61 + 18 * i + (63 + 6 * i) * flight + 14 * arc
    const y = near ? 338 + 38 * i + 95 * flight : 77 + i * 14 + 80 * flight - 10 * arc
    petal(ctx, x, y, near ? 4.8 + i * .58 : 2.7 + .30 * i,
      i + flight * (near ? 3.8 : 2.1), i * .8 + 4.6 * flight, arc * (near ? .83 : .68))
  }
}

function signature(ctx: CanvasRenderingContext2D, t: number, source?: HTMLImageElement) {
  // A reflection and a distant petal establish the pond. As the viewer
  // turns to Sako, the last conspicuous movement is the fall of the silk.
  const tide = phase(t, .015, .47)
  const pond = phase(t, .015, .15) * (1 - phase(t, .22, .49))
  for (let i = 0; i < 7; i++) {
    const wave = Math.sin(tide * 5 + .85 * i)
    softLight(ctx, 374 + 3 * wave, 226 + 12 * i + 2 * wave, 9 + 4 * wave, 2.1,
      -.025, i % 2 ? '249,210,171' : '222,213,240', .46 * pond)
  }
  const blossom = Math.sin(Math.PI * phase(t, .02, .45))
  softLight(ctx, 35, 136, 34, 27, -.55, '255,214,207', .30 * blossom)
  const reflection = Math.sin(Math.PI * phase(t, .09, .62))
  softLight(ctx, 375, 150, 28, 35, .04, '255,209,141', .34 * reflection)
  softLight(ctx, 346, 319 - 44 * tide, 10, 59, .015,
    '255,203,149', .26 * reflection)
  softLight(ctx, 45 + 48 * tide, 574 + 30 * tide, 98, 19, .86,
    '228,207,245', .22 * reflection)

  const far = phase(t, .01, .34)
  petal(ctx, 376 + 11 * Math.sin(5 * far), 166 + 93 * far, 3.4,
    .35 + 3.4 * far, .6 + 4 * far, .52 * Math.sin(Math.PI * far))
  const drift = phase(t, .22, .61)
  const arc = Math.sin(Math.PI * drift)
  petal(ctx, 326 - 79 * drift + 12 * arc, 478 + 74 * drift - 13 * arc,
    7.6 - 2.1 * drift, -.72 - 2.3 * drift, .1 + 4.4 * drift, .51 * arc)
  // In close-up the upper spray of Sako’s hair flower nods above the
  // fixed ribbon knot. A second, nearer cluster falls past her shoulder.
  const breeze = phase(t, .025, .66)
  swayDetail(ctx, source, [0, 89, 77, 99], 6.3 * Math.sin(2 * Math.PI * breeze))
  petalFlight(ctx, breeze, [412, 18], [324, 101], 17, 15, 4)
  petalFlight(ctx, phase(t, .11, .68), [-28, 502], [163, 667], 33, 33, 5)
  lightShaft(ctx, 399, 380, 282, 31, 2.13 + .15 * breeze, .42 * Math.sin(Math.PI * breeze))
  // The hair flower is echoed by two much closer drifting blooms. They
  // cross the silk below her chin at different speeds and planes of focus.
  const close = phase(t, .015, .82)
  const fall = Math.sin(Math.PI * close)
  foregroundSpray(ctx, source, 'flower', -58 + 474 * close, 447 + 110 * close - 24 * fall,
    48 + 35 * close, -.6 + 2.7 * close, .91 * fall)
  const second = phase(t, .19, .97)
  foregroundSpray(ctx, source, 'flower', 28 + 353 * second, 579 - 69 * Math.sin(Math.PI * second),
    91 - 33 * second, .35 - 2 * second, .82 * Math.sin(Math.PI * second))
  const curl = phase(t, .03, .89)
  swayDetail(ctx, source, [268, 366, 94, 163], -13 * Math.sin(2 * Math.PI * curl), true)
  paintSignatureRibbon(ctx, source, t)
}

export function paintOpeningLight(ctx: CanvasRenderingContext2D, shot: string,
  progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (progress <= 0 || progress >= 1 || (shot !== 'valley-descent' && shot !== 'one-of-a-kind')) return
  ctx.save()
  ctx.scale(width / frameWidth, height / frameHeight)
  const envelope = Math.sin(Math.PI * progress)
  if (shot === 'valley-descent') valley(ctx, progress, envelope, source)
  else signature(ctx, progress, source)
  ctx.restore()
}
