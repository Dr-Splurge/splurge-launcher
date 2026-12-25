// Pure library rules (type-only imports, so node can test them): smart filters, playlists, sorting, grouping, stacking.
import type { Entry, Game, LibraryFilter, Playlist } from './types'

export type SortId = 'recent' | 'played' | 'added' | 'installed' | 'updated' | 'playtime' | 'name' | 'game' | 'release' | 'rating' | 'installedFirst'
export type GroupId = 'none' | 'console' | 'maker' | 'genre'

export function verdictOf(app: Entry['app']) {
  const n = app?.reviewCount ?? 0
  if (!n) return ['unrated']
  const broken = app!.reportBroken ?? 0
  return broken * 2 > n ? ['broken'] : (broken + (app!.reportIssues ?? 0)) * 3 > n ? ['minor', 'major'] : ['runs']
}

// The same rule as matchesFilter in electron/recomps/checks.ts (that file needs node); tests compare the two.
export function matches(e: Entry, f: LibraryFilter) {
  const any = (want: string[] | undefined, have: (string | undefined)[] | undefined) =>
    !want?.length || want.some(w => have?.some(h => h?.toLowerCase() === w.toLowerCase()))
  const text = f.text?.trim().toLowerCase()
  return (!text || [e.name, e.app?.name, e.app?.projectName].some(n => n?.toLowerCase().includes(text)))
    && any(f.consoles, e.app?.consoles) && any(f.types, [e.app?.projectType]) && any(f.genres, e.app?.genres)
    && any(f.formats, e.app?.releaseFormats) && any(f.verdicts, verdictOf(e.app)) && any(f.platforms, e.app?.supportedOS) && any(f.tags, e.tags)
    && (f.installed === undefined || f.installed === !!e.installed)
    && (!f.managed || (f.managed === 'catalog') === (e.kind === 'catalog'))
}

// A playlist's library entries, in its own order.
export function members(p: Playlist, library: Entry[]): Entry[] {
  const byKey = new Map(library.map(e => [e.key, e]))
  const picked = p.keys.flatMap(k => byKey.get(k) ?? [])
  if (p.kind === 'smart') return [...picked, ...library.filter(e => !picked.includes(e) && matches(e, p.filter ?? {}))]
  if (p.kind === 'followed') return (p.items ?? []).flatMap(i => library.find(e => i.app && (e.key === i.app.catalogId || e.app?.slug === i.app.slug)) ?? [])
  return picked
}

// The catalog's `name` is usually the game; `projectName` is the port. A name the user chose wins.
export const portName = (e: Entry) => (e.app && e.name === e.app.name ? e.app.projectName : e.name)
export const gameName = (e: Entry) => e.app?.games?.[0]?.title ?? (e.app && e.app.name !== e.app.projectName ? e.app.name : '')

const bare = (s: string) => s.replace(/^(the|a|an)\s+/i, '')
const updatedAt = (e: Entry) => e.app?.lastReleaseAt ?? e.app?.verified?.releasedAt ?? e.installed?.releasedAt ?? 0
export function rating(e: Entry) {
  const n = e.app?.reviewCount ?? 0
  if (!n) return 0
  return (n - (e.app!.reportBroken ?? 0) - (e.app!.reportIssues ?? 0) / 2 + 1) / (n + 2) + n / 1e7
}

export function releaseTime(g?: Pick<Game, 'releaseDate' | 'year'>) {
  const d = g?.releaseDate
  const ms = typeof d === 'number' ? (Math.abs(d) < 1e11 ? d * 1000 : d) : d ? Date.parse(d) : NaN
  return Number.isFinite(ms) ? ms : g?.year ? Date.UTC(g.year, 0) : 0
}

// `desc`: the normal direction is newest or biggest first. `unknown` values (0 or '') go last either way.
export const sorts: Record<SortId, { label: string; desc?: boolean; of: (e: Entry, released: Record<string, number>) => number | string }> = {
  recent: { label: 'Recent', desc: true, of: e => Math.max(e.lastPlayed ?? 0, e.addedAt, e.installed?.installedAt ?? 0, updatedAt(e)) },
  played: { label: 'Recently played', desc: true, of: e => e.lastPlayed ?? 0 },
  added: { label: 'Added', desc: true, of: e => e.addedAt },
  installed: { label: 'Installed', desc: true, of: e => e.installed?.installedAt ?? 0 },
  updated: { label: 'Updated', desc: true, of: updatedAt },
  playtime: { label: 'Most played', desc: true, of: e => e.playMs ?? 0 },
  name: { label: 'Port name', of: e => bare(portName(e)) },
  game: { label: 'Game name', of: e => bare(gameName(e)) },
  release: { label: 'Game release date', of: (e, released) => released[e.app?.slug ?? ''] ?? 0 },
  rating: { label: 'Best rated', desc: true, of: rating },
  installedFirst: { label: 'Installed first', desc: true, of: e => (e.installed ? 1 : 0) },
}

export function sortEntries(list: Entry[], sort: SortId, reverse: boolean, released: Record<string, number> = {}) {
  const { desc, of } = sorts[sort]
  const sign = !!desc !== reverse ? -1 : 1
  const byName = (a: Entry, b: Entry) => bare(portName(a)).localeCompare(bare(portName(b)))
  return list.map(e => [of(e, released), e] as const).sort(([x, a], [y, b]) => {
    if (x === y) return byName(a, b)
    if (sort !== 'installedFirst' && (!x || !y)) return x ? -1 : 1
    return sign * (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number))
  }).map(([, e]) => e)
}

// Keeps the order given; an app sits under its first console, maker or genre only.
export function groupEntries<T>(list: T[], idOf: (item: T) => string | undefined, label: (id: string) => string, pinned: string) {
  const groups = new Map<string, T[]>()
  for (const item of list) {
    const id = idOf(item) ?? ''
    if (!groups.get(id)?.push(item)) groups.set(id, [item])
  }
  return [...groups].map(([id, items]) => ({ id, label: id ? label(id) : 'Other', items }))
    .sort((a, b) => Number(b.id === pinned) - Number(a.id === pinned) || Number(!a.id) - Number(!b.id) || a.label.localeCompare(b.label))
}

// Ports of the same game share a card; each stack sits where its first port was.
export function stackByGame(list: Entry[]) {
  const stacks = new Map<string, Entry[]>()
  for (const e of list) {
    const id = e.app?.games?.[0]?.id ?? e.app?.games?.[0]?.slug ?? e.key
    if (!stacks.get(id)?.push(e)) stacks.set(id, [e])
  }
  return [...stacks.values()]
}

// The port a stack plays: the last played, else installed, else best rated.
export const bestPort = (ports: Entry[]) => [...ports].sort((a, b) =>
  (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0) || Number(!!b.installed) - Number(!!a.installed) || rating(b) - rating(a))[0]
