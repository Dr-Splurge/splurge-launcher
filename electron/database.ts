import path from 'path'
import fs from 'fs'
import { app } from 'electron'

export interface Game {
  id: string
  title: string
  cover_url: string | null
  description: string | null
  genre: string | null
  exe_path: string | null
  install_path: string | null
  source_site: string | null
  source_url: string | null
  added_at: string
  last_played: string | null
  size_bytes: number | null
  launch_options?: string // e.g. "PROTON_USE_WINED3D=1 -dx11": settings first, then the game's own options
  proton?: string // Proton folder to use on SteamOS; empty means the app picks
}

export interface Download {
  id: string
  game_id: string
  url: string
  file_path: string
  total_bytes: number
  downloaded_bytes: number
  status: 'pending' | 'downloading' | 'paused' | 'completed' | 'error'
  error: string | null
  started_at: string
  // What Chromium needs to pick a download back up after the app restarts.
  url_chain?: string[]
  etag?: string
  last_modified?: string
  mime?: string
  ask?: boolean // came from a pop-up or is a bare program: only opened once the user says so
  note?: string // unpack/install progress shown under the download
  cleared?: boolean // taken off the Downloads list; kept because uninstall needs to know which folder the app made
}

interface Store {
  games: Game[]
  downloads: Download[]
  settings: Record<string, string>
}

export class Database {
  private store: Store
  private filePath: string
  private saveTimer?: NodeJS.Timeout

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'launcher-data.json')
    this.store = this.load()
  }

  async waitReady() {}

  private load(): Store {
    try {
      if (fs.existsSync(this.filePath)) {
        return JSON.parse(fs.readFileSync(this.filePath, 'utf-8'))
      }
    } catch {
      // Keep the unreadable file, or the next save would wipe the library for good.
      try { fs.copyFileSync(this.filePath, this.filePath + '.broken') } catch {}
    }
    return {
      games: [],
      downloads: [],
      settings: {
        download_path: path.join(app.getPath('downloads'), 'GameLauncher'),
        max_concurrent_downloads: '2',
      },
    }
  }

  // For download progress, which changes with every chunk: at most one write a second.
  private saveSoon() {
    this.saveTimer ??= setTimeout(() => {
      try { this.save() } catch {} // drive full etc.: the next change tries again
    }, 1000)
  }

  private save() {
    clearTimeout(this.saveTimer)
    this.saveTimer = undefined
    // Written beside the real file and swapped in, so a crash mid-save can't leave half a library.
    fs.writeFileSync(this.filePath + '.tmp', JSON.stringify(this.store, null, 2))
    fs.renameSync(this.filePath + '.tmp', this.filePath)
  }

  // Games
  getAllGames(): Game[] {
    return [...this.store.games].sort((a, b) => {
      if (a.last_played && b.last_played) return b.last_played.localeCompare(a.last_played)
      if (a.last_played) return -1
      if (b.last_played) return 1
      return b.added_at.localeCompare(a.added_at)
    })
  }

  getGame(id: string): Game | undefined {
    return this.store.games.find(g => g.id === id)
  }

  addGame(game: Omit<Game, 'added_at' | 'last_played'>): Game {
    const full: Game = { ...game, added_at: new Date().toISOString(), last_played: null }
    this.store.games.push(full)
    this.save()
    return full
  }

  updateGame(id: string, updates: Partial<Game>) {
    const idx = this.store.games.findIndex(g => g.id === id)
    if (idx === -1) return
    this.store.games[idx] = { ...this.store.games[idx], ...updates }
    this.save()
  }

  removeGame(id: string) {
    this.store.games = this.store.games.filter(g => g.id !== id)
    this.store.downloads = this.store.downloads.filter(d => d.game_id !== id)
    this.save()
  }

  // Downloads
  getAllDownloads(): Download[] {
    return [...this.store.downloads].sort((a, b) => b.started_at.localeCompare(a.started_at))
  }

  addDownload(dl: Download) {
    this.store.downloads.push(dl)
    this.save()
  }

  updateDownload(id: string, updates: Partial<Download>) {
    const idx = this.store.downloads.findIndex(d => d.id === id)
    if (idx === -1) return
    this.store.downloads[idx] = { ...this.store.downloads[idx], ...updates }
    if (Object.keys(updates).every(k => k === 'downloaded_bytes' || k === 'total_bytes')) this.saveSoon()
    else this.save()
  }

  removeDownload(id: string) {
    this.store.downloads = this.store.downloads.filter(d => d.id !== id)
    this.save()
  }

  // Settings
  getSettings(): Record<string, string> {
    return { ...this.store.settings }
  }

  setSetting(key: string, value: string) {
    this.store.settings[key] = value
    this.save()
  }
}
