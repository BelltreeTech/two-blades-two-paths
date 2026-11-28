import { between } from './sceneTransition'

type Flight = readonly [
  start: number,
  end: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  curl: number,
  size: number,
]
// Routes are in CSS pixels at 393px wide. The branches and the near paving
// occupy different depths; the nearest petals reach the edge of the lens.
const flights: Record<string, Flight[]> = {
  courtyard: [
    [0.035, 0.72, -20, 62, 289, 105, -30, 8.1],
    [0.11, 0.78, 68, 90, 189, 52, 18, 4.4],
    [0.165, 0.82, -32, 637, 244, 32, -36, 12.9],
    [0.285, 0.89, -14, 649, 166, 30, 17, 6.8],
  ],
  'tournament-speed': [
    [0.05, 0.53, -19, 74, 247, 96, -31, 8.2],
    [0.15, 0.68, 8, 117, 168, 50, 18, 5.1],
    [0.24, 0.76, 422, 635, -256, 33, -38, 11.7],
  ],
  'tournament-form': [
    [0.06, 0.76, 37, 23, 176, 71, -23, 6.7],
    [0.18, 0.82, 69, 34, 133, 74, 19, 3.4],
    [0.28, 0.91, 403, 525, -181, 35, -16, 8.2],
  ],
  'first-point': [
    [0.05, 0.47, -16, 51, 260, 67, -24, 5.2],
    [0.08, 0.59, -31, 569, 353, -36, -20, 10.8],
  ],
  'third-point': [
    [0.5, 0.93, -18, 61, 236, 93, -33, 8.7],
    [0.5, 0.98, 9, 534, 279, 31, -43, 14.3],
    [0.51, 0.94, 43, -11, 162, 148, -24, 11.6],
    [0.55, 0.97, 175, -17, 131, 157, 17, 6.2],
    [0.57, 0.99, -21, 92, 227, 55, 19, 4.7],
    [0.59, 0.98, 410, 548, -165, 35, -13, 6.5],
  ],
}

function leaf(ctx: CanvasRenderingContext2D, maple: boolean, turn: number) {
  ctx.beginPath()
  if (maple) {
    ctx.moveTo(-0.14, 0.86)
    ctx.lineTo(-0.85, 0.32)
    ctx.lineTo(-0.54, 0.24)
    ctx.lineTo(-1.08, -0.17)
    ctx.lineTo(-0.56, -0.1)
    ctx.lineTo(-0.78, -0.78)
    ctx.lineTo(-0.24, -0.41)
    ctx.lineTo(-0.09, -1.16)
    ctx.lineTo(0.14, -0.55)
    ctx.lineTo(0.65, -0.99)
    ctx.lineTo(0.49, -0.28)
    ctx.lineTo(0.98, -0.39)
    ctx.lineTo(0.6, 0.02)
    ctx.lineTo(0.89, 0.16)
    ctx.lineTo(0.3, 0.41)
    ctx.lineTo(0.44, 0.56)
    ctx.lineTo(0.02, 0.76)
  } else {
    ctx.moveTo(-0.12, 1.15)
    ctx.bezierCurveTo(-0.7, 0.55, -0.95, -0.3, -0.63, -0.83)
    ctx.quadraticCurveTo(-0.42, -1.19, -0.08, -0.8)
    ctx.quadraticCurveTo(0.28, -1.16, 0.55, -0.85)
    ctx.bezierCurveTo(0.93, -0.45, 0.61, 0.36, -0.12, 1.15)
  }
  ctx.closePath()
  const colour = ctx.createLinearGradient(-0.9, -0.7, 0.7, 0.6)
  colour.addColorStop(0, maple ? '#bd4e35' : '#d899b7')
  colour.addColorStop(0.49, maple ? '#e99c54' : '#f1bece')
  colour.addColorStop(0.74, maple ? (turn > 0 ? '#ffd189' : '#c27a56') : turn > 0 ? '#fff0e9' : '#e2b7d0')
  colour.addColorStop(1, maple ? '#aa653f' : '#c690b0')
  ctx.fillStyle = colour
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-0.12, 0.79)
  ctx.quadraticCurveTo(0.12, 0.1, -0.1, -0.62)
  ctx.strokeStyle = maple ? 'rgba(103,42,43,.49)' : 'rgba(154,87,133,.32)'
  ctx.lineWidth = 0.068
  ctx.stroke()
}

export function paintArenaWind(ctx: CanvasRenderingContext2D, shot: string, p: number, width: number) {
  const paths = flights[shot]
  if (!paths) return
  ctx.save()
  ctx.scale(width / 393, width / 393)
  for (const [i, [start, end, x, y, dx, dy, curl, size]] of paths.entries()) {
    const t = between(p, start, end)
    if (t <= 0 || t >= 1) continue
    const lift = Math.sin(Math.PI * t),
      roll = t * (i % 2 ? 7.8 : 6.1) + i * 0.91
    ctx.save()
    ctx.translate(x + dx * t + lift * Math.sin(t * 5 + i) * 11, y + dy * t + lift * curl)
    ctx.rotate((i % 2 ? -0.69 : 0.67) + t * (dx > 0 ? 2.6 : -2.1) + 0.36 * Math.sin(roll))
    ctx.scale(size * (0.22 + 0.78 * Math.abs(Math.cos(roll))), size * (0.74 + 0.35 * t))
    ctx.globalAlpha = Math.min(0.92, lift * 2.8)
    leaf(ctx, shot === 'tournament-speed', Math.cos(roll))
    ctx.restore()
  }
  ctx.restore()
}
