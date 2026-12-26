// Finds and checks the user's own game files. Only reads: nothing here changes or downloads anything.
// Pass `fs` as original-fs from the app.
import { createHash } from 'node:crypto'
import nodeFs from 'node:fs'
import path from 'node:path'
import { crc32 } from 'node:zlib'
import type { Candidate, RomFolder, SetupFile } from '../../src/recomps/types'
import { safeJoin } from './logic'

export interface Hashes { sha1: string; sha256: string; crc32: string }
export interface RomOptions {
  title?: string // the game's name, for ranking
  unpack?: (archive: string, dir: string) => Promise<string | null> // null: every file came out
  tmp?: string // where to unpack; needed with unpack
  cache?: HashCache
  signal?: AbortSignal
  fs?: typeof nodeFs
}
export interface FindOptions extends RomOptions {
  consoles?: string[] // the app's console ids
  usual?: string[] // other places to look, less deeply
  maxEntries?: number
  maxMs?: number
}
export type Check = { ok: true; match: 'exact' | 'likely'; label?: string } | { ok: false; message: string }

const ARCHIVE = /\.(zip|7z)$/i
const MAX_ARCHIVE = 4 * 1024 ** 3
const N64 = ['z64', 'n64', 'v64']
const extOf = (file: string) => path.extname(file).slice(1).toLowerCase()

export function extensionsOf(spec: SetupFile) {
  let list = (spec.extensions ?? []).map(e => String(e).replace(/^\./, '').toLowerCase())
  if (!list.length && spec.destination && extOf(spec.destination)) list = [extOf(spec.destination)]
  return list.some(e => N64.includes(e)) ? [...new Set([...list, ...N64])] : list
}

// ---- Hashes ----
export function createHashCache(file?: string) {
  let map: Record<string, Hashes> = {}
  if (file) try { map = JSON.parse(nodeFs.readFileSync(file, 'utf8')) ?? {} } catch {}
  return {
    get: (key: string): Hashes | undefined => map[key],
    set(key: string, value: Hashes) { map[key] = value },
    save() {
      if (!file) return
      const keep = Object.fromEntries(Object.entries(map).slice(-2000))
      try {
        nodeFs.mkdirSync(path.dirname(file), { recursive: true })
        nodeFs.writeFileSync(file, JSON.stringify(keep))
      } catch {}
    },
  }
}
export type HashCache = ReturnType<typeof createHashCache>

export type N64Order = 'z64' | 'v64' | 'n64' // big-endian, byte swapped, little-endian
export function n64Order(head: Buffer): N64Order | null {
  const magic = head.length >= 4 ? head.readUInt32BE(0) : 0
  return magic === 0x80371240 ? 'z64' : magic === 0x37804012 ? 'v64' : magic === 0x40123780 ? 'n64' : null
}

// The file's bytes, with an N64 image turned into the wanted byte order.
export async function* n64Chunks(fs: typeof nodeFs, file: string, want: N64Order | null, signal?: AbortSignal) {
  let from: N64Order | null | undefined
  let rest: Buffer = Buffer.alloc(0)
  // Reordering between any two layouts, through big-endian.
  const swap = (b: Buffer, order: N64Order) => { if (order === 'v64') b.swap16(); else if (order === 'n64') b.swap32() }
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) {
    signal?.throwIfAborted()
    let b = rest.length ? Buffer.concat([rest, chunk as Buffer]) : chunk as Buffer
    if (from === undefined) {
      if (b.length < 4) { rest = b; continue }
      from = n64Order(b)
    }
    if (!want || !from || from === want) { rest = Buffer.alloc(0); yield b; continue }
    const whole = b.length - b.length % 4
    rest = Buffer.from(b.subarray(whole))
    b = Buffer.from(b.subarray(0, whole))
    swap(b, from)
    swap(b, want)
    yield b
  }
  if (rest.length) yield rest
}

export async function hashFile(file: string, o: RomOptions = {}): Promise<Hashes> {
  const fs = o.fs ?? nodeFs
  const s = await fs.promises.stat(file)
  const key = `${file}|${s.size}|${s.mtimeMs}`
  const old = o.cache?.get(key)
  if (old) return old
  const sha1 = createHash('sha1'), sha256 = createHash('sha256')
  let crc = 0
  for await (const b of n64Chunks(fs, file, N64.includes(extOf(file)) ? 'z64' : null, o.signal)) {
    sha1.update(b)
    sha256.update(b)
    crc = crc32(b, crc)
  }
  const out = { sha1: sha1.digest('hex'), sha256: sha256.digest('hex'), crc32: crc.toString(16).padStart(8, '0') }
  o.cache?.set(key, out)
  return out
}

// ---- Names ----
const REGIONS: [string, RegExp][] = [
  ['USA', /\b(usa|ntsc[- ]?u)\b|\((u|us)\)/i], ['Europe', /\b(europe|eur|pal)\b|\((e|eu)\)/i],
  ['Japan', /\b(japan|jpn|ntsc[- ]?j)\b|\((j|jp)\)/i],
]
const regionsOf = (text: string) => REGIONS.filter(([, r]) => r.test(text)).map(([name]) => name)
const BAD = /\b(beta|demo|proto|prototype|hack|sample|kiosk|preview|trainer|bad|hacked|translation)\b|\[(h|b|t|f|o|a)\d*[^\]]*\]/i
const ROMAN: Record<string, string> = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9' }
const words = (text: string) => text.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(w => w && !/^(the|a|an|of|and|rom|file|game|files)$/.test(w)).map(w => ROMAN[w] ?? w)

// Higher is better. `title` words found, sequel numbers that don't belong, unofficial builds.
export function scoreName(filename: string, title: string) {
  const stem = filename.replace(/\.[^.]+$/, '')
  const plain = stem.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
  const have = words(plain), want = words(title), joined = have.join('')
  const found = want.filter(w => /^\d+$/.test(w) ? have.includes(w) : joined.includes(w)).length
  const extraNumber = have.some(w => /^\d{1,2}$/.test(w) && !want.includes(w))
  const missingNumber = want.some(w => /^\d+$/.test(w) && !have.includes(w))
  return (want.length ? found / want.length * 100 : 0) - (extraNumber || missingNumber ? 150 : 0) - (BAD.test(stem) && !BAD.test(title) ? 30 : 0)
}

const hashed = (spec: SetupFile) => !!(spec.accepted?.length || spec.crc32?.length)
const labelsOf = (spec: SetupFile) => [...spec.accepted ?? [], ...spec.crc32 ?? []].map(h => h.label ?? '').join(' ')

function match(spec: SetupFile, h: Hashes) {
  return spec.accepted?.find(a => h[a.algo]?.toLowerCase() === a.value.toLowerCase())
    ?? spec.crc32?.find(c => c.value.toLowerCase() === h.crc32)
}

// ---- Folders with `contains` ----
async function hasPath(fs: typeof nodeFs, dir: string, rel: string) {
  if (!safeJoin(dir, rel)) return false
  for (const part of rel.split(/[\\/]/).filter(Boolean)) {
    let names: string[]
    try { names = await fs.promises.readdir(dir) } catch { return false }
    const name = names.find(n => n === part) ?? names.find(n => n.toLowerCase() === part.toLowerCase())
    if (!name) return false
    dir = path.join(dir, name)
  }
  return true
}
async function missingFrom(fs: typeof nodeFs, dir: string, contains: string[]) {
  for (const rel of contains) if (!await hasPath(fs, dir, rel)) return rel
  return null
}

// Runs `use` on the one file inside an archive that has a wanted extension; the unpacked copy is removed after.
export async function withUnpacked<T>(spec: SetupFile, file: string, o: RomOptions, use: (inner: string) => Promise<T>): Promise<T> {
  const fs = o.fs ?? nodeFs
  if (!o.unpack || !o.tmp) throw new Error("Zipped copies can't be opened here. Unpack it first.")
  if ((await fs.promises.stat(file)).size > MAX_ARCHIVE) throw new Error('That archive is too big to open. Unpack it first.')
  await fs.promises.mkdir(o.tmp, { recursive: true })
  const dir = await fs.promises.mkdtemp(path.join(o.tmp, 'rom-'))
  try {
    if (await o.unpack(file, dir)) throw new Error("That archive couldn't be unpacked.")
    const wanted = extensionsOf(spec)
    const found: string[] = []
    const walk = async (at: string, depth: number) => {
      for (const e of await fs.promises.readdir(at, { withFileTypes: true })) {
        const p = path.join(at, e.name)
        if (e.isDirectory() && depth < 5) await walk(p, depth + 1)
        else if (e.isFile() && (!wanted.length || wanted.includes(extOf(e.name)))) found.push(p)
      }
    }
    await walk(dir, 0)
    if (found.length !== 1) throw new Error(found.length ? 'That archive holds several files that could be it. Unpack it and pick one.' : `That archive has no ${wanted.map(w => '.' + w).join(' or ')} file in it.`)
    return await use(found[0])
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true })
  }
}

async function checkPlain(spec: SetupFile, file: string, o: RomOptions, shownName: string): Promise<Check> {
  const fs = o.fs ?? nodeFs
  const wanted = extensionsOf(spec)
  const ext = extOf(file)
  if (wanted.length && !wanted.includes(ext)) return { ok: false, message: `Wrong type of file: this needs ${wanted.map(w => '.' + w).join(' or ')}.` }
  if ((await fs.promises.stat(file)).size === 0) return { ok: false, message: 'That file is empty.' }
  if (N64.includes(ext) && wanted.some(w => N64.includes(w))) {
    const handle = await fs.promises.open(file, 'r')
    const head = Buffer.alloc(4)
    try { await handle.read(head, 0, 4, 0) } finally { await handle.close() }
    if (!n64Order(head)) return { ok: false, message: "Wrong type of file: that isn't an N64 game image." }
  }
  if (!hashed(spec)) return { ok: true, match: 'likely' }
  const found = match(spec, await hashFile(file, o))
  if (found) return { ok: true, match: 'exact', label: found.label }
  if (!spec.accepted?.length) return { ok: true, match: 'likely' } // a CRC32 list confirms, never refuses
  const want = regionsOf(labelsOf(spec)), have = regionsOf(shownName)
  const needs = spec.accepted.map(a => a.label).filter(Boolean).join(' or ')
  if (want.length && have.length && !have.some(r => want.includes(r))) return { ok: false, message: `Wrong region: this looks like the ${have.join('/')} release, and ${needs} is needed.` }
  return { ok: false, message: `Wrong version: its fingerprint doesn't match${needs ? ` ${needs}` : ' any accepted copy'}. It may be another release or a changed copy.` }
}

// Is this file or folder right for this slot?
export async function checkFile(spec: SetupFile, file: string, o: RomOptions = {}): Promise<Check> {
  const fs = o.fs ?? nodeFs
  let stat: nodeFs.Stats
  try { stat = await fs.promises.stat(file) } catch { return { ok: false, message: "That file isn't there any more." } }
  if (spec.kind === 'folder') {
    if (!stat.isDirectory()) return { ok: false, message: 'This needs a folder, not a file.' }
    const missing = await missingFrom(fs, file, spec.contains ?? [])
    return missing ? { ok: false, message: `This isn't the right folder: "${missing}" is missing from it.` } : { ok: true, match: 'likely' }
  }
  if (!stat.isFile()) return { ok: false, message: 'This needs a file, not a folder.' }
  try {
    return ARCHIVE.test(file) && !extensionsOf(spec).includes(extOf(file))
      ? await withUnpacked(spec, file, o, inner => checkPlain(spec, inner, o, `${path.basename(file)} ${path.basename(inner)}`))
      : await checkPlain(spec, file, o, path.basename(file))
  } catch (e) {
    o.signal?.throwIfAborted()
    return { ok: false, message: (e as Error).message }
  }
}

// Looks through the user's folders, best names first. Stops at the entry and time limits.
export async function findRoms(spec: SetupFile, folders: RomFolder[], o: FindOptions = {}): Promise<Candidate[]> {
  const fs = o.fs ?? nodeFs
  const folderKind = spec.kind === 'folder'
  if (folderKind && !spec.contains?.length) return []
  const wanted = extensionsOf(spec)
  const title = o.title || spec.label || ''
  const sizes = new Set((spec.crc32 ?? []).map(c => c.size).filter(Boolean))
  const end = Date.now() + (o.maxMs ?? 30_000)
  let entries = o.maxEntries ?? 20_000
  const over = () => { o.signal?.throwIfAborted(); return entries <= 0 || Date.now() > end }

  // The console's own folders, then "any", then the usual places.
  const mine = folders.filter(f => f.console && o.consoles?.includes(f.console))
  const roots = [...mine.map(f => [f.path, 0, 6] as const), ...folders.filter(f => !f.console).map(f => [f.path, 1, 6] as const), ...(o.usual ?? []).map(p => [p, 2, 2] as const)]
  const found: { path: string; rank: number }[] = []
  const seen = new Set<string>()
  for (const [root, tier, deepest] of roots) {
    const queue: [string, number][] = [[root, 0]]
    for (let i = 0; i < queue.length && !over(); i++) {
      const [dir, depth] = queue[i]
      if (seen.has(dir)) continue
      seen.add(dir)
      try {
        for await (const e of await fs.promises.opendir(dir)) {
          entries--
          if (over()) break
          if (e.isSymbolicLink()) continue
          const p = path.join(dir, e.name)
          if (e.isDirectory()) {
            if (depth < deepest) queue.push([p, depth + 1])
            if (folderKind && !await missingFrom(fs, p, spec.contains!)) found.push({ path: p, rank: scoreName(e.name + '.', title) - tier * 5 })
          } else if (!folderKind && e.isFile()) {
            const ext = extOf(e.name)
            const zipped = ARCHIVE.test(e.name) && !wanted.includes(ext)
            if (!zipped && wanted.length && !wanted.includes(ext)) continue
            let rank = scoreName(e.name, title) - tier * 5 - (zipped ? 1 : 0)
            // Without a fingerprint the name is all there is; an unrelated archive is never worth opening.
            if ((zipped || !hashed(spec)) && rank <= 0) continue
            if (sizes.size && !zipped && sizes.has((await fs.promises.stat(p)).size)) rank += 200
            const have = regionsOf(e.name), want = regionsOf(labelsOf(spec))
            if (want.length && have.length) rank += have.some(r => want.includes(r)) ? 10 : -20
            found.push({ path: p, rank })
          }
        }
      } catch (e) {
        o.signal?.throwIfAborted() // otherwise a folder that can't be read is skipped
      }
    }
  }

  const out: Candidate[] = []
  const likely: Candidate[] = []
  let checked = 0
  for (const c of found.sort((a, b) => b.rank - a.rank)) {
    o.signal?.throwIfAborted()
    if (out.length >= 10 || checked >= 200 || Date.now() > end) break
    checked++
    const r = await checkFile(spec, c.path, o)
    if (!r.ok) continue
    if (r.match === 'exact') out.push({ path: c.path, label: r.label, match: 'exact' })
    else if (c.rank > 0 && likely.length < 10) likely.push({ path: c.path, match: 'likely' })
    if (!hashed(spec) && likely.length >= 10) break
  }
  o.cache?.save()
  return [...out, ...likely].slice(0, 10)
}
