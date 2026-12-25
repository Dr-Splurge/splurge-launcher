// Gives the app the user's chosen copies: placed under its folders, or passed when it starts.
// The user's own file is never changed, moved or deleted. Pass `fs` as original-fs from the app.
import nodeFs from 'node:fs'
import path from 'node:path'
import type { Entry, LauncherInfo, SetupFile, SetupStatus } from '../../src/recomps/types'
import { BLOCKED_ENV, safeJoin } from './logic'
import type { PortInput } from './portfile'
import { STARTUP } from './saves'
import { extensionsOf, hashFile, n64Chunks, n64Order, withUnpacked, type N64Order, type RomOptions } from './roms'

export type Root = 'app' | 'data' | 'config' | 'localData'
export interface ApplyOptions extends Omit<RomOptions, 'title' | 'cache'> {
  roots: Record<Root, string>
  replace?: string // the slot whose new choice replaces the placed file ('*': all); otherwise what is there stays
}
export interface Applied {
  args: string[] // positional ones first
  env: Record<string, string>
  inputs: Record<string, string> // by the port file's input id (portInput, else the slot id), for {input:id}
  placed: { id: string; path: string; backup?: string }[]
  problems: { id: string; message: string }[]
}

const slots = (launcher?: LauncherInfo) => (launcher?.setupFiles ?? []).filter(f => f && typeof f.id === 'string' && f.id)

export function setupStatus(launcher: LauncherInfo | undefined, chosen: Entry['setup'] = {}, off = false): SetupStatus {
  return {
    off,
    slots: slots(launcher).map(f => ({
      id: f.id, label: f.label || f.id, prompt: f.prompt, required: f.required !== false, kind: f.kind === 'folder' ? 'folder' as const : 'file' as const,
      extensions: extensionsOf(f), using: chosen[f.id]?.path,
      state: chosen[f.id]?.path ? 'ready' as const : chosen[f.id]?.skipped ? 'skipped' as const : 'missing' as const,
    })),
  }
}

// Adds the port's own inputs that the catalog has no slot for.
export function withPortInputs(launcher: LauncherInfo | undefined, inputs: PortInput[] = []): LauncherInfo | undefined {
  const have = new Set(slots(launcher).flatMap(f => [f.id, f.portInput]))
  const more = inputs.filter(i => !have.has(i.id)).map((i): SetupFile => ({
    id: i.id, label: i.label, prompt: i.help, required: !i.optional, kind: i.kind === 'folder' ? 'folder' : 'file', destination: i.destination,
    extensions: i.extensions, contains: i.contains, accepted: i.sha256 ? [{ algo: 'sha256', value: i.sha256 }] : [], portInput: i.id,
  }))
  return more.length ? { ...launcher, setupFiles: [...slots(launcher), ...more] } : launcher
}

// The closest folder that exists must really be inside the root (a link inside the app could point anywhere).
async function insideRoot(fs: typeof nodeFs, root: string, dest: string) {
  let at = path.dirname(dest)
  while (at !== path.dirname(at)) {
    try {
      const real = await fs.promises.realpath(at)
      const rel = path.relative(await fs.promises.realpath(root), real)
      return !rel.startsWith('..') && !path.isAbsolute(rel)
    } catch {
      at = path.dirname(at)
    }
  }
  return false
}

async function lstat(fs: typeof nodeFs, p: string) {
  try { return await fs.promises.lstat(p) } catch { return null }
}

async function backup(fs: typeof nodeFs, file: string) {
  let to = file + '.bak'
  for (let n = 1; await lstat(fs, to); n++) to = `${file}.bak${n}`
  await fs.promises.rename(file, to)
  return to
}

// Copies one file to `dest` (never a link, so the app can't change the original); returns where a different file that was there went.
async function placeFile(source: string, dest: string, o: ApplyOptions) {
  const fs = o.fs ?? nodeFs
  const ext = path.extname(dest).slice(1).toLowerCase()
  let order: N64Order | null = null // set when the copy needs another byte order
  if (ext === 'z64' || ext === 'v64' || ext === 'n64') {
    const handle = await fs.promises.open(source, 'r')
    const head = Buffer.alloc(4)
    try { await handle.read(head, 0, 4, 0) } finally { await handle.close() }
    const from = n64Order(head)
    if (from && from !== ext) order = ext
  }
  await fs.promises.mkdir(path.dirname(dest), { recursive: true })
  const part = dest + '.part'
  await fs.promises.rm(part, { force: true })
  if (order) await fs.promises.writeFile(part, n64Chunks(fs, source, order, o.signal))

  let kept: string | undefined
  const there = await lstat(fs, dest)
  if (there) {
    const made = order ? part : source
    if (there.isFile() && (await fs.promises.stat(made)).size === there.size && await sameBytes(fs, made, dest)) {
      await fs.promises.rm(part, { force: true })
      return
    }
    kept = await backup(fs, dest)
  }
  if (!order) await fs.promises.copyFile(source, part)
  await fs.promises.rename(part, dest)
  return kept
}

async function sameBytes(fs: typeof nodeFs, a: string, b: string) {
  const [x, y] = [await fs.promises.open(a, 'r'), await fs.promises.open(b, 'r')]
  try {
    const p = Buffer.alloc(1 << 20), q = Buffer.alloc(1 << 20)
    for (;;) {
      const [{ bytesRead: n }, { bytesRead: m }] = [await x.read(p, 0, p.length), await y.read(q, 0, q.length)]
      if (n !== m || !p.subarray(0, n).equals(q.subarray(0, m))) return false
      if (!n) return true
    }
  } finally {
    await x.close()
    await y.close()
  }
}

async function placeFolder(source: string, dest: string, o: ApplyOptions, keep: boolean, depth = 0) {
  const fs = o.fs ?? nodeFs
  if (depth > 20) throw new Error('That folder is nested too deeply.')
  o.signal?.throwIfAborted()
  const there = await lstat(fs, dest)
  if (there && !there.isDirectory()) await backup(fs, dest)
  await fs.promises.mkdir(dest, { recursive: true })
  for (const e of await fs.promises.readdir(source, { withFileTypes: true })) {
    const from = path.join(source, e.name), to = path.join(dest, e.name)
    if (e.isDirectory()) await placeFolder(from, to, o, keep, depth + 1)
    else if (e.isFile() && !(keep && await lstat(fs, to))) await placeFile(from, to, o) // links are skipped
  }
}

export async function applySetup(launcher: LauncherInfo | undefined, chosen: Entry['setup'], o: ApplyOptions): Promise<Applied> {
  const fs = o.fs ?? nodeFs
  const out: Applied = { args: [], env: {}, inputs: {}, placed: [], problems: [] }
  const positional: string[] = []
  for (const spec of slots(launcher)) {
    const source = chosen?.[spec.id]?.path
    if (!source) continue
    o.signal?.throwIfAborted()
    try {
      const target = await deliver(spec, source)
      if (spec.portInput) out.inputs[spec.portInput] = target
      else out.inputs[spec.id] = target
      if (spec.env) {
        if (!/^[A-Za-z_]\w{0,63}$/.test(spec.env) || BLOCKED_ENV.test(spec.env)) throw new Error("The catalog asks to set a system variable, which isn't allowed.")
        out.env[spec.env] = target
      }
      if (spec.positional) positional.push(target)
      if (spec.flag) {
        if (!/^[-+/]{1,2}[\w.:-]{0,60}=?$/.test(spec.flag)) throw new Error("The catalog's launch option for this file isn't usable.")
        out.args.push(...(spec.flag.endsWith('=') ? [spec.flag + target] : [spec.flag, target]))
      }
    } catch (e) {
      o.signal?.throwIfAborted()
      out.problems.push({ id: spec.id, message: (e as Error).message })
    }
  }
  out.args.unshift(...positional)
  return out

  // The path the app should use: the user's own file, or the placed copy.
  async function deliver(spec: SetupFile, source: string): Promise<string> {
    let stat: nodeFs.Stats
    try { stat = await fs.promises.stat(source) } catch { throw new Error(`Your copy isn't at ${source} any more.`) }
    const folder = spec.kind === 'folder'
    if (stat.isDirectory() !== folder) throw new Error(folder ? 'This needs a folder, not a file.' : 'This needs a file, not a folder.')
    const zipped = !folder && /\.(zip|7z)$/i.test(source) && !extensionsOf(spec).includes(path.extname(source).slice(1).toLowerCase())
    const passed = !!(spec.flag || spec.env || spec.positional || spec.portInput)
    // Passed as it is, unless the catalog names a place or it has to be unpacked first.
    if (!spec.destination && passed && !zipped) return source
    const put = async (file: string) => {
      const root = o.roots[spec.root ?? 'app']
      const dest = root && safeJoin(root, spec.destination || path.basename(file))
      if (!dest || STARTUP.test(dest.replaceAll('\\', '/'))) throw new Error("The catalog's place for this file isn't allowed.")
      await fs.promises.mkdir(root, { recursive: true })
      // What's already there may have been changed by the app since: only a new choice replaces it.
      const keep = o.replace !== '*' && o.replace !== spec.id
      if (!await insideRoot(fs, root, dest)) throw new Error("The catalog's place for this file leads outside the app's folders.")
      if (folder) {
        const rel = path.relative(source, dest)
        if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw new Error("That folder holds the app's own folder.")
        await placeFolder(source, dest, o, keep)
        out.placed.push({ id: spec.id, path: dest })
      } else if (!keep || !await lstat(fs, dest)) {
        const kept = await placeFile(file, dest, o)
        out.placed.push({ id: spec.id, path: dest, ...(kept ? { backup: kept } : {}) })
      }
      return dest
    }
    // Don't unpack a zip again when its file is already in place.
    const set = zipped && o.replace !== '*' && o.replace !== spec.id && spec.destination && safeJoin(o.roots[spec.root ?? 'app'], spec.destination)
    if (set && await lstat(fs, set)) return set
    return zipped ? withUnpacked(spec, source, o, put) : put(source)
  }
}
