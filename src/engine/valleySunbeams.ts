// Shafts fan out from one gap in the trees. An uneven row of separately
// moving cloud openings breaks the beam into broad light and shade.
let volume: HTMLCanvasElement | undefined

function sunlight(owner: Document) {
  if (volume) return volume
  const tile = owner.createElement('canvas')
  tile.width = 256
  tile.height = 128
  const context = tile.getContext('2d')
  if (!context) return
  const image = context.createImageData(tile.width, tile.height)
  for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++) {
    const u = (x + .5) / tile.width, v = (2 * (y + .5) / tile.height - 1) / (.06 + .94 * u)
    const lanes = .83 * Math.exp(-((v + .47) ** 2) / .025) + .59 * Math.exp(-((v + .05) ** 2) / .008)
      + .84 * Math.exp(-((v - .26) ** 2) / .039) + .42 * Math.exp(-((v - .66) ** 2) / .014)
    const dust = .83 + .17 * Math.sin(9 * u + 4 * v + Math.sin(v * 5))
    const i = (y * tile.width + x) * 4
    image.data[i] = 255
    image.data[i + 1] = 209 + 15 * Math.max(0, 1 - Math.abs(v))
    image.data[i + 2] = 148 + 29 * Math.max(0, 1 - Math.abs(v))
    image.data[i + 3] = 255 * Math.sin(Math.PI * u) ** .59 * lanes * dust
  }
  context.putImageData(image, 0, 0)
  return volume = tile
}

export function beamFan(ctx: CanvasRenderingContext2D, x: number, y: number, length: number,
  halfWidth: number, angle: number, strength: number) {
  if (strength < .004) return
  const tile = sunlight(ctx.canvas.ownerDocument)
  if (!tile) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.globalAlpha *= strength
  ctx.drawImage(tile, 0, -halfWidth, length, halfWidth * 2)
  ctx.restore()
}
