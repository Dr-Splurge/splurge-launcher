import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import axios from 'axios'
import { normalizeTitle } from './features'
import { readOrSeed } from './seed'
import type { SearchResult } from './scrapers/types'

// Categories: the game sites don't say what genre a game is, so each category is SteamSpy's full list of Steam
// games with that genre or tag (one request per category), matched to the catalog by name — like the feature
// filters. Refreshed weekly; a fresh install starts from the copy shipped in seed/.
export const GENRES = [
  ...['Action', 'Adventure', 'RPG', 'Strategy', 'Simulation', 'Casual', 'Indie', 'Racing', 'Sports']
    .map(g => ({ key: g.toLowerCase(), label: g, query: `request=genre&genre=${encodeURIComponent(g)}` })),
  // [label, Steam's spelling of the tag when it differs]
  ...[['Horror'], ['Puzzle'], ['Platformer'], ['Shooter'], ['Open World'], ['Survival'], ['Fighting'], ['Sandbox'],
    ['Visual Novel'], ['Roguelike', 'Rogue-like'], ['Story Rich'], ['Anime'], ['Sci-fi'], ['Building'], ['Metroidvania'],
    ['Stealth'], ['Hack and Slash'], ['Souls-like'], ['Farming Sim'], ['Tower Defense'], ['Card Game'], ['Local Co-Op']]
    .map(([label, tag = label]) => ({ key: label.toLowerCase().replace(/[^a-z0-9]+/g, '-'), label, query: `request=tag&tag=${encodeURIComponent(tag)}` })),
]

const REFRESH_MS = 7 * 24 * 60 * 60 * 1000
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export class Genres {
  private file = path.join(app.getPath('userData'), 'genres.json')
  private data: { lists: Record<string, { names: string[]; at: number }> } = { lists: {} }
  private sets: Map<string, Set<string>> | null = null
  private running = false

  constructor() {
    try { this.data = JSON.parse(fs.readFileSync(readOrSeed(this.file), 'utf8')) } catch {}
  }

  // Fetches missing or week-old lists, a few seconds apart (SteamSpy asks apps not to hurry).
  async refresh() {
    if (this.running) return
    this.running = true
    try {
      for (const g of GENRES) {
        const cur = this.data.lists[g.key]
        if (cur && Date.now() - cur.at < REFRESH_MS) continue
        try {
          const { data } = await axios.get(`https://steamspy.com/api.php?${g.query}`, { timeout: 90000 })
          const names = Object.values(data || {}).map((x: any) => normalizeTitle(String(x?.name || ''))).filter(Boolean)
          if (names.length) {
            this.data.lists[g.key] = { names, at: Date.now() }
            this.sets = null
            fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.data))
            fs.renameSync(this.file + '.tmp', this.file)
          }
        } catch {}
        await sleep(5000)
      }
    } finally {
      this.running = false
    }
  }

  // Each category with how many catalog games are in it, and the categories of every game URL.
  match(games: SearchResult[]) {
    this.sets ??= new Map(GENRES.map(g => [g.key, new Set(this.data.lists[g.key]?.names || [])]))
    const byUrl: Record<string, string[]> = {}
    const titles = new Map<string, Set<string>>(GENRES.map(g => [g.key, new Set()]))
    for (const game of games) {
      const name = normalizeTitle(game.title)
      const keys = GENRES.filter(g => this.sets!.get(g.key)!.has(name)).map(g => g.key)
      if (!keys.length) continue
      byUrl[game.url] = keys
      for (const k of keys) titles.get(k)!.add(name)
    }
    const genres = GENRES.map(g => ({ key: g.key, label: g.label, count: titles.get(g.key)!.size }))
    return { genres, byUrl }
  }
}
