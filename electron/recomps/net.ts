// HTTPS only: cached catalog requests, and checked downloads. Node modules only, so tests can load it.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

type Fetch = typeof fetch

// Follows redirects itself so that no hop can leave https.
async function get(fetcher: Fetch, url: string, headers: Record<string, string>, signal: AbortSignal) {
  for (let hop = 0; hop < 8; hop++) {
    if (!url.startsWith('https://')) throw new Error('Refused a link that is not https.')
    const res = await fetcher(url, { headers, signal, redirect: 'manual' })
    const next = res.status >= 300 && res.status < 400 && res.status !== 304 && res.headers.get('location')
    if (!next) return res
    await res.body?.cancel()
    url = new URL(next, url).href
  }
  throw new Error('Too many redirects.')
}

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

const holds = new Map<string, number>() // Retry-After, by host: every cache waits together

// Drops the oldest cached answers once the folder is over `maxBytes`. Other files in it are left alone.
export function pruneCache(dir: string, maxBytes = 50 * 1024 * 1024) {
  try {
    const files = fs.readdirSync(dir).filter(f => /^[0-9a-f]{64}\.json(\.tmp)?$/.test(f)).map(f => ({ f: path.join(dir, f), s: fs.statSync(path.join(dir, f)) })).sort((a, b) => b.s.mtimeMs - a.s.mtimeMs)
    let total = 0
    for (const { f, s } of files) if ((total += s.size) > maxBytes) fs.rmSync(f, { force: true })
  } catch {}
}

interface Cached { url: string; etag?: string; expires: number; body: unknown }
const UNREACHABLE = "Couldn't reach the catalog. Check your connection and try again."

export function createCache(dir: string, headers: Record<string, string>, fetcher: Fetch = fetch, maxBytes = 50 * 1024 * 1024) {
  const pending = new Map<string, Promise<{ data: unknown; stale: boolean; old?: boolean }>>()
  let writes = 0

  async function load(url: string, minFresh: number, oldFirst: boolean): Promise<{ data: unknown; stale: boolean; old?: boolean }> {
    const file = path.join(dir, createHash('sha256').update(url).digest('hex') + '.json')
    let old: Cached | undefined
    try {
      const c = JSON.parse(await fs.promises.readFile(file, 'utf8')) as Cached
      if (c.url === url) old = c
    } catch {}
    if (old && old.expires > Date.now()) return { data: old.body, stale: false }
    // The copy from before, at once; the caller then asks again for the fresh one.
    if (old && oldFirst) return { data: old.body, stale: false, old: true }
    const stale = (e: Error) => { if (old) return { data: old.body, stale: true }; throw e }
    if ((holds.get(new URL(url).host) ?? 0) > Date.now()) return stale(new Error('The catalog asked us to wait a little. Try again shortly.'))

    let res: Response
    let body: unknown
    try {
      res = await get(fetcher, url, { ...headers, ...(old?.etag ? { 'If-None-Match': old.etag } : {}) }, AbortSignal.timeout(20_000))
      if (res.ok) body = await res.json()
    } catch {
      return stale(new Error(UNREACHABLE))
    }
    if (res.status === 429 || res.status === 503) {
      const after = res.headers.get('retry-after')
      const ms = after ? Number(after) * 1000 || Date.parse(after) - Date.now() : 60_000
      holds.set(new URL(url).host, Date.now() + Math.min(Math.max(ms || 0, 1000), 60 * 60 * 1000))
    }
    if (res.status === 404 || res.status === 400) {
      fs.rmSync(file, { force: true })
      throw new HttpError(res.status, res.status === 404 ? 'The catalog has nothing at that address.' : "The catalog didn't accept that request.")
    }
    if (res.status === 304 && old) body = old.body
    else if (!res.ok) return stale(new HttpError(res.status, UNREACHABLE))

    const control = res.headers.get('cache-control') ?? ''
    const age = /no-store|no-cache/.test(control) ? 0 : Number(/max-age=(\d+)/.exec(control)?.[1] ?? 0) * 1000
    const next: Cached = { url, etag: res.headers.get('etag') ?? old?.etag, expires: Date.now() + Math.max(age, minFresh), body }
    try {
      await fs.promises.mkdir(dir, { recursive: true })
      await fs.promises.writeFile(file + '.tmp', JSON.stringify(next))
      await fs.promises.rename(file + '.tmp', file)
      if (writes++ % 20 === 0) pruneCache(dir, maxBytes)
    } catch {}
    return { data: body, stale: false }
  }

  // The same request already in flight is shared.
  return (url: string, minFresh = 5 * 60_000, oldFirst = false) => {
    const id = oldFirst ? `old ${url}` : url
    let p = pending.get(id)
    if (!p) pending.set(id, p = load(url, minFresh, oldFirst).finally(() => pending.delete(id)))
    return p
  }
}

export interface DownloadOptions {
  headers?: Record<string, string>
  size?: number // expected bytes; 0 or unset: unknown
  sha256?: string // expected, lower case hex
  signal?: AbortSignal
  onProgress?: (received: number, total: number) => void
  fetcher?: Fetch
  stallMs?: number
}

// Streams to `file`, hashing on the way. Anything that goes wrong, a mismatch included, deletes the file.
export async function download(url: string, file: string, o: DownloadOptions = {}) {
  const stall = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => stall.abort(), o.stallMs ?? 60_000) }
  const signal = o.signal ? AbortSignal.any([o.signal, stall.signal]) : stall.signal
  let handle: fs.promises.FileHandle | undefined
  try {
    alive()
    const res = await get(o.fetcher ?? fetch, url, o.headers ?? {}, signal)
    if (!res.ok || !res.body) throw new Error(`The download failed (the server answered ${res.status}).`)
    const total = o.size || Number(res.headers.get('content-length')) || 0
    const hash = createHash('sha256')
    let received = 0
    handle = await fs.promises.open(file, 'w')
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      alive()
      signal.throwIfAborted()
      received += chunk.length
      if (o.size && received > o.size) throw new Error('The downloaded file is bigger than listed, so it was deleted.')
      hash.update(chunk)
      await handle.writeFile(chunk)
      o.onProgress?.(received, total)
    }
    if (o.size && received !== o.size) throw new Error('The download is incomplete (wrong size), so it was deleted.')
    const sha256 = hash.digest('hex')
    if (o.sha256 && sha256 !== o.sha256) throw new Error("The downloaded file doesn't match its recorded checksum, so it was deleted and not installed.")
    await handle.close()
    return { sha256, bytes: received }
  } catch (e) {
    await handle?.close().catch(() => {})
    await fs.promises.rm(file, { force: true })
    if (stall.signal.aborted) throw new Error('The download stalled. Try again.')
    if (e instanceof TypeError) throw new Error("The connection dropped before the file arrived. See that you're online, then start it again.")
    throw e
  } finally {
    clearTimeout(timer)
  }
}
