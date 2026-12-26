// Catalog reads added in phase 2: one game, a developer, a shared list. Same cache and rules as api.ts.
import type { CatalogApp, Fetched, FollowedItem, Game } from '../../src/recomps/types'
import { slugPath, toApp } from './api'
import { isHttpUrl } from './logic'
import { createCache } from './net'

const BASE = 'https://api.quiverlauncher.com/api/v1'
const str = (v: unknown) => typeof v === 'string' ? v : undefined
const num = (v: unknown) => Number.isFinite(v) ? v as number : undefined
const link = (v: unknown) => isHttpUrl(v) ? v : undefined
const strings = (v: unknown) => Array.isArray(v) ? v.filter(x => typeof x === 'string') as string[] : undefined
const list = (v: unknown): any[] => Array.isArray(v) ? v : []

function toGame(g: any): Game {
  if (!str(g?.id) || !str(g.slug)) throw new Error('The catalog sent a game it could not describe.')
  const art = g.libraryArt
  return {
    id: g.id, slug: g.slug, title: str(g.title) || g.slug, year: num(g.year), releaseDate: num(g.releaseDate) ?? str(g.releaseDate), description: str(g.description), artwork: link(g.artwork),
    libraryArt: art && { capsule: link(art.capsule), header: link(art.header), hero: link(art.hero), logo: link(art.logo) },
    originalSystems: strings(g.originalSystems), genres: strings(g.genres), developers: strings(g.developers), publishers: strings(g.publishers), gameModes: strings(g.gameModes),
    igdbRating: num(g.igdbRating), igdbRatingCount: num(g.igdbRatingCount), igdbUrl: link(g.igdbUrl),
  }
}

export interface SharedList { slug: string; name: string; description?: string; owner?: string; items: FollowedItem[]; unavailable: number }

export function createExtra(cacheDir: string, headers: Record<string, string>) {
  const get = createCache(cacheDir, headers)
  async function fetched<T>(route: string, map: (v: any) => T): Promise<Fetched<T>> {
    const r = await get(BASE + route)
    return { data: map(r.data), stale: r.stale }
  }
  const name = (s: unknown) => slugPath(s).slice('/apps/'.length) // validates
  return {
    game: (slug: string) => fetched(`/games/${name(slug)}`, v => ({ game: toGame(v?.game), apps: list(v?.entries).map(toApp).filter(Boolean) as CatalogApp[] })),
    developer: (key: string) => fetched<Record<string, unknown>>(`/developers/${name(key)}`, v => ({
      key: str(v?.key) ?? key, name: str(v?.name) ?? key, bio: str(v?.bio), avatar: link(v?.avatar), verified: v?.verified === true, followers: num(v?.followers),
      links: list(v?.links).flatMap(l => link(l?.url) ? [{ label: str(l.label) ?? l.url, url: l.url }] : []),
      trusted: v?.trusted ? { at: num(v.trusted.at), note: str(v.trusted.note) } : undefined,
      codeHost: v?.codeHost ? { host: str(v.codeHost.host), login: str(v.codeHost.login), url: link(v.codeHost.url) } : undefined,
    })),
    list: (slug: string) => fetched<SharedList>(`/lists/${name(slug)}`, v => {
      if (!str(v?.name)) throw new Error('The catalog sent a list it could not describe.')
      const items = list(v.items).slice(0, 500).flatMap((i): FollowedItem[] => {
        if (i?.kind === 'entry') { const app = toApp(i.entry); return app ? [{ app }] : [] }
        const c = i?.custom
        if (i?.kind !== 'custom' || !str(c?.repository) || !str(c.provider)) return []
        return [{ custom: { provider: c.provider, repository: c.repository, name: str(c.name) || c.repository, assetFilter: str(c.assetFilter) }, url: link(i.url) }]
      })
      return { slug, name: v.name.slice(0, 100), description: str(v.description)?.slice(0, 1000), owner: str(v.owner?.name), items, unavailable: num(v.unavailable) ?? 0 }
    }),
  }
}
export type Extra = ReturnType<typeof createExtra>
