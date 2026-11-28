import { between } from './sceneTransition'
import { swayCherrySpray } from './cherrySpray'
import { paintClosingRiver } from './closingRiver'
import { paintTerraceBough } from './terraceBough'
import { paintValleyAir, paintVerandaWind } from './valleyWeather'

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, alpha: number) {
  if (alpha <= .001) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(rx, ry)
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  light.addColorStop(0, 'rgba(' + color + ',' + alpha + ')')
  light.addColorStop(.36, 'rgba(' + color + ',' + alpha * .55 + ')')
  light.addColorStop(1, 'rgba(' + color + ',0)')
  ctx.fillStyle = light
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

function veranda(ctx: CanvasRenderingContext2D, p: number) {
  const converge = between(p, .06, .73)
  const pulse = between(p, .01, .26) * (1 - between(p, .58, .96))
  const afterglow = between(p, .38, .68) * (1 - between(p, .74, 1))
  // Keep the light behind the conversation: first the clear sky, then the
  // opening in the boards between Sako's hem and Mine's sandals.
  glow(ctx, .37 + .18 * converge, .17, .25, .104, '182,195,255', pulse * .36)
  glow(ctx, .89 - .22 * converge, .19, .24, .094, '242,173,101', pulse * .45)
  glow(ctx, .62, .222, .14, .050, '242,211,184', afterglow * .37)

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(.40, .805)
  ctx.lineTo(.65, .794)
  ctx.lineTo(.695, .834)
  ctx.lineTo(.91, .842)
  ctx.lineTo(.85, .966)
  ctx.lineTo(.34, .980)
  ctx.lineTo(.350, .908)
  ctx.closePath()
  ctx.clip()

  // The highlights follow the angle of the wood grain. Their broad edges
  // touch first, then a narrow peach reflection holds briefly at the join.
  ctx.translate(.565, .874)
  ctx.rotate(-.17)
  const reach = 1 - converge
  glow(ctx, -.21 * reach, .018 * reach, .207, .033, '170,202,255', pulse * .68)
  glow(ctx, .235 * reach, -.022 * reach, .212, .035, '255,180,92', pulse * .74)
  glow(ctx, 0, .001, .137, .009, '255,227,180', afterglow * .76)
  ctx.restore()
}

function ridge(ctx: CanvasRenderingContext2D, p: number) {
  // Dawn stays at its painted source while the lower current passes the
  // viewer. Leave red-channel headroom in these warm glazes: Safari can
  // wrap a saturated red sample to cyan when downsampling the moving canvas.
  const dawn = between(p, .085, .56) * (1 - between(p, .69, .97))
  if (dawn < .001) return
  ctx.save()
  ctx.translate(.603, .184)
  ctx.rotate(.33)
  glow(ctx, 0, .066, .013, .095, '242,202,147', .36 * dawn)
  ctx.rotate(.33)
  glow(ctx, 0, .074, .015, .104, '242,212,168', .30 * dawn)
  ctx.restore()
  glow(ctx, .603, .184, .091, .057, '242,207,159', .37 * dawn)
  glow(ctx, .603, .184, .020, .012, '248,245,216', .76 * dawn)
}

export function paintEndingLight(ctx: CanvasRenderingContext2D, shot: string, progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (progress <= 0 || progress >= 1 || width <= 0 || height <= 0) return
  if (shot !== 'two-voices' && shot !== 'shared-morning') return
  ctx.save()
  ctx.scale(width, height)
  ctx.globalCompositeOperation = 'screen'
  if (shot === 'two-voices') {
    ctx.save()
    ctx.scale(1 / 393, 1 / 589.5)
    ctx.globalCompositeOperation = 'source-over'
    swayCherrySpray(ctx, 'veranda', progress, source)
    ctx.restore()
    veranda(ctx, progress)
    ctx.scale(1 / 393, 1 / 589.5)
    ctx.globalCompositeOperation = 'source-over'
    paintVerandaWind(ctx, progress)
  } else {
    ridge(ctx, progress)
    ctx.scale(1 / 393, 1 / 524)
    ctx.globalCompositeOperation = 'source-over'
    paintClosingRiver(ctx, progress, source)
    paintValleyAir(ctx, progress)
    paintTerraceBough(ctx, progress, source)
  }
  ctx.restore()
}
