import { between } from './sceneTransition'

// Take the horizon above the people in each chapter's opening portrait.
// The garden and the referee's platform look out on opposite sides of the valley.
const horizons: Record<number, { top: number; bottom: number; direction: number }> = {
  5: { top: .15, bottom: .291, direction: 1 },
  9: { top: .18, bottom: .36, direction: -1 },
  13: { top: .12, bottom: .269, direction: -1 },
  17: { top: .164, bottom: .31, direction: 1 },
}

export function attachChapterVista(scene: HTMLElement, id: number) {
  const horizon = horizons[id]
  if (!horizon) return
  const heading = scene.querySelector<HTMLElement>('.portrait-heading')
  const portrait = scene.querySelector<HTMLImageElement>('.scene-image')
  if (!heading || !portrait?.naturalWidth) return

  // Reuse the decoded plate. Even a tall, magnified title can only open a
  // window inside this band of sky. Figures below the ridge stay out of shot.
  const strip = document.createElement('span')
  strip.className = 'chapter-pan'
  const plate = document.createElement('img')
  plate.alt = ''
  plate.src = portrait.currentSrc
  const cropHeight = (horizon.bottom - horizon.top) * portrait.naturalHeight
  plate.style.setProperty('--ridge-aspect', String(portrait.naturalWidth / cropHeight))
  plate.style.transform = 'translate(-50%, -' + (horizon.top + horizon.bottom) * 50 + '%)'
  strip.append(plate)
  const frame = document.createElement('span')
  frame.className = 'chapter-vista'
  frame.setAttribute('aria-hidden', 'true')
  frame.append(strip)
  heading.prepend(frame)

  return {
    paint(progress: number) {
      const travel = between(progress, 0, .88)
      const x = horizon.direction * (travel - .5) * 15
      strip.style.transform = 'translateX(' + x.toFixed(2) + '%)'
      // The light opens on the distant ridge, then settles behind the title.
      frame.style.opacity = (.34 + .43 * between(progress, 0, .30) - .24 * between(progress, .57, 1)).toFixed(3)
    },
    stop() { frame.remove() },
  }
}
