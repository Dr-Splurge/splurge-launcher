// The Electron side of the Steam entries, desktop shortcuts and Linux runners.
// SPLURGE_STEAM_DIR and SPLURGE_DESKTOP_DIR point them at copies, for testing.
import { execFile } from 'child_process'
import { app, nativeImage, shell } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { isLinux, parseLaunchOptions } from '../launch'
import type { Entry } from '../../src/recomps/types'
import { fetchImage } from './checks'
import { soleProgram } from './logic'
import { runners, useDefaultRunner } from './runners'
import { createShortcuts } from './shortcuts'
import { createSteamAdd, type Command, type Pictures, type Slot } from './steam-add'

const run = (cmd: string, args: string[]) => new Promise<{ code: number; out: string }>(done =>
  execFile(cmd, args, { windowsHide: true }, (e: any, out) => done({ code: e ? Number(e.code) || -1 : 0, out: String(out) })))

async function steamRunning() {
  // With a fake Steam folder, a "steam.running" file in it stands for Steam being open.
  if (process.env.SPLURGE_STEAM_DIR) return fs.existsSync(path.join(process.env.SPLURGE_STEAM_DIR, 'steam.running'))
  // When the check itself fails, assume Steam is open: writing under it would be lost.
  if (isLinux) return (await run('pgrep', ['-x', 'steam'])).code !== 1
  const r = await run('tasklist', ['/FI', 'IMAGENAME eq steam.exe', '/NH'])
  return r.code !== 0 || /steam\.exe/i.test(r.out)
}

function steamDir(): string | null {
  const home = os.homedir()
  const tries = process.env.SPLURGE_STEAM_DIR ? [process.env.SPLURGE_STEAM_DIR]
    : isLinux ? [path.join(home, '.steam/steam'), path.join(home, '.local/share/Steam')]
    : [registry, path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam')]
  return tries.find(p => !!p && fs.existsSync(path.join(p, 'userdata'))) || null
}
let registry = ''
if (process.platform === 'win32') run('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath']).then(r => { registry = /SteamPath\s+REG_SZ\s+(.+?)\s*$/m.exec(r.out)?.[1] ?? '' })

// How a shortcut starts this copy of Splurge.
function command(key: string): Command {
  const script = path.join(path.dirname(process.execPath), 'splurge-launcher')
  const exe = isLinux ? process.env.APPIMAGE || (fs.existsSync(script) ? script : process.execPath) : process.env.PORTABLE_EXECUTABLE_FILE || process.execPath
  return { exe, args: [...app.isPackaged ? [] : [app.getAppPath()], '--recomp', key] }
}

interface Deps {
  dir: string; headers: Record<string, string>
  need: (key: unknown) => Entry
  defaultRunner: () => string | null
  changed: () => void
  isRunning: (key: string) => boolean
  programs: (key: string) => string[]
  portArgs: (entry: Entry) => Promise<string[]>
  convert: (buf: Buffer, width: number) => Promise<{ ext: 'png' | 'jpg'; data: Buffer }>
}

export function createSystem(d: Deps) {
  useDefaultRunner(d.defaultRunner)
  // The user's own picture, else the catalog's.
  async function picture(entry: Entry, own: string, url: string | undefined, width: number) {
    for (const ext of ['png', 'jpg'] as const) {
      const file = path.join(d.dir, 'art', entry.key, `${own}.${ext}`)
      if (fs.existsSync(file)) return { ext, data: fs.readFileSync(file) }
    }
    if (!url?.startsWith('https://')) return null
    try { return await d.convert(await fetchImage(url, 10 * 1024 * 1024, { 'User-Agent': d.headers['User-Agent'] }), width) }
    catch (e) { console.error('recomps picture', url, e); return null }
  }

  async function pictures(entry: Entry): Promise<Pictures> {
    const art = entry.app?.libraryArt
    const wanted: [Slot, string, string | undefined, number][] = [
      ['cover', 'cover', art?.capsule ?? entry.app?.artwork, 600], ['header', 'header', art?.header, 920], ['hero', 'hero', art?.hero, 1920],
      ['logo', 'logo', art?.logo, 800], ['icon', 'icon', art?.capsule ?? entry.app?.artwork, 256],
    ]
    const out: Pictures = {}
    for (const [slot, own, url, width] of wanted) {
      const p = await picture(entry, own, url, width)
      if (p) out[slot] = p
    }
    return out
  }

  async function icon(entry: Entry) {
    const art = entry.app?.libraryArt
    const p = await picture(entry, 'icon', undefined, 256) ?? await picture(entry, 'cover', art?.capsule ?? entry.app?.artwork, 600)
    if (!p) return null
    const image = nativeImage.createFromBuffer(p.data)
    if (image.isEmpty()) return null
    const { width, height } = image.getSize()
    const side = Math.min(width, height)
    return image.crop({ x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side }).resize({ width: 256, height: 256, quality: 'best' }).toPNG()
  }

  const steam = createSteamAdd({
    dir: d.dir, linux: isLinux, steamDir, running: steamRunning, command, pictures, need: d.need, changed: d.changed,
    // The port's command line settings the user changed, as when Play starts it.
    async launchArgs(entry) {
      const own = parseLaunchOptions(entry.launchOptions)
      return { env: own.env, args: [...await d.portArgs(entry), ...own.args] }
    },
    program(entry) {
      if (entry.program) return entry.program
      const found = d.programs(entry.key)
      const exe = entry.installed!.exe && found.includes(entry.installed!.exe) ? entry.installed!.exe : soleProgram(found)
      if (exe && /\.(bat|cmd)$/i.test(exe)) throw new Error(`${entry.name} starts with a script: add it "through the launcher".`)
      if (!exe) throw new Error(`Choose which program starts ${entry.name} first (press Play once).`)
      return path.join(entry.installed!.dir, ...exe.split('/'))
    },
  })
  const shortcut = createShortcuts({
    dir: d.dir, linux: isLinux, command, icon,
    desktop: () => process.env.SPLURGE_DESKTOP_DIR || app.getPath('desktop'),
    applications: () => process.env.SPLURGE_DESKTOP_DIR ? path.join(process.env.SPLURGE_DESKTOP_DIR, 'applications') : path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local/share'), 'applications'),
    writeLink: (file, options) => shell.writeShortcutLink(file, fs.existsSync(file) ? 'replace' : 'create', options),
    readLink: file => { try { return shell.readShortcutLink(file) } catch { return null } },
  })

  return {
    flush: () => steam.flush().catch(e => console.error('recomps steam', e)),
    methods: {
      ...steam.methods,
      desktopShortcut: (key: string) => shortcut(d.need(key)),
      async runners() { return runners() },
      async setRunner(key: string, patch: { proton?: string | null; prefix?: string | null }) {
        const entry = d.need(key)
        if (d.isRunning(entry.key)) throw new Error('Close the app first.')
        const { proton, prefix } = patch ?? {}
        if (proton === null) delete entry.proton
        else if (proton !== undefined) {
          if (!runners().some(r => r.path === proton)) throw new Error("That Proton or Wine isn't installed.")
          entry.proton = proton
        }
        if (prefix === null || prefix === '') delete entry.prefix
        else if (prefix !== undefined) {
          let folder = false
          try { folder = path.isAbsolute(prefix) && path.parse(prefix).root !== path.resolve(prefix) && fs.statSync(prefix).isDirectory() } catch {}
          if (!folder) throw new Error('Pick a folder that exists (not a whole drive).')
          entry.prefix = path.resolve(prefix)
        }
        d.changed()
      },
    },
  }
}
