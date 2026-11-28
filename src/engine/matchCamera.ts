import { between } from './sceneTransition'

// Each stop locates the crop within the painting's available margins. At
// scale 1 the full painting is visible, whatever the chosen point of view.
type Frame = readonly [time: number, scale: number, across: number, down: number]

function frames(name: string, point: number): readonly Frame[] | undefined {
  switch (name) {
    case 'face-to-face':
      // Mine asks from the right. Cross to Sako's reply, then let both settle.
      return [[0, 1.27, .66, .34], [.15, 1.27, .66, .34],
        [.46, 1.18, .35, .35], [.63, 1.18, .35, .35], [.91, 1, .5, .42]]
    case 'first-point':
      // A short push arrives with the first score; stay on Mine's reaction.
      return [[0, 1.025, .34, .49], [point - .16, 1.025, .34, .49],
        [point, 1.265, .77, .32], [.51, 1.265, .77, .32], [.86, 1.17, .66, .40]]
    case 'second-point':
      // First catch Mine, then cross the courtyard into Sako's long breath.
      return [[0, 1.12, .73, .41], [point, 1.245, .79, .69],
        [.20, 1.245, .79, .69], [.57, 1.155, .46, .52], [.72, 1.155, .46, .52],
        [.96, 1.11, .33, .46]]
    case 'remembered-dawn':
      // Give the practice and mountain exposures their original framing.
      // As the arena returns, the view rises from the river to Sako's face.
      return [[0, 1.035, .50, .34], [.44, 1.035, .50, .34],
        [point - .06, 1.12, .72, .61], [point, 1.12, .72, .61],
        [.87, 1.225, .39, .17]]
    case 'two-to-two':
      // Mine on one side, Sako on the other, then the balanced two-shot.
      return [[0, 1.25, .64, .42], [.12, 1.25, .64, .42],
        [.31, 1.19, .35, .36], [.36, 1.19, .35, .36],
        [point, 1.075, .5, .40], [.60, 1.075, .5, .40], [.93, 1, .5, .4]]
    case 'third-point':
      // Silence first. The judge's hand and both expressions share a frame
      // at the verdict, before the camera gives the courtyard back to them.
      return [[0, 1.06, .5, .43], [.25, 1.06, .5, .43],
        [point, 1.24, .5, .39], [.55, 1.24, .5, .39], [.90, 1.015, .5, .44]]
  }
}

export function matchCamera(name: string, point: number | undefined, focusX: number, focusY: number) {
  const path = frames(name, point ?? 0)
  if (!path) return
  // The existing CSS transform origin is the scene's reading focus. Express
  // each crop in that coordinate system, so all layers keep their registration.
  const stops = path.map(([time, scale, across, down]) => ({
    time, scale, x: 100 * (scale - 1) * (focusX - across), y: 100 * (scale - 1) * (focusY - down),
  }))
  return (progress: number) => {
    const next = stops.findIndex(frame => frame.time >= progress)
    const to = stops[next < 0 ? stops.length - 1 : next]
    const from = next > 0 ? stops[next - 1] : to
    const t = from === to ? 0 : between(progress, from.time, to.time)
    const x = from.x + (to.x - from.x) * t
    const y = from.y + (to.y - from.y) * t
    const scale = from.scale + (to.scale - from.scale) * t
    return 'translate(' + x.toFixed(3) + '%, ' + y.toFixed(3) + '%) scale(' + scale.toFixed(5) + ')'
  }
}
