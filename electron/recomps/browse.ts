// The controller-friendly folder browser: names only, never contents. A path chosen there is handed to the next
// system chooser call (pick, then e.g. setupPick), so every check that follows a chooser still applies.
import path from 'path'
import type fsType from 'fs'

export interface Listing { path: string; parent: string | null; dirs: string[]; files: string[] }
interface Options { win: boolean; home: string }

const SYSTEM = /^\$|^(System Volume Information|Recovery|Config\.Msi|PerfLogs|lost\+found)$/i
const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })

export function createBrowse(fs: typeof fsType, o: Options) {
  const p = o.win ? path.win32 : path.posix
  let pending: { path: string; until: number } | null = null

  const isDir = (dir: string) => { try { return fs.statSync(dir).isDirectory() } catch { return false } }
  const entries = (dir: string) => { try { return fs.readdirSync(dir, { withFileTypes: true }) } catch { return null } }

  function roots(): string[] {
    if (o.win) return [o.home, ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(l => `${l}:\\`).filter(isDir)]
    // SD cards and USB drives: /run/media/<name> or /run/media/<user>/<name>.
    const media = (entries('/run/media') ?? []).filter(e => e.isDirectory()).flatMap(e => {
      const at = `/run/media/${e.name}`
      const inside = (entries(at) ?? []).filter(x => x.isDirectory())
      return /^mmcblk|^sd/.test(e.name) || !inside.length ? [at] : inside.map(x => `${at}/${x.name}`)
    })
    return [o.home, '/', ...media]
  }

  return {
    // null: the starting places, as full paths. Otherwise names inside the folder.
    browse(at: unknown, extensions?: unknown, hidden?: unknown): Listing {
      if (at === null) return { path: '', parent: null, dirs: roots(), files: [] }
      if (typeof at !== 'string' || !p.isAbsolute(at) || /^[\\/]{2}/.test(at)) throw new Error("That folder can't be opened.")
      const dir = p.resolve(at)
      const list = entries(dir)
      if (!list) throw new Error("That folder can't be opened.")
      const wanted = Array.isArray(extensions) ? extensions.filter((x): x is string => typeof x === 'string').map(x => x.replace(/^\*?\./, '').toLowerCase()) : []
      const dirs: string[] = [], files: string[] = []
      for (const e of list) {
        if (SYSTEM.test(e.name) || (hidden !== true && e.name.startsWith('.'))) continue
        let folder = e.isDirectory(), file = e.isFile()
        if (e.isSymbolicLink()) try { const s = fs.statSync(p.join(dir, e.name)); folder = s.isDirectory(); file = s.isFile() } catch { continue }
        if (folder) dirs.push(e.name)
        else if (file && (!wanted.length || wanted.includes(p.extname(e.name).slice(1).toLowerCase()))) files.push(e.name)
      }
      return { path: dir, parent: p.dirname(dir) === dir ? null : p.dirname(dir), dirs: dirs.sort(byName).slice(0, 2000), files: files.sort(byName).slice(0, 2000) }
    },
    pick(chosen: unknown) {
      // Network paths are refused before anything touches them.
      if (typeof chosen !== 'string' || !p.isAbsolute(chosen) || /^[\\/]{2}/.test(chosen) || !fs.existsSync(chosen)) throw new Error("That can't be found.")
      // Short: a pick left over from a call that failed must not answer a later chooser.
      pending = { path: p.resolve(chosen), until: Date.now() + 2000 }
    },
    // In place of a system chooser's answer; undefined when nothing was picked here, so the chooser opens. Used once.
    taken(kind: 'file' | 'folder') {
      const got = pending
      pending = null
      if (!got || got.until < Date.now()) return undefined
      const fits = isDir(got.path) === (kind === 'folder')
      return { canceled: !fits, filePaths: fits ? [got.path] : [] }
    },
  }
}
export type Browse = ReturnType<typeof createBrowse>
