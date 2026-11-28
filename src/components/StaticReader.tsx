import type { CSSProperties } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import story from '../data/story.json'
import { chapterOpeners } from '../data/edition'
import { ReadingHeader } from './ReadingHeader'
import { ScenePage } from './ScenePage'

// Only the Vite HTML transform imports this module. React escapes the same
// canonical text and alt strings as the interactive reader.
export function renderStaticReader(base: string) {
  return renderToStaticMarkup(<><ReadingHeader total={story.scenes.length} icon={base + 'paths.svg'} />
    <main className="portrait-reader" aria-label={story.title}>
    {story.scenes.map(scene => {
      const first = scene.id === 1
      const { image, width, height } = scene.portrait
      return <section key={scene.id} id={'scene-' + String(scene.id).padStart(2, '0')}
        aria-label={scene.title} data-scene={scene.id} data-effect={scene.effect}
        className={'scene portrait-scene' + (first ? ' opening' : '') + (chapterOpeners.has(scene.id) ? ' chapter-opening' : '')}>
        <ScenePage scene={scene} staticBase={base} art={<span className="portrait-stage"
          style={{ '--portrait-ratio': width / height } as CSSProperties}>
          <img className="scene-image" src={base + image} data-preview={base + scene.portrait.preview}
            data-atmosphere={base + 'atmosphere/' + String(scene.id).padStart(2, '0') + '.webp'} width={width} height={height} alt={scene.alt} loading="lazy" />
        </span>} />
      </section>
    })}
  </main></>)
}
