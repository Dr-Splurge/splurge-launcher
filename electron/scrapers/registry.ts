import type { Scraper, SearchResult, HomepageSection, CategoryInfo, UnifiedGame } from './types'
import { ovagames } from './ovagames'
import { steamrip } from './steamrip'
import { astralgames } from './astralgames'
import { gamebounty } from './gamebounty'
import { ankergames } from './ankergames'
import { kryoto } from './kryoto'
import { onlinefix } from './onlinefix'
import { createGenericScraper } from './generic'
import { deduplicateGames } from './dedup'
import type { FmhySite } from './fmhy'

const host = (url: string) => new URL(url).hostname.replace(/^www\./, '')

// Sites with their own scraper; any other starred FMHY site gets the generic one.
const KNOWN: Record<string, [string, Scraper]> = Object.fromEntries(
  ([['ovagames', ovagames], ['steamrip', steamrip], ['astralgames', astralgames], ['gamebounty', gamebounty],
    ['ankergames', ankergames], ['kryoto', kryoto], ['onlinefix', onlinefix]] as [string, Scraper][])
    .map(([key, s]) => [host(s.baseUrl), [key, s]]))

export class ScraperRegistry {
  private scrapers = new Map<string, Scraper>()

  /** Replaces the FMHY sites with this list; custom sites stay. */
  setFmhy(sites: FmhySite[]) {
    for (const key of [...this.scrapers.keys()]) if (!key.startsWith('custom:')) this.scrapers.delete(key)
    const taken = new Set([...this.scrapers.values()].map(s => host(s.baseUrl)))
    for (const site of sites) {
      const h = host(site.url)
      if (taken.has(h)) continue
      taken.add(h)
      const [key, scraper] = KNOWN[h] || [`fmhy:${h}`, createGenericScraper(site.name, site.url)]
      this.scrapers.set(key, scraper)
    }
  }

  async search(query: string, siteKeys?: string[]): Promise<SearchResult[]> {
    const targets = siteKeys?.length
      ? siteKeys.map(k => this.scrapers.get(k)).filter(Boolean) as Scraper[]
      : [...this.scrapers.values()]

    const results = await Promise.allSettled(
      targets.map(s => s.search(query))
    )

    const all: SearchResult[] = []
    for (const r of results) {
      if (r.status === 'fulfilled') all.push(...r.value)
    }
    return all
  }

  async searchUnified(query: string): Promise<UnifiedGame[]> {
    const results = await this.search(query)
    return deduplicateGames(results)
  }

  async getHomepage(): Promise<{ site: string; sections: HomepageSection[] }[]> {
    const entries = [...this.scrapers.entries()]
    const results = await Promise.allSettled(
      entries.map(async ([key, s]) => {
        if (!s.getHomepage) return { site: s.name, sections: [] }
        const sections = await s.getHomepage()
        return { site: s.name, sections }
      })
    )

    const out: { site: string; sections: HomepageSection[] }[] = []
    for (const r of results) {
      if (r.status === 'fulfilled') out.push(r.value)
    }
    return out
  }

  async getCategories(): Promise<CategoryInfo[]> {
    const allCats: CategoryInfo[] = []
    const seen = new Set<string>()

    for (const s of this.scrapers.values()) {
      if (!s.getCategories) continue
      const cats = await s.getCategories()
      for (const c of cats) {
        if (!seen.has(c.slug)) {
          seen.add(c.slug)
          allCats.push(c)
        }
      }
    }

    return allCats.sort((a, b) => a.name.localeCompare(b.name))
  }

  async getCategory(slug: string): Promise<UnifiedGame[]> {
    const targets = [...this.scrapers.values()].filter(s => s.getCategory)
    const results = await Promise.allSettled(
      targets.map(s => s.getCategory!(slug))
    )

    const all: SearchResult[] = []
    for (const r of results) {
      if (r.status === 'fulfilled') all.push(...r.value)
    }
    return deduplicateGames(all)
  }

  async getGamePage(url: string) {
    for (const scraper of this.scrapers.values()) {
      if (url.includes(new URL(scraper.baseUrl).hostname)) {
        return scraper.getGamePage(url)
      }
    }
    return null
  }

  entries(): [string, Scraper][] {
    return [...this.scrapers.entries()]
  }

  get(key: string) {
    return this.scrapers.get(key)
  }

  add(key: string, scraper: Scraper) {
    this.scrapers.set(key, scraper)
  }

  remove(key: string) {
    this.scrapers.delete(key)
  }

  getSiteNames() {
    return [...this.scrapers.entries()].map(([key, s]) => ({ key, name: s.name, url: s.baseUrl, custom: key.startsWith('custom:') }))  }
}
