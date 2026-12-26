// Starting an installed app, and knowing when it closes.
import { spawn, type ChildProcess } from 'child_process'
import path from 'path'
import fs from 'original-fs'
import { isLinux, parseLaunchOptions } from '../launch'
import type { Entry, PlayResult } from '../../src/recomps/types'
import { batchCommand, runElevated } from './elevate'
import type { Files } from './files'
import { rankPrograms, soleProgram } from './logic'
import { exitNotice, outputTail, ownLibrariesOff } from './portfile'
import { runWindows, stopTree } from './runners'
import type { SetupWire } from './setup-wire'

// An ELF binary (Linux programs often have no extension).
function isElf(file: string) {
  try {
    const fd = fs.openSync(file, 'r')
    const head = Buffer.alloc(4)
    try { fs.readSync(fd, head, 0, 4, 0) } finally { fs.closeSync(fd) }
    return head.toString('latin1') === '\x7fELF'
  } catch { return false }
}

class NeedsAdmin extends Error { note?: string }

// `changing`: the app's files are being swapped or removed right now.
export function createPlayer(files: Files, get: (key: string) => Entry | undefined, changed: () => void, changing: (key: string) => boolean, saves: { beforePlay: (key: string) => Promise<boolean>; afterPlay: (key: string, since: number) => void },
  setup: () => SetupWire, logs: string, notice: (n: { key: string; message: string; detail?: string }) => void) {
  const running = new Map<string, number>() // key -> start time
  const starting = new Set<string>()
  const needsAdmin = new Set<string>() // apps Windows refused to start: only these may be started as administrator
  const stopped = new Set<string>() // closed by the user: whatever code it ends with is no news
  const children = new Map<string, { child: ChildProcess; closed: Promise<void> }>()
  const isRunning = (key: string) => running.has(key) || starting.has(key)

  function findPrograms(dir: string): string[] {
    let all: string[] = []
    try { all = files.tree(dir, true).files } catch { return [] }
    return all.filter(f => {
      if (f.split('/').length > 4) return false
      if (!isLinux) return /\.(exe|bat|cmd)$/i.test(f)
      return /\.(exe|appimage|x86_64|x86|sh)$/i.test(f) || (!path.posix.basename(f).includes('.') && isElf(path.join(dir, f)))
    })
  }

  function ranked(key: string) {
    const entry = get(key)
    const dir = entry?.installed?.dir
    if (!entry || !dir) return { programs: [], preferred: false }
    // A program of the user's own: only that one, wherever it is.
    if (entry.program) return { programs: fs.existsSync(entry.program) ? [path.basename(entry.program)] : [], preferred: true }
    const patterns = files.manifest(key)?.launcher?.preferredExecutables?.[isLinux ? 'linux' : 'windows']
    const found = rankPrograms(findPrograms(dir), patterns, entry.app?.name ?? entry.name)
    // A file the user picked by hand (none was found by itself).
    const chosen = entry.installed!.exe
    if (chosen && !found.programs.includes(chosen) && isFile(path.join(dir, ...chosen.split('/')))) found.programs.unshift(chosen)
    return found
  }

  const isFile = (file: string) => { try { return fs.statSync(file).isFile() } catch { return false } }
  // What may be picked by hand: files of the app's own folder, nothing outside it.
  function appFiles(key: string): string[] {
    const entry = get(key)
    if (!entry?.installed || entry.program) return []
    try {
      return files.tree(entry.installed.dir, true).files.filter(f => isLinux || /\.(exe|com|bat|cmd)$/i.test(f)).sort().slice(0, 2000)
    } catch { return [] }
  }

  function addTime(key: string) {
    const start = running.get(key)
    const entry = get(key)
    running.delete(key)
    if (start && entry) {
      entry.playMs = (entry.playMs ?? 0) + Date.now() - start
      entry.lastPlayed = Date.now()
    }
  }

  async function start(entry: Entry, exe: string, extra: { args: string[]; env: Record<string, string>; exits: Record<string, string> }, admin: boolean) {
    const dir = entry.installed!.dir
    const file = path.join(dir, ...exe.split('/'))
    const own = parseLaunchOptions(entry.launchOptions)
    const env = { ...ownLibrariesOff(), ...extra.env, ...own.env }, args = [...extra.args, ...own.args]
    if (admin) {
      // The arguments are only quoted safely for a program: never for a batch file.
      if (!/\.exe$/i.test(file)) throw new Error('Only a .exe file can be started as administrator.')
      // Windows hands an elevated program over to nobody: it isn't followed, timed or stopped.
      if (await runElevated(file, args) === 'done') {
        entry.lastPlayed = Date.now()
        changed()
      }
      return
    }
    // Output goes to a file, so the app keeps running when the launcher closes.
    fs.mkdirSync(logs, { recursive: true })
    const log = path.join(logs, `${entry.key}.log`)
    const out = fs.openSync(log, 'w')
    const began = Date.now()
    let child: ChildProcess
    try {
      if (isLinux && /\.exe$/i.test(file)) child = runWindows(entry, file, args, env)
      else if (!isLinux && /\.(bat|cmd)$/i.test(file)) {
        const c = batchCommand(file, args)
        child = spawn(c.command, c.args, { cwd: path.dirname(file), stdio: ['ignore', out, out], env: { ...process.env, ...env }, detached: true, windowsVerbatimArguments: true })
      } else {
        if (isLinux) try { fs.chmodSync(file, 0o755) } catch {}
        // Detached, so the app keeps running if the launcher is closed.
        child = spawn(file, args, { cwd: path.dirname(file), stdio: ['ignore', out, out], env: { ...process.env, ...env }, detached: true })
      }
      await new Promise<void>((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject) })
    } catch (e: any) {
      if (!isLinux && /\.exe$/i.test(file) && (e.code === 'EACCES' || e.errno === -740 || e.code === 'UNKNOWN')) {
        const refused = new NeedsAdmin("Windows wouldn't start this program. It may need administrator rights.")
        if (Object.keys(env).length) refused.note = "Its environment settings can't be passed to a program run as administrator."
        throw refused
      }
      throw e
    } finally {
      fs.closeSync(out)
    }
    child.unref()
    running.set(entry.key, Date.now())
    stopped.delete(entry.key)
    entry.lastPlayed = Date.now()
    const since = Date.now()
    let closed = () => {}
    children.set(entry.key, { child, closed: new Promise<void>(done => { closed = done }) })
    child.once('exit', (code, signal) => {
      children.delete(entry.key)
      addTime(entry.key)
      changed()
      saves.afterPlay(entry.key, since)
      const message = stopped.delete(entry.key) ? null : exitNotice(entry.name, code, Date.now() - began, extra.exits, signal)
      if (message) notice({ key: entry.key, message, detail: outputTail(fs, log) || undefined })
      closed()
    })
    changed()
  }

  return {
    isRunning,
    findPrograms,
    appFiles,
    // Resolves once the app has closed and its saves are queued for backup.
    closed: (key: string) => children.get(key)?.closed ?? Promise.resolve(),
    async stop(key: string) {
      const running = children.get(key)
      if (!running) return
      stopped.add(key)
      await stopTree(running.child)
    },
    programs: (key: string) => ranked(key).programs,
    // Counts the time of anything still running when the launcher closes.
    flush() {
      for (const key of [...running.keys()]) addTime(key)
    },
    async play(key: string, admin = false): Promise<PlayResult> {
      const entry = get(key)
      if (!entry?.installed) return { ok: false, reason: 'error', message: "This app isn't installed." }
      if (changing(key)) return { ok: false, reason: 'error', message: 'Wait until its files are done being changed.' }
      if (isRunning(key)) return { ok: false, reason: 'error', message: "It's already running." }
      const { programs, preferred } = ranked(key)
      if (admin && !needsAdmin.has(key)) return { ok: false, reason: 'error', message: 'Press Play first.' }
      if (!programs.length) {
        if (entry.program || !fs.existsSync(entry.installed.dir)) return { ok: false, reason: 'error', message: entry.program ? "The program isn't there any more." : "Its folder isn't there." }
        return { ok: false, reason: 'choose-program', programs: [] }
      }
      const chosen = entry.installed.exe && programs.includes(entry.installed.exe) ? entry.installed.exe : soleProgram(programs) ?? (preferred && !entry.games?.length ? programs[0] : null)
      if (!chosen) return { ok: false, reason: 'choose-program', programs }
      starting.add(key)
      try {
        const extra = await setup().launch(entry)
        if (!extra) return { ok: false, reason: 'needs-file' }
        if (!await saves.beforePlay(key)) return { ok: false, reason: 'saves-differ' }
        await start(entry, chosen, extra, admin)
        return { ok: true }
      } catch (e: any) {
        if (e instanceof NeedsAdmin) {
          needsAdmin.add(key)
          return { ok: false, reason: 'needs-admin', note: e.note }
        }
        return { ok: false, reason: 'error', message: e.message }
      } finally {
        starting.delete(key)
      }
    },
  }
}
