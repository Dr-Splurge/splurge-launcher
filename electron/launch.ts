import { app, shell } from 'electron'
import { spawn, type ChildProcess } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'

// Starting games. Windows runs them directly; SteamOS/Linux runs Windows games through Steam's Proton,
// the same way Steam does, with one Wine prefix (fake C: drive) per game.

export const isLinux = process.platform === 'linux'
// Steam Deck Game Mode (gamescope), where the app should fill the screen.
export const inGameMode = isLinux && (process.env.SteamDeck === '1' || process.env.XDG_CURRENT_DESKTOP === 'gamescope' || !!process.env.SteamGamepadUI)

const steamRoot = () => [path.join(os.homedir(), '.steam/steam'), path.join(os.homedir(), '.local/share/Steam')]
  .find(p => fs.existsSync(path.join(p, 'steamapps')))

// Every Steam library (the SD card has its own), from libraryfolders.vdf.
function steamLibraries(root: string) {
  const libs = new Set([root])
  try {
    const vdf = fs.readFileSync(path.join(root, 'steamapps/libraryfolders.vdf'), 'utf8')
    for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) libs.add(m[1].replace(/\\\\/g, '\\'))
  } catch {}
  return [...libs]
}

// The Proton to use: GE-Proton or Proton Experimental if installed, otherwise the newest numbered one.
export function findProton(): string | null {
  const root = steamRoot()
  if (!root) return null
  const found: string[] = []
  const dirs = [path.join(root, 'compatibilitytools.d'), ...steamLibraries(root).map(l => path.join(l, 'steamapps/common'))]
  for (const dir of dirs) {
    let names: string[] = []
    try { names = fs.readdirSync(dir) } catch {}
    for (const n of names) if (/proton/i.test(n) && fs.existsSync(path.join(dir, n, 'proton'))) found.push(path.join(dir, n))
  }
  const rank = (p: string) => {
    const n = path.basename(p)
    const v = parseFloat((n.match(/(\d+(\.\d+)?)/) || ['0'])[0])
    return /GE-Proton/i.test(n) ? 3000 + v : /Experimental/i.test(n) ? 2000 : v
  }
  return found.sort((a, b) => rank(b) - rank(a))[0] ?? null
}

export const PROTON_MISSING = 'Proton is needed to run Windows games. In Steam, search your Library for "Proton Experimental" and install it.'

// Runs a Windows program through Proton and resolves when it closes.
export function runWithProton(exe: string, gameId: string, args: string[] = []): ChildProcess {
  const proton = findProton()
  const root = steamRoot()
  if (!proton || !root) throw new Error(PROTON_MISSING)
  const prefix = path.join(app.getPath('userData'), 'prefixes', gameId)
  fs.mkdirSync(prefix, { recursive: true })
  return spawn(path.join(proton, 'proton'), ['run', exe, ...args], {
    cwd: path.dirname(exe),
    stdio: 'ignore',
    env: { ...process.env, STEAM_COMPAT_DATA_PATH: prefix, STEAM_COMPAT_CLIENT_INSTALL_PATH: root },
  })
}

// Starts a game. `onExit` runs when it closes (Linux only; on Windows the game runs on its own).
export async function launch(exe: string, gameId: string, onExit: () => void) {
  if (!isLinux) {
    const err = await shell.openPath(exe)
    if (err) throw new Error(err)
    return
  }
  let child: ChildProcess
  if (/\.(exe|bat|msi)$/i.test(exe)) child = runWithProton(exe, gameId)
  else {
    try { fs.chmodSync(exe, 0o755) } catch {}
    child = spawn(exe, [], { cwd: path.dirname(exe), stdio: 'ignore' })
  }
  child.on('error', onExit)
  child.on('exit', onExit)
}
