// A scene keeps its image element while the reader releases its src. Tie
// sampled artwork to that warm reading window as well as to the DOM lifetime.
const stores: Pick<WeakMap<HTMLImageElement, unknown>, 'delete'>[] = []

export function artworkCache<T>() {
  const cache = new WeakMap<HTMLImageElement, T>()
  stores.push(cache)
  return cache
}

export function releaseArtwork(image: HTMLImageElement) {
  for (const cache of stores) cache.delete(image)
}
