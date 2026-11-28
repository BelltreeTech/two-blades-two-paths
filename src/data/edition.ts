import story from './story.json'

export type Scene = (typeof story.scenes)[number]
export const chapters = story.chapters
export const chapterOpeners = new Set(chapters.map((_, index) =>
  story.scenes.find(scene => scene.chapter === index + 1)!.id))

export function asset(path: string) {
  return import.meta.env.BASE_URL + path
}
