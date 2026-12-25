// Starting an installed app, and knowing when it closes.
import { spawn, type ChildProcess } from 'child_process'
import path from 'path'
import fs from 'original-fs'
import { isLinux, parseLaunchOptions, runWithProton } from '../launch'
import type { Entry, PlayResult } from '../../src/recomps/types'
import type { Files } from './files'
import { rankPrograms } from './logic'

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
export function createPlayer(files: Files, get: (key: string) => Entry | undefined, changed: () => void, changing: (key: string) => boolean) {
  const running = new Map<string, number>() // key -> start time
  const starting = new Set<string>()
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

  async function start(entry: Entry, exe: string) {
    const dir = entry.installed!.dir
    const file = path.join(dir, ...exe.split('/'))
    const { env, args } = parseLaunchOptions(entry.launchOptions)
    let child: ChildProcess
    try {
      if (isLinux && /\.exe$/i.test(file)) child = runWithProton(file, `recomps-${entry.key}`, args, env)
      else {
        if (isLinux) try { fs.chmodSync(file, 0o755) } catch {}
        // Detached, so the app keeps running if the launcher is closed.
        child = spawn(file, args, { cwd: path.dirname(file), stdio: 'ignore', env: { ...process.env, ...env }, detached: true })
      }
      await new Promise<void>((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject) })
    } catch (e: any) {
      if (!isLinux && (e.code === 'EACCES' || e.errno === -740 || e.code === 'UNKNOWN')) throw new Error("Windows wouldn't start this program. It may need administrator rights: open the folder and run it from there.")
      throw e
    }
    child.unref()
    running.set(entry.key, Date.now())
    entry.lastPlayed = Date.now()
    child.once('exit', () => { addTime(entry.key); changed() })
    changed()
  }

  return {
    isRunning,
    findPrograms,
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
      if (!programs.length) return { ok: false, reason: 'error', message: 'No program was found in its folder.' }
      const chosen = entry.installed.exe && programs.includes(entry.installed.exe) ? entry.installed.exe : preferred || programs.length === 1 ? programs[0] : null
      if (!chosen) return { ok: false, reason: 'choose-program', programs }
      starting.add(key)
      try {
        await start(entry, chosen)
        return { ok: true }
      } catch (e: any) {
        return { ok: false, reason: 'error', message: e.message }
      } finally {
        starting.delete(key)
      }
    },
  }
}
