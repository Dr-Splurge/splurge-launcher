// Small pure rules of the window (no imports, so node can test them).

// ---- Controller rebinding. binds: slot -> the button on the pad that drives it. Always a swap, so nothing is lost.
export type Binds = Record<number, number>
export const padActions: [number, string][] = [
  [0, 'Select'], [1, 'Back'], [2, 'Extra action (X)'], [3, 'Search (Y)'], [4, 'Previous page'], [5, 'Next page'], [6, 'TV: jump back'], [7, 'TV: jump on'], [9, 'Menu (Start)'],
]
export const buttonNames = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'Left stick', 'Right stick']
const swapped = (i: number, swap: boolean) => (swap && i < 2 ? 1 - i : i)
// Which physical button does what the standard button `i` does.
export const padSource = (i: number, binds: Binds, swap = false) => { const slot = swapped(i, swap); return binds[slot] ?? slot }
export function rebind(binds: Binds, action: number, button: number, swap = false): Binds {
  const slot = swapped(action, swap), before = binds[slot] ?? slot
  const next: Binds = { ...binds, [slot]: button }
  for (let other = 0; other < buttonNames.length; other++) if (other !== slot && (binds[other] ?? other) === button) next[other] = before
  for (const k of Object.keys(next)) if (next[+k] === +k) delete next[+k]
  return next
}
export const remapButtons = <T>(buttons: readonly T[], binds: Binds, swap: boolean) => buttons.map((b, i) => buttons[padSource(i, binds, swap)] ?? b)

// ---- Releases: the installed version shows whatever the switches say.
export const releaseShown = (r: { state: string; version: string }, show: { unverified: boolean; blocked: boolean }, installed?: string) =>
  r.version === installed || ((show.unverified || r.state !== 'unverified') && (show.blocked || r.state !== 'blocked'))

// ---- Catalog tags the user sees. Console tags are never hidden.
export interface TagPrefs { hidden: string[]; per: Record<string, string[]>; known?: string[] } // known set: newer tags stay hidden
export function visibleTags(tags: string[], consoleWords: string[], prefs: TagPrefs, slug: string) {
  const consoles = new Set(consoleWords.map(w => w.toLowerCase()))
  return tags.filter(t => consoles.has(t.toLowerCase())
    || (!prefs.hidden.includes(t) && !prefs.per[slug]?.includes(t) && (!prefs.known || prefs.known.includes(t))))
}

// ---- Cropping: the part of a picture to keep. x and y are 0..1 (left/top to right/bottom), zoom is 1 or more.
export function cropRect(width: number, height: number, aspect: number, zoom: number, x: number, y: number) {
  const w = Math.min(width, height * aspect) / zoom, h = w / aspect
  return { x: (width - w) * x, y: (height - h) * y, width: w, height: h }
}
