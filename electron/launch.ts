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
// Running on a Steam Deck (Game Mode, or the Deck's own hardware in Desktop Mode): full screen with an Exit button.
// URGE_DECK=1 forces it, for trying the Deck layout elsewhere.
export const onDeck = process.env.URGE_DECK === '1' || inGameMode || (isLinux && (() => {
  try { return /^(Jupiter|Galileo)$/.test(fs.readFileSync('/sys/devices/virtual/dmi/id/product_name', 'utf8').trim()) } catch { return false }
})())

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

// Every installed Proton, best first: GE-Proton, then Proton Experimental, then the newest numbered one.
export function listProtons(): string[] {
  const root = steamRoot()
  if (!root) return []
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
  return found.sort((a, b) => rank(b) - rank(a))
}

export const findProton = (): string | null => listProtons()[0] ?? null

// "VAR=1 OTHER=2 -dx11 -windowed" -> settings { VAR: '1', OTHER: '2' } and options ['-dx11', '-windowed'].
export function parseLaunchOptions(text = '') {
  const env: Record<string, string> = {}
  const args: string[] = []
  for (const raw of text.match(/"[^"]*"|\S+/g) || []) {
    const t = raw.replace(/^"|"$/g, '')
    const m = !args.length && /^([A-Za-z_]\w*)=(.*)$/.exec(t)
    if (m) env[m[1]] = m[2]
    else args.push(t)
  }
  return { env, args }
}

export const PROTON_MISSING = 'Proton is needed to run Windows games. In Steam, search your Library for "Proton Experimental" and install it.'

// Runs a Windows program through Proton (`protonDir`, or the best one installed).
export function runWithProton(exe: string, gameId: string, args: string[] = [], env: Record<string, string> = {}, protonDir?: string, at: { prefix?: string; detached?: boolean } = {}): ChildProcess {
  const proton = protonDir && fs.existsSync(path.join(protonDir, 'proton')) ? protonDir : findProton()
  const root = steamRoot()
  if (!proton || !root) throw new Error(PROTON_MISSING)
  const prefix = at.prefix || path.join(app.getPath('userData'), 'prefixes', gameId)
  fs.mkdirSync(prefix, { recursive: true })
  return spawn(path.join(proton, 'proton'), ['run', exe, ...args], {
    cwd: path.dirname(exe),
    stdio: 'ignore',
    detached: at.detached,
    env: { ...process.env, ...env, STEAM_COMPAT_DATA_PATH: prefix, STEAM_COMPAT_CLIENT_INSTALL_PATH: root },
  })
}

// Starts a game with its launch options. `onExit` runs when it closes.
export async function launch(exe: string, gameId: string, onExit: () => void, options = '', protonDir?: string) {
  const { env, args } = parseLaunchOptions(options)
  if (!isLinux && !args.length && !Object.keys(env).length) {
    const err = await shell.openPath(exe)
    if (err) throw new Error(err)
    return
  }
  let child: ChildProcess
  if (isLinux && /\.(exe|bat|msi)$/i.test(exe)) child = runWithProton(exe, gameId, args, env, protonDir)
  else {
    if (isLinux) try { fs.chmodSync(exe, 0o755) } catch {}
    child = spawn(exe, args, { cwd: path.dirname(exe), stdio: 'ignore', env: { ...process.env, ...env }, detached: !isLinux })
    if (!isLinux) child.unref()
  }
  child.on('error', onExit)
  child.on('exit', onExit)
}
