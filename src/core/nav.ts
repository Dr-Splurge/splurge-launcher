// Where things are, for every bar and for the controller.
import { isRecomps } from '../recomps/nav'
export { recompsLinks } from '../recomps/nav'
export { isRecomps }

// Today's Games tabs, in LB / RB order (the old bar).
export const links = [
  { to: '/', label: 'Home' },
  { to: '/library', label: 'Library' },
  { to: '/mods', label: 'Mods' },
  { to: '/favorites', label: 'Favorites' },
  { to: '/collections', label: 'Collections' },
  { to: '/all', label: 'All Games' },
  { to: '/search', label: 'Search' },
  { to: '/categories', label: 'Categories' },
  { to: '/downloads', label: 'Downloads' },
  { to: '/settings', label: 'Settings' },
]

export const tabIndexFor = (path: string, tabs: { to: string }[] = links) =>
  Math.max(0, tabs.findIndex(l => (l.to === '/' ? path === '/' : path.startsWith(l.to))))

type Box = { left: number; right: number; top: number; bottom: number }

// The box that way from `from` which is nearest in height (then the closest one), or -1. For crossing to a side nav,
// where nothing need share a row.
export function across(from: Box, dir: 'left' | 'right', boxes: Box[]) {
  const x = (b: Box) => (b.left + b.right) / 2, y = (b: Box) => (b.top + b.bottom) / 2
  const ahead = boxes.map((b, i) => ({ i, up: Math.abs(y(b) - y(from)), far: (x(b) - x(from)) * (dir === 'right' ? 1 : -1) }))
    .filter(c => c.far > 1)
  return ahead.sort((a, b) => a.up - b.up || a.far - b.far)[0]?.i ?? -1
}

// The new looks' places. `match` lists every path (and its sub-paths) that belongs to one.
export type Place = { id: string; label: string; to: string; match: string[] }

const place = (id: string, label: string, to: string, ...also: string[]): Place => ({ id, label, to, match: [to, ...also] })

const sides = {
  games: [
    place('home', 'Home', '/'),
    place('library', 'Library', '/library', '/favorites', '/collections', '/game'),
    place('browse', 'Browse', '/browse', '/search', '/all', '/trending', '/categories', '/category', '/unified'),
    place('mods', 'Mods', '/mods'),
    place('downloads', 'Downloads', '/downloads'),
    place('settings', 'Settings', '/settings'),
  ],
  ports: [
    place('library', 'Library', '/recomps/library', '/recomps/app', '/recomps/game', '/recomps/developer'),
    place('discover', 'Discover', '/recomps/discover'),
    place('mods', 'Mods', '/recomps/mods'),
    place('downloads', 'Downloads', '/recomps/downloads'),
    place('settings', 'Settings', '/recomps/settings'),
  ],
}

export const places = (side: keyof typeof sides) => sides[side]

// Which place a path is in (undefined for a path that is in none).
export const placeFor = (side: keyof typeof sides, path: string) =>
  sides[side].find(p => p.match.some(m => path === m || (m !== '/' && path.startsWith(m + '/'))))

// Where LB (-1) and RB (1) go: the next place on this side, wrapping. A path in no place counts as the first.
export function stepPlace(path: string, step: 1 | -1) {
  const side = isRecomps(path) ? 'ports' : 'games', list = sides[side]
  const at = Math.max(0, list.indexOf(placeFor(side, path)!))
  return list[(at + step + list.length) % list.length].to
}
