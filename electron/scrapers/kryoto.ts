import * as cheerio from 'cheerio'
import { fetchPage, pageImages } from './http'
import { slugToTitle } from './ankergames'
import type { Scraper, SearchResult, GamePage } from './types'

// The site draws its pages with JavaScript, so games come from its sitemap; covers are filled in from Steam.
const CACHE_MS = 4 * 60 * 60 * 1000
let all: SearchResult[] = []
let fetched = 0

async function games(): Promise<SearchResult[]> {
  if (!all.length || Date.now() - fetched > CACHE_MS) {
    // A failed or blocked fetch keeps the list we already have.
    const xml = await fetchPage('https://kryo.to/sitemap.xml').catch(e => { if (all.length) return ''; throw e })
    const found = [...xml.matchAll(/<loc>\s*(https:\/\/kryo\.to\/game\/([^<\s]+))\s*<\/loc>/g)]
      .map(m => ({ title: slugToTitle(m[2]), url: m[1], image_url: null, source_site: 'Kryoto', size: null, genre: null }))
    if (found.length) {
      all = found
      fetched = Date.now()
    }
  }
  return all
}

export const kryoto: Scraper = {
  name: 'Kryoto',
  baseUrl: 'https://kryo.to',
  async listPage(n) { return n === 1 ? games() : [] },
  async getHomepage() { return [{ label: 'Games', games: (await games()).slice(0, 40) }] },
  async search(query) {
    const q = query.toLowerCase()
    return (await games()).filter(g => g.title.toLowerCase().includes(q))
  },

  async getGamePage(url) {
    const html = await fetchPage(url)
    const $ = cheerio.load(html)
    const title = $('h1').first().text().trim()
    if (!title) return null
    // Mirrors are in the page's built-in data: {"url":…,"host":…,"label":…}.
    const data = html.replace(/\\"/g, '"')
    const links = new Map<string, GamePage['download_links'][number]>()
    for (const m of data.matchAll(/\{"url":"([^"]+)","host":"([^"]*)"[^{}]*?"label":"([^"]*)"\}/g)) {
      // /api/download/ is the same file as dl.kryo.to and refuses requests from outside the site.
      if (m[1].startsWith('/api/')) continue
      const href = new URL(m[1], 'https://kryo.to').href
      links.set(href, { label: m[3] || m[2], url: href, host: new URL(href).hostname.replace(/^www\./, '') })
    }
    return {
      title,
      description: $('meta[property="og:description"]').attr('content') || null,
      image_url: $('meta[property="og:image"]').attr('content') || null,
      genre: null,
      size: data.match(/"download_size":"([^"]+)"/)?.[1] || null,
      download_links: [...links.values()],
      screenshots: pageImages(html, url),
    }
  },
}
