// Pure rules for Discover and the app page (type-only imports, so node can test them).
import type { AppQuery, CatalogApp } from './types'

export interface DiscoverUi {
  order: string[]; off: string[] // shelves: the user's order, and the ones turned off
  hiddenApps: { slug: string; name: string }[]; hiddenDevs: { key: string; name: string }[]
  hideOwned: boolean; click: 'page' | 'get' | 'none'; games: boolean
  card?: { wide?: boolean; off?: string[]; wrap?: boolean } // how a card looks
  releases: { platform: boolean; unverified: boolean; blocked: boolean; latest?: boolean }
}
export const discoverDefaults: DiscoverUi = {
  order: [], off: [], hiddenApps: [], hiddenDevs: [], hideOwned: false, click: 'page', games: false,
  releases: { platform: true, unverified: true, blocked: false },
}

export interface Shelf { id: string; title: string; query: AppQuery }
const consoles: [string, string][] = [['n64', 'Nintendo 64'], ['snes', 'Super Nintendo'], ['gcn', 'GameCube'], ['ps1', 'PlayStation'], ['ps2', 'PlayStation 2'], ['gen', 'Genesis / Mega Drive']]
export const shelves: Shelf[] = [
  { id: 'runs', title: 'Runs well', query: { verdicts: 'runs', sort: 'rating' } },
  { id: 'updated', title: 'Just updated', query: { sort: 'updated' } },
  { id: 'new', title: 'New', query: { sort: 'added' } },
  { id: 'easy', title: 'Easy setup', query: { setup: 'easy', sort: 'rating' } },
  ...consoles.map(([id, title]) => ({ id, title, query: { consoles: id, sort: 'rating' as const } })),
]

// The user's order first; shelves added since keep their place at the end.
export const orderShelves = (order: string[]) => {
  const at = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length + shelves.findIndex(s => s.id === id) : i }
  return [...shelves].sort((a, b) => at(a.id) - at(b.id))
}

export function visible(apps: CatalogApp[], ui: Pick<DiscoverUi, 'hiddenApps' | 'hiddenDevs' | 'hideOwned'>, owned: (a: CatalogApp) => boolean) {
  const apart = new Set(ui.hiddenApps.map(a => a.slug)), devs = new Set(ui.hiddenDevs.map(d => d.key))
  return apps.filter(a => !apart.has(a.slug) && !devs.has(a.developer?.key ?? '') && !(ui.hideOwned && owned(a)))
}

// The newest release of each kind (verified, pre-release, unverified...), and the installed one. The list is newest first.
export function latestOfEach<T extends { state: string; prerelease: boolean; version: string }>(releases: T[], installed?: string) {
  const seen = new Set<string>()
  return releases.filter(r => {
    const kind = `${r.state} ${r.prerelease}`
    const first = !seen.has(kind)
    seen.add(kind)
    return first || r.version === installed
  })
}

// Ports of one game together, each group where its first port was. An app with no game stands alone.
export function groupByGame(apps: CatalogApp[]) {
  const groups = new Map<string, CatalogApp[]>()
  for (const a of apps) {
    const id = a.games?.[0]?.slug ?? `app:${a.slug}`
    if (!groups.get(id)?.push(a)) groups.set(id, [a])
  }
  return [...groups.values()]
}

// What the players said, as counts per tier. The catalog's "issues" counts minor and major together.
export function reportTiers(app: Pick<CatalogApp, 'reviewCount' | 'reportIssues' | 'reportMinor' | 'reportBroken'>) {
  const total = app.reviewCount ?? 0, issues = app.reportIssues ?? 0, broken = app.reportBroken ?? 0
  const minor = Math.min(app.reportMinor ?? 0, issues)
  return { total, runs: Math.max(0, total - issues - broken), minor, major: issues - minor, broken }
}
