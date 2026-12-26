// Linux: running Windows builds with Proton or Wine. Both: ending a running app's process tree.
import { spawn, execFile, type ChildProcess } from 'child_process'
import { app } from 'electron'
import fs from 'original-fs'
import os from 'os'
import path from 'path'
import { isLinux, listProtons, PROTON_MISSING, runWithProton } from '../launch'
import type { Entry } from '../../src/recomps/types'
import { pickRunner } from './logic'

let fallback = (): string | null => null
export const useDefaultRunner = (get: typeof fallback) => { fallback = get }

const wine = () => (process.env.PATH ?? '').split(':').concat('/usr/bin', '/usr/local/bin').map(d => path.join(d, 'wine')).find(f => fs.existsSync(f))

export function runners(): { path: string; name: string }[] {
  if (!isLinux) return []
  const system = wine()
  return [...listProtons().map(p => ({ path: p, name: path.basename(p) })), ...system ? [{ path: system, name: 'Wine' }] : []]
}

// `prefix` is always a STEAM_COMPAT_DATA_PATH-style folder with pfx/ inside, where saves.ts looks.
export function runWindows(entry: Entry, file: string, args: string[], env: Record<string, string>): ChildProcess {
  const runner = pickRunner(runners(), entry.proton, fallback())
  if (!runner) throw new Error(`${PROTON_MISSING} Or install Wine.`)
  const prefix = entry.prefix || path.join(app.getPath('userData'), 'prefixes', `recomps-${entry.key}`)
  if (fs.statSync(runner).isDirectory()) return runWithProton(file, `recomps-${entry.key}`, args, env, runner, { prefix, detached: true })
  const users = path.join(prefix, 'pfx/drive_c/users')
  fs.mkdirSync(path.join(users, 'steamuser'), { recursive: true })
  // Wine names the profile after the Linux user; point that at steamuser, as Proton calls it.
  const mine = path.join(users, os.userInfo().username)
  if (!fs.existsSync(mine)) fs.symlinkSync('steamuser', mine)
  return spawn(runner, [file, ...args], { cwd: path.dirname(file), stdio: 'ignore', detached: true, env: { ...process.env, ...env, WINEPREFIX: path.join(prefix, 'pfx') } })
}

// Asks the app and everything it started to close, and forces it after 5 seconds.
export async function stopTree(child: ChildProcess, graceMs = 5000) {
  const pid = child.pid
  if (!pid) return
  const kill = (force: boolean) => new Promise<void>(done => {
    if (!isLinux) execFile('taskkill', ['/PID', String(pid), '/T', ...force ? ['/F'] : []], { windowsHide: true }, () => done())
    else {
      try { process.kill(-pid, force ? 'SIGKILL' : 'SIGTERM') } catch {}
      done()
    }
  })
  const gone = () => {
    if (!isLinux) return child.exitCode !== null || child.signalCode !== null
    try { process.kill(-pid, 0); return false } catch { return true }
  }
  await kill(false)
  for (let waited = 0; waited < graceMs && !gone(); waited += 200) await new Promise(r => setTimeout(r, 200))
  if (!gone()) await kill(true)
}
