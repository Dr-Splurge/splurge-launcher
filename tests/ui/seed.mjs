// Fills a throwaway profile with made-up data in the app's own formats.
//   seed(dir)                 games, mods, downloads, collections, recomps library, the big catalog
//   seed(dir, { empty: true }) nothing at all (the app still copies its shipped catalog in)
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from './app.mjs'

const DAY = 86400000

export function seed(dir, { empty = false } = {}) {
  if (empty) return dir
  const at = (...p) => path.join(dir, ...p)
  const write = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data))
  }
  const ago = days => new Date(Date.now() - days * DAY).toISOString()
  const cover = n => `https://img.invalid/cover-${n}.jpg`

  const titles = ['Lethal Company', 'Valheim', 'Hollow Lantern', 'Ashfall Tactics', 'Deep Orbit', 'Paper Kingdoms', 'Rustline Racing', 'The Long Winter of the Lighthouse Keeper: Complete Anniversary Edition',
    'Nightjar', 'Cobalt Frontier', 'Meadow & Moth', 'Iron Tide', 'Quiet Harbor', 'Starbound Couriers', 'Vault 9', 'Tiny Dungeon Diner']
  const games = titles.map((title, i) => {
    const install_path = at('games', `game${i}`)
    const exe_path = path.join(install_path, 'game.exe')
    write(exe_path, 'not a program')
    return {
      id: `g${i}`, title, cover_url: i === 14 ? null : cover(i), description: `${title} is a made-up game for testing the launcher.`, genre: ['Action', 'Strategy', 'Indie'][i % 3],
      exe_path, install_path, source_site: ['SteamRIP', 'GameBounty', 'Kryoto'][i % 3], source_url: `https://example.invalid/game${i}`,
      added_at: ago(40 - i), last_played: i % 4 === 3 ? null : ago(i), size_bytes: (i + 1) * 1.3e9,
    }
  })

  const downloads = [['downloading', 3], ['pending', 0], ['paused', 2], ['error', 1], ['completed', 8]].map(([status, mb], i) => {
    const file_path = at('downloads', 'GameLauncher', `download${i}.zip`)
    write(file_path, '')
    fs.truncateSync(file_path, mb * 1048576)
    return {
      id: `d${i}`, game_id: `g${i + 8}`, url: `https://example.invalid/download${i}.zip`, file_path, total_bytes: 8 * 1048576, downloaded_bytes: mb * 1048576,
      status, error: status === 'error' ? 'The server closed the link.' : null, started_at: ago(i),
    }
  })
  write(at('userData', 'launcher-data.json'), {
    games, downloads,
    settings: { download_path: at('downloads', 'GameLauncher'), max_concurrent_downloads: '1', fmhy_sites: '[]', fmhy_fetched: String(Date.now()) },
  })

  const mod = (name, i, enabled = true) => {
    const m = {
      id: `Tester-${name}`, name, author: 'Tester', version: `1.${i}.0`, file: `1.${i}.0`, source: 'thunderstore', enabled, framework: i === 0, auto: i === 1,
      deps: [], configs: [], categories: ['Misc'], page_url: 'https://example.invalid/mod', description: `${name}, a made-up mod.`, installed_at: ago(9), updated_at: ago(2),
    }
    write(at('userData', 'mod-cache', m.id, m.file, `${name}.dll`), 'not a library')
    return m
  }
  const pack = [mod('BepInExPack', 0), mod('HookLib', 1), mod('MoreSuits', 2), mod('Faster Ladders With A Rather Long Name', 3, false)]
  const state = profiles => ({ active: 'Default', profiles, deployed: [], backups: [], clashes: [] })
  write(at('userData', 'installed-mods.json'), {
    g0: state({ Default: pack, 'With friends': pack.slice(0, 3), Vanilla: [] }),
    g1: state({ Default: [mod('BepInExPack', 0), mod('PlantEverything', 4)], Building: [] }),
  })

  const catalog = JSON.parse(fs.readFileSync(path.join(REPO, 'seed/catalog.json'), 'utf8'))
  for (const site of Object.values(catalog)) Object.assign(site, { complete: true, updated: new Date().toISOString() })
  write(at('userData', 'catalog.json'), catalog)

  const appsDir = at('home', 'Splurge Recomps')
  // Two short silent tracks for the music controls (8 kHz, 8 bit, mono).
  const wav = Buffer.alloc(44 + 80000, 128)
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16)
  wav.writeUInt32LE(0x10001, 20); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt32LE(0x80001, 32)
  wav.write('data', 36); wav.writeUInt32LE(80000, 40)
  for (const name of ['Song A.wav', 'Song B.wav']) write(at('home', 'Music', name), wav)
  const ports = ['Star Hopper 64', 'Temple of Echoes', 'Kart Parade', 'Moonlit Castle', 'Bomb Buddies', 'Sky Patrol', 'Dino Valley', 'The Extremely Long Adventures of a Plumber and Friends', 'Puzzle Garden', 'Night Racer']
  const entries = ports.map((name, i) => {
    const key = `port${i}`
    const installed = i < 6 ? { version: '1.0.0', releaseId: 'r1', os: 'windows', dir: path.join(appsDir, key), exe: 'dummy.exe', installedAt: Date.now() - 20 * DAY, checked: true } : undefined
    if (installed) write(path.join(installed.dir, 'dummy.exe'), 'not a program')
    return {
      key, kind: 'catalog', name, addedAt: Date.now() - (30 - i) * DAY, installed,
      ...(i < 4 ? { lastPlayed: Date.now() - i * DAY, playMs: (i + 1) * 5400000 } : {}),
      ...(i === 1 ? { update: { version: '1.2.0', releaseId: 'r2' } } : {}),
      tags: i % 3 === 0 ? ['Favourites', 'Co-op'] : i % 3 === 1 ? ['Finish this'] : [],
      app: {
        id: key, catalogId: key, slug: name.toLowerCase().replace(/\W+/g, '-'), name, projectName: name, description: `${name} is a made-up port for testing.`,
        projectType: 'recomp', consoles: [['n64', 'snes', 'gamecube'][i % 3]], genres: [['Platformer', 'Racing', 'Puzzle'][i % 3]], tags: ['test'],
        developer: { key: 'testdev', name: 'Test Developer' }, games: [{ id: `rg${i}`, slug: `original-${i}`, title: `Original ${name}` }],
        artwork: cover(100 + i), libraryArt: { capsule: cover(120 + i), header: cover(140 + i), hero: cover(160 + i) },
        supportedOS: ['windows'], recommended: 12 + i, reviewCount: 15 + i, lastReleaseVersion: i === 1 ? '1.2.0' : '1.0.0', lastReleaseAt: Date.now() - i * DAY,
      },
    }
  })
  write(at('userData', 'recomps', 'library.json'), {
    version: 1, entries,
    settings: { appsDir, updateMode: 'ask', setupDone: true, ui: { window: { tv: { offer: false } } } },
  })
  write(at('userData', 'recomps', 'playlists.json'), {
    version: 1, playlists: [
      { id: 'p1', name: 'Couch night', description: 'Games for two or more.', kind: 'manual', keys: ['port2', 'port4', 'port0'] },
      { id: 'p2', name: 'Favourites', kind: 'smart', keys: [], filter: { tags: ['Favourites'] } },
    ],
  })

  const ref = i => ({ title: titles[i], cover_url: cover(i), game_id: `g${i}` })
  write(at('local.json'), {
    'splurge-favorites': JSON.stringify([0, 2, 5, 7].map(i => ({ ...ref(i), added_at: ago(i) }))),
    'splurge-collections': JSON.stringify([['Co-op', [0, 1, 6]], ['Short ones', [2, 8, 15, 3]], ['Backlog with a rather long collection name', [4, 7]], ['Empty', []]]
      .map(([name, ids], i) => ({ id: `c${i}`, name, color: ['#c252ff', '#ff6b35', '#3b82f6', '#10b981'][i], games: ids.map(ref), created_at: ago(10 - i) }))),
  })
  return dir
}
