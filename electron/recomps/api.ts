// The public catalog (GET only). Everything from it is untrusted: only fields of the right type get through.
import type { AppDetail, AppQuery, CatalogApp, Facets, Fetched, Game, Page, Release, Review } from '../../src/recomps/types'
import type { Offers } from './logic'
import { createCache, HttpError } from './net'

const BASE = 'https://api.quiverlauncher.com/api/v1'
const DAY = 24 * 60 * 60_000

// A shape: 's' string, 'n' number, 'b' boolean, 'u' string or number, [shape] list, {..} object.
type Shape = 's' | 'n' | 'b' | 'u' | [Shape] | { [k: string]: Shape }
function clean(v: any, shape: Shape): any {
  if (typeof shape === 'string') {
    const t = typeof v
    return (shape === 's' ? t === 'string' : shape === 'n' ? Number.isFinite(v) : shape === 'b' ? t === 'boolean' : t === 'string' || t === 'number') ? v : undefined
  }
  if (Array.isArray(shape)) return Array.isArray(v) ? v.map(x => clean(x, shape[0])).filter(x => x !== undefined) : undefined
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const out: any = {}
  for (const k in shape) {
    const c = clean(v[k], shape[k])
    if (c !== undefined) out[k] = c
  }
  return out
}

const strings: Shape = ['s']
const byOs: Shape = { windows: strings, linux: strings, macos: strings }
const art: Shape = { capsule: 's', header: 's', hero: 's', logo: 's' }
const launcher: Shape = {
  folderName: 's', filesToAdd: strings, releaseAssetFilter: 's',
  setupFiles: [{ id: 's', label: 's', prompt: 's', required: 'b', kind: 's', destination: 's', root: 's', flag: 's', positional: 'b', env: 's', contains: strings, extensions: strings, accepted: [{ algo: 's', value: 's', label: 's' }], portInput: 's', crc32: [{ value: 's', size: 'n', label: 's' }] }],
  preferredExecutables: byOs, modSources: [{ name: 's', url: 's' }],
  mods: { path: 's', layout: 's', sources: [{ provider: 's', sourceUrl: 's' }] },
  saves: { locations: [{ root: 's', path: 's', os: strings, kind: 's' }], crossPlatform: 'b' },
}
const developer: Shape = { key: 's', name: 's' }
const verified: Shape = { version: 's', releasedAt: 'n', prerelease: 'b', pinned: 'b', rolling: 'b' }
const appShape: Shape = {
  id: 's', catalogId: 's', slug: 's', name: 's', projectName: 's', description: 's', projectType: 's', aiLevel: 's', tags: strings, genres: strings, consoles: strings, makers: strings,
  basedOn: { console: 's', edition: 's' }, games: [{ id: 's', slug: 's', title: 's', art: 's' }], artwork: 's', libraryArt: art, launcher, developer, supportedOS: strings, releaseFormats: strings,
  recommended: 'n', reviewCount: 'n', reportIssues: 'n', reportMinor: 'n', reportBroken: 'n', addedAt: 'n', changedAt: 'n', lastReleaseAt: 'n', lastReleaseVersion: 's', verified, verifiedPrerelease: verified,
}
const gameShape: Shape = {
  id: 's', slug: 's', title: 's', year: 'n', releaseDate: 'u', description: 's', artwork: 's', libraryArt: art, originalSystems: strings, genres: strings, developers: strings, publishers: strings, gameModes: strings,
  igdbRating: 'n', igdbRatingCount: 'n', igdbUrl: 's', art: 's', apps: 'n' as Shape,
}
const scan: Shape = { verdict: 's', reason: 's', url: 's' }
const asset: Shape = { id: 's', url: 's', filename: 's', os: 's', architecture: 's', format: 's', size: 'n', checksum: 's', unverifiedChecksum: 's', checkEndsAt: 'n', scan }
const releaseShape: Shape = { releaseId: 's', version: 's', releasedAt: 'n', notes: 's', prerelease: 'b', state: 's', reasons: strings, checkEndsAt: 'n', scan, rolling: 'b', assets: [asset], otherAssets: [asset], installationOverride: launcher, upstreamUrl: 's' }
const reviewShape: Shape = {
  id: 's', author: 's', avatar: 's', version: 's', result: 's', tier: 's', body: 's', platform: 's', createdAt: 'n', replies: [{ id: 's', author: 's', body: 's', createdAt: 'n' }],
  fixed: { version: 's', at: 'n' }, disputed: 'b', specs: { osVersion: 's', cpu: 's', gpu: 's', ramGb: 'n' },
}

export function toApp(v: any): CatalogApp | null {
  const a = clean(v, appShape)
  if (!a?.id || !a.slug) return null
  return { ...a, catalogId: a.catalogId || a.id, name: a.name || a.slug, projectName: a.projectName || a.name || a.slug }
}
// The /games list names things differently: no id, `art`, and `apps` for how many there are.
function toGame(v: any) {
  const g = clean(v, gameShape)
  if (!g?.slug) return null
  const { art, apps, ...rest } = g
  return { ...rest, id: g.id || g.slug, title: g.title || g.slug, artwork: g.artwork ?? art, ...(typeof apps === 'number' ? { appCount: apps } : {}) }
}
const toAsset = (a: any) => a.id && a.url && a.filename ? { os: 'unknown', architecture: 'unknown', format: '', size: 0, ...a } : null
function toRelease(v: any): Release | null {
  const r = clean(v, releaseShape)
  if (!r?.releaseId) return null
  return {
    releasedAt: 0, prerelease: false, ...r, version: r.version || r.releaseId,
    state: r.state === 'verified' || r.state === 'blocked' ? r.state : 'unverified',
    assets: (r.assets ?? []).map(toAsset).filter(Boolean), otherAssets: r.otherAssets?.map(toAsset).filter(Boolean),
  }
}
// A newer release still being checked; its files come only when it may already be installed.
function toChecking(v: any) {
  const c = clean(v, { version: 's', releasedAt: 'n', checkEndsAt: 'n', reasons: strings, earlyAccess: 'b', prerelease: 'b' })
  if (!c?.version) return undefined
  const r = c.earlyAccess ? toRelease({ version: c.version, ...v.release }) : null
  return { releasedAt: 0, ...c, earlyAccess: !!c.earlyAccess, release: r ? { releaseId: r.releaseId, version: r.version, assets: r.assets, installationOverride: r.installationOverride } : undefined }
}
const toReview = (v: any): Review | null => { const r = clean(v, reviewShape); return r?.id ? { author: '', createdAt: 0, result: 'issues', ...r } : null }
const page = <T>(v: any, item: (x: any) => T | null): Page<T> => ({
  items: (Array.isArray(v?.items) ? v.items : []).map(item).filter(Boolean) as T[],
  nextCursor: typeof v?.nextCursor === 'string' ? v.nextCursor : null,
  isDone: v?.isDone !== false || typeof v?.nextCursor !== 'string',
})

export function slugPath(slug: unknown) {
  if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,200}$/i.test(slug)) throw new Error('Not a valid app name.')
  return `/apps/${encodeURIComponent(slug)}`
}
function cursorPair(cursor: unknown): [string, string][] {
  if (cursor === undefined || cursor === null || cursor === '') return []
  if (typeof cursor !== 'string' || cursor.length > 2000 || /[\x00-\x1f]/.test(cursor)) throw new Error('Not a valid page marker.')
  return [['cursor', cursor]]
}
const query = (pairs: [string, string][]) => pairs.length ? '?' + pairs.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&') : ''

const LISTS = ['search', 'consoles', 'makers', 'platforms', 'projectTypes', 'genres', 'formats', 'verdicts', 'setup', 'ai', 'developer', 'hideDevelopers'] as const

export function createApi(cacheDir: string, headers: Record<string, string>) {
  const get = createCache(cacheDir, headers)
  async function fetched<T>(path: string, map: (v: any) => T, minFresh?: number, oldFirst?: boolean): Promise<Fetched<T>> {
    const r = await get(BASE + path, minFresh, oldFirst)
    return { data: map(r.data), stale: r.stale, ...(r.old ? { old: true } : {}) }
  }
  return {
    apps(q: AppQuery = {}, oldFirst = false) {
      const pairs: [string, string][] = []
      for (const k of LISTS) if (typeof q[k] === 'string' && q[k]) pairs.push([k, q[k]!.slice(0, 500)])
      if (['added', 'updated', 'rating', 'name'].includes(q.sort!)) pairs.push(['sort', q.sort!])
      if (Number.isInteger(q.limit)) pairs.push(['limit', String(Math.min(Math.max(q.limit!, 1), 100))])
      return fetched('/apps' + query([...pairs, ...cursorPair(q.cursor)]), v => page(v, toApp), undefined, oldFirst)
    },
    games(search: string) {
      const s = String(search ?? '').slice(0, 200)
      return fetched('/games' + query(s ? [['search', s]] : []), v => page<Game & { appCount?: number }>(v, toGame))
    },
    facets: () => fetched<Facets>('/facets', v => ({
      total: clean(v?.total, 'n'), projectTypes: Array.isArray(v?.projectTypes) ? v.projectTypes : [], operatingSystems: Array.isArray(v?.operatingSystems) ? v.operatingSystems : [],
      consoles: (clean(v?.consoles, [{ id: 's', name: 's', brand: 's' }]) ?? []).filter((c: any) => c.id),
    }), DAY),
    app(slug: string) {
      return fetched<AppDetail>(slugPath(slug), v => {
        const entry = toApp(v?.entry)
        if (!entry) throw new Error('The catalog sent an app it could not describe.')
        return {
          entry,
          project: clean(v.project, { provider: 's', host: 's', repository: 's', website: 's' }),
          games: (Array.isArray(v.games) ? v.games : []).map(toGame).filter(Boolean),
          checking: toChecking(v.checking),
          withdrawn: clean(v.withdrawn, [{ version: 's', reason: 's', at: 'n' }]),
          developerBadges: clean(v.developerBadges, { trusted: 'b', verified: 'b' }),
        }
      })
    },
    async readme(slug: string) {
      try {
        const r = await fetched(slugPath(slug) + '/readme', v => clean(v, { markdown: 's', rawBase: 's', htmlBase: 's' }))
        return r.data?.markdown ? r : null
      } catch (e) {
        if (e instanceof HttpError && e.status === 404) return null
        throw e
      }
    },
    releases: (slug: string, cursor?: string) => fetched(slugPath(slug) + '/release-history' + query(cursorPair(cursor)), v => page(v, toRelease)),
    reviews: (slug: string, cursor?: string) => fetched(slugPath(slug) + '/reviews' + query(cursorPair(cursor)), v => page(v, toReview)),
    // The port's own setup file, as text.
    setupFile: (slug: string) => fetched(slugPath(slug) + '/setup-file', v => typeof v?.text === 'string' ? v.text as string : ''),
    releaseStatus: (cursor?: string) => fetched('/release-status' + query([['limit', '100'], ...cursorPair(cursor)]), v => page(v, (x: any) => {
      const s = clean(x, { id: 's', catalogId: 's', slug: 's', verified, verifiedPrerelease: verified, checking: { version: 's', releasedAt: 'n', earlyAccess: 'b', prerelease: 'b' }, withdrawn: [{ version: 's', reason: 's' }] })
      return s?.id ? s as Offers & { id: string; catalogId?: string; slug?: string; withdrawn?: { version?: string; reason?: string }[] } : null
    })),
  }
}
export type Api = ReturnType<typeof createApi>
