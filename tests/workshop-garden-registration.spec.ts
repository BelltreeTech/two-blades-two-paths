import { test } from './reader-harness'
import { checkRegisteredPaintings, type RegisteredPainting } from './registered-paintings'

const shots: RegisteredPainting[] = [
  { id: 4, protectedAreas: [[144, 201, 25, 24], [268, 311, 28, 26]], cues: [
    { pose: .34, moving: [{ title: 'Sako’s model wing', box: [201, 221, 36, 34] }] },
    { pose: .66, moving: [{ title: 'Mine’s model and tool', box: [275, 402, 31, 30] }] },
  ] },
  { id: 5, protectedAreas: [[110, 237, 19, 24], [282, 273, 20, 23]], cues: [
    { pose: .50, moving: [
      { title: 'Sako’s cup', box: [120, 382, 22, 30] },
      { title: 'Mine’s cup', box: [298, 342, 20, 44] },
      { title: 'Open pond behind the conversation', box: [177, 320, 30, 41] },
    ] },
  ] },
  { id: 7, protectedAreas: [[91, 269, 19, 25], [294, 326, 16, 18]], cues: [
    { pose: .49, moving: [
      { title: 'Sako’s cup on the low table', box: [166, 432, 19, 39] },
      { title: 'Mine’s cup on the low table', box: [241, 443, 19, 29] },
      { title: 'Reflection between the two figures', box: [188, 330, 60, 65] },
    ] },
  ] },
]

test('the wing, tool, tea and pond move on their painted subjects while both faces stay clear', async ({ page }) => {
  await checkRegisteredPaintings(page, shots)
})
