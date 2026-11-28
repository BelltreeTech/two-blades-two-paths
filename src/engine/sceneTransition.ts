function progressWithin(value: number, start: number, end: number) {
  return Math.max(0, Math.min(1, (value - start) / (end - start)))
}

// Smoothly interpolate the lens and registered scene exposures over each shot.
export function between(value: number, start: number, end: number) {
  const t = progressWithin(value, start, end)
  return t * t * (3 - 2 * t)
}

// Ease the camera up to a constant tracking speed, then brake over the
// same distance. Both the position and its first derivative join smoothly.
export function steadyTravel(value: number, start: number, end: number) {
  const t = progressWithin(value, start, end)
  const ramp = .16
  const cruiseSpeed = 1 / (1 - ramp)
  const acceleration = cruiseSpeed / ramp
  if (t < ramp) return .5 * acceleration * t * t
  if (t > 1 - ramp) return 1 - .5 * acceleration * (1 - t) ** 2
  return (t - ramp / 2) * cruiseSpeed
}
