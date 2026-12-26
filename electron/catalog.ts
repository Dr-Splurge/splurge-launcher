import { app, BrowserWindow } from 'electron'
import fs from 'fs'
import path from 'path'
import type { Scraper, SearchResult } from './scrapers/types'
import { readOrSeed } from './seed'
import { titleKey } from '../src/utils/dedup'

interface SiteCatalog {
  games: SearchResult[]
  complete: boolean
  nextPage: number
  updated: string
}

export interface CatalogStatus {
  site: string
  count: number
  crawling: boolean
  complete: boolean
  error: string | null
  collectable: boolean
}

const PAGE_DELAY_MS = 400
const MAX_PAGES = 2000
const REFRESH_MS = 6 * 60 * 60 * 1000
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// Walks every list page of each site in the background and keeps the results on disk.
// First run collects everything; later runs only fetch pages until no new games appear.
export class Catalog {
  private file = path.join(app.getPath('userData'), 'catalog.json')
  private data: Record<string, SiteCatalog> = {}
  private crawling = new Set<string>()
  private errors = new Map<string, string>()
  private keys = new Map<string, string>() // titleKey is too slow to redo for every game on every search

  constructor(private sites: () => [string, Scraper][], private notify: (s: CatalogStatus[]) => void) {
    try { this.data = JSON.parse(fs.readFileSync(readOrSeed(this.file), 'utf8')) } catch {}
  }

  refreshAll() {
    for (const [, s] of this.sites()) {
      const cat = this.data[s.name]
      if (!cat?.complete || Date.now() - Date.parse(cat.updated) > REFRESH_MS) this.crawl(s)
    }
  }

  // Opens the site's list page for the user. Games on every page they view (or load with the site's own
  // "Load more" button) are read from that page and added. The app sends no requests of its own.
  collectWhileBrowsing(scraper: Scraper, parent: BrowserWindow) {
    const list = scraper.browseList
    if (!list) return
    const name = scraper.name
    const win = new BrowserWindow({
      width: 1200,
      height: 820,
      parent,
      backgroundColor: '#0f0f23',
      autoHideMenuBar: true,
      webPreferences: { partition: 'persist:hosts', contextIsolation: true, nodeIntegration: false, sandbox: true },
    })
    win.on('page-title-updated', e => e.preventDefault())
    const extract = `(() => {
      const out = {}
      for (const a of document.querySelectorAll('a[href]')) {
        if (a.hostname !== location.hostname || !a.href.includes(${JSON.stringify(list.match)}) || out[a.href]?.image_url) continue
        const img = a.querySelector('img') || a.closest('div')?.querySelector('img')
        const slug = a.href.split('/').filter(Boolean).pop() || ''
        const title = (img?.alt || a.textContent || slug.replace(/-/g, ' ')).replace(/\\s*Free Download.*$/i, '').replace(/\\s+/g, ' ').trim()
        if (title.length < 3) continue
        const src = img?.getAttribute('data-src') || img?.src || null
        out[a.href] = { title, url: a.href, image_url: src && !src.startsWith('data:') ? src : null, source_site: ${JSON.stringify(name)}, size: null, genre: null }
      }
      return Object.values(out)
    })()`
    const read = async () => {
      if (win.isDestroyed()) return
      const games: SearchResult[] = await win.webContents.executeJavaScript(extract).catch(() => [])
      const total = this.add(name, games)
      if (!win.isDestroyed()) win.setTitle(`Collecting from ${name} — ${total.toLocaleString()} games so far. Click "Load more" or other pages to add more; close when done.`)
    }
    const timer = setInterval(read, 2000)
    win.on('closed', () => clearInterval(timer))
    win.setTitle(`Collecting from ${name}…`)
    win.loadURL(list.url)
  }

  private add(name: string, games: SearchResult[]): number {
    const cat = this.data[name] ??= { games: [], complete: false, nextPage: 1, updated: '' }
    const known = new Map(cat.games.map(g => [g.url, g]))
    let changed = false
    for (const g of games) {
      const old = known.get(g.url)
      if (!old) {
        cat.games.push(g)
        known.set(g.url, g)
        changed = true
      } else if (!old.image_url && g.image_url) {
        old.image_url = g.image_url
        changed = true
      }
    }
    if (changed) {
      cat.complete = true
      cat.updated = new Date().toISOString()
      this.errors.delete(name)
      this.save()
      this.emit()
    }
    return cat.games.length
  }

  async crawl(scraper: Scraper) {
    const name = scraper.name
    if (this.crawling.has(name)) return
    if (!scraper.listPage) {
      if (this.data[name]?.games.length) return
      scraper.getHomepage?.().catch(e => {
        this.errors.set(name, e?.response?.status === 403 ? 'This site blocks apps from reading it' : "Couldn't reach this site")
        this.emit()
      })
      return
    }

    this.crawling.add(name)
    this.errors.delete(name)
    this.emit()
    const cat = this.data[name] ??= { games: [], complete: false, nextPage: 1, updated: '' }
    const known = new Set(cat.games.map(g => g.url))
    const fresh: SearchResult[] = []
    let page = cat.complete ? 1 : cat.nextPage
    let fails = 0

    try {
      while (page <= MAX_PAGES) {
        let games: SearchResult[]
        try {
          games = await scraper.listPage(page)
        } catch (e: any) {
          // WordPress answers 404 for the page after the last one.
          if (page > 1 && e?.response?.status === 404) break
          if (++fails >= 3) throw e
          await sleep(3000)
          continue
        }
        fails = 0
        const added = games.filter(g => !known.has(g.url))
        added.forEach(g => known.add(g.url))
        if (!added.length) break

        if (cat.complete) fresh.push(...added)
        else cat.games.push(...added)
        page++
        if (!cat.complete) cat.nextPage = page
        if (page % 10 === 0) {
          this.save()
          this.emit()
        }
        await sleep(PAGE_DELAY_MS)
      }
      cat.games = [...fresh, ...cat.games]
      cat.complete = true
      cat.nextPage = 1
      cat.updated = new Date().toISOString()
    } catch (e: any) {
      this.errors.set(name, e?.response?.status === 403 ? 'This site blocks apps from reading it' : `Stopped at page ${page} — will continue later`)
    } finally {
      this.crawling.delete(name)
      this.save()
      this.emit()
    }
  }

  forget(name: string) {
    delete this.data[name]
    this.errors.delete(name)
    this.save()
    this.emit()
  }

  getAll(): SearchResult[] {
    return this.sites().flatMap(([, s]) => this.data[s.name]?.games || [])
  }

  search(query: string): SearchResult[] {
    const q = titleKey(query)
    const hits: { g: SearchResult; rank: number }[] = []
    for (const g of this.getAll()) {
      let key = this.keys.get(g.title)
      if (key === undefined) this.keys.set(g.title, key = titleKey(g.title))
      if (key.includes(q)) hits.push({ g, rank: key === q ? 0 : key.startsWith(q) ? 1 : 2 })
    }
    return hits.sort((a, b) => a.rank - b.rank).slice(0, 300).map(h => h.g)
  }

  status(): CatalogStatus[] {
    return this.sites().map(([, s]) => ({
      site: s.name,
      count: this.data[s.name]?.games.length || 0,
      crawling: this.crawling.has(s.name),
      complete: !!this.data[s.name]?.complete,
      error: this.errors.get(s.name) || null,
      collectable: !!s.browseList,
    }))
  }

  private emit() {
    this.notify(this.status())
  }

  private save() {
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.data))
    fs.renameSync(this.file + '.tmp', this.file)
  }
}
