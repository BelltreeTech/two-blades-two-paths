import { test } from './reader-harness'
import { checkRegisteredPaintings, type RegisteredPainting } from './registered-paintings'

const conversations: RegisteredPainting[] = [
  { id: 12, referenceHeight: 589.5, protectedAreas: [
    [101, 153, 11, 17], [299, 172, 17, 15], [201, 262, 9, 11], // Sako, Mine and the judge
    [130, 296, 10, 8], [268, 304, 8, 8], // hands
    [199, 218, 6, 7], // centre of the crossed wooden props
    [147, 232, 16, 3], [238, 232, 16, 3], // rigid railing above the two cloths
  ], cues: [
    { pose: .26, moving: [{ title: 'Left white curtain behind Sako', box: [141, 246, 26, 16] }] },
    { pose: .40, moving: [
      { title: 'Right white curtain behind Mine', box: [237, 246, 17, 16] },
      { title: 'Mist in the valley behind Sako', box: [128, 143, 63, 16] },
    ] },
    { pose: .52, moving: [{ title: 'Sunlit ridge behind Mine', box: [293, 106, 58, 27] }] },
  ] },
  { id: 18, referenceHeight: 589.5, protectedAreas: [
    [136, 135, 18, 19], [263, 152, 20, 21], // both seated faces
    [124, 300, 11, 14], [256, 273, 11, 9], [333, 217, 9, 10], // resting and gripping hands
    [309, 230, 7, 4, -5], // the upper edge of the long wooden prop
    [200, 381, 8, 6], // darker wood below the illuminated edge
  ], cues: [
    { pose: .26, moving: [{ title: 'Pale flag in the empty courtyard', box: [324, 130, 17, 21] }] },
    { pose: .52, moving: [{ title: 'Lavender fold between the two figures', box: [166, 347, 29, 19] }] },
    { pose: .73, moving: [{ title: 'Light along the exposed wooden step', box: [168, 368, 34, 11] }] },
  ] },
]

test('the final greeting and the conversation after the match preserve the people while the courtyard quiets', async ({ page }) => {
  await checkRegisteredPaintings(page, conversations)
})

test('a loaded greeting plate supplies decoded colour to the curtain and valley samplers', async ({ page }) => {
  await page.addInitScript(() => {
    const ready = new WeakSet<HTMLImageElement>()
    const greeting = '[data-scene="12"] .scene-image'
    HTMLImageElement.prototype.decode = new Proxy(HTMLImageElement.prototype.decode, {
      apply(method, image: HTMLImageElement, args) {
        const decoded: Promise<void> = Reflect.apply(method, image, args)
        if (!image.matches(greeting)) return decoded
        return decoded.then(() => new Promise<void>(resolve => window.setTimeout(() => {
          ready.add(image)
          resolve()
        }, 64)))
      },
    })
    // A loaded async image can paint on the page before drawImage has its
    // pixels. An early read produces a transparent patch, which must never
    // become the permanent source for the moving white curtains or the mist.
    CanvasRenderingContext2D.prototype.drawImage = new Proxy(CanvasRenderingContext2D.prototype.drawImage, {
      apply(method, ctx: CanvasRenderingContext2D, args) {
        const image = args[0]
        if (image instanceof HTMLImageElement && image.matches(greeting) && !ready.has(image)) return
        return Reflect.apply(method, ctx, args)
      },
    })
  })
  await checkRegisteredPaintings(page, [conversations[0]])
})
