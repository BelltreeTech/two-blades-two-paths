import { test } from './reader-harness'
import { checkRegisteredPaintings } from './registered-paintings'

test('the last breeze opens the valley in layers while the seated faces and terrace remain still', async ({ page }) => {
  await checkRegisteredPaintings(page, [
    {
      id: 18, referenceHeight: 589.5,
      protectedAreas: [[136, 135, 18, 19], [263, 152, 20, 21], [124, 300, 11, 14]],
      cues: [{ pose: .24, moving: [
        { title: 'The anchored spray bows over the empty courtyard', box: [148, 49, 34, 29] },
        { title: 'The breeze passes through the gap beyond the heads', box: [183, 106, 32, 11] },
      ] }],
    },
    {
      id: 19, referenceHeight: 589.5,
      protectedAreas: [[121, 171, 10, 11], [294, 194, 12, 11], [181, 246, 13, 7]],
      cues: [
        { pose: .24, moving: [{ title: 'The cherry spray lifts above Sako', box: [126, 55, 29, 23] }] },
        { pose: .56, moving: [{ title: 'Copper light passes across the high clouds behind Mine', box: [246, 92, 66, 16] }] },
      ],
    },
    {
      id: 20, referenceHeight: 524,
      protectedAreas: [[121, 260, 22, 24], [253, 266, 25, 23], [175, 230, 31, 6], [164, 357, 67, 6]],
      cues: [
        { pose: .45, moving: [
          { title: 'Sunlight emerges through the left bank of mist', box: [118, 155, 43, 25] },
          { title: 'The right bank moves below the far ridge', box: [270, 179, 51, 18] },
        ] },
        { pose: .64, moving: [{ title: 'A near blossom passes the frame beside the temple', box: [23, 155, 12, 33] }] },
      ],
    },
  ])
})
