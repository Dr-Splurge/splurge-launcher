// Phase 2 rules: share codes, list links, smart filters, picture checks and downloads. Node modules only, so tests can load it.
import { lookup as resolve } from 'node:dns'
import https from 'node:https'
import type { IncomingMessage } from 'node:http'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import type { Entry, LibraryFilter } from '../../src/recomps/types'

export const SLUG = /^[a-z0-9][a-z0-9._-]{0,200}$/i

export function listSlug(link: unknown): string | null {
  let s = typeof link === 'string' ? link.trim() : ''
  if (/^https:\/\//i.test(s)) {
    try {
      const u = new URL(s)
      if (!/^(www\.)?quiverlauncher\.com$/.test(u.hostname) || u.port || u.username) return null
      s = /^\/lists\/([^/]+)\/?$/.exec(u.pathname)?.[1] ?? ''
    } catch { return null }
  }
  return SLUG.test(s) ? s : null
}

export interface Shared { name: string; apps: string[]; repos: { provider: string; repository: string; name: string }[] }
const CODE = 'SPL1.'
export const MAX_SHARED = 200
const BAD = "That isn't a playlist code."

export function encodeShare({ name, apps, repos }: Shared) {
  if (apps.length + repos.length > MAX_SHARED) throw new Error(`A playlist with more than ${MAX_SHARED} apps can't be shared.`)
  return CODE + Buffer.from(JSON.stringify({ n: name, a: apps, r: repos.map(r => [r.provider, r.repository, r.name]) })).toString('base64url')
}

export function decodeShare(code: unknown): Shared {
  const s = typeof code === 'string' ? code.trim() : ''
  if (!s.startsWith(CODE) || s.length > 100_000 || !/^[\w-]+$/.test(s.slice(CODE.length))) throw new Error(BAD)
  let d: any
  try { d = JSON.parse(Buffer.from(s.slice(CODE.length), 'base64url').toString('utf8')) } catch { throw new Error(BAD) }
  const name = typeof d?.n === 'string' ? d.n.trim() : ''
  if (!name || name.length > 100 || !Array.isArray(d.a) || !Array.isArray(d.r) || d.a.length + d.r.length > MAX_SHARED) throw new Error(BAD)
  if (!d.a.every((x: unknown) => typeof x === 'string' && SLUG.test(x))) throw new Error(BAD)
  const repos = d.r.map((x: unknown) => {
    const [provider, repository, label] = Array.isArray(x) ? x : []
    if (!['github', 'gitlab'].includes(provider) || typeof repository !== 'string' || repository.length > 200 || !/^[\w.-]+(\/[\w.-]+){1,4}$/.test(repository)
      || typeof label !== 'string' || label.length > 100) throw new Error(BAD)
    return { provider, repository, name: label }
  })
  return { name, apps: [...new Set<string>(d.a)], repos }
}

// Same thresholds as the window's verdict line.
function verdictOf(app: Entry['app']) {
  const n = app?.reviewCount ?? 0
  if (!n) return ['unrated']
  const broken = app!.reportBroken ?? 0
  return broken * 2 > n ? ['broken'] : (broken + (app!.reportIssues ?? 0)) * 3 > n ? ['minor', 'major'] : ['runs']
}

// Each thing the filter asks for must hold; within one list any value will do.
export function matchesFilter(e: Entry, f: LibraryFilter) {
  const any = (want: string[] | undefined, have: (string | undefined)[] | undefined) =>
    !want?.length || want.some(w => have?.some(h => h?.toLowerCase() === w.toLowerCase()))
  const text = f.text?.trim().toLowerCase()
  return (!text || [e.name, e.app?.name, e.app?.projectName].some(n => n?.toLowerCase().includes(text)))
    && any(f.consoles, e.app?.consoles) && any(f.types, [e.app?.projectType]) && any(f.genres, e.app?.genres)
    && any(f.formats, e.app?.releaseFormats) && any(f.verdicts, verdictOf(e.app)) && any(f.platforms, e.app?.supportedOS) && any(f.tags, e.tags)
    && (f.installed === undefined || f.installed === !!e.installed)
    && (!f.managed || (f.managed === 'catalog') === (e.kind === 'catalog'))
}

export function imageSize(b: Buffer): { type: 'png' | 'jpg' | 'gif' | 'webp'; width: number; height: number } | null {
  const at = (from: number, to: number) => b.toString('latin1', from, to)
  if (b.length < 30) return null
  if (at(0, 8) === '\x89PNG\r\n\x1a\n') return { type: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
  if (at(0, 4) === 'GIF8') return { type: 'gif', width: b.readUInt16LE(6), height: b.readUInt16LE(8) }
  if (at(0, 4) === 'RIFF' && at(8, 12) === 'WEBP') {
    const chunk = at(12, 16)
    if (chunk === 'VP8 ') return { type: 'webp', width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff }
    if (chunk === 'VP8L') { const n = b.readUInt32LE(21); return { type: 'webp', width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 } }
    return chunk === 'VP8X' ? { type: 'webp', width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 } : null
  }
  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  for (let i = 2; i + 9 < b.length && b[i] === 0xff;) {
    const m = b[i + 1]
    if (m === 0xff) { i++; continue }
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { type: 'jpg', height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) }
    i += 2 + b.readUInt16BE(i + 2)
  }
  return null
}

const local = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) local.addSubnet(net, bits)
// IPv6: only global unicast, without the ranges that wrap an IPv4 address.
const global6 = new BlockList()
global6.addSubnet('2000::', 3, 'ipv6')
for (const [net, bits] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]] as const) local.addSubnet(net, bits, 'ipv6')

export function isPublicAddress(address: string) {
  const v = isIP(address)
  return v === 4 ? !local.check(address) : v === 6 && global6.check(address, 'ipv6') && !local.check(address, 'ipv6')
}

const REFUSED = 'Only pictures from public https addresses can be used.'
// Checks the address the connection is really made to.
const publicLookup: LookupFunction = (host, options, done) => {
  resolve(host, { ...options, all: true }, (err, list) => {
    if (err) return done(err, '')
    if (!list.length || list.some(a => !isPublicAddress(a.address))) return done(new Error(REFUSED), '')
    if (options.all) done(null, list)
    else done(null, list[0].address, list[0].family)
  })
}

export async function fetchImage(url: string, maxBytes: number, headers: Record<string, string> = {}) {
  const signal = AbortSignal.timeout(30_000)
  for (let hop = 0; hop < 6; hop++) {
    const u = new URL(url)
    const host = u.hostname.replace(/^\[|\]$/g, '')
    if (u.protocol !== 'https:' || u.username || u.password || (isIP(host) && !isPublicAddress(host))) throw new Error(REFUSED)
    const res = await new Promise<IncomingMessage>((ok, no) => https.get(u, { headers, signal, agent: false, lookup: publicLookup }, ok).on('error', no))
    const next = res.statusCode! >= 300 && res.statusCode! < 400 && res.headers.location
    if (next || res.statusCode !== 200) {
      res.destroy()
      if (!next) throw new Error(`The picture couldn't be downloaded (the server answered ${res.statusCode}).`)
      url = new URL(next, u).href
      continue
    }
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of res) {
      if ((size += chunk.length) > maxBytes) throw new Error('That picture is too big (10 MB at most).')
      chunks.push(chunk)
    }
    return Buffer.concat(chunks)
  }
  throw new Error('Too many redirects.')
}
