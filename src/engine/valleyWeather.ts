import { between } from './sceneTransition'
import { swayCherrySpray } from './cherrySpray'
import { paintGroundSun, paintMorningSun, paintVerandaSun } from './terraceSunlight'

// All distances below belong to the full 393px-wide painting, before the
// camera transform. The closing terrace is a 393 × 524 plate, the seats 393 × 589.5.
type Tone = 'silver' | 'peach'
type Motion = readonly [start: number, end: number, size: number, turn: number,
  x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number]

function mistBrush(doc: Document, warm: boolean) {
  const tile = doc.createElement('canvas')
  tile.width = 240
  tile.height = 58
  const ctx = tile.getContext('2d')!
  const rgba = ctx.createImageData(tile.width, tile.height)
  for (let x = 0; x < tile.width; x++) {
    const u = x / (tile.width - 1)
    const edge = Math.sin(Math.PI * u) ** 1.4
    const shoulder = Math.sin(u * 11.5 + .7) * .083 + Math.sin(u * 21.9) * .035
    const spread = .09 + .095 * (.5 + .5 * Math.sin(u * 14 - 1.5))
    for (let y = 0; y < tile.height; y++) {
      const v = y / tile.height - .51 - shoulder
      const curl = .031 * Math.sin(u * 37 + 3 * v) + .019 * Math.sin(u * 73 - 5 * v)
      const core = Math.exp(-(((v + curl) / spread) ** 2))
      const fringe = Math.exp(-(((v - .15 + .055 * Math.sin(u * 19)) / .043) ** 2))
      const grain = .83 + .17 * Math.sin(14 * u + Math.cos(6 * v)) * Math.cos(7 * u - 8 * v)
      const i = 4 * (y * tile.width + x)
      rgba.data[i] = warm ? 249 : 218
      rgba.data[i + 1] = warm ? 211 + 17 * core : 229 + 10 * core
      rgba.data[i + 2] = warm ? 169 + 25 * core : 251
      rgba.data[i + 3] = 255 * edge * grain * (.88 * core + .12 * fringe)
    }
  }
  ctx.putImageData(rgba, 0, 0)
  return tile
}

function petalBrush(doc: Document, copper: boolean) {
  const tile = doc.createElement('canvas')
  tile.width = tile.height = 76
  const ctx = tile.getContext('2d')!
  ctx.translate(38, 38)
  ctx.rotate(-.23)
  const silk = ctx.createLinearGradient(-17, -19, 14, 21)
  silk.addColorStop(0, copper ? '#fff2d7' : '#fff1f3')
  silk.addColorStop(.34, copper ? '#ffd3a8' : '#ffc7db')
  silk.addColorStop(.58, copper ? '#f5a77c' : '#ee91b1')
  silk.addColorStop(1, copper ? '#af6574' : '#ad759d')
  ctx.fillStyle = silk
  ctx.beginPath()
  ctx.moveTo(-1, 25)
  ctx.bezierCurveTo(-11, 11, -28, 1, -19, -16)
  ctx.bezierCurveTo(-15, -23, -7, -25, -2, -17)
  ctx.bezierCurveTo(4, -31, 21, -24, 20, -10)
  ctx.bezierCurveTo(20, 5, 9, 16, -1, 25)
  ctx.fill()
  ctx.lineWidth = 1.7
  ctx.strokeStyle = copper ? 'rgba(255,239,205,.77)' : 'rgba(255,239,247,.81)'
  ctx.beginPath()
  ctx.moveTo(-1, 22)
  ctx.bezierCurveTo(4, 12, 7, -6, 4, -16)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,247,231,.30)'
  ctx.beginPath()
  ctx.moveTo(-2, 22)
  ctx.bezierCurveTo(-7, 8, -19, -4, -17, -15)
  ctx.bezierCurveTo(-20, 1, -8, 15, -2, 22)
  ctx.fill()
  return tile
}

const brushes = new WeakMap<Document, { silver: HTMLCanvasElement; peach: HTMLCanvasElement; petals: HTMLCanvasElement[] }>()
function palette(ctx: CanvasRenderingContext2D) {
  const doc = ctx.canvas.ownerDocument
  let set = brushes.get(doc)
  if (!set) {
    set = { silver: mistBrush(doc, false), peach: mistBrush(doc, true),
      petals: [petalBrush(doc, false), petalBrush(doc, true)] }
    brushes.set(doc, set)
  }
  return set
}

function mist(ctx: CanvasRenderingContext2D, tone: Tone, x: number, y: number,
  w: number, h: number, angle: number, opacity: number) {
  if (opacity <= .003) return
  ctx.save()
  ctx.globalAlpha *= opacity
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.drawImage(palette(ctx)[tone], -w / 2, -h / 2, w, h)
  ctx.restore()
}

function petals(ctx: CanvasRenderingContext2D, p: number, lanes: readonly Motion[]) {
  lanes.forEach(([start, end, size, turn, x0, y0, x1, y1, x2, y2, x3, y3], index) => {
    if (p <= start || p >= end) return
    const t = (p - start) / (end - start)
    const u = 1 - t
    const x = u*u*u*x0 + 3*u*u*t*x1 + 3*u*t*t*x2 + t*t*t*x3
    const y = u*u*u*y0 + 3*u*u*t*y1 + 3*u*t*t*y2 + t*t*t*y3
    const roll = t * (3.7 + .17 * index) + .8 * index
    const length = size * (.72 + t * .48)
    const width = length * (.20 + .80 * Math.abs(Math.cos(roll)))
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(turn * (.16 + .90 * t) + .29 * Math.sin(t * 7 + index))
    ctx.globalAlpha *= .94 * between(t, 0, .14) * (1 - between(t, .78, 1))
    ctx.drawImage(palette(ctx).petals[index % 2], -width / 2, -length / 2, width, length)
    ctx.restore()
  })
}

const lastBreeze: readonly Motion[] = [
  [.08,.62,17,2.2, 112,48, 94,49, 40,94, 29,138],
  [.27,.72,9,-2.6, 81,47, 40,56, 51,106, 7,125],
  [.075,.76,32,-2.0, -16,342, 22,376, 41,435, 22,493],
  [.29,.84,13,3.1, 19,412, 48,436, 52,460, 68,490],
]
export function paintCourtyardDusk(ctx: CanvasRenderingContext2D, p: number, source?: HTMLImageElement) {
  swayCherrySpray(ctx, 'courtyard', p, source)
  const exhale = between(p,.04,.22) * (1-between(p,.55,.83))
  // Between the two heads the valley opens onto a sliver of river. A distant
  // bank slides slowly, then a last pair of blossoms passes the empty left edge.
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(72,63)
  ctx.lineTo(330,58)
  ctx.lineTo(330,104)
  ctx.lineTo(244,107)
  ctx.lineTo(226,117)
  ctx.lineTo(208,132)
  ctx.lineTo(176,131)
  ctx.lineTo(158,100)
  ctx.lineTo(138,89)
  ctx.lineTo(72,87)
  ctx.closePath()
  ctx.clip()
  mist(ctx,'silver',194-26*p,111+2*p,86,13,.045,.58*exhale)
  mist(ctx,'peach',209+19*p,100,128,14,-.13,.42*exhale)
  ctx.restore()
  paintGroundSun(ctx, p, source)
  petals(ctx,p,lastBreeze)
}

const voices: readonly Motion[] = [
  [.09,.67,25,2.5, 88,28, 118,27, 139,101, 211,95],
  [.23,.83,12,-3.1, 57,49, 107,44, 156,128, 248,98],
  [.38,.94,23,2.8, 348,61, 322,63, 290,124, 196,111],
  [.06,.62,38,2.1, -19,119, 21,101, 40,134, 11,175],
  [.36,.94,29,-3.4, 406,93, 362,84, 321,135, 351,148],
]
export function paintVerandaWind(ctx: CanvasRenderingContext2D, p: number) {
  const cool = between(p,.025,.26)*(1-between(p,.49,.75))
  const warm = between(p,.26,.52)*(1-between(p,.76,.99))
  const join = between(p,.41,.68)*(1-between(p,.78,.99))
  // The first voice moves left to right across the furthest tree line; the
  // warmer answer comes back along the lit ridge. Faces begin below the ridge.
  mist(ctx,'silver',169+55*p,83+4*p,194,29,.06,.53*cool)
  mist(ctx,'peach',327-48*p,101+5*p,199,40,-.17,.68*warm)
  if (warm > .003) {
    shaft(ctx,345,117,219-20*p,156,10,.075*warm)
    shaft(ctx,345,117,265-8*p,164,7,.092*warm)
  }
  mist(ctx,'silver',190+47*p,127-8*p,154,28,-.10,.69*cool)
  mist(ctx,'peach',300-52*p,120+7*p,178,30,-.16,.74*warm)
  mist(ctx,'silver',236-9*p,158-4*p,112,15,-.08,.41*join)
  paintVerandaSun(ctx, p)
  petals(ctx,p,voices)
}

const valleyPetals: readonly Motion[] = [
  [.025,.56,33,3.6, 59,1, 83,22, 33,82, -20,111],
  [.08,.66,13,-3.1, 110,28, 139,54, 206,147, 285,155],
  [.15,.83,23,3.8, 59,53, 106,52, 145,140, 228,160],
  [.24,.82,9,-3.2, 138,52, 171,54, 237,153, 324,142],
  [.32,.96,42,-2.6, -30,108, 24,111, 47,213, -20,240],
  [.40,.96,14,3.1, 19,97, 79,94, 138,197, 211,209],
  [.48,.99,32,3.5, 344,219, 367,225, 332,271, 418,310],
]

function shaft(ctx: CanvasRenderingContext2D, x: number, y: number, endX: number, endY: number,
  halfWidth: number, opacity: number) {
  const dx=endX-x, dy=endY-y, length=Math.hypot(dx,dy)
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(Math.atan2(dy,dx))
  const glow=ctx.createLinearGradient(0,0,length,0)
  glow.addColorStop(0,'rgba(248,219,157,0)')
  // Leave the bright core to the painted sun. The beams become visible
  // only where they encounter the first pale layer over the valley.
  glow.addColorStop(.18,'rgba(248,219,157,0)')
  glow.addColorStop(.38,'rgba(248,220,170,' + (.79*opacity) + ')')
  glow.addColorStop(.54,'rgba(251,214,154,' + opacity + ')')
  glow.addColorStop(1,'rgba(251,219,166,0)')
  ctx.fillStyle=glow
  // Overlapping tapered quadrilaterals feather both long edges. The shafts
  // terminate among the mountains, well above the terrace and its figures.
  for (let i=0; i<5; i++) {
    const spread=halfWidth*(1-i*.16)
    ctx.beginPath()
    ctx.moveTo(0,-.7)
    ctx.lineTo(length,-spread)
    ctx.lineTo(length,spread)
    ctx.lineTo(0,.7)
    ctx.fill()
  }
  ctx.restore()
}

export function paintValleyAir(ctx: CanvasRenderingContext2D, p: number) {
  const far = between(p,.02,.29)*(1-between(p,.59,.94))
  const near = between(p,.16,.46)*(1-between(p,.73,.97))
  const dawn = between(p,.15,.52)*(1-between(p,.69,.96))
  // On the far ridge the banks scarcely shift. Both banks in the lower pass
  // have much wider travel, in opposite directions as the camera pulls away.
  mist(ctx,'silver',147+18*p,122,156,24,.11,.62*far)
  mist(ctx,'peach',223-15*p,144-3*p,195,27,-.22,.48*far)
  mist(ctx,'silver',104+48*p,169+4*p,172,37,.20,.72*near)
  mist(ctx,'silver',271-43*p,193-7*p,170,33,-.27,.67*near)
  mist(ctx,'peach',182+25*p,216-4*p,136,23,-.13,.40*near)
  if(dawn>.001) {
    shaft(ctx,236.5,95.5,114-13*p,209,11,.105*dawn)
    shaft(ctx,236.5,95.5,165-10*p,218,7.2,.125*dawn)
    shaft(ctx,236.5,95.5,193-7*p,196,13,.085*dawn)
    shaft(ctx,236.5,95.5,265+12*p,178,7,.073*dawn)
  }
  paintMorningSun(ctx, p)
  petals(ctx,p,valleyPetals)
}
