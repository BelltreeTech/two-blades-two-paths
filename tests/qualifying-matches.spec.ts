import { test } from './reader-harness'
import { checkRegisteredPaintings, type RegisteredPainting } from './registered-paintings'

const matches: RegisteredPainting[] = [
  { id: 10, protectedAreas: [
    [72, 286, 12, 16], [157, 313, 16, 15], [318, 347, 14, 13], // Sako, Mine and the bowing student
    [201, 289, 8, 9], [91, 322, 8, 14], // Mine's raised fist and Sako’s applauding hands
    [249, 319, 5, 7], [251, 311, 4, 4], // judge's hand and wooden pivot below the fan paper
  ], cues: [
    { pose: .34, moving: [{ title: 'Paper of the judge’s raised fan', box: [239, 294, 29, 13] }] },
    { pose: .45, moving: [{ title: 'Sleeve of the applauding spectator behind the judge', box: [297, 318, 11, 13] }] },
    { pose: .65, moving: [{ title: 'Reflected light on the empty right floorboards', box: [286, 514, 51, 58] }] },
  ] },
  { id: 11, referenceHeight: 589.5, protectedAreas: [
    [118, 178, 14, 16], [209, 188, 13, 15], [153, 169, 13, 16], // the bowing pair and their judge
    [52, 307, 10, 12], [266, 308, 8, 11], // hands around the lowered wooden props
    [82, 421, 3, 6], [239.5, 425, 3, 9], // the long wood shapes against the sand
    [255, 487, 11, 5], // still ground just above the drifting petal
  ], cues: [
    { pose: .32, moving: [{ title: 'Blossoms at the tip of the upper cherry branch', box: [205, 30, 42, 24] }] },
    { pose: .51, moving: [{ title: 'Narrow bend of the valley river', box: [181, 148, 32, 10] }] },
    { pose: .65, moving: [{ title: 'Single pink petal above the earth', box: [244, 492, 31, 25] }] },
  ] },
]

test('the judge’s fan, reflected boards and quiet valley cues register to both qualifying portraits', async ({ page }) => {
  await checkRegisteredPaintings(page, matches)
})
