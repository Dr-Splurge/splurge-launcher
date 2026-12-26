// Releases from a source the user added. Node modules only, so tests can load it.
// Network rules: https only, public addresses only (checked on the address connected to, every hop),
// size and time limits, a token goes only to its own host and never into an error.
import { createHash } from 'node:crypto'
import { lookup as resolve } from 'node:dns'
import fs from 'node:fs'
import https from 'node:https'
import { isIP, type LookupFunction } from 'node:net'
import path from 'node:path'
import { Readable } from 'node:stream'
import type { Asset, Provider, Release, Source } from '../../src/recomps/types'
import { isPublicAddress } from './checks'
import { pruneCache } from './net'

const REFUSED = 'Only public https addresses can be used.'
const MAX_BYTES = 8 * 1024 * 1024
const PAGES = 2
const FRESH = 10 * 60_000
const PROVIDERS: Provider[] = ['github', 'gitlab', 'gitea', 'bitbucket', 'feed']
const KNOWN: Record<string, Provider> = { 'github.com': 'github', 'gitlab.com': 'gitlab', 'codeberg.org': 'gitea', 'gitea.com': 'gitea', 'bitbucket.org': 'bitbucket' }

const publicLookup: LookupFunction = (host, options, done) => {
  resolve(host, { ...options, all: true }, (err, list) => {
    if (err) return done(err, '')
    if (!list.length || list.some(a => !isPublicAddress(a.address))) return done(new Error(REFUSED), '')
    if (options.all) done(null, list)
    else done(null, list[0].address, list[0].family)
  })
}

function checkUrl(url: string) {
  const u = new URL(url)
  const host = u.hostname.replace(/^\[|\]$/g, '')
  if (u.protocol !== 'https:' || u.username || u.password || (isIP(host) && !isPublicAddress(host))) throw new Error(REFUSED)
  return u
}

// One request, never following redirects, to a public address only.
export const guardedFetch = ((url: string, init: { headers?: Record<string, string>; signal?: AbortSignal } = {}) => new Promise<Response>((ok, no) => {
  const u = checkUrl(url)
  https.get(u, { headers: init.headers, signal: init.signal, agent: false, lookup: publicLookup }, res => {
    const headers = new Headers()
    for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
    const empty = [204, 205, 304].includes(res.statusCode!)
    if (empty) res.resume()
    // A status outside 200-599 makes Response throw, and nothing else would catch it here.
    try { ok(new Response(empty ? null : Readable.toWeb(res) as unknown as ReadableStream, { status: res.statusCode, headers })) }
    catch (e) { res.destroy(); no(e) }
  }).on('error', no)
})) as typeof fetch

const apiHost = (s: Pick<Source, 'provider' | 'host'>) =>
  s.host === 'github.com' ? 'api.github.com' : s.host === 'bitbucket.org' ? 'api.bitbucket.org' : s.host
const checkToken = (token?: string) => {
  if (token && !/^[\x21-\x7e]{1,500}$/.test(token)) throw new Error("That token has characters a token can't have.")
  return token
}

// A fetch for one source that adds the token only on requests to the source's own host.
// Pass it to download() in net.ts, which follows redirects through it one hop at a time.
export function sourceFetch(source: Pick<Source, 'provider' | 'host'>, token?: string, base: typeof fetch = guardedFetch): typeof fetch {
  checkToken(token)
  return ((url: string, init: RequestInit = {}) => {
    const u = new URL(url)
    const headers: Record<string, string> = { 'User-Agent': 'SplurgeLauncher', ...init.headers as Record<string, string> }
    const own = u.host === apiHost(source) || u.host === source.host
    if (own && /\/releases\/assets\/\d+$/.test(u.pathname)) headers.Accept = 'application/octet-stream'
    if (own && token) headers.Authorization = `Bearer ${token}`
    else delete headers.Authorization
    return base(url, { ...init, headers, redirect: 'manual' })
  }) as typeof fetch
}

// ---- Addresses ----
const SEGMENT = /^[A-Za-z0-9_~-][A-Za-z0-9._~-]{0,100}$/

export function parseAddress(text: string) {
  let t = String(text).trim()
  if (!t || t.length > 2000) throw new Error('Paste the address of a project or a feed.')
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = 'https://' + t
  let u: URL
  try { u = checkUrl(t) } catch { throw new Error(REFUSED) }
  if (!u.hostname.includes('.')) throw new Error("That doesn't look like a web address.")
  return { url: u, host: u.host.replace(/^www\./, '') }
}

function repoOf(u: URL, provider: Provider) {
  let parts = u.pathname.split('/').filter(Boolean)
  if (provider === 'gitlab') {
    const dash = parts.indexOf('-')
    if (dash >= 0) parts = parts.slice(0, dash)
  } else parts = parts.slice(0, 2)
  if (parts.length) parts[parts.length - 1] = parts[parts.length - 1].replace(/\.git$/, '')
  if (parts.length < 2 || !parts.every(p => SEGMENT.test(p))) throw new Error('The address needs an owner and a project name.')
  return parts.join('/')
}

function makeSource(provider: Provider, host: string, u: URL): Source {
  if (provider === 'feed') {
    const repository = u.pathname.replace(/^\/+|\/+$/g, '') || host
    return { provider, host, repository, feedUrl: u.href, web: u.href }
  }
  const repository = repoOf(u, provider)
  return { provider, host, repository, web: `https://${host}/${repository}` }
}

// Validates a Source that came from the window or from disk.
export function checkSource(s: unknown): Source {
  const v = s as Source
  if (!v || !PROVIDERS.includes(v.provider)) throw new Error('Not a valid source.')
  const filter = typeof v.assetFilter === 'string' && v.assetFilter.length <= 200 && v.assetFilter ? { assetFilter: v.assetFilter } : {}
  if (v.provider === 'feed') {
    const { url, host } = parseAddress(String(v.feedUrl))
    return { ...makeSource('feed', host, url), ...filter }
  }
  const { url, host } = parseAddress(`https://${v.host}/${v.repository}`)
  if (host !== v.host) throw new Error('Not a valid source.')
  const identity = typeof v.identity === 'string' && v.identity && v.identity.length <= 200 ? { identity: v.identity } : {}
  return { ...makeSource(v.provider, host, url), ...filter, ...identity }
}

// ---- File names ----
export function describeFile(filename: string) {
  const n = filename.toLowerCase()
  const has = (r: string) => new RegExp(`(^|[^a-z])(${r})($|[^a-z])`).test(n)
  const os = /\.apk$/.test(n) || has('android') ? 'android'
    : /\.ipa$/.test(n) || has('ios') ? 'ios'
    : /\.dmg$/.test(n) || has('mac|macos|osx|darwin') ? 'macos'
    : /\.(appimage|deb|rpm|flatpak)$/.test(n) || has('linux|linux64|steamdeck|steam-deck') ? 'linux'
    : /\.(exe|msi)$/.test(n) || has('win|win32|win64|windows|mingw|msvc') ? 'windows' : 'unknown'
  const architecture = /arm64|aarch64/.test(n) ? 'arm64'
    : /x86[_-]64|x64|amd64|win64|linux64/.test(n) ? 'x64'
    : /(^|[^a-z0-9])(x86|i[36]86|win32|32-?bit)($|[^a-z0-9])/.test(n) ? 'x86'
    : has('armv7|armhf|arm') ? 'arm'
    : has('universal') ? 'universal' : 'unknown'
  return { os, architecture, format: /\.([a-z0-9]+)$/.exec(n)?.[1] ?? '' }
}

// ---- Release lists ----
const str = (v: unknown, max = 500) => typeof v === 'string' ? v.slice(0, max) : ''
const list = (v: unknown): any[] => Array.isArray(v) ? v : []
const time = (v: unknown) => {
  const ms = typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : Date.parse(str(v))
  return Number.isFinite(ms) ? ms : 0
}
const PRE = /(^|[^a-z])(alpha|beta|rc|pre|preview|nightly|dev)($|[^a-z])/i

function asset(id: unknown, name: unknown, url: unknown, size: unknown, sha256?: unknown): Asset | null {
  const link = str(url, 4000)
  if (!link.startsWith('https://')) return null
  let filename = str(name, 255)
  if (!/\.[a-z0-9]{1,10}$/i.test(filename)) {
    try { filename = decodeURIComponent(new URL(link).pathname.split('/').pop()!) || filename } catch {}
  }
  filename = filename.split(/[\\/]/).pop()!
  if (!filename) return null
  const hex = /^(?:sha256:)?([0-9a-f]{64})$/i.exec(str(sha256))?.[1]
  return { id: String(id ?? filename), url: link, filename, size: Number(size) > 0 ? Number(size) : 0, ...describeFile(filename), ...(hex ? { checksum: `sha256:${hex.toLowerCase()}` } : {}) }
}

function release(version: unknown, at: unknown, notes: unknown, prerelease: boolean, assets: (Asset | null)[], upstreamUrl?: unknown): Release | null {
  const v = str(version, 200)
  if (!v) return null
  const up = str(upstreamUrl, 2000)
  return {
    releaseId: v, version: v, releasedAt: time(at), notes: str(notes, 100_000) || undefined, prerelease, state: 'unverified',
    assets: assets.filter(Boolean) as Asset[], ...(up.startsWith('https://') ? { upstreamUrl: up } : {}),
  }
}

const VERSION = /v?\d+(\.\d+)+([-_.]?(alpha|beta|rc|pre)\.?\d*)?/i

// Bitbucket has no releases, only downloads: group them by the version in each file name.
function bitbucketReleases(files: any[]) {
  const groups = new Map<string, any[]>()
  for (const f of files) {
    const v = VERSION.exec(str(f?.name))?.[0] ?? 'downloads'
    groups.set(v, [...groups.get(v) ?? [], f])
  }
  return [...groups].map(([v, fs]) => release(v, Math.max(...fs.map(f => time(f.created_on))), '', PRE.test(v),
    fs.map(f => asset(f.name, f.name, f.links?.self?.href, f.size))))
}

interface Page { text: string; next?: string }
interface Stored extends Page { url: string; etag?: string; expires: number }
export interface SourceDeps {
  cacheDir: string
  token?: (host: string) => string | undefined
  fetcher?: typeof fetch
  timeoutMs?: number
}

class NotFound extends Error {}

// The host's own number for a project and its owner: unlike the name, it isn't passed on.
function identityOf(info: any) {
  const id = info?.id ?? info?.uuid
  const owner = info?.owner?.id ?? info?.owner?.uuid ?? info?.namespace?.id
  return id === undefined ? undefined : `${id}:${owner ?? ''}`.slice(0, 200)
}

export function createSources(d: SourceDeps) {
  const hold = new Map<string, number>()
  let writes = 0
  const tokenFor = (s: Pick<Source, 'host'>) => checkToken(d.token?.(s.host))

  async function read(res: Response) {
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const chunk of (res.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
      if ((size += chunk.length) > MAX_BYTES) throw new Error('The answer is too big.')
      chunks.push(chunk)
    }
    return Buffer.concat(chunks).toString('utf8')
  }

  // A cached, conditional GET. An old copy is used when the host can't be reached or asks us to wait.
  async function get(s: Pick<Source, 'provider' | 'host'>, url: string, accept = 'application/json'): Promise<Page> {
    const token = tokenFor(s)
    const file = path.join(d.cacheDir, createHash('sha256').update(`${url}\n${accept}\n${token ? createHash('sha256').update(token).digest('hex') : ''}`).digest('hex') + '.json')
    let old: Stored | undefined
    try {
      const c = JSON.parse(await fs.promises.readFile(file, 'utf8')) as Stored
      if (c.url === url) old = c
    } catch {}
    if (old && old.expires > Date.now()) return old
    const host = new URL(url).host
    const stale = (e: Error) => { if (old) return old; throw e }
    const limited = () => new Error(`${host}'s request limit is used up. Try again after ${new Date(hold.get(host)!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${token ? '' : ', or add an access token for it'}.`)
    if ((hold.get(host) ?? 0) > Date.now()) return stale(limited())

    const fetcher = sourceFetch(s, token, d.fetcher)
    const signal = AbortSignal.timeout(d.timeoutMs ?? 20_000)
    let res: Response | undefined
    let text = ''
    try {
      let at = url
      for (let hop = 0; hop < 6; hop++) {
        checkUrl(at)
        res = await fetcher(at, { headers: { Accept: accept, ...(old?.etag && at === url ? { 'If-None-Match': old.etag } : {}) }, signal })
        const to = res.status >= 300 && res.status < 400 && res.status !== 304 && res.headers.get('location')
        if (!to) break
        await res.body?.cancel()
        res = undefined
        at = new URL(to, at).href
      }
      if (res?.ok) text = await read(res)
      else await res?.body?.cancel()
    } catch (e) {
      const m = (e as Error).message
      return stale(new Error(m === REFUSED || m === 'The answer is too big.' ? m : `Couldn't reach ${host}. Check your connection and try again.`))
    }
    if (!res) return stale(new Error(`${host} redirected too many times.`))

    const h = res.headers
    if (res.status === 429 || (res.status === 403 && (h.get('x-ratelimit-remaining') === '0' || h.has('retry-after')))) {
      const wait = h.get('retry-after')
      const reset = Number(h.get('x-ratelimit-reset') ?? h.get('ratelimit-reset')) * 1000
      const until = wait ? Date.now() + (Number(wait) * 1000 || 60_000) : reset || Date.now() + 60_000
      hold.set(host, Math.min(Math.max(until, Date.now() + 1000), Date.now() + 60 * 60_000))
      return stale(limited())
    }
    if (res.status === 404) throw new NotFound(`${host} has nothing at that address. If it is private, add an access token for ${s.host}.`)
    if (res.status === 401 || res.status === 403) throw new Error(token ? `${host} refused the access token.` : `${host} needs an access token for that.`)
    if (res.status !== 304 && !res.ok) return stale(new Error(`${host} answered with an error (${res.status}).`))

    const link = /<([^>]+)>;\s*rel="next"/.exec(h.get('link') ?? '')?.[1]
    const next: Stored = res.status === 304 && old
      ? { ...old, expires: Date.now() + FRESH }
      : { url, text, next: link, etag: h.get('etag') ?? undefined, expires: Date.now() + FRESH }
    try {
      await fs.promises.mkdir(d.cacheDir, { recursive: true })
      await fs.promises.writeFile(file, JSON.stringify(next))
      if (writes++ % 20 === 0) pruneCache(d.cacheDir)
    } catch {}
    return next
  }

  async function json(s: Pick<Source, 'provider' | 'host'>, url: string) {
    const page = await get(s, url)
    try { return { body: JSON.parse(page.text) as any, next: page.next } } catch { throw new Error(`${new URL(url).host} didn't answer with the data expected.`) }
  }

  // Up to PAGES pages, never leaving the first page's host.
  async function pages(s: Source, url: string, items: (body: any) => any[] = list) {
    const all: any[] = []
    let at: string | undefined = url
    for (let i = 0; at && i < PAGES; i++) {
      const { body, next }: { body: any; next?: string } = await json(s, at)
      all.push(...items(body))
      const to: unknown = next ?? body?.next
      at = typeof to === 'string' && to.startsWith(`https://${new URL(url).host}/`) ? to : undefined
    }
    return all
  }

  const githubApi = (s: Source) => `https://${s.host === 'github.com' ? 'api.github.com' : `${s.host}/api/v3`}/repos/${s.repository}`
  const apiBase = (s: Source) => s.provider === 'github' ? githubApi(s)
    : s.provider === 'gitlab' ? `https://${s.host}/api/v4/projects/${encodeURIComponent(s.repository)}`
    : s.provider === 'gitea' ? `https://${s.host}/api/v1/repos/${s.repository}`
    : `https://api.bitbucket.org/2.0/repositories/${s.repository}`

  async function raw(s: Source): Promise<(Release | null)[]> {
    if (s.provider === 'feed') {
      const { body } = await json(s, s.feedUrl!)
      if (!Array.isArray(body?.releases)) throw new Error('That address is not a release feed (no "releases" list).')
      return body.releases.slice(0, 500).map((r: any) => release(r?.version, r?.releasedAt, r?.notes, r?.prerelease === true,
        list(r?.assets).map(a => asset(undefined, a?.name, a?.url, a?.size, a?.sha256))))
    }
    const base = apiBase(s)
    if (s.provider === 'github') {
      const auth = !!tokenFor(s)
      return (await pages(s, `${base}/releases?per_page=50`)).filter(r => r && !r.draft).map(r => release(r.tag_name, r.published_at, r.body, r.prerelease === true,
        // Private files can only be fetched through the API address.
        list(r.assets).map(a => asset(a.id, a.name, auth ? a.url : a.browser_download_url, a.size, a.digest)), r.html_url))
    }
    if (s.provider === 'gitlab') {
      return (await pages(s, `${base}/releases?per_page=50`)).filter(r => r && !r.upcoming_release).map(r => release(r.tag_name, r.released_at, r.description, PRE.test(str(r.tag_name)),
        list(r.assets?.links).map(a => asset(a.id, a.name, a.direct_asset_url ?? a.url, 0)), r._links?.self))
    }
    if (s.provider === 'gitea') {
      return (await pages(s, `${base}/releases?limit=50`)).filter(r => r && !r.draft).map(r => release(r.tag_name, r.published_at, r.body, r.prerelease === true,
        list(r.assets).map(a => asset(a.id, a.name, a.browser_download_url, a.size)), r.html_url))
    }
    return bitbucketReleases(await pages(s, `${base}/downloads?pagelen=100`, b => list(b?.values)))
  }

  // Newest first. Files the user's filter leaves out go to otherAssets.
  async function releases(source: Source): Promise<Release[]> {
    const filter = source.assetFilter?.toLowerCase()
    const seen = new Set<string>()
    return (await raw(source)).filter((r): r is Release => !!r && !seen.has(r.releaseId) && !!seen.add(r.releaseId))
      .map(r => !filter ? r : { ...r, assets: r.assets.filter(a => a.filename.toLowerCase().includes(filter)), otherAssets: r.assets.filter(a => !a.filename.toLowerCase().includes(filter)) })
      .sort((a, b) => b.releasedAt - a.releasedAt)
  }

  // Which kind of host this is. Unknown hosts are asked.
  async function detect(u: URL, host: string): Promise<Provider> {
    if (KNOWN[host]) return KNOWN[host]
    if (/\.json$/i.test(u.pathname)) return 'feed'
    const tries: [Provider, () => string, (b: any) => boolean][] = [
      ['gitea', () => `https://${host}/api/v1/version`, b => typeof b?.version === 'string'],
      ['gitlab', () => `https://${host}/api/v4/projects/${encodeURIComponent(repoOf(u, 'gitlab'))}`, b => typeof b?.path_with_namespace === 'string'],
      ['github', () => `https://${host}/api/v3/repos/${repoOf(u, 'github')}`, b => typeof b?.full_name === 'string'],
      ['feed', () => u.href, b => Array.isArray(b?.releases)],
    ]
    let problem: Error | undefined
    for (const [provider, url, is] of tries) {
      try {
        if (is((await json({ provider, host }, url())).body)) return provider
      } catch (e) {
        if (!(e instanceof NotFound)) problem = e as Error
      }
    }
    const known = "Couldn't tell what kind of site that is. Choose it yourself."
    throw new Error(problem && /reach|limit|public/.test(problem.message) ? problem.message : known)
  }

  async function probe(text: string, provider?: Provider) {
    const { url, host } = parseAddress(text)
    if (provider && !PROVIDERS.includes(provider)) throw new Error('Not a kind of source.')
    const source = makeSource(provider ?? await detect(url, host), host, url)
    let name = source.repository.split('/').pop()!.replace(/\.json$/i, '')
    let description: string | undefined
    if (source.provider !== 'feed') {
      const info = (await json(source, apiBase(source))).body
      name = str(info?.name, 100) || name
      description = str(info?.description, 1000) || undefined
      const identity = identityOf(info)
      if (identity) source.identity = identity
      // Follows renames and moves.
      const full = str(info?.full_name ?? info?.path_with_namespace, 300)
      if (full && full !== source.repository && full.split('/').every(p => SEGMENT.test(p))) {
        source.repository = full
        source.web = `https://${host}/${full}`
      }
    }
    const files = (await releases(source))[0]?.assets.map(a => a.filename) ?? []
    return { source, name, description, files }
  }

  async function readme(s: Source): Promise<{ markdown: string; rawBase?: string; htmlBase?: string } | null> {
    if (s.provider === 'feed') return null
    const base = apiBase(s)
    const [url, rawBase, htmlBase] = {
      github: [`${base}/readme`, s.host === 'github.com' ? `https://raw.githubusercontent.com/${s.repository}/HEAD/` : `${s.web}/raw/HEAD/`, `${s.web}/blob/HEAD/`],
      gitlab: [`${base}/repository/files/README.md/raw?ref=HEAD`, `${s.web}/-/raw/HEAD/`, `${s.web}/-/blob/HEAD/`],
      gitea: [`${base}/raw/README.md`, `${s.web}/raw/`, `${s.web}/src/`],
      bitbucket: [`${base}/src/HEAD/README.md`, `${s.web}/raw/HEAD/`, `${s.web}/src/HEAD/`],
    }[s.provider]
    try {
      return { markdown: (await get(s, url, s.provider === 'github' ? 'application/vnd.github.raw+json' : '*/*')).text, rawBase, htmlBase }
    } catch (e) {
      if (e instanceof NotFound) return null
      throw e
    }
  }

  const identity = async (s: Source) => s.provider === 'feed' ? undefined : identityOf((await json(s, apiBase(s))).body)

  return { probe, releases, readme, identity, fetcher: (s: Source) => sourceFetch(s, tokenFor(s), d.fetcher) }
}
export type Sources = ReturnType<typeof createSources>
