import { spawn } from 'child_process'
import fs from 'original-fs' // plain fs treats a game's .asar files as folders and can't delete them
import path from 'path'
import { app } from 'electron'
import { PROTON_MISSING, findProton, isLinux, runWithProton } from './launch'

// After a download finishes: unpack it, run the game's installer if it ships one, and find the game's .exe.

const ARCHIVE = /\.(zip|7z|rar|iso)$/i
// Files that are never the game itself.
const NOT_GAME = /unins|setup|install|redist|vc_?redist|dxsetup|dxwebsetup|directx|dotnet|ndp\d|crashreport|crashhandler|prereq|easyanticheat|battleye|updater|notification_helper|^cef|quicksfv|physx|oalinst|vcrun|7z|unrar|unarc|isdone|winrar|uploader|reporter|helper/i
const SKIP_DIRS = /^([~_] ?)?common ?redist$|^(redist|redistributables?|directx|dotnet|support|_redist|prerequisites|__macosx)$/i
const INSTALLER = /^(setup|install(er)?)[^\\/]*\.exe$/i

const run = (cmd: string, args: string[], opts: { verbatim?: boolean } = {}) => new Promise<number>(resolve => {
  const p = spawn(cmd, args, { windowsHide: true, windowsVerbatimArguments: opts.verbatim })
  p.on('error', () => resolve(-1))
  p.on('exit', code => resolve(code ?? -1))
})

// Unpacks an archive with the 7-Zip in vendor/. Resolves to null when every file came out, otherwise to what went wrong.
export function extract(file: string, dir: string, password: string): Promise<string | null> {
  const bin = path.join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'vendor/7zip', isLinux ? 'linux/7zz' : 'win/7z.exe')
  if (isLinux) try { fs.chmodSync(bin, 0o755) } catch {}
  return new Promise(resolve => {
    let errors = ''
    // 7-Zip ignores the password for archives that don't have one; -p keeps it from ever stopping to ask.
    const p = spawn(bin, ['x', '-y', '-bso0', '-bsp0', `-p${password || 'none'}`, `-o${dir}`, file], { windowsHide: true })
    p.stderr.on('data', d => { errors = (errors + d).slice(-20_000) })
    p.on('error', e => resolve(e.message))
    p.on('close', code => resolve(code === 0 ? null : errors || `7-Zip stopped (${code})`))
  })
}

// Moves everything in `from` into `to`, replacing files that are already there.
function moveInto(from: string, to: string) {
  fs.mkdirSync(to, { recursive: true })
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, e.name)
    const dest = path.join(to, e.name)
    if (e.isDirectory() && fs.existsSync(dest)) moveInto(src, dest)
    else fs.renameSync(src, dest)
  }
  fs.rmSync(from, { recursive: true, force: true })
}

// Unpacks a download into its own folder. Nothing lands there, and the download is kept, unless all of it came out.
async function unpack(file: string, sourceUrl: string, note: (msg: string) => void, skipScan: boolean): Promise<boolean> {
  const dir = path.dirname(file)
  const tmp = path.join(dir, '.unpacking')
  const clean = () => fs.promises.rm(tmp, { recursive: true, force: true })
  note('Unpacking...')
  let problem: string | null = null
  let locked = false
  for (const pw of passwords(sourceUrl)) {
    await clean()
    problem = await extract(file, tmp, pw)
    locked = !!pw
    if (!problem || !/password/i.test(problem)) break
  }
  if (problem) {
    await clean()
    console.error('unpack', file, problem)
    note(/not enough space|no space left/i.test(problem) ? "Couldn't unpack: the drive is full. Free up some space, then try again."
      : /password/i.test(problem) ? "Couldn't unpack the download: it needs a password."
      : /unsupported (compression )?method/i.test(problem) ? "Couldn't unpack: this download is packed in a way the launcher can't read."
      : /\.part0*1\.rar$/i.test(file) ? "Couldn't unpack: this game comes in several parts and some are missing or damaged."
      : "Couldn't unpack the download. It's damaged or incomplete, so try downloading it again.")
    return false
  }
  // The first scan can't see inside a password-protected archive, so look again now it's open.
  const threat = locked && !skipScan ? (note('Scanning for viruses...'), await virusScan(tmp)) : null
  if (threat) {
    await clean()
    note(`${FLAGGED} (${threat}), so it wasn't installed. Cracked games often trip false alarms.`)
    return false
  }
  // Remove the archive (and the other parts of a multi-part RAR) so the game doesn't take double the disk space.
  const part = /^(.*\.part)\d+\.rar$/i
  const stem = path.basename(file).match(part)?.[1]
  const used = fs.readdirSync(dir).filter(f => f === path.basename(file) || (stem && f.match(part)?.[1] === stem))
  const inside = new Set(fs.readdirSync(tmp))
  moveInto(tmp, dir)
  for (const f of used) if (!inside.has(f)) fs.rmSync(path.join(dir, f), { force: true })
  return true
}

// Sites print the archive password on the game page; it is nearly always the site's own address.
function passwords(sourceUrl: string) {
  let host = ''
  try { host = new URL(sourceUrl).hostname.replace(/^www\./, '') } catch {}
  return ['', ...(host ? [`www.${host}`, host, host.split('.')[0]] : [])]
}

function walk(dir: string, depth = 0, out: { file: string; depth: number; size: number }[] = []) {
  if (depth > 6) return out
  let entries: fs.Dirent[] = []
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return out }
  for (const e of entries) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (!SKIP_DIRS.test(e.name)) walk(full, depth + 1, out)
    } else if (/\.exe$/i.test(e.name)) {
      out.push({ file: full, depth, size: fs.statSync(full).size })
    }
  }
  return out
}

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 2 && !/^(the|and|edition|deluxe|repack|free|download)$/.test(w))

// The game's .exe: the one whose name looks most like the title, highest up, and biggest.
export function findExe(dir: string, title: string): string | null {
  const best = rankExes(dir, title)[0]
  return best && !best.unlikely ? best.file : null
}

// Every .exe in the folder, most likely game first; setup programs, redists, crash reporters etc. go last.
export function rankExes(dir: string, title: string) {
  const want = words(title)
  return walk(dir)
    .map(x => {
      const name = path.basename(x.file, '.exe').toLowerCase().replace(/[^a-z0-9]/g, '')
      const hits = want.filter(w => name.includes(w)).length
      const shipping = /shipping/.test(name) ? -15 : 0 // Unreal games: the small launcher at the top is the one to start
      const unlikely = NOT_GAME.test(path.basename(x.file))
      return { file: x.file, size: x.size, unlikely, score: hits * 40 - x.depth * 12 + Math.log2(x.size + 1) + shipping - (unlikely ? 1000 : 0) }
    })
    .sort((a, b) => b.score - a.score)
}

// Runs a game's own installer where the person can see it, pointed at the game folder, and waits for it to close.
// (`start /wait` lets Windows ask for admin rights when the installer needs them.)
// On SteamOS it runs through Proton, in the same Wine prefix the game will use; Z: is the Linux file system.
function runInstaller(exe: string, target: string, gameId: string) {
  if (isLinux) {
    return new Promise<number>(resolve => {
      const p = runWithProton(exe, gameId, [`/DIR=Z:${target.replace(/\//g, '\\')}`])
      p.on('error', () => resolve(-1))
      p.on('exit', code => resolve(code ?? -1))
    })
  }
  return run('cmd.exe', ['/d', '/s', '/c', `"start "" /wait "${exe}" "/DIR=${target}""`], { verbatim: true })
}

// Windows Defender scan of the download, without letting it delete anything. Returns the threat's name, or
// null if it's clean (or there's no Defender, e.g. on SteamOS).
function virusScan(file: string): Promise<string | null> {
  const exe = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Windows Defender', 'MpCmdRun.exe')
  if (process.platform !== 'win32' || !fs.existsSync(exe)) return Promise.resolve(null)
  return new Promise(resolve => {
    let out = ''
    const p = spawn(exe, ['-Scan', '-ScanType', '3', '-File', file, '-DisableRemediation'], { windowsHide: true })
    p.stdout.on('data', d => { out += d })
    p.on('error', () => resolve(null))
    p.on('exit', () => resolve(out.match(/Threat\s*:\s*(.+)/)?.[1].trim() ?? null))
  })
}

export const FLAGGED = 'Windows Defender flagged this download'

export async function installGame(file: string, title: string, sourceUrl: string, gameId: string, note: (msg: string) => void, skipScan = false): Promise<string | null> {
  const dir = path.dirname(file)
  if (!skipScan && fs.existsSync(file)) {
    note('Scanning for viruses...')
    const threat = await virusScan(file)
    if (threat) {
      note(`${FLAGGED} (${threat}), so it wasn't installed. Cracked games often trip false alarms.`)
      return null
    }
  }
  if (ARCHIVE.test(file)) {
    if (/\.part0*[2-9]\d*\.rar$/i.test(file)) return null
    if (!await unpack(file, sourceUrl, note, skipScan)) return null
    // Some downloads are an archive inside an archive.
    const inner = walk(dir).length ? undefined : fs.readdirSync(dir).find(f => ARCHIVE.test(f))
    if (inner && !await unpack(path.join(dir, inner), sourceUrl, note, skipScan)) return null
  }

  // A repack ships a setup.exe at the top; a pre-installed game doesn't.
  const installer = /\.exe$/i.test(file) && fs.existsSync(file) ? file
    : walk(dir).find(x => x.depth <= 1 && INSTALLER.test(path.basename(x.file)))?.file
  let exe = installer ? null : findExe(dir, title)
  if (installer) {
    const target = path.join(dir, 'Game')
    note("Running the game's installer. Click through it; the folder is already filled in.")
    if (isLinux && !findProton()) {
      note(PROTON_MISSING)
      return null
    }
    await runInstaller(installer, target, gameId)
    exe = findExe(target, title) ?? findExe(dir, title)
  }
  note(exe ? 'Installed. Ready to play.' : "Unpacked, but couldn't tell which file starts the game. Pick it in the Library.")
  return exe
}
