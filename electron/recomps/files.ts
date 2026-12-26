// Putting release files into an app's folder and taking them out again, without ever losing the user's own files.
// The caller passes `original-fs` (Electron's plain fs treats .asar files as folders); tests pass node's fs.
import { createHash } from 'node:crypto'
import nodeFs from 'node:fs'
import path from 'node:path'
import type { LauncherInfo } from '../../src/recomps/types'

export interface FileInfo { size: number; hash: string; mtime?: number }
export interface Manifest { dir: string; files: Record<string, FileInfo>; launcher?: LauncherInfo } // file keys: relative, '/'
interface Journal { dir: string; backup: string; old: Manifest | null; added: string[]; moved: string[] }

export function createFiles(fs: typeof nodeFs, manifestDir: string, userData: (rel: string, launcher?: LauncherInfo) => boolean, caseless = process.platform === 'win32') {
  const manifestFile = (key: string) => path.join(manifestDir, `${key}.json`)
  const journalFile = (key: string) => path.join(manifestDir, `${key}.journal`)
  const norm = (rel: string) => caseless ? rel.toLowerCase() : rel
  const at = (dir: string, rel: string) => path.join(dir, ...rel.split('/'))
  const lstat = (p: string) => { try { return fs.lstatSync(p) } catch { return null } }
  const readJson = <T>(file: string): T | null => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null } }
  function writeJson(file: string, data: unknown) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file + '.tmp', JSON.stringify(data))
    fs.renameSync(file + '.tmp', file)
  }

  // Every file and folder under `dir`. Strict (for downloads): refuses links that lead outside it, and anything that
  // isn't a file or folder. Lenient (for installed folders): such links are only listed in `outside`, never followed.
  function tree(dir: string, lenient = false) {
    const files: string[] = []
    const dirs: string[] = []
    const outside: string[] = []
    const root = fs.realpathSync(dir)
    const walk = (rel: string) => {
      let names: string[] = []
      try { names = fs.readdirSync(rel ? at(dir, rel) : dir) as string[] } catch (e) { if (!lenient) throw e }
      for (const name of names) {
        const child = rel ? `${rel}/${name}` : name
        const s = fs.lstatSync(at(dir, child))
        if (s.isSymbolicLink()) {
          let real = ''
          try { real = fs.realpathSync(at(dir, child)) } catch {}
          if (real === root || real.startsWith(root + path.sep)) files.push(child)
          else if (lenient) outside.push(child)
          else throw new Error(real ? 'The download contains a link that leads outside its folder, so it was not installed.' : 'The download contains a broken link, so it was not installed.')
        } else if (s.isDirectory()) { dirs.push(child); walk(child) }
        else if (s.isFile()) files.push(child)
        else if (!lenient) throw new Error('The download contains something that is not a file, so it was not installed.')
      }
    }
    walk('')
    return { files, dirs, outside }
  }

  // The first folder on the way to `rel` that is a link ('' when none is).
  function linked(dir: string, rel: string) {
    const parts = rel.split('/')
    for (let i = 1; i < parts.length; i++) {
      const p = parts.slice(0, i).join('/')
      if (lstat(at(dir, p))?.isSymbolicLink()) return p
    }
    return ''
  }

  async function info(file: string): Promise<FileInfo> {
    const s = fs.lstatSync(file)
    const hash = createHash('sha256')
    if (s.isSymbolicLink()) hash.update(fs.readlinkSync(file))
    else for await (const chunk of fs.createReadStream(file)) hash.update(chunk)
    return { size: s.size, hash: hash.digest('hex'), mtime: s.mtimeMs }
  }
  const unchanged = async (file: string, was: FileInfo) => {
    const s = lstat(file)
    return !!s && !s.isDirectory() && s.size === was.size && (await info(file)).hash === was.hash
  }

  // Many files at once, without holding up the app.
  async function each<T>(items: T[], job: (item: T) => Promise<unknown>) {
    for (let i = 0; i < items.length; i += 64) await Promise.all(items.slice(i, i + 64).map(job))
  }

  // Everything that isn't a folder; links are listed, never followed.
  async function listed(dir: string, rel = '', out: string[] = []) {
    for (const e of await fs.promises.readdir(rel ? at(dir, rel) : dir, { withFileTypes: true }).catch(() => [])) {
      const child = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) await listed(dir, child, out)
      else out.push(child)
    }
    return out
  }

  function removeEmpty(dir: string, rels: string[]) {
    const dirs = new Set<string>()
    for (const rel of rels) for (let p = path.posix.dirname(rel); p !== '.'; p = path.posix.dirname(p)) dirs.add(p)
    // Never a link, or anything behind one: removing a link's "empty folder" removes the link.
    for (const d of [...dirs].sort((a, b) => b.length - a.length)) if (!linked(dir, d) && !lstat(at(dir, d))?.isSymbolicLink()) try { fs.rmdirSync(at(dir, d)) } catch {}
    try { fs.rmdirSync(dir) } catch {}
  }

  // A folder holding nothing but empty folders.
  function removeHollow(p: string) {
    for (const name of fs.readdirSync(p) as string[]) removeHollow(path.join(p, name))
    fs.rmdirSync(p)
  }

  function rollback(key: string, j: Journal) {
    // The app's drive isn't there: keep the journal and the backup for when it is.
    if (!lstat(path.dirname(j.dir))) return
    let failed = false
    const step = (what: string, fn: () => void) => { try { fn() } catch (e) { failed = true; console.error('recomps rollback', what, e) } }
    for (const rel of j.added) step(rel, () => {
      if (!linked(j.dir, rel) && !lstat(at(j.dir, rel))?.isDirectory()) fs.rmSync(at(j.dir, rel), { force: true })
    })
    step(j.dir, () => removeEmpty(j.dir, j.added))
    for (const rel of j.moved) step(rel, () => {
      if (!lstat(at(j.backup, rel))) return
      const target = at(j.dir, rel)
      if (lstat(target)?.isDirectory()) removeHollow(target)
      else fs.rmSync(target, { force: true })
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.renameSync(at(j.backup, rel), target)
    })
    if (failed) return // the journal and backup stay, to be tried again
    step(key, () => {
      if (j.old) writeJson(manifestFile(key), j.old)
      else fs.rmSync(manifestFile(key), { force: true })
      fs.rmSync(journalFile(key), { force: true })
    })
  }

  // Finishes undoing an earlier change before another one may start.
  function settle(key: string) {
    const j = readJson<Journal>(journalFile(key))
    if (j) rollback(key, j)
    if (lstat(journalFile(key))) throw new Error("An earlier update of this app couldn't be undone yet. Make sure its drive is connected and the app is closed, then try again.")
  }

  return {
    tree,

    // A folder under `appsDir` named after `base` that nothing uses: not in `taken`, and missing or empty.
    freeFolder(appsDir: string, base: string, taken: string[]) {
      const same = (p: string) => norm(path.resolve(p))
      const used = new Set(taken.map(same))
      for (let i = 1; i <= 100; i++) {
        const dir = path.join(appsDir, i > 1 ? `${base}-${i}` : base)
        if (used.has(same(dir))) continue
        try { if (!(fs.readdirSync(dir) as string[]).length) return dir }
        catch (e: any) {
          if (e.code === 'ENOENT') return dir
          if (e.code !== 'ENOTDIR') throw new Error(`The apps folder can't be read: ${appsDir}`)
        }
      }
      throw new Error(`No free folder name was found in ${appsDir}`)
    },

    manifest: (key: string) => readJson<Manifest>(manifestFile(key)),
    // An earlier change to this app's files is still waiting to be undone.
    pending: (key: string) => !!lstat(journalFile(key)),
    // The app's files stay, but are no longer ours to update or remove.
    forget(key: string) {
      settle(key)
      fs.rmSync(manifestFile(key), { force: true })
    },
    // The app's folder is now somewhere else.
    relocate(key: string, dir: string) {
      const m = readJson<Manifest>(manifestFile(key))
      if (m) writeJson(manifestFile(key), { ...m, dir })
    },
    manifests(): [string, Manifest][] {
      let names: string[] = []
      try { names = fs.readdirSync(manifestDir).filter(f => f.endsWith('.json')) } catch {}
      return names.flatMap(f => { const m = readJson<Manifest>(path.join(manifestDir, f)); return m ? [[f.slice(0, -5), m] as [string, Manifest]] : [] })
    },

    // Backup folders still needed because their rollback hasn't finished.
    backups(): string[] {
      let names: string[] = []
      try { names = fs.readdirSync(manifestDir).filter(f => f.endsWith('.journal')) } catch {}
      return names.flatMap(f => readJson<Journal>(path.join(manifestDir, f))?.backup ?? [])
    },

    // Undoes any install or update that was cut off. Run before anything else.
    recover() {
      let names: string[] = []
      try { names = fs.readdirSync(manifestDir).filter(f => f.endsWith('.journal')) } catch {}
      for (const f of names) {
        const j = readJson<Journal>(path.join(manifestDir, f))
        try {
          if (j) rollback(f.slice(0, -8), j)
          else fs.rmSync(path.join(manifestDir, f), { force: true })
        } catch (e) { console.error('recomps recover', f, e) } // one bad journal must not stop the app starting
      }
    },

    // Is one of the app's programs or libraries held open (running)?
    inUse(dir: string, rels: string[]) {
      return rels.some(rel => {
        if (!/\.(exe|dll|appimage|so|x86_64)$/i.test(rel)) return false
        try { fs.closeSync(fs.openSync(at(dir, rel), 'r+')) } catch (e: any) { return e.code === 'EBUSY' || e.code === 'ETXTBSY' }
        return false
      })
    },

    // Moves the unpacked release in `source` into `dir` (same drive). Files we didn't add are never touched;
    // changed saves and settings are kept. Anything failing puts `dir` back as it was.
    async place(key: string, source: string, dir: string, backup: string, launcher?: LauncherInfo) {
      settle(key)
      const { files, dirs } = tree(source)
      const old = readJson<Manifest>(manifestFile(key))
      const before = new Map(old && path.resolve(old.dir) === path.resolve(dir) ? Object.entries(old.files).map(([k, v]) => [norm(k), { rel: k, ...v }]) : [])
      const next: Manifest = { dir, files: {}, launcher }
      const j: Journal = { dir, backup, old, added: [], moved: [] }
      const put: string[] = []
      const blockers: string[] = [] // old folders that a file now replaces
      const incoming = new Set(files.map(norm))
      // Something of an earlier release that this one drops, still as we left it: it may make way.
      const ours = async (rel: string) => {
        const was = before.get(norm(rel))
        return !!was && !incoming.has(norm(rel)) && !linked(dir, rel) && unchanged(at(dir, rel), was)
      }
      const mine = (rel: string) => userData(rel, launcher) || userData(rel, old?.launcher)
      for (const rel of files) {
        const target = at(dir, rel)
        // A link already in the folder could send the file somewhere else.
        const link = linked(dir, rel)
        if (link && !await ours(link)) throw new Error(`"${rel}" goes through a link in the app's folder, so nothing was changed.`)
        const was = before.get(norm(rel))
        const here = link ? null : lstat(target)
        const fresh = await info(at(source, rel))
        if (here?.isDirectory()) {
          const inside = tree(target, true)
          let clear = !inside.outside.length
          for (const f of inside.files) clear &&= await ours(`${rel}/${f}`)
          if (!clear) throw new Error(`A folder is in the way of "${rel}", so nothing was changed.`)
          blockers.push(rel)
          j.added.push(rel)
        } else if (here) {
          const same = await unchanged(target, was ?? fresh)
          if (!was && !same) continue // the user's own file
          if (was && !same && mine(rel)) { next.files[rel] = { size: was.size, hash: was.hash }; continue }
          j.moved.push(rel)
        } else j.added.push(rel)
        put.push(rel)
        next.files[rel] = fresh
      }
      for (const [k, was] of before) {
        if (incoming.has(k) || !lstat(at(dir, was.rel))) continue
        if (!linked(dir, was.rel) && await unchanged(at(dir, was.rel), was)) j.moved.push(was.rel)
        else next.files[was.rel] = { size: was.size, hash: was.hash }
      }

      writeJson(journalFile(key), j)
      try {
        fs.mkdirSync(dir, { recursive: true })
        for (const rel of j.moved) {
          fs.mkdirSync(path.dirname(at(backup, rel)), { recursive: true })
          fs.renameSync(at(dir, rel), at(backup, rel))
        }
        for (const rel of blockers) removeHollow(at(dir, rel))
        for (const d of dirs) fs.mkdirSync(at(dir, d), { recursive: true })
        for (const rel of put) fs.renameSync(at(source, rel), at(dir, rel))
        writeJson(manifestFile(key), next)
        fs.rmSync(journalFile(key), { force: true })
      } catch (e: any) {
        rollback(key, j)
        if (['EBUSY', 'EPERM', 'EACCES'].includes(e.code)) throw new Error("Couldn't replace a file. Close the app and anything using its folder, then try again.")
        throw e
      }
      removeEmpty(dir, j.moved.filter(rel => !incoming.has(norm(rel))))
    },

    // What uninstall would delete and what it would leave.
    async plan(key: string) {
      const m = readJson<Manifest>(manifestFile(key))
      const remove: string[] = []
      let bytes = 0
      if (!m || !lstat(m.dir)) return { manifest: m, remove, keep: [] as string[], bytes }
      const links = new Map<string, boolean>()
      const throughLink = (rel: string) => rel.split('/').slice(0, -1).some((_, i, parts) => {
        const p = parts.slice(0, i + 1).join('/')
        if (!links.has(p)) links.set(p, !!lstat(at(m.dir, p))?.isSymbolicLink())
        return links.get(p)
      })
      await each(Object.entries(m.files), async ([rel, was]) => {
        const s = await fs.promises.lstat(at(m.dir, rel)).catch(() => null)
        if (!s || s.isDirectory() || throughLink(rel)) return
        // Same size and time as installed: not read again. Anything else is compared by its contents.
        if (userData(rel, m.launcher) && !(s.size === was.size && (s.mtimeMs === was.mtime || await unchanged(at(m.dir, rel), was)))) return
        remove.push(rel)
        bytes += s.size
      })
      const gone = new Set(remove)
      return { manifest: m, remove: remove.sort(), keep: (await listed(m.dir)).filter(f => !gone.has(f)).sort(), bytes }
    },

    async uninstall(key: string) {
      settle(key)
      const { manifest, remove } = await this.plan(key)
      if (!manifest) return
      if (this.inUse(manifest.dir, remove)) throw new Error('This app seems to be running. Close it first.')
      await each(remove, rel => fs.promises.rm(at(manifest.dir, rel), { force: true }))
      removeEmpty(manifest.dir, Object.keys(manifest.files))
      // Remember the folder is this app's while anything is left in it, so a reinstall finds its saves.
      if (lstat(manifest.dir)) writeJson(manifestFile(key), { ...manifest, files: {} })
      else fs.rmSync(manifestFile(key), { force: true })
    },
  }
}
export type Files = ReturnType<typeof createFiles>
