import type { CSSProperties, ReactNode } from 'react'
import story from '../data/story.json'
import { chapters, chapterOpeners, type Scene } from '../data/edition'
import { portraitBeats } from '../engine/typographyReveal'
import { Panorama } from './Panorama'
import { MatchCut } from './MatchCut'

function Score({ points, scene }: { points: number[]; scene: Scene }) {
  const [sako, mine] = points
  const index = story.scenes.findIndex(page => page.id === scene.id)
  const previous = story.scenes[index - 1]?.score ?? [0, 0]
  const scorer = sako > previous[0] && mine === previous[1] ? 'Sako'
    : mine > previous[1] && sako === previous[0] ? 'Mine' : undefined
  const result = scene.effect === 'victory' ? 'final' : scorer && sako === mine ? 'level' : undefined
  return <div className="match-score" role="img" data-score={sako + '–' + mine} data-point={scorer} data-result={result}
    aria-label={'Score: Sako ' + sako + ', Mine ' + mine}
    aria-description={scorer && 'Point for ' + scorer + '.'}>
    <span className="score-side">Sako <b className={scorer === 'Sako' ? 'scored' : undefined}>{sako}</b></span>
    <span className="score-divider" aria-hidden="true">/</span>
    <span className="score-side"><b className={scorer === 'Mine' ? 'scored' : undefined}>{mine}</b> Mine</span>
  </div>
}

function BeatText({ part, effect, index }: { part: string; effect: string; index: number }) {
  const signature = effect === 'signature' && index === 1
  const closing = effect === 'ending' && index === 1
  const proportion = effect === 'reconcile' && index === 0
  // Keep the quotation whole for screen readers and selection. Preserve its
  // trailing space and attribution from the canonical text in the same node.
  if (proportion) {
    const end = part.indexOf('”') + 1
    return <span className="beat-text"><em>{part.slice(0, end)}</em>{part.slice(end)}</span>
  }
  if (closing) {
    const boundary = part.indexOf('. ')
    const sentences = boundary < 0 ? [part] : [part.slice(0, boundary + 2), part.slice(boundary + 2)]
    return <span className="beat-text"><em className="farewell-lines">
      {sentences.map((sentence, line) => <span key={line}>{sentence}</span>)}
    </em></span>
  }
  return <span className="beat-text">{signature ? <em>{part}</em> : part}</span>
}

export function ScenePage({ scene, art, closingSky, panoramaReady, matchReady, motion, staticBase }: {
  scene: Scene; art: ReactNode; closingSky?: string; panoramaReady?: boolean; matchReady?: boolean; motion?: boolean; staticBase?: string
}) {
  const chapter = chapters[scene.chapter - 1]
  const first = scene.id === 1
  const score = scene.score ?? (scene.effect === 'duel' ? [0, 0] : null)
  const [firstTitle, secondTitle] = story.title.split(', ')
  return <div className="portrait-story">
    {chapterOpeners.has(scene.id) && <header className="portrait-heading">
      <Panorama id={scene.id} near={panoramaReady} motion={motion} />
      <div className="chapter-line"><span className="rule" aria-hidden="true" />Chapter {chapter.numeral}
        {first && <><span className="chapter-dot" aria-hidden="true">·</span>{chapter.name}</>}</div>
      {first ? <>
        <h1>{firstTitle},{' '}<br /><em>{secondTitle}</em></h1>
        <p className="subtitle">{story.subtitle}</p>
      </> : <h2>{chapter.name}</h2>}
    </header>}
    {scene.id >= 13 && scene.id <= 17 && <MatchCut id={scene.id} staticBase={staticBase} near={!!matchReady} motion={!!motion} />}
    <p className="passage portrait-passage">{portraitBeats(scene).map((part, index) =>
      <span className="reading-beat" data-beat={index + 1} key={index}>
        {!index && art}
        {scene.effect === 'ending' && index === 1 && <span className="closing-horizon" aria-hidden="true"
          style={closingSky ? { '--closing-plate': 'url("' + closingSky + '")' } as CSSProperties : undefined} />}
        <BeatText part={part} effect={scene.effect} index={index} />
        {scene.effect === 'ending' && index === 0 && <Panorama id={20} near={panoramaReady} motion={motion} />}
      </span>)}</p>
    {score && <Score points={score} scene={scene} />}
    {scene.id === story.scenes.at(-1)?.id && <div className="portrait-end" aria-label="End of the story"><span /></div>}
  </div>
}
