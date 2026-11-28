import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Rectangles measured on the portraits at 393 CSS pixels wide. Each contains
// one free panel of fabric and a narrow strip of scenery behind its hem.
// The belt, hands, scabbard, shoes and the load-bearing leg stay on the plate.
type Hem = readonly [x: number, y: number, width: number, height: number, travel: number]
const hems = {
  'valley-descent': [[51, 453, 88, 82, -5.6], [230, 448, 61, 86, 3.9]],
  'shared-morning': [[81, 368, 78, 62, -4.6], [219, 370, 71, 51, -3.7]],
} as const
type Bookend = keyof typeof hems

function sampleHem(image: HTMLImageElement, [x, y, width, height, travel]: Hem) {
  const surface = document.createElement('canvas')
  // Match the foreground canvas's maximum backing scale.
  surface.width = Math.round(width * 1.5)
  surface.height = Math.round(height * 1.5)
  const ctx = surface.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  const unit = image.naturalWidth / 393
  const w = surface.width, h = surface.height
  ctx.drawImage(image, x * unit, y * unit, width * unit, height * unit, 0, 0, w, h)
  const original = ctx.getImageData(0, 0, w, h).data
  if (!original[4 * (Math.floor(h / 2) * w + Math.floor(w / 2)) + 3]) return
  const free = new Float32Array(w * h)
  const result = ctx.createImageData(w, h)
  for (let row = 0; row < h; row++) {
    const v = row / (h - 1)
    const fall = between(v, 0, .63) * (1 - between(v, .85, 1))
    for (let col = 0; col < w; col++) {
      const u = col / (w - 1), i = row * w + col
      free[i] = fall * between(u, 0, .17) * (1 - between(u, .73, 1))
      result.data[i * 4 + 3] = Math.round(255 * between(free[i], 0, .20))
    }
  }
  return { x, y, width, height, travel, w, h, surface, ctx, original, free, result }
}

type Panel = NonNullable<ReturnType<typeof sampleHem>>
const silk = artworkCache<Panel[]>()

function paintHem(ctx: CanvasRenderingContext2D, hem: Panel, phase: number) {
  if (phase <= 0 || phase >= 1) return
  const { w, h, original, free, result } = hem
  const gust = Math.sin(Math.PI * phase)
  // A travelling fold arrives later at the free edge. Sample the original on
  // every frame so the printed flowers and mountains follow the silk.
  for (let row = 0; row < h; row++) {
    const offset = 1.5 * hem.travel * gust * Math.sin(phase * Math.PI * 2.15 - .8 * row / h)
    for (let col = 0; col < w; col++) {
      const i = row * w + col
      if (!result.data[i * 4 + 3]) continue
      const sourceX = col - offset * free[i]
      const left = Math.max(0, Math.min(w - 2, Math.floor(sourceX)))
      const frac = sourceX - left, from = (row * w + left) * 4
      for (let c = 0; c < 3; c++) {
        const a = original[from + c]
        result.data[i * 4 + c] = a + frac * (original[from + 4 + c] - a)
      }
    }
  }
  hem.ctx.putImageData(result, 0, 0)
  ctx.save()
  ctx.globalAlpha *= Math.min(1, gust * 4)
  ctx.drawImage(hem.surface, hem.x, hem.y, hem.width, hem.height)
  ctx.restore()
}

export function paintBookendFabric(ctx: CanvasRenderingContext2D, shot: Bookend,
  progress: number, width: number, image: HTMLImageElement) {
  if (progress <= .06 || progress >= .91) return
  let panels = silk.get(image)
  if (!panels) {
    const [sako, mine] = hems[shot].map(hem => sampleHem(image, hem))
    if (!sako || !mine) return
    panels = [sako, mine]
    silk.set(image, panels)
  }
  ctx.save()
  const scale = width / 393
  ctx.scale(scale, scale)
  // On the path their clothes catch separate beats. On the terrace the
  // same breath reaches Mine a moment after Sako.
  paintHem(ctx, panels[0], between(progress, .06, .89))
  paintHem(ctx, panels[1], shot === 'valley-descent' ? between(progress, .21, .70) : between(progress, .10, .91))
  ctx.restore()
}
