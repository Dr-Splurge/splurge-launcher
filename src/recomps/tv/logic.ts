// Pure rules for TV mode (no imports, so node can test them).
export interface TvUi {
  start: 'auto' | 'always' | 'never' // auto: in Steam's Game Mode
  size: number // percent of what fits the screen; 0: automatic
  reduceMotion: boolean
  afterGet: 'stay' | 'downloads'
  tabs: { order: string[]; off: string[] } // console tabs
  pinned: string[] // library keys on Home
  other?: boolean // a tab of its own for apps without a console
  offer: boolean // offer TV mode when a controller is first used
}
export const tvDefaults: TvUi = { start: 'auto', size: 0, reduceMotion: false, afterGet: 'stay', tabs: { order: [], off: [] }, pinned: [], offer: true }
export const tvSizes = [0, 80, 90, 110, 120, 140, 160]

// The interface size in percent: 100 is made for 1280x800, larger screens grow with it.
export function tvScale(width: number, height: number, size = 0) {
  const fit = Math.min(Math.max(Math.min(width / 1280, height / 800), 0.8), 3)
  return Math.round(fit * (size ? Math.min(Math.max(size, 80), 160) : 100))
}

export type PadStyle = 'xbox' | 'playstation' | 'nintendo'
export function padStyle(id = ''): PadStyle {
  if (/054c|playstation|dualsense|dualshock|sony/i.test(id)) return 'playstation'
  if (/057e|nintendo|pro controller|joy-?con/i.test(id)) return 'nintendo'
  return 'xbox'
}

// What is printed on the button to press. `swap`: A and B are swapped in settings.
const face = { xbox: ['A', 'B', 'X', 'Y'], playstation: ['✕', '○', '□', '△'], nintendo: ['B', 'A', 'Y', 'X'] }
const shoulders = { xbox: ['LB', 'RB', 'LT', 'RT'], playstation: ['L1', 'R1', 'L2', 'R2'], nintendo: ['L', 'R', 'ZL', 'ZR'] }
export type Button = 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'LT' | 'RT' | 'Start'
export function buttonName(button: Button, style: PadStyle, swap = false) {
  if (button === 'Start') return style === 'nintendo' ? '+' : style === 'playstation' ? 'Options' : 'Menu'
  const i = ['A', 'B', 'X', 'Y'].indexOf(button)
  if (i >= 0) return face[style][swap && i < 2 ? 1 - i : i]
  return shoulders[style][['LB', 'RB', 'LT', 'RT'].indexOf(button)]
}

// Console tabs: the user's order first, then the rest by name; hidden ones left out.
export function consoleTabs(present: { id: string; name: string }[], tabs: TvUi['tabs']) {
  const at = (id: string) => { const i = tabs.order.indexOf(id); return i < 0 ? tabs.order.length : i }
  return present.filter(c => !tabs.off.includes(c.id)).sort((a, b) => at(a.id) - at(b.id) || a.name.localeCompare(b.name))
}

// Where the next or previous first letter starts in a list sorted by name.
export function letterJump(names: string[], at: number, by: 1 | -1) {
  const letter = (i: number) => names[i].replace(/^(the|a|an)\s+/i, '')[0]?.toUpperCase().replace(/[^A-Z]/, '#') ?? '#'
  if (!names.length) return 0
  let i = at
  while (i + by >= 0 && i + by < names.length && letter(i) === letter(at)) i += by
  if (by < 0) while (i > 0 && letter(i - 1) === letter(i)) i--
  return i
}
