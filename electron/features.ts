import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import axios from 'axios'
import { cleanSearchTitle } from './metadata'
import type { SearchResult } from './scrapers/types'
import { readOrSeed } from './seed'

// Steam store categories. Smaller lists first so they're ready sooner.
export const FEATURES = [
  { key: 'mods', label: 'Mod support', categories: [30, 17] },             // Steam Workshop, level editor
  { key: 'splitscreen', label: 'Split screen / local co-op', categories: [39, 24] },
  { key: 'coop', label: 'Co-op', categories: [9] },
  { key: 'multiplayer', label: 'Multiplayer', categories: [1] },
  { key: 'controller', label: 'Controller support', categories: [28, 18] }, // full, partial
]

// `names` is the list in use; a refresh downloads into `fresh` and only swaps it in when it's complete,
// so filters keep working while Steam is re-read.
interface CategoryList { names: string[]; total: number; next: number; done: boolean; fresh?: string[] }

const PAGE = 100
const DELAY_MS = 600
const REFRESH_MS = 7 * 24 * 60 * 60 * 1000
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export const normalizeTitle = (t: string) =>
  cleanSearchTitle(t.replace(/&[#\w]+;/g, ' ').replace(/[™®©]/g, '')).toLowerCase().replace(/[^a-z0-9]/g, '')

// Downloads Steam's full list of games for each feature once a week and matches them to catalog games by name.
export class Features {
  private file = path.join(app.getPath('userData'), 'features.json')
  private data: { updated: string; lists: Record<number, CategoryList>; topSellers?: { names: string[]; at: number } } = { updated: '', lists: {} }
  private sets: Map<string, Set<string>> | null = null
  private running = false

  constructor() {
    try { this.data = JSON.parse(fs.readFileSync(readOrSeed(this.file), 'utf8')) } catch {}
  }

  async refresh() {
    if (this.running) return
    this.running = true
    if (this.data.updated && Date.now() - Date.parse(this.data.updated) > REFRESH_MS) {
      for (const l of Object.values(this.data.lists)) Object.assign(l, { next: 0, done: false })
      this.data.updated = ''
    }
    try {
      for (const cat of FEATURES.flatMap(f => f.categories)) {
        const list = this.data.lists[cat] ??= { names: [], total: 0, next: 0, done: false }
        if (list.done) continue
        if (list.next === 0 || !list.fresh) list.fresh = []
        let fails = 0
        while (!list.done) {
          try {
            const { data } = await axios.get('https://store.steampowered.com/search/results/', {
              params: { query: '', start: list.next, count: PAGE, category1: 998, category2: cat, infinite: 1, cc: 'US', l: 'english' },
              timeout: 20000,
            })
            const titles = [...String(data.results_html).matchAll(/<span class="title">([^<]*)<\/span>/g)].map(m => normalizeTitle(m[1]))
            list.fresh!.push(...titles.filter(Boolean))
            list.total = data.total_count || list.total
            list.next += PAGE
            list.done = !titles.length || list.next >= list.total
            if (list.done) {
              list.names = list.fresh!
              delete list.fresh
            }
            fails = 0
            if (list.done || (list.next / PAGE) % 20 === 0) this.save()
          } catch (e) {
            if (++fails >= 5) throw e
            await sleep(30000)
          }
          await sleep(DELAY_MS)
        }
      }
      this.data.updated = new Date().toISOString()
      this.save()
    } catch {
      this.save() // keeps what we have; the next refresh continues from here
    } finally {
      this.running = false
    }
  }

  // Features whose Steam lists have been fully downloaded at least once (a refresh in progress doesn't count against it).
  ready(): string[] {
    return FEATURES.filter(f => f.categories.every(c => this.data.lists[c]?.names.length)).map(f => f.key)
  }

  // Feature keys for every game URL that has at least one.
  match(games: SearchResult[]): Record<string, string[]> {
    this.sets ??= new Map(FEATURES.map(f => [f.key, new Set(f.categories.flatMap(c => this.data.lists[c]?.names || []))]))
    const out: Record<string, string[]> = {}
    for (const g of games) {
      const name = normalizeTitle(g.title)
      const keys = FEATURES.filter(f => this.sets!.get(f.key)!.has(name)).map(f => f.key)
      if (keys.length) out[g.url] = keys
    }
    return out
  }

  // Steam's current top sellers that are in the catalog, best-selling first. The list is saved with the
  // feature lists and refreshed every few hours; if Steam can't be reached, the saved copy is used.
  private sellersFetch: Promise<void> | null = null
  private sellersTriedAt = 0

  private async fetchTopSellers() {
    const names: string[] = []
    for (let start = 0; start < 300; start += PAGE) {
      try {
        const { data } = await axios.get('https://store.steampowered.com/search/results/', {
          params: { query: '', start, count: PAGE, filter: 'topsellers', category1: 998, infinite: 1, cc: 'US', l: 'english' },
          timeout: 15000,
        })
        names.push(...[...String(data.results_html).matchAll(/<span class="title">([^<]*)<\/span>/g)].map(m => normalizeTitle(m[1])))
      } catch {
        break
      }
    }
    if (names.length) {
      this.data.topSellers = { names, at: Date.now() }
      this.save()
    }
  }

  async trending(games: SearchResult[], limit = 20): Promise<SearchResult[]> {
    const saved = this.data.topSellers
    // Ask Steam at most every 10 minutes, so a temporary block isn't made worse.
    if ((!saved || Date.now() - saved.at > 3 * 60 * 60 * 1000) && Date.now() - this.sellersTriedAt > 10 * 60 * 1000) {
      this.sellersTriedAt = Date.now()
      this.sellersFetch ??= this.fetchTopSellers().finally(() => { this.sellersFetch = null })
    }
    if (!this.data.topSellers && this.sellersFetch) await this.sellersFetch
    const byName = new Map<string, SearchResult[]>()
    for (const g of games) {
      const n = normalizeTitle(g.title)
      if (!byName.has(n)) byName.set(n, [])
      byName.get(n)!.push(g)
    }
    const out: SearchResult[] = []
    const seen = new Set<string>()
    // No Steam list at all yet: games the most sites carry come first instead.
    const order = this.data.topSellers?.names
      ?? [...byName.entries()].sort((x, y) => new Set(y[1].map(g => g.source_site)).size - new Set(x[1].map(g => g.source_site)).size).map(([n]) => n)
    for (const n of order) {
      if (seen.has(n) || !byName.has(n)) continue
      seen.add(n)
      // Every site's copy under one shared (shortest) title, so they become one tile listing all sources.
      const copies = byName.get(n)!
      const title = copies.map(c => c.title).sort((a, b) => a.length - b.length)[0]
      out.push(...copies.map(c => ({ ...c, title })))
      if (seen.size >= limit) break
    }
    return out
  }

  private save() {
    this.sets = null
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.data))
    fs.renameSync(this.file + '.tmp', this.file)
  }
}
