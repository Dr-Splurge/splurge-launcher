import axios from 'axios'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { isLinux } from './launch'
import { findSteamAppId } from './metadata'

// Steam Deck: the app and every installed game get their own Steam entry (Library > Non-Steam) with the right
// name, the game's own .exe, its folder and its store artwork, so games start straight from Game Mode.
// The entries are written into Steam's shortcuts.vdf, the same list "Add a Non-Steam Game" edits (as Heroic and
// Steam ROM Manager do). Steam reads that file when it starts, so new entries show after Steam restarts.

const TAG = 'Splurge Launcher'
// Entries made under the app's old name (Urge to Splurge) are ours too.
const OUR_TAGS = [TAG, 'Urge to Splurge']

const steamRoot = () => [path.join(os.homedir(), '.steam/steam'), path.join(os.homedir(), '.local/share/Steam')]
  .find(p => fs.existsSync(path.join(p, 'userdata')))
const accounts = (root: string) => fs.readdirSync(path.join(root, 'userdata'))
  .filter(u => /^\d+$/.test(u) && u !== '0').map(u => path.join(root, 'userdata', u, 'config'))

// --- Steam's binary VDF format: 0x00 map, 0x01 string, 0x02 int32, 0x07 uint64, 0x08 end of map. ---
type Value = string | number | Buffer | VMap
export interface VMap { [key: string]: Value }

export function parseVdf(buf: Buffer): VMap {
  let i = 0
  const cstr = () => { const end = buf.indexOf(0, i); const s = buf.toString('utf8', i, end); i = end + 1; return s }
  const map = (): VMap => {
    const out: VMap = {}
    while (i < buf.length) {
      const type = buf[i++]
      if (type === 0x08) break
      const key = cstr()
      if (type === 0x00) out[key] = map()
      else if (type === 0x01) out[key] = cstr()
      else if (type === 0x02) { out[key] = buf.readInt32LE(i); i += 4 }
      else if (type === 0x07) { out[key] = buf.subarray(i, i + 8); i += 8 }
      else throw new Error('Unknown VDF type ' + type)
    }
    return out
  }
  return map()
}

export function writeVdf(root: VMap): Buffer {
  const parts: Buffer[] = []
  const str = (s: string) => Buffer.concat([Buffer.from(s, 'utf8'), Buffer.from([0])])
  const map = (m: VMap) => {
    for (const [k, v] of Object.entries(m)) {
      if (typeof v === 'string') parts.push(Buffer.from([0x01]), str(k), str(v))
      else if (typeof v === 'number') { const b = Buffer.alloc(4); b.writeInt32LE(v | 0); parts.push(Buffer.from([0x02]), str(k), b) }
      else if (Buffer.isBuffer(v)) parts.push(Buffer.from([0x07]), str(k), v)
      else { parts.push(Buffer.from([0x00]), str(k)); map(v); parts.push(Buffer.from([0x08])) }
    }
  }
  map(root)
  parts.push(Buffer.from([0x08]))
  return Buffer.concat(parts)
}

// --- Shortcut ids: Steam names a shortcut's artwork after crc32 of its quoted program path plus its name. ---
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (s: string) => {
  let c = 0xffffffff
  for (const b of Buffer.from(s)) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
export const shortcutId = (exe: string, name: string) => (crc32(`"${exe}"${name}`) | 0x80000000) >>> 0

export const field = (s: VMap, name: string) => Object.entries(s).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]
export const unquote = (v: Value | undefined) => (typeof v === 'string' ? v.replace(/^"|"$/g, '') : '')
const tagged = (s: VMap) => Object.values((field(s, 'tags') as VMap) || {}).some(t => OUR_TAGS.includes(t as string))
// Entries from older versions of the app: Steam added the menu file itself ("urge-…"), not the game, or they
// start the copy installed under the app's old name.
const oldStyle = (s: VMap) => /[\\/]urge-[^\\/]*\.desktop$|[\\/]UrgeToSplurge[\\/]urge-to-splurge$/.test(unquote(field(s, 'Exe')))

function entry(name: string, exe: string): VMap {
  return {
    appid: shortcutId(exe, name) | 0, AppName: name, Exe: `"${exe}"`, StartDir: `"${path.dirname(exe)}"`,
    icon: '', ShortcutPath: '', LaunchOptions: '', IsHidden: 0, AllowDesktopConfig: 1, AllowOverlay: 1,
    OpenVR: 0, Devkit: 0, DevkitGameID: '', DevkitOverrideAppID: 0, LastPlayTime: 0, FlatpakAppID: '',
    tags: { 0: TAG },
  }
}

// Copies a game's Steam store artwork into an account's grid folder for its shortcut (once).
async function addArtwork(config: string, id: number, title: string) {
  const grid = path.join(config, 'grid')
  if (fs.existsSync(path.join(grid, `${id}p.jpg`))) return
  const appId = await findSteamAppId(title)
  if (!appId) return
  const cdn = `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}`
  fs.mkdirSync(grid, { recursive: true })
  for (const [name, url] of [[`${id}p.jpg`, `${cdn}/library_600x900.jpg`], [`${id}.jpg`, `${cdn}/header.jpg`],
    [`${id}_hero.jpg`, `${cdn}/library_hero.jpg`], [`${id}_logo.png`, `${cdn}/logo.png`]]) {
    const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 15000 }).catch(() => null)
    if (res) fs.writeFileSync(path.join(grid, name), Buffer.from(res.data))
  }
}

// Makes Steam's list match the library: one entry for the app, one per installed game (by name, pointing at the
// game's .exe), removing entries for uninstalled games and the broken "urge-…" ones. Returns whether anything
// changed (it then shows in Steam after Steam restarts).
export async function syncSteam(games: { title: string; exe_path: string | null }[]): Promise<boolean> {
  const root = isLinux && steamRoot()
  if (!root) return false
  const appScript = path.join(path.dirname(process.execPath), 'splurge-launcher')
  const wanted = [
    ...(fs.existsSync(appScript) ? [{ name: 'Splurge Launcher', exe: appScript }] : []),
    ...games.filter(g => g.exe_path).map(g => ({ name: g.title.replace(/[\r\n]/g, ' '), exe: g.exe_path! })),
  ]
  let changed = false
  for (const config of accounts(root)) {
    const file = path.join(config, 'shortcuts.vdf')
    let data: VMap = { shortcuts: {} }
    try { if (fs.existsSync(file)) data = parseVdf(fs.readFileSync(file)) } catch { continue } // never overwrite a file we can't read
    const list = Object.values((field(data, 'shortcuts') as VMap) || {}) as VMap[]
    // The app's own entry may have been made by hand ("Add a Non-Steam Game"); keep it rather than adding a second.
    const hasApp = (s: VMap) => unquote(field(s, 'Exe')) === appScript
    const keep = list.filter(s => !oldStyle(s) && !(tagged(s) && !wanted.some(w => w.exe === unquote(field(s, 'Exe')))))
    let dirty = keep.length !== list.length
    for (const w of wanted) {
      const existing = keep.find(s => unquote(field(s, 'Exe')) === w.exe)
      if (existing) {
        if (field(existing, 'AppName') !== w.name && tagged(existing)) { existing.AppName = w.name; dirty = true }
      } else if (!(w.exe === appScript && keep.some(hasApp))) {
        keep.push(entry(w.name, w.exe))
        dirty = true
      }
    }
    changed ||= dirty
    if (dirty) {
      if (fs.existsSync(file)) fs.copyFileSync(file, file + '.urge-backup') // Steam's previous list, just in case
      fs.writeFileSync(file, writeVdf({ shortcuts: Object.fromEntries(keep.map((s, i) => [String(i), s])) }))
    }
    for (const w of wanted.filter(w => w.exe !== appScript)) await addArtwork(config, shortcutId(w.exe, w.name), w.name).catch(() => {})
  }
  // The menu files the old way of adding made.
  const apps = path.join(os.homedir(), '.local/share/applications')
  try { for (const f of fs.readdirSync(apps)) if (/^urge-[0-9a-f-]{36}\.desktop$/.test(f)) fs.rmSync(path.join(apps, f)) } catch {}
  return changed
}
