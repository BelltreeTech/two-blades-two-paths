import { paintMatchAtmosphere } from './matchAtmosphere'
import { paintArenaExposure } from './arenaExposure'
import { artworkCache } from './artworkCache'
import { between } from './sceneTransition'

// Native coordinates on the 1024 × 1536 plate. The two pale hangings
// share the breeze in the gallery behind the competitors and the judge.
const plateWidth = 1024, plateHeight = 1536

function crop(image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const tile = image.ownerDocument.createElement('canvas')
  tile.width = w
  tile.height = h
  const ctx = tile.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  ctx.drawImage(image, x * image.naturalWidth / plateWidth, y * image.naturalHeight / plateHeight,
    w * image.naturalWidth / plateWidth, h * image.naturalHeight / plateHeight, 0, 0, w, h)
  return { x, y, w, h, tile, ctx, original: ctx.getImageData(0, 0, w, h).data }
}

function hanging(image: HTMLImageElement, left: boolean) {
  const panel = left ? crop(image, 362, 622, 88, 70) : crop(image, 608, 622, 69, 70)
  if (!panel) return
  const { x, y, w, h } = panel
  const weights = new Float32Array(w * h)
  for (let row = 0; row < h; row++) {
    const py = y + row
    // The tie loops and upper seam stay pinned. The free hem takes the
    // full breeze, which falls away just below its silhouette.
    const hem = between(py, 628, 667) * (1 - between(py, 677, 689))
    for (let col = 0; col < w; col++) {
      const px = x + col
      const free = Math.sin(Math.PI * between(col, 3, w - 5))
      // Stop short of the foreground wooden props crossing the fabric.
      const clearance = left ? 1111 - px - py : px - (596 + .72 * (py - 638))
      weights[row * w + col] = hem * free * between(clearance, 0, 8)
    }
  }
  return { ...panel, weights, shifted: panel.ctx.createImageData(w, h) }
}

function distantLight(image: HTMLImageElement, warm: boolean) {
  const patch = warm ? crop(image, 752, 263, 181, 96) : crop(image, 314, 365, 204, 65)
  if (!patch) return
  const { original, x, y, w, h } = patch
  const ink = patch.ctx.createImageData(w, h)
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const i = 4 * (row * w + col)
      const r = original[i], g = original[i + 1], b = original[i + 2]
      const px = x + col, py = y + row
      const edge = between(col, 0, 19) * (1 - between(col, w - 26, w)) *
        between(row, 0, 8) * (1 - between(row, h - 12, h))
      let strength: number
      if (warm) {
        // Trace the broken copper veins below the two mountain summits.
        const ridge = px < 858 ? 283 + (858 - px) * .52
          : px < 876 ? 282 + (px - 858) * .29 : 287 - (px - 876) * .41
        strength = between(py - ridge, 0, 7) * between(r - b, 26, 90) * between(g, 68, 145)
      } else {
        const mistLine = 384 + .135 * (px - 324)
        strength = (1 - between(Math.abs(py - mistLine), 5, 18)) *
          between(r, 80, 153) * between(b - r, 4, 38)
      }
      ink.data[i] = r + (warm ? 74 : 46)
      ink.data[i + 1] = g + (warm ? 50 : 62)
      ink.data[i + 2] = b + (warm ? 25 : 74)
      ink.data[i + 3] = 255 * edge * strength
    }
  }
  patch.ctx.putImageData(ink, 0, 0)
  return { tile: patch.tile, x, y }
}

function prepare(image: HTMLImageElement) {
  return {
    left: hanging(image, true), right: hanging(image, false),
    mist: distantLight(image, false), ridge: distantLight(image, true),
  }
}
const scenes = artworkCache<ReturnType<typeof prepare>>()

function stirHem(ctx: CanvasRenderingContext2D, panel: ReturnType<typeof hanging>, phase: number) {
  if (!panel || phase <= 0 || phase >= 1) return
  const { w, h, original, shifted, weights } = panel
  const gust = Math.sin(Math.PI * phase)
  if (gust < .003) return
  for (let x = 0; x < w; x++) {
    // A low pulse runs across the folds and eases back under gravity.
    const fold = 5.8 * phase - 3.7 * x / w
    const rise = -8.3 * gust * (.58 + .42 * Math.cos(fold))
    for (let y = 0; y < h; y++) {
      const pixel = y * w + x
      const shift = weights[pixel] * rise
      if (!weights[pixel]) continue
      const sourceY = Math.min(h - 1.001, y - shift)
      const row = Math.floor(sourceY), near = (row * w + x) * 4, mix = sourceY - row
      const dest = pixel * 4
      for (let c = 0; c < 3; c++) {
        const a = original[near + c]
        shifted.data[dest + c] = a + (original[near + 4 * w + c] - a) * mix
      }
      shifted.data[dest + 3] = 255 * Math.min(1, Math.abs(shift))
    }
  }
  panel.ctx.putImageData(shifted, 0, 0)
  ctx.drawImage(panel.tile, panel.x, panel.y)
}

export function paintFinalGreeting(ctx: CanvasRenderingContext2D, shot: string,
  progress: number, width: number, height: number, source?: HTMLImageElement): void {
  if (shot !== 'face-to-face' || progress <= .012 || progress >= .78 || !width || !height ||
      !source?.complete || !source.naturalWidth || !source.naturalHeight) return
  if (!scenes.has(source)) scenes.set(source, prepare(source))
  const scene = scenes.get(source)
  if (!scene) return
  paintArenaExposure(ctx, shot, progress, width, source)
  ctx.save()
  ctx.scale(width / plateWidth, height / plateHeight)
  if (scene.mist) {
    const breath = between(progress, .015, .64)
    ctx.globalAlpha = .73 * Math.sin(Math.PI * breath)
    ctx.drawImage(scene.mist.tile, scene.mist.x + 2 * breath, scene.mist.y)
  }
  if (scene.ridge) {
    ctx.globalAlpha = .75 * between(progress, .095, .38) * (1 - between(progress, .42, .76))
    ctx.drawImage(scene.ridge.tile, scene.ridge.x, scene.ridge.y)
  }
  ctx.globalAlpha = 1
  stirHem(ctx, scene.left, between(progress, .025, .58))
  stirHem(ctx, scene.right, between(progress, .14, .76))
  ctx.restore()
  paintMatchAtmosphere(ctx, shot, progress, width, height, source)
}
