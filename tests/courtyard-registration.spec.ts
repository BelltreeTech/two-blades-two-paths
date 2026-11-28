import { test } from './reader-harness'
import { checkRegisteredPaintings, type RegisteredPainting } from './registered-paintings'

const scenes: RegisteredPainting[] = [
  { id: 8, protectedAreas: [
    [91, 277, 20, 24], [278, 204, 25, 23], // Sako and Mine
    [168, 339, 12, 9], [217, 336, 13, 9], // their two extended hands
  ], cues: [
    { pose: .32, moving: [{ title: 'Sunlight in clouds above the ridge', box: [182, 180, 60, 42] }] },
    { pose: .56, moving: [{ title: 'Gap between the figures on the sunlit veranda', box: [196, 418, 42, 34] }] },
    { pose: .73, moving: [{ title: 'Leaf shadows along the stone walkway', box: [74, 583, 207, 51] }] },
  ] },
  { id: 9, protectedAreas: [
    [138, 283, 15, 17], [260, 312, 14, 15], // the two foreground profiles
    [363, 161, 18, 7], [373, 279, 3, 25], // big red banner fastener and post
    // Follow the sloping eave in front of the small red banner. A single
    // horizontal box here also contains its moving gold embroidery.
    [87.29, 254.05, 7.52, 1.13, 2.10], // illuminated lavender lip
    [87.29, 256.28, 7.52, 1.17, .75], // dark wood beneath
  ], cues: [
    { pose: .32, moving: [
      { title: 'Fold of the left red banner', box: [89, 267, 10, 17] },
      { title: 'Petal drifting from the cherry canopy', box: [56, 103, 76, 52] },
    ] },
    { pose: .53, moving: [{ title: 'Hanging cloth beneath the right rail', box: [367, 195, 16, 59] }] },
  ] },
]

test('light crosses the veranda and the courtyard cloth stirs with its fasteners and the figures still', async ({ page }) => {
  await checkRegisteredPaintings(page, scenes)
})
