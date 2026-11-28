import story from './story.json'

// Camera travel is a percentage of the plate. A shot can hold its first pose
// or settle early while its foreground light continues through the last beat.
type Weather = 'opening' | 'tournament' | 'ending' | 'workshop' | 'garden' | 'challenge' | 'courtyard' | 'riverPractice' | 'sunPractice' | 'qualifyingCheers' | 'qualifyingBow' | 'finalGreeting' | 'afterMatch'
type Light = 'dawn' | 'moon' | 'sun' | 'lantern' | 'dusk' | 'joined'

interface Shot {
  name: string
  duration: number
  start: number
  end: number
  pan: [number, number]
  weather: Weather
  light: Light
  steadyTravel?: boolean
  hold?: number
  settle?: number
  memory?: number
  pointAt?: number
}

const shots: Shot[] = [
  { name: 'valley-descent', duration: 5000, start: 1.27, end: 1, pan: [1.4, 4.8], weather: 'opening', light: 'dawn' },
  { name: 'morning-form', duration: 4900, start: 1, end: 1.064, pan: [-1.45, -.3], weather: 'riverPractice', light: 'moon', hold: .055, settle: .94 },
  { name: 'morning-speed', duration: 3150, start: 1.19, end: 1, pan: [5.4, 1.4], weather: 'sunPractice', light: 'sun', hold: .025, settle: .51 },
  { name: 'workbench', duration: 4650, start: 1.01, end: 1.065, pan: [1.6, .75], weather: 'workshop', light: 'lantern' },
  { name: 'tea-garden', duration: 4600, start: 1.055, end: 1, pan: [.75, -1.25], weather: 'garden', light: 'dawn' },
  { name: 'one-of-a-kind', duration: 4700, start: 1, end: 1.035, pan: [0, -.35], weather: 'opening', light: 'moon', hold: .13, settle: .76 },
  { name: 'pond-answer', duration: 4450, start: 1.09, end: 1, pan: [-3.65, .3], weather: 'garden', light: 'moon' },
  // Finish the invitation looking toward Mine. The sun in the next
  // painting opens on the same horizontal sightline above the courtyard.
  { name: 'garden-challenge', duration: 3650, start: 1, end: 1.072, pan: [1.4, -1.5], weather: 'challenge', light: 'sun', hold: .04, settle: .78 },
  { name: 'courtyard', duration: 4900, start: 1.22, end: 1, pan: [-6.9, 4.3], weather: 'courtyard', light: 'dawn', hold: .045, settle: .76 },
  { name: 'tournament-speed', duration: 3400, start: 1, end: 1.105, pan: [-.95, -.7], weather: 'qualifyingCheers', light: 'sun', hold: .035, settle: .52 },
  { name: 'tournament-form', duration: 4950, start: 1.105, end: 1, pan: [1.05, .85], weather: 'qualifyingBow', light: 'moon', steadyTravel: true, hold: .03, settle: .96 },
  { name: 'face-to-face', duration: 4450, start: 1.032, end: 1, pan: [.15, -.24], weather: 'finalGreeting', light: 'joined', hold: .20, settle: .72 },
  { name: 'first-point', duration: 2700, start: 1.01, end: 1.14, pan: [-2.9, -.75], weather: 'tournament', light: 'sun', settle: .49, pointAt: .23 },
  { name: 'second-point', duration: 4300, start: 1, end: 1.055, pan: [.3, -.6], weather: 'tournament', light: 'dusk', hold: .15, pointAt: .095 },
  { name: 'remembered-dawn', duration: 4700, start: 1.04, end: 1, pan: [0, .75], weather: 'tournament', light: 'moon', memory: 2, pointAt: .64 },
  { name: 'two-to-two', duration: 4000, start: 1.035, end: 1, pan: [1, -.4], weather: 'tournament', light: 'joined', pointAt: .48 },
  { name: 'third-point', duration: 4900, start: 1.015, end: 1.095, pan: [.65, -.9], weather: 'tournament', light: 'dawn', hold: .25, settle: .78, pointAt: .42 },
  { name: 'after-the-match', duration: 4800, start: 1, end: 1.082, pan: [-.35, -1.1], weather: 'afterMatch', light: 'dusk', hold: .12, settle: .94 },
  { name: 'two-voices', duration: 4500, start: 1.035, end: 1.008, pan: [-.55, .4], weather: 'ending', light: 'joined' },
  { name: 'shared-morning', duration: 5000, start: 1.36, end: 1, pan: [1.1, -2.7], weather: 'ending', light: 'dawn' },
]

export const portraitDirections = Object.fromEntries(story.scenes.map((scene, index) => [
  scene.id, { ...shots[index], focus: scene.focus },
])) as Record<number, Shot & {focus: string}>
