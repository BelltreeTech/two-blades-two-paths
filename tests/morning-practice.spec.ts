import { test } from './reader-harness'
import { checkRegisteredPaintings, type RegisteredPainting } from './registered-paintings'

const practice: RegisteredPainting[] = [
  { id: 2, protectedAreas: [
    [148, 145, 23, 27], [211, 323, 13, 10], [226, 310, 10, 12], // Sako’s face and hands
    [259, 389, 65, 4], // horizontal wooden rail below the stream
  ], cues: [
    { pose: .26, moving: [{ title: 'Foam below the far bridge', box: [308, 336, 27, 13] }] },
    { pose: .46, moving: [
      { title: 'Water at the middle ledge', box: [276, 357, 33, 17] },
      { title: 'Floral embroidery on Sako’s free sleeve', box: [92, 338, 43, 17] },
    ] },
    { pose: .65, moving: [{ title: 'Silver current near the railing', box: [267, 376, 49, 10] }] },
  ] },
  { id: 3, protectedAreas: [
    [131, 115, 26, 25], [306, 98, 22, 27], // both students’ faces
    [231, 198, 17, 10], [56, 319, 7, 10], [271, 318, 8, 10], // visible hands by Mine and his partner
    [114, 521, 16, 10], // Mine's front shoe against the dirt
  ], cues: [
    { pose: .30, moving: [{ title: 'Daylight through the maple', box: [39, 33, 29, 28] }] },
    { pose: .44, moving: [{ title: 'Gold mountain on Mine’s dark hem', box: [86, 354, 80, 54] }] },
    { pose: .62, moving: [{ title: 'Dust behind the moving foot', box: [168, 479, 70, 31] }] },
  ] },
]

test('the current runs through the dojo view and Mine’s morning light reaches embroidery and dust', async ({ page }) => {
  await checkRegisteredPaintings(page, practice)
})
