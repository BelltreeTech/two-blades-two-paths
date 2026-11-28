import type { Scene } from '../data/edition'

// The spaces at beat boundaries belong to the canonical passage.
export function portraitBeats(scene: Scene): string[] {
  return scene.beats
}

// The emphasis belongs to the reading position. A reader who stops at the art
// can still catch it later, and the words are fully visible in every frame.
export function observeEmphasis(section: HTMLElement) {
  const lines = section.querySelectorAll<HTMLElement>('.beat-text em, .match-score[data-point]')
  if (!lines.length) return
  const score = section.querySelector<HTMLElement>('.match-score[data-point]')
  const art = score && section.querySelector<HTMLElement>('.portrait-stage')
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.target !== art) entry.target.toggleAttribute('data-in-view',
        entry.isIntersecting && (entry.target !== score || entry.intersectionRatio >= .8))
    }
    if (score && art) {
      // A reader at the text can arrive after the painting has left the
      // screen. In this view the score has its own finite reading cue.
      const bounds = art.getBoundingClientRect()
      const viewport = window.visualViewport
      const top = viewport?.offsetTop ?? 0
      const height = viewport?.height ?? window.innerHeight
      const visible = Math.min(top + height, bounds.bottom) - Math.max(top, bounds.top)
      const focus = parseFloat(getComputedStyle(art).getPropertyValue('--focus').trim().split(/\s+/)[1]) / 100
      const subject = bounds.top + bounds.height * focus
      score.toggleAttribute('data-score-alone', visible < .48 * Math.min(height, bounds.height) ||
        subject < top || subject > top + height)
    }
  }, { rootMargin: art ? '-12px 0px 0px' : '0px', threshold: art ? [0, .15, .48, .8, 1] : .15 })
  if (art) observer.observe(art)
  lines.forEach(line => observer.observe(line))
  return () => {
    observer.disconnect()
    score?.removeAttribute('data-score-alone')
    lines.forEach(line => line.removeAttribute('data-in-view'))
  }
}
