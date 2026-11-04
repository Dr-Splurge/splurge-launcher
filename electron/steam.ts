import { spawn } from 'child_process'
import axios from 'axios'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { isLinux } from './launch'

// Steam Deck: each installed game gets its own Steam entry (Library > Non-Steam) with its store artwork, so it
// starts straight from Game Mode.

const desktopFile = (gameId: string) => path.join(os.homedir(), '.local/share/applications', `urge-${gameId}.desktop`)
const steamRoot = () => [path.join(os.homedir(), '.steam/steam'), path.join(os.homedir(), '.local/share/Steam')]
  .find(p => fs.existsSync(path.join(p, 'userdata')))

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

// Steam names a shortcut's artwork after this number: crc32 of the quoted program path plus the name, top bit set.
const shortcutId = (exe: string, name: string) => (crc32(`"${exe}"${name}`) | 0x80000000) >>> 0

// Copies the game's Steam store artwork into every Steam account's grid folder for the shortcut.
async function addArtwork(id: number, steamAppId: number) {
  const root = steamRoot()
  if (!root) return
  const cdn = `https://cdn.cloudflare.steamstatic.com/steam/apps/${steamAppId}`
  const art: [string, string][] = [
    [`${id}p.jpg`, `${cdn}/library_600x900.jpg`], [`${id}.jpg`, `${cdn}/header.jpg`],
    [`${id}_hero.jpg`, `${cdn}/library_hero.jpg`], [`${id}_logo.png`, `${cdn}/logo.png`],
  ]
  const grids = fs.readdirSync(path.join(root, 'userdata')).map(u => path.join(root, 'userdata', u, 'config', 'grid'))
  for (const [name, url] of art) {
    const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 15000 }).catch(() => null)
    if (!res) continue
    for (const g of grids) {
      try { fs.mkdirSync(g, { recursive: true }); fs.writeFileSync(path.join(g, name), Buffer.from(res.data)) } catch {}
    }
  }
}

// The Steam entry starts the game's own .exe directly (Steam runs it with Proton when that's on for the entry).
export async function addToSteam(gameId: string, title: string, exe: string, steamAppId: number | null) {
  if (!isLinux) return
  const name = title.replace(/[\r\n]/g, ' ')
  const file = desktopFile(gameId)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `[Desktop Entry]\nType=Application\nName=${name}\nExec="${exe}"\nPath=${path.dirname(exe)}\nIcon=${path.join(path.dirname(process.execPath), 'icon.png')}\nCategories=Game;\n`)
  fs.chmodSync(file, 0o755)
  // steamos-add-to-steam is SteamOS's own "Add to Steam"; elsewhere Steam's addnonsteamgame link does the same.
  const tool = ['/usr/bin/steamos-add-to-steam', '/usr/local/bin/steamos-add-to-steam'].find(fs.existsSync)
  const p = tool ? spawn(tool, [file], { stdio: 'ignore' }) : spawn('steam', [`steam://addnonsteamgame/${encodeURIComponent(file)}`], { stdio: 'ignore', detached: true })
  p.on('error', () => {})
  if (steamAppId) await addArtwork(shortcutId(exe, name), steamAppId).catch(() => {})
}

// Steam can't remove a shortcut while it's running, so this removes the app-menu entry; the Steam entry stays
// until it's removed in Steam (it just won't start anything any more).
export function removeFromSteam(gameId: string) {
  if (isLinux) fs.rmSync(desktopFile(gameId), { force: true })
}

// Games whose Steam entry was made the old way (it opened this app instead of the game) get a new entry that
// starts the game's .exe, once. Returns the ids that need one.
export function needsNewSteamEntry(gameIds: string[]) {
  if (!isLinux) return []
  return gameIds.filter(id => {
    try { return fs.readFileSync(desktopFile(id), 'utf8').includes('--launch') } catch { return false }
  })
}
