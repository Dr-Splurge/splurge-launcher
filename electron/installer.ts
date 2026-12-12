import { spawn } from 'child_process'
import fs from 'original-fs' // plain fs treats a game's .asar files as folders and can't delete them
import path from 'path'
import { path7za } from '7zip-bin'
import { PROTON_MISSING, findProton, isLinux, runWithProton } from './launch'

// After a download finishes: unpack it, run the game's installer if it ships one, and find the game's .exe.

const ARCHIVE = /\.(zip|7z|rar|iso)$/i
// Files that are never the game itself.
const NOT_GAME = /unins|setup|install|redist|vc_?redist|dxsetup|dxwebsetup|directx|dotnet|ndp\d|crashreport|crashhandler|prereq|easyanticheat|battleye|updater|notification_helper|^cef|quicksfv|physx|oalinst|vcrun|7z|unrar|unarc|isdone|winrar|uploader|reporter|helper/i
const SKIP_DIRS = /^([~_] ?)?common ?redist$|^(redist|redistributables?|directx|dotnet|support|_redist|prerequisites|__macosx)$/i
const INSTALLER = /^(setup|install(er)?)[^\\/]*\.exe$/i

const run = (cmd: string, args: string[], opts: { env?: NodeJS.ProcessEnv; verbatim?: boolean } = {}) => new Promise<number>(resolve => {
  const p = spawn(cmd, args, { windowsHide: true, env: opts.env ?? process.env, windowsVerbatimArguments: opts.verbatim })
  p.on('error', () => resolve(-1))
  p.on('exit', code => resolve(code ?? -1))
})

// node-unrar-js runs in a separate process so a big unpack doesn't freeze the app.
const UNRAR = `
const { createExtractorFromFile } = require(process.argv[1])
createExtractorFromFile({ filepath: process.argv[2], targetPath: process.argv[3], password: process.argv[4] || undefined })
  .then(x => {
    // Refuse an archive that tries to write outside its own folder.
    for (const h of x.getFileList().fileHeaders) if (/^([a-z]:|[\\\\/])|(^|[\\\\/])\\.\\.([\\\\/]|$)/i.test(h.name)) process.exit(3)
    for (const _ of x.extract().files);
  })
  .catch(() => process.exit(2))`

export function extract(file: string, dir: string, password: string) {
  if (/\.rar$/i.test(file)) {
    return run(process.execPath, ['-e', UNRAR, require.resolve('node-unrar-js'), file, dir, password], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
  }
  // 7-Zip ignores the password for archives that don't have one; -p keeps it from ever stopping to ask.
  const bin = path7za.replace('app.asar', 'app.asar.unpacked')
  if (isLinux) try { fs.chmodSync(bin, 0o755) } catch {}
  return run(bin, ['x', '-y', `-p${password || 'none'}`, `-o${dir}`, file])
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
    if (/\.part0*[2-9]\d*\.rar$|\.(r\d\d|\d{3})$/i.test(file)) return null
    note('Unpacking...')
    let ok = false
    let locked = false
    for (const pw of passwords(sourceUrl)) {
      if (await extract(file, dir, pw) === 0) { ok = true; locked = !!pw; break }
    }
    if (!ok) {
      note(/\.part0*1\.rar$/i.test(file)
        ? "Couldn't unpack: this game comes in several parts and only one was downloaded."
        : "Couldn't unpack the download. It may be damaged or need a password.")
      return null
    }
    // The first scan can't see inside a password-protected archive, so look again now it's open.
    const threat = locked && !skipScan ? (note('Scanning for viruses...'), await virusScan(dir)) : null
    if (threat) {
      note(`${FLAGGED} (${threat}), so it wasn't installed. Cracked games often trip false alarms.`)
      return null
    }
    // Remove the archive (and any sibling parts for multi-part RARs) so extracted games don't take double the disk space.
    for (const f of fs.readdirSync(dir)) {
      if (ARCHIVE.test(f)) fs.rmSync(path.join(dir, f), { force: true })
    }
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
