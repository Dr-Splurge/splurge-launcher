// Apps that only come as an installer. The checked download is held in <appsDir>/.installers/<key>; it is started
// only on the user's click, in plain sight. Afterwards Windows' list of installed programs is read (never written)
// to suggest what was installed, and the user confirms. Uninstallers are never run.
import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import path from 'node:path'
import type { Entry, RecompsApi } from '../../src/recomps/types'
import { runElevated, type Elevated } from './elevate'
import { rankPrograms } from './logic'

export interface Added { id: string; name: string; location?: string; icon?: string }
const KEYS = ['HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall']

// What `reg query <key> /s` prints.
export function parseUninstall(text: string): Added[] {
  return text.split(/\r?\n(?=HKEY_)/).flatMap(block => {
    const [id, ...lines] = block.trim().split(/\r?\n/)
    const values = new Map(lines.flatMap(l => { const m = /^\s{4}(.+?)\s{4}REG_\w+\s{4}(.*)$/.exec(l); return m ? [[m[1], m[2].trim()] as [string, string]] : [] }))
    const name = values.get('DisplayName')
    if (!id.startsWith('HKEY_') || !name || values.get('SystemComponent') === '0x1') return []
    return [{ id, name, location: values.get('InstallLocation')?.replace(/^"|"$/g, '') || undefined, icon: values.get('DisplayIcon') || undefined }]
  })
}

// The program a DisplayIcon value names, if it looks like the app itself.
export function programOf(icon?: string) {
  const file = icon?.trim().replace(/,\s*-?\d+$/, '').replace(/^"|"$/g, '')
  return file && path.win32.isAbsolute(file) && /\.exe$/i.test(file) && !/unins|setup|install/i.test(path.win32.basename(file)) ? file : undefined
}

export interface Candidate { label: string; path: string }
export function candidates(fs: typeof import('node:fs'), added: Added[]): Candidate[] {
  const out = new Map<string, string>() // path -> label
  const isFile = (p: string) => { try { return fs.statSync(p).isFile() } catch { return false } }
  for (const a of added) {
    const icon = programOf(a.icon)
    if (icon && isFile(icon)) out.set(icon, `${a.name}: ${path.basename(icon)}`)
    const root = a.location
    // Never a whole drive or a folder right under it (Program Files and the like).
    if (!root || !path.isAbsolute(root) || path.resolve(root).slice(path.parse(path.resolve(root)).root.length).split(path.sep).filter(Boolean).length < 2) continue
    const found: string[] = []
    let seen = 0
    const walk = (rel: string, depth: number) => {
      let list: import('node:fs').Dirent[]
      try { list = fs.readdirSync(path.join(root, rel), { withFileTypes: true }) } catch { return }
      for (const e of list) {
        if (++seen > 3000) return
        const child = rel ? `${rel}/${e.name}` : e.name
        if (e.isDirectory() && depth < 2) walk(child, depth + 1)
        else if (e.isFile() && /\.exe$/i.test(e.name) && !/unins/i.test(e.name)) found.push(child)
      }
    }
    walk('', 0)
    for (const rel of rankPrograms(found, [], a.name).programs.slice(0, 6)) {
      const file = path.join(root, rel)
      if (!out.has(file)) out.set(file, `${a.name}: ${rel}`)
    }
  }
  return [...out].slice(0, 12).map(([file, label]) => ({ path: file, label }))
}

async function query() {
  const reg = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe')
  const read = (key: string) => new Promise<string>(done => execFile(reg, ['query', key, '/s'], { windowsHide: true, maxBuffer: 32 * 1024 * 1024 }, (_, out) => done(String(out))))
  return (await Promise.all(KEYS.map(read))).flatMap(parseUninstall)
}

// Visibly, never with a silent switch; resolves once it has closed.
async function run(file: string): Promise<Elevated> {
  const msi = /\.msi$/i.test(file)
  const exe = msi ? path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'msiexec.exe') : file
  const args = msi ? ['/i', file] : []
  try {
    await new Promise<void>((done, fail) => {
      const child = spawn(exe, args, { cwd: path.dirname(file), stdio: 'ignore', detached: true })
      child.on('error', fail)
      child.on('exit', () => done())
    })
    return 'done'
  } catch (e: any) {
    // Windows wants administrator rights for it: its own question comes first.
    if (e.code !== 'EACCES' && e.code !== 'UNKNOWN') throw e
    return runElevated(exe, args, true)
  }
}

interface Deps {
  fs: typeof import('node:fs') // original-fs in the app
  need: (key: unknown) => Entry
  idle: (entry: Entry) => void
  picked: (file: string) => boolean // chosen with the system's chooser
  openPath: (dir: string) => Promise<string>
  changed: () => void
  query?: () => Promise<Added[]>
  run?: (file: string) => Promise<Elevated>
  windows?: boolean
}

export function createInstallerRun(d: Deps) {
  const { fs } = d
  const offered = new Set<string>()
  let running = false
  const sha256 = async (file: string) => {
    const hash = createHash('sha256')
    for await (const chunk of fs.createReadStream(file)) hash.update(chunk)
    return hash.digest('hex')
  }
  const drop = (entry: Entry) => {
    if (entry.installer) try { fs.rmSync(entry.installer.dir, { recursive: true, force: true }) } catch (e) { console.error('recomps installer', e) }
    delete entry.installer
  }
  function held(key: unknown) {
    const entry = d.need(key)
    if (!entry.installer || !fs.existsSync(path.join(entry.installer.dir, entry.installer.file))) throw new Error('The installer is no longer there. Download it again.')
    return { entry, info: entry.installer }
  }

  const methods = {
    async runInstaller(key: string) {
      if (!(d.windows ?? process.platform === 'win32')) throw new Error('Installers only run on Windows.')
      const { entry, info } = held(key)
      d.idle(entry)
      if (entry.installed) throw new Error("An installer is never run for an update. Keep the file and run it yourself.")
      if (running) throw new Error('Another installer is already running.')
      running = true
      try {
        const file = path.join(info.dir, info.file)
        if (await sha256(file) !== info.sha256) throw new Error('The installer changed since it was downloaded, so it was not started.')
        const before = new Set((await (d.query ?? query)()).map(a => a.id))
        if (await (d.run ?? run)(file) === 'declined') return { declined: true, programs: [] as Candidate[] }
        const programs = candidates(fs, (await (d.query ?? query)()).filter(a => !before.has(a.id)))
        for (const p of programs) offered.add(p.path)
        return { declined: false, programs }
      } finally {
        running = false
      }
    },
    async keepInstaller(key: string) {
      const problem = await d.openPath(held(key).info.dir)
      if (problem) throw new Error(problem)
    },
    // The user's yes: this is the installed program.
    async finishInstaller(key: string, program: string) {
      const { entry, info } = held(key)
      d.idle(entry)
      if (entry.installed) throw new Error('This app is already installed.')
      if (!offered.has(program) && !d.picked(program)) throw new Error('Choose the program first.')
      if (!/\.exe$/i.test(program) || !fs.statSync(program).isFile()) throw new Error('Pick a program (.exe).')
      entry.program = program
      entry.installed = {
        version: info.version, releaseId: info.releaseId, releasedAt: info.releasedAt, assetName: info.assetName, assetOs: 'windows', os: 'windows',
        dir: path.dirname(program), exe: path.basename(program), installedAt: Date.now(), checked: info.checked,
      }
      delete entry.update
      drop(entry)
      d.changed()
    },
  } satisfies Partial<Record<keyof RecompsApi, unknown>>

  return {
    methods,
    drop,
    // Puts the download (the folder `from`, its installer `file`) aside, on the same drive.
    async hold(entry: Entry, from: string, file: string, appsDir: string, info: Omit<NonNullable<Entry['installer']>, 'dir' | 'file' | 'sha256'>) {
      const dir = path.join(appsDir, '.installers', entry.key)
      drop(entry)
      fs.rmSync(dir, { recursive: true, force: true })
      fs.mkdirSync(path.dirname(dir), { recursive: true })
      try { fs.renameSync(from, dir) } catch (e: any) {
        if (e.code !== 'EXDEV') throw e
        fs.cpSync(from, dir, { recursive: true }) // the download was staged on another drive
      }
      entry.installer = { ...info, dir, file, sha256: await sha256(path.join(dir, file)) }
      d.changed()
    },
  }
}
export type InstallerRun = ReturnType<typeof createInstallerRun>
