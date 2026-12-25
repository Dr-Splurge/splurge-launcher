// Starting an installed app, and knowing when it closes.
import { spawn, type ChildProcess } from 'child_process'
import path from 'path'
import fs from 'original-fs'
import { isLinux, parseLaunchOptions } from '../launch'
import type { Entry, PlayResult } from '../../src/recomps/types'
import type { Files } from './files'
import { rankPrograms } from './logic'
import { exitNotice, outputTail } from './portfile'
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

// `changing`: the app's files are being swapped or removed right now.
export function createPlayer(files: Files, get: (key: string) => Entry | undefined, changed: () => void, changing: (key: string) => boolean, saves: { beforePlay: (key: string) => Promise<boolean>; afterPlay: (key: string, since: number) => void },
  setup: () => SetupWire, logs: string, notice: (n: { key: string; message: string; detail?: string }) => void) {
  const running = new Map<string, number>() // key -> start time
  const starting = new Set<string>()
  const children = new Map<string, { child: ChildProcess; closed: Promise<void> }>()
  const isRunning = (key: string) => running.has(key) || starting.has(key)

  function findPrograms(dir: string): string[] {
    let all: string[] = []
    try { all = files.tree(dir, true).files } catch { return [] }
    return all.filter(f => {
      if (f.split('/').length > 4) return false
      if (!isLinux) return /\.exe$/i.test(f)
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
    return rankPrograms(findPrograms(dir), patterns, entry.app?.name ?? entry.name)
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

  async function start(entry: Entry, exe: string, extra: { args: string[]; env: Record<string, string>; exits: Record<string, string> }) {
    const dir = entry.installed!.dir
    const file = path.join(dir, ...exe.split('/'))
    const own = parseLaunchOptions(entry.launchOptions)
    const env = { ...extra.env, ...own.env }, args = [...extra.args, ...own.args]
    // Output goes to a file, so the app keeps running when the launcher closes.
    fs.mkdirSync(logs, { recursive: true })
    const log = path.join(logs, `${entry.key}.log`)
    const out = fs.openSync(log, 'w')
    const began = Date.now()
    let child: ChildProcess
    try {
      if (isLinux && /\.exe$/i.test(file)) child = runWindows(entry, file, args, env)
      else {
        if (isLinux) try { fs.chmodSync(file, 0o755) } catch {}
        // Detached, so the app keeps running if the launcher is closed.
        child = spawn(file, args, { cwd: path.dirname(file), stdio: ['ignore', out, out], env: { ...process.env, ...env }, detached: true })
      }
      await new Promise<void>((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject) })
    } catch (e: any) {
      if (!isLinux && (e.code === 'EACCES' || e.errno === -740 || e.code === 'UNKNOWN')) throw new Error("Windows wouldn't start this program. It may need administrator rights: open the folder and run it from there.")
      throw e
    } finally {
      fs.closeSync(out)
    }
    child.unref()
    running.set(entry.key, Date.now())
    entry.lastPlayed = Date.now()
    const since = Date.now()
    let closed = () => {}
    children.set(entry.key, { child, closed: new Promise<void>(done => { closed = done }) })
    child.once('exit', code => {
      children.delete(entry.key)
      addTime(entry.key)
      changed()
      saves.afterPlay(entry.key, since)
      const message = exitNotice(entry.name, code, Date.now() - began, extra.exits)
      if (message) notice({ key: entry.key, message, detail: outputTail(fs, log) || undefined })
      closed()
    })
    changed()
  }

  return {
    isRunning,
    findPrograms,
    // Resolves once the app has closed and its saves are queued for backup.
    closed: (key: string) => children.get(key)?.closed ?? Promise.resolve(),
    async stop(key: string) {
      const running = children.get(key)
      if (running) await stopTree(running.child)
    },
    programs: (key: string) => ranked(key).programs,
    // Counts the time of anything still running when the launcher closes.
    flush() {
      for (const key of [...running.keys()]) addTime(key)
    },
    async play(key: string): Promise<PlayResult> {
      const entry = get(key)
      if (!entry?.installed) return { ok: false, reason: 'error', message: "This app isn't installed." }
      if (changing(key)) return { ok: false, reason: 'error', message: 'Wait until its files are done being changed.' }
      if (isRunning(key)) return { ok: false, reason: 'error', message: "It's already running." }
      const { programs, preferred } = ranked(key)
      if (!programs.length) return { ok: false, reason: 'error', message: entry.program ? "The program isn't there any more." : 'No program was found in its folder.' }
      const chosen = entry.installed.exe && programs.includes(entry.installed.exe) ? entry.installed.exe : programs.length === 1 || (preferred && !entry.games?.length) ? programs[0] : null
      if (!chosen) return { ok: false, reason: 'choose-program', programs }
      starting.add(key)
      try {
        const extra = await setup().launch(entry)
        if (!extra) return { ok: false, reason: 'needs-file' }
        if (!await saves.beforePlay(key)) return { ok: false, reason: 'saves-differ' }
        await start(entry, chosen, extra)
        return { ok: true }
      } catch (e: any) {
        return { ok: false, reason: 'error', message: e.message }
      } finally {
        starting.delete(key)
      }
    },
  }
}
