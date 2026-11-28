import { memo, useEffect, useRef, useState } from 'react'
import { chapters, chapterOpeners, type Scene } from '../data/edition'
import { PortraitScene } from './PortraitScene'

export const SceneRenderer = memo(function SceneRenderer({ scene, current, motion, priority }: { scene: Scene; current: boolean; motion: boolean; priority: number | null | undefined }) {
  const ref = useRef<HTMLElement>(null)
  const first = scene.id === 1
  const [nearby, setNear] = useState(false)
  // Keep the current painting while entry priority hands off to prefetch.
  // The first observer delivery can come after the original has loaded.
  const near = priority === null ? current || nearby : priority === scene.id
  const [visible, setVisible] = useState(first)
  const chapter = chapters[scene.chapter - 1]
  const chapterOpener = chapterOpeners.has(scene.id)
  const counter = String(scene.id).padStart(2, '0')
  useEffect(() => {
    const node = ref.current!
    const prefetch = new IntersectionObserver(entries => setNear(entries[entries.length - 1].isIntersecting), { rootMargin: '1200px 0px' })
    const viewport = new IntersectionObserver(entries => setVisible(entries[entries.length - 1].isIntersecting))
    prefetch.observe(node)
    viewport.observe(node)
    return () => { prefetch.disconnect(); viewport.disconnect() }
  }, [])
  return (
    <section ref={ref} className={'scene portrait-scene' + (first ? ' opening' : '') + (chapterOpener ? ' chapter-opening' : '')}
      data-scene={scene.id} data-effect={scene.effect} data-animated={motion && visible} id={'scene-' + counter} aria-label={'Scene ' + scene.id + ', ' + scene.title + ', ' + chapter.name}>
      <PortraitScene scene={scene} current={current} near={near} animate={motion && visible} />
    </section>
  )
})
