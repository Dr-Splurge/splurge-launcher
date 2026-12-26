// Save backups, restore and the sync folder. No Electron imports, so `npm test` can load it.
// Everything read back (backups, and above all the sync folder) is treated as untrusted.
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { crc32, deflateRaw, inflateRaw } from 'node:zlib'
import type { SaveBackup, SaveLocation, SaveState } from '../../src/recomps/types'
import { matchPattern, safeJoin } from './logic'

const deflate = promisify(deflateRaw)
const inflate = promisify(inflateRaw)

export interface Limits { file: number; place: number; count: number }
const LIMITS: Limits = { file: 64 << 20, place: 256 << 20, count: 5000 }
const SYNC_KEEP = 5
const MAX_PLACES = 50

export type Root = SaveLocation['root']
export interface Ctx {
  key: string
  version?: string
  os: 'windows' | 'linux' // of the build that is installed
  crossPlatform?: boolean
  roots: Partial<Record<Root, string>> // 'app' is the install folder
  shared: string[] // folders many programs use: a save place may be inside one, never be one or hold one
  banned: string[] // nothing inside these is ever a save place (the launcher's own data)
  locations: SaveLocation[] // the catalog's
  user: string[] // approved by the user
  release: Record<string, { size: number; hash: string }> // the install manifest, relative to the app folder
  keep: number
  syncDir: string | null
  syncKey?: string | null // the app's folder in the sync folder; unset: `key`; null: it can't be matched across computers
  own?: string // the app's own folder inside the launcher's data (a port's {data}): a save place despite `banned`
  labels?: Record<string, string> // user places picked for a place another computer named: path -> that name
  adopt?: (place: string) => void // a place of the synced saves inside the app's folder was taken on
}
export interface Place { label: string; path: string; from: 'catalog' | 'user'; exists: boolean }
interface FileEntry { place: string; name: string; size: number; sha256: string } // name '' : the place is a file
interface Manifest {
  format: 1; id: string; key: string; at: number; why: SaveBackup['why']; version?: string; os: string; computer: string
  files: FileEntry[]; zipSize: number; zipSha256: string
  keep?: boolean // pruned last, like manual ones
  parents?: string[] // synced only: the contents this push was made on top of, newest first
}

const PROGRAM = /\.(exe|dll|com|scr|msi|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|hta|lnk|pif|reg|sh|so(\.\d+)*|appimage|x86_64|x86|dylib|jar|sys|desktop)$/i
// Folders whose contents the system runs by itself.
export const STARTUP = /(^|\/)(start menu\/programs\/startup|autostart|\.config\/(systemd|fish|environment\.d|plasma-workspace))(\/|$)/i
const SECRET = /(^|\/)(\.netrc|_netrc|\.git-credentials|\.gitconfig|\.npmrc|\.pypirc|\.kube|\.docker|\.config\/(gh|git)|github cli|discord(canary|ptb)?|\.(bashrc|bash_profile|bash_login|bash_logout|bash_aliases|profile|zshrc|zprofile|zshenv|zlogin)|\.ssh|\.gnupg|\.aws|\.password-store|keyrings?|\.mozilla|mozilla\/firefox|google\/chrome|chromium|microsoft\/edge|bravesoftware|opera software|user data|wallets?|electrum|exodus|metamask)(\/|$)|(^|\/)(wallet\.dat|id_(rsa|ed25519|ecdsa)|login data|cookies|logins\.json|key[34]\.db)$/i
const isPrivate = (p: string) => { const s = p.replaceAll('\\', '/'); return SECRET.test(s) || STARTUP.test(s) }
const HASH = /^[0-9a-f]{64}$/
const FUTURE = 7 * 864e5 // how far ahead another computer's clock may be
const ID = /^\d{13}-[0-9a-f]{8}$/
const isProgramData = (b: Buffer) => b.length > 2 && ((b[0] === 0x4d && b[1] === 0x5a && b.length > 64 && b.readUInt32LE(60) < b.length - 4 && b.toString('latin1', b.readUInt32LE(60), b.readUInt32LE(60) + 2) === 'PE') || b.toString('latin1', 0, 4) === '\x7fELF' || b.toString('latin1', 0, 3) === '#!/')

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
const lstat = (p: string) => { try { return fs.lstatSync(p) } catch { return null } }
const real = (p: string) => { try { return fs.realpathSync.native(p) } catch { return path.resolve(p) } }
const fold = (p: string) => process.platform === 'win32' ? p.toLowerCase() : p
// Is `inner` the folder `outer`, or somewhere in it?
export function within(outer: string, inner: string) {
  const rel = path.relative(fold(path.resolve(outer)), fold(path.resolve(inner)))
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel))
}
export const contentHash = (files: FileEntry[]) => sha(Buffer.from(JSON.stringify(files.map(f => [f.place, f.name, f.size, f.sha256]).sort())))

const isOwn = (ctx: Ctx, p: string) => !!ctx.own && (within(ctx.own, p) || within(real(ctx.own), p))

// May this folder or file be backed up (and written to)?
export function allowed(ctx: Ctx, place: string) {
  if (!path.isAbsolute(place)) return false
  for (const p of [path.resolve(place), real(place)]) {
    if (p === path.parse(p).root || isPrivate(p)) return false
    if (ctx.shared.some(s => within(p, s) || within(p, real(s)))) return false
    if (!isOwn(ctx, p) && ctx.banned.some(b => within(b, p) || within(real(b), p) || within(p, b))) return false
  }
  return true
}

// The same folder is called the same thing on every computer: "<root>/<path>".
function labelOf(ctx: Ctx, place: string) {
  if (ctx.own && within(ctx.own, place)) return ['port', path.relative(ctx.own, place).replaceAll('\\', '/')].filter(Boolean).join('/')
  for (const root of ['app', 'documents', 'localData', 'data', 'config', 'home'] as const) {
    const base = ctx.roots[root]
    if (base && within(base, place)) return `${root}/${path.relative(base, place).replaceAll('\\', '/')}`
  }
  return `picked/${path.basename(place)}`
}

const locations = (ctx: Ctx) => ctx.locations.filter(l => l && typeof l.path === 'string' && ctx.roots[l.root] && (!Array.isArray(l.os) || !l.os.length || l.os.includes(ctx.os)))
const partsOf = (p: string) => p.split(/[\\/]/).filter(x => x && x !== '.')
const under = (base: string, parts: string[]) => parts.length ? safeJoin(base, parts.join('/')) : path.resolve(base)

export function places(ctx: Ctx): Place[] {
  const out: Place[] = []
  const add = (p: string | null, from: Place['from']) => {
    if (!p || out.length >= MAX_PLACES || !allowed(ctx, p) || out.some(o => within(o.path, p))) return
    // Two places must never share a label, or a restore would mix them up.
    const base = (from === 'user' && ctx.labels?.[p]) || labelOf(ctx, p)
    let label = base
    for (let n = 2; out.some(o => o.label.toLowerCase() === label.toLowerCase()); n++) label = `${base} (${n})`
    out.push({ label, path: p, from, exists: !!lstat(p) })
  }
  if (ctx.own && lstat(ctx.own)) add(ctx.own, 'catalog')
  for (const l of locations(ctx)) {
    const base = ctx.roots[l.root]!
    const parts = partsOf(l.path)
    if (!parts.at(-1)?.includes('*')) { add(under(base, parts), 'catalog'); continue }
    const parent = under(base, parts.slice(0, -1))
    if (!parent) continue
    let names: string[] = []
    try { names = fs.readdirSync(parent) } catch {}
    for (const n of names.sort()) if (matchPattern(parts.at(-1)!, n)) add(under(parent, [n]), 'catalog')
  }
  for (const p of ctx.user) add(path.resolve(p), 'user')
  return out
}

// Where a backup's place belongs on this computer; null unless it is already known or approved here.
function placeFor(ctx: Ctx, label: string): string | null {
  const known = places(ctx).find(p => p.label === label)
  if (known) return known.path
  if (label === 'port') return ctx.own && allowed(ctx, ctx.own) ? ctx.own : null
  // A catalog place that doesn't exist here yet, including one matched by a "*".
  for (const l of locations(ctx)) {
    const parts = partsOf(l.path)
    const got = label.split('/')
    if (got.shift() !== l.root) continue
    const rest = got.filter(Boolean)
    if (rest.length !== parts.length || !parts.every((p, i) => p.includes('*') ? i === parts.length - 1 && matchPattern(p, rest[i]) : fold(p) === fold(rest[i]))) continue
    const at = under(ctx.roots[l.root]!, rest)
    if (at && allowed(ctx, at)) return at
  }
  return null
}

const ROOT_NAMES: Record<string, string> = { app: "the app's folder", documents: 'Documents', localData: 'Local app data', data: 'App data', config: 'the settings folder', home: 'your home folder', port: "the port's own data" }
// A label in words.
export function placeName(label: string) {
  const [root, ...rest] = label.split('/')
  const inside = rest.filter(Boolean).join('/')
  if (!Object.hasOwn(ROOT_NAMES, root)) return `the folder "${inside || label}" (added by hand on the other computer)`
  return inside ? `"${inside}" in ${ROOT_NAMES[root]}` : ROOT_NAMES[root]
}

// Places a synced backup names that this computer has none for. Ones inside the app's folder are taken on here.
function unplaced(ctx: Ctx, m: Manifest) {
  return [...new Set(m.files.map(f => f.place))].filter(label => {
    if (placeFor(ctx, label)) return false
    const [root, ...rest] = label.split('/')
    const at = root === 'app' && ctx.roots.app && rest.some(Boolean) ? safeJoin(ctx.roots.app, rest.join('/')) : null
    if (!at || !allowed(ctx, at)) return true
    ctx.user.push(at)
    ctx.adopt?.(at)
    return !placeFor(ctx, label)
  })
}

const fileAt = (place: string, name: string) => name ? safeJoin(place, name) : place
function refused(ctx: Ctx, full: string) {
  const rel = full.replaceAll('\\', '/')
  return PROGRAM.test(rel) || isPrivate(rel) || (!isOwn(ctx, full) && ctx.banned.some(b => within(b, full)))
}

// Reads the current save files. `each` gets every file that belongs in a backup.
async function collect(ctx: Ctx, limits: Limits, each?: (f: FileEntry, data: Buffer) => Promise<void>) {
  const files: FileEntry[] = []
  const paths = new Set<string>()
  const skipped: string[] = []
  for (const place of places(ctx)) {
    let bytes = 0, count = 0
    const walk = async (name: string, depth: number): Promise<void> => {
      const full = fileAt(place.path, name)
      if (!full) return void skipped.push(`${place.label}/${name} (unusable name)`)
      const s = lstat(full)
      if (!s) return
      if (s.isSymbolicLink()) return void skipped.push(`${place.label}/${name} (a link)`)
      if (s.isDirectory()) {
        if (depth > 20 || isPrivate(full)) return
        for (const n of fs.readdirSync(full).sort()) await walk(name ? `${name}/${n}` : n, depth + 1)
        return
      }
      if (!s.isFile() || refused(ctx, full) || /\.splurge-(tmp|old)$/.test(full)) return
      if (s.size > limits.file) return void skipped.push(`${name || place.label} (too big)`)
      if (count >= limits.count || bytes + s.size > limits.place) return void skipped.push(`${name || place.label} (the folder is over the limit)`)
      const data = await fs.promises.readFile(full)
      if (isProgramData(data)) return
      const hash = sha(data)
      // A file that came with the release and wasn't changed is no save.
      const app = ctx.roots.app
      if (app && within(app, full) && ctx.release[path.relative(app, full).replaceAll('\\', '/')]?.hash === hash) return
      count++
      bytes += data.length
      const f = { place: place.label, name, size: data.length, sha256: hash }
      files.push(f)
      paths.add(fold(full))
      await each?.(f, data)
    }
    await walk('', 0)
  }
  const warning = skipped.length ? `${skipped.length} left out of the backup: ${skipped.slice(0, 3).join(', ')}${skipped.length > 3 ? ', ...' : ''}.` : undefined
  return { files, paths, warning }
}

// ---- A plain zip (deflate), written and read one file at a time ----
function localHeader(name: Buffer, crc: number, packed: number, size: number) {
  const h = Buffer.alloc(30)
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt32LE(0x21 << 16, 10)
  h.writeUInt32LE(crc, 14); h.writeUInt32LE(packed, 18); h.writeUInt32LE(size, 22); h.writeUInt16LE(name.length, 26)
  return Buffer.concat([h, name])
}
function centralHeader(local: Buffer, offset: number) {
  const h = Buffer.alloc(46)
  h.writeUInt32LE(0x02014b50, 0); h.writeUInt16LE(20, 4)
  local.copy(h, 6, 4, 30)
  h.writeUInt32LE(offset, 42)
  return Buffer.concat([h, local.subarray(30)])
}
function endRecord(count: number, size: number, offset: number) {
  const h = Buffer.alloc(22)
  h.writeUInt32LE(0x06054b50, 0); h.writeUInt16LE(count, 8); h.writeUInt16LE(count, 10); h.writeUInt32LE(size, 12); h.writeUInt32LE(offset, 16)
  return h
}
const entryName = (labels: string[], f: FileEntry) => `${labels.indexOf(f.place)}/${f.name || path.posix.basename(f.place)}`

// Calls `each` with the checked contents of every file the manifest lists.
async function unzip(zip: string, m: Manifest, each: (f: FileEntry, data: Buffer) => Promise<void>) {
  const bad = () => new Error('That backup is damaged.')
  const labels = [...new Set(m.files.map(f => f.place))]
  const want = new Map(m.files.map(f => [entryName(labels, f), f]))
  const fd = await fs.promises.open(zip, 'r')
  try {
    const read = async (at: number, length: number) => {
      const b = Buffer.alloc(length)
      if ((await fd.read(b, 0, length, at)).bytesRead !== length) throw bad()
      return b
    }
    for (let at = 0; want.size;) {
      const h = await read(at, 30)
      if (h.readUInt32LE(0) !== 0x04034b50) throw bad()
      const packed = h.readUInt32LE(18), nameLength = h.readUInt16LE(26)
      const name = (await read(at + 30, nameLength)).toString('utf8')
      const f = want.get(name)
      at += 30 + nameLength + h.readUInt16LE(28)
      if (!f || packed > f.size + (f.size >> 8) + 1024) throw bad()
      const data = await inflate(await read(at, packed), { maxOutputLength: f.size || 1 }).catch(() => { throw bad() })
      if (data.length !== f.size || sha(data) !== f.sha256) throw bad()
      want.delete(name)
      at += packed
      await each(f, data)
    }
  } finally {
    await fd.close()
  }
}

// ---- Backups on disk: <folder>/<id>.zip and <id>.json ----
function readManifest(dir: string, id: string, key: string, limits: Limits): Manifest | null {
  try {
    const file = path.join(dir, `${id}.json`)
    const s = fs.lstatSync(file)
    if (!ID.test(id) || !s.isFile() || s.size > 4 << 20) return null
    const m = JSON.parse(fs.readFileSync(file, 'utf8')) as Manifest
    const text = (v: unknown, max: number) => typeof v === 'string' && v.length <= max
    if (m.format !== 1 || m.id !== id || m.key !== key || !Number.isSafeInteger(m.at) || !text(m.os, 20) || !/^[0-9a-f]{8}$/.test(m.computer)
      || !['played', 'update', 'uninstall', 'restore', 'manual', 'sync'].includes(m.why) || (m.version !== undefined && !text(m.version, 200))
      || (m.parents !== undefined && !(Array.isArray(m.parents) && m.parents.length <= 50 && m.parents.every(p => HASH.test(p))))
      || m.at >= 1e13 || !Array.isArray(m.files) || !m.files.length || m.files.length > limits.count * 4) return null
    const sizes = new Map<string, number>()
    const names = new Set<string>()
    for (const f of m.files) {
      if (!text(f.place, 600) || !text(f.name, 600) || !Number.isSafeInteger(f.size) || f.size < 0 || f.size > limits.file || !/^[0-9a-f]{64}$/.test(f.sha256)) return null
      // Names are relative, '/' separated and safe on every system.
      if (f.name && (f.name.includes('\\') || safeJoin('/r', f.name) !== `/r/${f.name}`)) return null
      sizes.set(f.place, (sizes.get(f.place) ?? 0) + f.size)
      names.add(`${f.place}\0${fold(f.name)}`)
    }
    if (names.size !== m.files.length || sizes.size > MAX_PLACES || [...sizes.values()].some(n => n > limits.place)) return null
    const zip = fs.lstatSync(path.join(dir, `${id}.zip`))
    return zip.isFile() && zip.size === m.zipSize ? m : null
  } catch { return null }
}

function list(dir: string, key: string, limits: Limits): Manifest[] {
  let names: string[] = []
  try { names = fs.readdirSync(dir) } catch {}
  // Exact names only: half-copied, temporary and "conflicted copy" files never match.
  return names.flatMap(n => (n.endsWith('.json') && readManifest(dir, n.slice(0, -5), key, limits)) || []).sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
}

async function zipMatches(dir: string, m: Manifest) {
  const hash = createHash('sha256')
  try { for await (const chunk of fs.createReadStream(path.join(dir, `${m.id}.zip`))) hash.update(chunk) } catch { return false }
  return hash.digest('hex') === m.zipSha256
}

function drop(dir: string, id: string) {
  fs.rmSync(path.join(dir, `${id}.json`), { force: true })
  fs.rmSync(path.join(dir, `${id}.zip`), { force: true })
}

// ---- The restore journal: what to undo when a restore is cut off ----
interface Step { target: string; tmp: string; old: string | null; sha256: string }
const JOURNAL = 'restore.journal'

function undoStep({ target, tmp, old, sha256 }: Step) {
  if (!lstat(path.dirname(target))) throw new Error("The save folder isn't there.")
  fs.rmSync(tmp, { force: true })
  if (old) {
    if (!lstat(old)) return // never moved aside
    fs.rmSync(target, { force: true })
    fs.renameSync(old, target)
  } else if (lstat(target)?.isFile() && sha(fs.readFileSync(target)) === sha256) fs.rmSync(target)
}

// False: something couldn't be put back, so the journal stays for another try.
function undo(steps: Step[], journal: string) {
  let done = true
  for (const step of [...steps].reverse()) try { undoStep(step) } catch (e) { done = false; console.error('recomps restore rollback', e) }
  if (done) fs.rmSync(journal, { force: true })
  return done
}

function settle(journal: string) {
  let lines: string[]
  try { lines = fs.readFileSync(journal, 'utf8').split('\n') } catch { return true }
  return undo(lines.flatMap(l => { try { return [JSON.parse(l) as Step] } catch { return [] } }), journal)
}

export function createSaves(dir: string, limits: Limits = LIMITS) {
  const local = (ctx: Ctx) => path.join(dir, ctx.key)
  const shared = (ctx: Ctx) => path.join(ctx.syncDir!, 'Splurge Recomps', syncKey(ctx) ?? ctx.key)
  const readJson = (file: string) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null } }
  function writeJson(file: string, data: unknown) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    // A name nobody can plant a link at beforehand.
    const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(data), { flag: 'wx' })
    fs.renameSync(tmp, file)
  }
  // A random label for this computer, never its name.
  function computer(): string {
    const file = path.join(dir, 'computer.json')
    let id = readJson(file)?.id
    if (!/^[0-9a-f]{8}$/.test(id)) writeJson(file, { id: id = randomBytes(4).toString('hex') })
    return id
  }
  // The last contents this computer and the sync folder agreed on, and what those were made on top of.
  const state = (ctx: Ctx): { base?: string; parents?: string[] } => readJson(path.join(local(ctx), 'sync-state.json')) ?? {}
  const base = (ctx: Ctx) => state(ctx).base
  const agree = (ctx: Ctx, hash: string, parents: string[] = []) => writeJson(path.join(local(ctx), 'sync-state.json'), { base: hash, parents })
  const syncKey = (ctx: Ctx) => ctx.syncKey === undefined ? ctx.key : ctx.syncKey
  const theirList = (ctx: Ctx) => syncKey(ctx) === null ? [] : list(shared(ctx), syncKey(ctx)!, limits).filter(m => m.at <= Date.now() + FUTURE)

  const view = (m: Manifest, from: 'here' | 'sync'): SaveBackup => ({
    id: m.id, key: m.key, at: m.at, why: m.why, version: m.version, os: m.os, computer: m.computer, from,
    files: m.files.length, bytes: m.files.reduce((n, f) => n + f.size, 0),
  })

  function prune(ctx: Ctx, protect: string[]) {
    const all = list(local(ctx), ctx.key, limits)
    const oldest = [...all].reverse().filter(m => !protect.includes(m.id))
    const last = (m: Manifest) => m.why === 'manual' || m.keep === true
    const order = [...oldest.filter(m => !last(m)), ...oldest.filter(last)]
    for (const m of order.slice(0, Math.max(0, all.length - Math.max(1, ctx.keep)))) drop(local(ctx), m.id)
  }

  // Zips the current saves. null: there are none, or they are the same as the newest backup.
  // `copy`: the backup that holds them either way. `keep`: prune it last.
  async function backup(ctx: Ctx, why: SaveBackup['why'], protect: string[] = [], keep?: boolean): Promise<{ made: SaveBackup | null; copy?: Manifest; warning?: string; paths: Set<string> }> {
    const folder = local(ctx)
    const now = await collect(ctx, limits)
    const newest = list(folder, ctx.key, limits)[0]
    if (!now.files.length) return { made: null, warning: now.warning, paths: now.paths }
    if (newest && contentHash(newest.files) === contentHash(now.files) && await zipMatches(folder, newest)) {
      if (keep && !newest.keep) writeJson(path.join(folder, `${newest.id}.json`), { ...newest, keep })
      return { made: null, copy: newest, warning: now.warning, paths: now.paths }
    }

    fs.mkdirSync(folder, { recursive: true })
    const at = Math.max(Date.now(), (newest?.at ?? 0) + 1)
    const id = `${at}-${computer()}`
    const part = path.join(folder, `${id}.zip.tmp`)
    fs.rmSync(part, { force: true })
    const out = await fs.promises.open(part, 'wx')
    const hash = createHash('sha256')
    const central: Buffer[] = []
    const labels: string[] = []
    let offset = 0
    const write = async (b: Buffer) => { hash.update(b); await out.writeFile(b); offset += b.length }
    try {
      // Read again while writing, so the manifest says exactly what went in.
      const packed = await collect(ctx, limits, async (f, data) => {
        if (!labels.includes(f.place)) labels.push(f.place)
        const body = await deflate(data)
        const head = localHeader(Buffer.from(entryName(labels, f)), crc32(data), body.length, data.length)
        central.push(centralHeader(head, offset))
        await write(head)
        await write(body)
      })
      const start = offset
      const directory = Buffer.concat(central)
      await write(directory)
      await write(endRecord(central.length, directory.length, start))
      await out.close()
      fs.renameSync(part, path.join(folder, `${id}.zip`))
      const m: Manifest = { format: 1, id, key: ctx.key, at, why, version: ctx.version, os: ctx.os, computer: computer(), files: packed.files, zipSize: offset, zipSha256: hash.digest('hex'), ...(keep ? { keep } : {}) }
      writeJson(path.join(folder, `${id}.json`), m)
      // One that can't be read back would be invisible, while the caller thinks the saves are safe.
      if (!readManifest(folder, id, ctx.key, limits)) {
        drop(folder, id)
        throw new Error("The backup couldn't be read back (too many files, or names that clash), so it wasn't kept.")
      }
      prune(ctx, [...protect, id])
      return { made: view(m, 'here'), copy: m, warning: packed.warning, paths: packed.paths }
    } catch (e) {
      await out.close().catch(() => {})
      fs.rmSync(part, { force: true })
      throw e
    }
  }

  // ---- Restore ----
  function throughLink(place: string, file: string) {
    const parts = path.relative(place, file).split(path.sep).filter(Boolean)
    for (let i = 0; i <= parts.length; i++) if (lstat(path.join(place, ...parts.slice(0, i)))?.isSymbolicLink()) return true
    return false
  }

  async function apply(ctx: Ctx, folder: string, m: Manifest, keep?: boolean) {
    const journal = path.join(local(ctx), JOURNAL)
    if (!settle(journal)) throw new Error("An earlier restore couldn't be undone yet. Close anything using the save folder, then try again.")
    if (!await zipMatches(folder, m)) throw new Error('That backup is damaged.')
    // Check every file before anything is touched.
    await unzip(path.join(folder, `${m.id}.zip`), m, async () => {})
    const safety = await backup(ctx, 'restore', [m.id], keep)
    const tag = randomBytes(4).toString('hex')
    const done: Step[] = []
    const unknown = new Set<string>()
    let replaced = 0, unsafe = 0, unsaved = 0
    try {
      await unzip(path.join(folder, `${m.id}.zip`), m, async (f, data) => {
        const place = placeFor(ctx, f.place)
        if (!place) return void unknown.add(f.place)
        const target = fileAt(place, f.name)
        if (!target || refused(ctx, target) || isProgramData(data) || throughLink(place, target)) return void unsafe++
        const here = lstat(target)
        if (here) {
          if (!here.isFile()) return void unsafe++
          if (here.size === data.length && sha(await fs.promises.readFile(target)) === f.sha256) return
          if (!safety.paths.has(fold(target))) return void unsaved++
        }
        fs.mkdirSync(path.dirname(target), { recursive: true })
        const tmp = `${target}.${tag}.splurge-tmp`
        const step: Step = { target, tmp, old: here ? `${target}.${tag}.splurge-old` : null, sha256: f.sha256 }
        try {
          // Written down first, so a restore that is cut off is undone on the next start.
          fs.mkdirSync(path.dirname(journal), { recursive: true })
          fs.appendFileSync(journal, JSON.stringify(step) + '\n')
          done.push(step)
          await fs.promises.writeFile(tmp, data, { flag: 'wx' })
          if (step.old) fs.renameSync(target, step.old)
          fs.renameSync(tmp, target)
        } finally {
          fs.rmSync(tmp, { force: true })
        }
        replaced++
      })
    } catch (e: any) {
      if (!undo(done, journal)) {
        const copy = safety.copy ? ` A copy of them from before is the backup made ${new Date(safety.copy.at).toLocaleString()}.` : ''
        throw new Error(`The restore failed and some saves couldn't be put back.${copy} Close anything using the save folder and restart Splurge to try again.`)
      }
      throw new Error(`The restore failed, so your saves were put back. ${['EBUSY', 'EPERM', 'EACCES'].includes(e.code) ? 'Close anything using the save folder, then try again.' : e.message}`)
    }
    fs.rmSync(journal, { force: true })
    for (const { old } of done) if (old) try { fs.rmSync(old, { force: true }) } catch {}

    const restored = new Set(m.files.flatMap(f => { const p = placeFor(ctx, f.place); const t = p && fileAt(p, f.name); return t ? [fold(t)] : [] }))
    const extra = [...(await collect(ctx, limits)).paths].filter(p => !restored.has(p)).length
    const notes = [
      extra && `${extra} newer file${extra > 1 ? 's that aren\'t' : ' that isn\'t'} in this backup ${extra > 1 ? 'were' : 'was'} left in place.`,
      unknown.size && `Not restored, because this computer doesn't know these places: ${[...unknown].join(', ')}.`,
      unsafe && `${unsafe} unsafe file${unsafe > 1 ? 's were' : ' was'} skipped.`,
      unsaved && `${unsaved} file${unsaved > 1 ? 's were' : ' was'} too big to back up first, so not overwritten.`,
    ].filter(Boolean)
    return { replaced, warning: notes.join(' ') || undefined }
  }

  // ---- Sync folder ----
  const missing = (ctx: Ctx) => { try { return !fs.statSync(ctx.syncDir!).isDirectory() } catch { return true } }

  async function theirsNewest(ctx: Ctx) {
    for (const m of theirList(ctx)) if (await zipMatches(shared(ctx), m)) return m
    return null
  }

  async function sync(ctx: Ctx): Promise<{ sync: SaveState['sync']; theirs?: Manifest; ours?: string; warning?: string; unknown?: string[] }> {
    if (!ctx.syncDir) return { sync: 'off' }
    if (syncKey(ctx) === null) return places(ctx).length ? { sync: 'off', warning: "Sync is off for this app: a program or folder you added can't be matched to another computer." } : { sync: 'off' }
    if (missing(ctx)) return { sync: places(ctx).length ? 'folder-missing' : 'off' }
    const theirs = await theirsNewest(ctx)
    const unknown = theirs ? unplaced(ctx, theirs) : []
    if (!theirs && !places(ctx).length) return { sync: 'off' }
    const { files } = await collect(ctx, limits)
    const ours = files.length ? contentHash(files) : undefined
    if (!theirs) return { sync: ours ? 'ours-newer' : 'same', ours }
    const hash = contentHash(theirs.files)
    if (hash === ours) return { sync: 'same', ours, theirs }
    if (hash === base(ctx) && ours) return { sync: 'ours-newer', ours, theirs }
    const newer = theirs.version && ctx.version && theirs.version.replace(/^v/i, '').localeCompare(ctx.version.replace(/^v/i, ''), undefined, { numeric: true }) > 0
    const warning = [
      newer && `The synced saves come from a newer version of the app (${theirs.version}).`,
      theirs.os !== ctx.os && !ctx.crossPlatform && `The synced saves come from ${theirs.os === 'linux' ? 'Linux' : 'Windows'} and may not work here.`,
      unknown.length && `Some synced saves belong in a place this computer doesn't know: ${unknown.map(placeName).join(', ')}.`,
    ].filter(Boolean).join(' ') || undefined
    // Taken without asking only when they were made on top of what is here. Otherwise the two went their own ways.
    const follows = ours === base(ctx) && theirs.parents?.includes(ours!)
    return { sync: !ours || follows ? 'theirs-newer' : 'conflict', ours, theirs, warning, unknown }
  }

  // Copies the newest backup of the current saves into the sync folder: write under a temporary name, then rename.
  // `over`: synced saves the user chose to replace with these.
  async function push(ctx: Ctx, over?: string) {
    if (syncKey(ctx) === null) return
    const { paths } = await backup(ctx, 'sync')
    if (!paths.size) return
    const newest = list(local(ctx), ctx.key, limits)[0]
    if (!newest || missing(ctx)) return
    const to = shared(ctx)
    fs.mkdirSync(to, { recursive: true })
    const before = theirList(ctx)
    // It must count as the newest even if another computer's clock runs ahead.
    const at = Math.max(Date.now(), (before[0]?.at ?? 0) + 1)
    const id = `${at}-${computer()}`
    const part = path.join(to, `${id}.${randomBytes(4).toString('hex')}.tmp`)
    fs.copyFileSync(path.join(local(ctx), `${newest.id}.zip`), part, fs.constants.COPYFILE_EXCL)
    fs.renameSync(part, path.join(to, `${id}.zip`))
    const was = state(ctx)
    const parents = [...new Set([over, was.base, ...was.parents ?? []].filter((h): h is string => !!h))].slice(0, 50)
    const { keep, ...rest } = newest
    writeJson(path.join(to, `${id}.json`), { ...rest, key: syncKey(ctx), id, at, computer: computer(), parents })
    for (const m of before.slice(SYNC_KEEP - 1)) drop(to, m.id)
    agree(ctx, contentHash(newest.files), parents)
  }

  async function take(ctx: Ctx, theirs: Manifest) {
    // Taking only a part and calling it agreed would drop the rest at the next push.
    const unknown = unplaced(ctx, theirs)
    if (unknown.length) throw new Error(`Nothing was copied: first pick the folder for ${unknown.map(placeName).join(', ')}, because this computer doesn't know where those saves go.`)
    const r = await apply(ctx, shared(ctx), theirs, true)
    agree(ctx, contentHash(theirs.files), theirs.parents)
    return r
  }

  return {
    backup,
    computer,
    sync,
    push,
    // Local backups, and ones other computers left in the sync folder.
    backups(ctx: Ctx): SaveBackup[] {
      const me = computer()
      const theirs = ctx.syncDir ? theirList(ctx).filter(m => m.computer !== me) : []
      return [...list(local(ctx), ctx.key, limits).map(m => view(m, 'here')), ...theirs.map(m => view(m, 'sync'))].sort((a, b) => b.at - a.at)
    },
    view,
    async restore(ctx: Ctx, id: string) {
      const folders: [string, string][] = [[local(ctx), ctx.key]]
      if (ctx.syncDir && syncKey(ctx) !== null) folders.push([shared(ctx), syncKey(ctx)!])
      for (const [folder, key] of folders) {
        const m = ID.test(id) && readManifest(folder, id, key, limits)
        if (!m) continue
        if (folder !== local(ctx)) unplaced(ctx, m)
        return apply(ctx, folder, m)
      }
      throw new Error("That backup isn't there any more.")
    },
    remove(ctx: Ctx, id: string) {
      if (!ID.test(id) || !readManifest(local(ctx), id, ctx.key, limits)) throw new Error("Only backups made on this computer can be deleted.")
      drop(local(ctx), id)
    },
    // Undoes this app's cut-off restore, if any. False: it still can't be.
    settle: (key: string) => settle(path.join(dir, key, JOURNAL)),
    // On start: undoes restores that were cut off.
    recover() {
      let keys: string[] = []
      try { keys = fs.readdirSync(dir) } catch {}
      for (const k of keys) settle(path.join(dir, k, JOURNAL))
    },
    // Before the app starts. 'differ': the user has to pick. Otherwise newer synced saves are fetched.
    async beforePlay(ctx: Ctx): Promise<{ differ: boolean; warning?: string }> {
      const s = await sync(ctx)
      if (s.sync === 'same' && s.ours && s.ours !== base(ctx)) agree(ctx, s.ours, s.theirs?.parents)
      if (s.sync === 'ours-newer') await push(ctx)
      // Anything doubtful about newer saves is asked, not just taken.
      if (s.sync === 'conflict' || (s.sync === 'theirs-newer' && s.warning)) {
        await backup(ctx, 'sync', [], true)
        return { differ: true, warning: s.warning }
      }
      if (s.sync === 'theirs-newer') return { differ: false, warning: (await take(ctx, s.theirs!)).warning }
      return { differ: false }
    },
    async resolve(ctx: Ctx, which: 'ours' | 'theirs') {
      if (!ctx.syncDir || missing(ctx)) throw new Error("The sync folder can't be found.")
      if (syncKey(ctx) === null) throw new Error("This app's saves can't be synced.")
      const theirs = await theirsNewest(ctx)
      if (which === 'ours') {
        await backup(ctx, 'sync', [], true)
        return push(ctx, theirs ? contentHash(theirs.files) : undefined)
      }
      if (!theirs) throw new Error('There are no synced saves to take.')
      return (await take(ctx, theirs)).warning
    },
  }
}
export type Saves = ReturnType<typeof createSaves>

// ---- Guessing where an app keeps its saves ----
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const JUNK = /log|cache|crash|shader|dump|temp|telemetry/i
const SAVEY = /save|\.(sav|srm|sra|eep|fla|mpk|state)$|profile/i

// First-level names in likely folders that changed since `since` and look like this app's saves.
export function suggest(ctx: Ctx, since: number, name: string, parents: string[]): string[] {
  const app = ctx.roots.app
  const known = places(ctx)
  const title = plain(name)
  const found: string[] = []
  for (const parent of [...app ? [app] : [], ...parents]) {
    let names: string[] = []
    try { names = fs.readdirSync(parent).slice(0, 500) } catch {}
    for (const n of names) {
      const full = path.join(parent, n)
      if (found.length >= 10 || JUNK.test(n) || PROGRAM.test(n) || found.includes(full) || !allowed(ctx, full) || known.some(k => within(k.path, full) || within(full, k.path))) continue
      let changed = false, savey = SAVEY.test(n), seen = 0
      const walk = (p: string, depth: number) => {
        const s = lstat(p)
        if (!s || s.isSymbolicLink() || seen++ > 200) return
        if (s.isDirectory()) {
          if (depth < 3) try { for (const c of fs.readdirSync(p)) walk(path.join(p, c), depth + 1) } catch {}
          return
        }
        const released = app && within(app, p) && ctx.release[path.relative(app, p).replaceAll('\\', '/')]
        if (s.mtimeMs < since || released || PROGRAM.test(p) || JUNK.test(path.basename(p))) return
        changed = true
        savey ||= SAVEY.test(path.basename(p))
      }
      walk(full, 0)
      const mine = plain(n).length > 3 && title.length > 3 && (plain(n).includes(title) || title.includes(plain(n)))
      if (changed && (savey || mine)) found.push(full)
    }
  }
  return found
}
