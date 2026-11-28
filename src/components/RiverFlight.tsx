import { asset } from '../data/edition'
import { between } from '../engine/sceneTransition'

// One three-pose painted bird is projected at three distances. The near
// bird catches up with the two ahead of it as all three turn into the light.
const flights = [
  { delay: .02, end: .86, span: 3.8, lift: 3.3, phase: .12 },
  { delay: .12, end: .95, span: 5.2, lift: 6.0, phase: .57 },
  { delay: .23, end: .98, span: 7.6, lift: 8.3, phase: .29 },
]

export function RiverFlight() {
  return <span className="river-flight" aria-hidden="true">{flights.map((bird, i) =>
    <span className="river-flight-path" key={i}><i style={{
      width: bird.span + '%', backgroundImage: 'url("' + asset('cinema/river-egrets.webp') + '")',
    }} /></span>
  )}</span>
}

export function bindRiverFlight(stage: HTMLElement, farewell: boolean) {
  const tracks = Array.from(stage.querySelectorAll<HTMLElement>('.river-flight-path'))
  if (!tracks.length) return
  const birds = tracks.map(el => el.firstElementChild as HTMLElement)
  return (progress: number) => {
    flights.forEach((bird, i) => {
      const t = Math.max(0, Math.min(1, (progress - bird.delay) / (bird.end - bird.delay)))
      const rise = Math.sin(t * Math.PI)
      const x = -9 + 113 * t
      const y = (farewell ? 37 : 34.5) + i * (farewell ? 3.3 : 1.5) - bird.lift * rise - t * (farewell ? 8 : 2)
      const cycle = (t * (4.1 + i * .43) + bird.phase) % 1
      // A full downstroke followed by a glide. Keep the drawn eye and beak
      // aligned across cells, so only the wings change silhouette.
      const wing = cycle < .22 ? 0 : cycle < .34 || cycle > .57 ? 1 : 2
      const track = tracks[i]
      track.style.transform = 'translate(' + x.toFixed(2) + '%, ' + y.toFixed(2) + '%)'
      track.style.opacity = (between(t, 0, .08) * (1 - between(t, .87, 1)) * (.72 + i * .10)).toFixed(3)
      birds[i].style.backgroundPositionX = (wing * 50) + '%'
    })
  }
}
