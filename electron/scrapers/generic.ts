import * as cheerio from 'cheerio'
import { fetchPage as fetchHtml, pageImages } from './http'
import type { Scraper, SearchResult, GamePage, HomepageSection } from './types'

const DOWNLOAD_HOSTS = ['mega.nz', 'mediafire.com', 'gofile.io', '1fichier.com', 'pixeldrain.com',
  'buzzheavier.com', 'datanodes.to', 'qiwi.gg', 'krakenfiles.com', 'torrent', 'magnet:']

type Options = {
  fetch?: (url: string) => Promise<string>
  /** Only links whose path matches are games. */
  keep?: RegExp
  clean?: (title: string) => string
}

export function createGenericScraper(name: string, baseUrl: string, opts: Options = {}): Scraper {
  const base = new URL(baseUrl)
  const fetchPage = opts.fetch || fetchHtml
  const clean = (t: string) => (opts.clean || (s => s))(t.replace(/\s+(free\s+)?download\b.*$/i, '').trim())

  function abs(u: string | undefined): string | null {
    if (!u || u.startsWith('data:')) return null
    try { return new URL(u, base).href } catch { return null }
  }

  function parseGames(html: string, query?: string): SearchResult[] {
    const $ = cheerio.load(html)
    const q = query?.toLowerCase()
    const seen = new Set<string>()
    const results: SearchResult[] = []

    $('a[href]').each((_, el) => {
      const $a = $(el)
      const url = abs($a.attr('href'))
      if (!url) return
      const u = new URL(url)
      if (u.hostname !== base.hostname || u.pathname.length < 3 || seen.has(url)) return
      if (opts.keep && !opts.keep.test(u.pathname)) return

      const $img = $a.find('img').first()
      if (!$img.length) return
      const title = clean(($img.attr('alt') || '').trim()
        || ($a.attr('title') || '').replace(/^Permanent Link to\s*/i, '').trim()
        || $a.text().trim())
      if (title.length < 3 || /^(logo|view game|read more)$/i.test(title)) return

      const image_url = abs($img.attr('data-src') || $img.attr('data-lazy-src')
        || $img.attr('src') || $img.attr('srcset')?.split(/[\s,]/)[0])

      seen.add(url)
      if (!q || title.toLowerCase().includes(q)) {
        results.push({ title, url, image_url, source_site: name, size: null, genre: null })
      }
    })
    return results
  }

  // Common ways sites number their list pages; the first one that shows new games is remembered.
  const patterns = [
    (n: number) => `${base.origin}/page/${n}/`,
    (n: number) => `${base.origin}/?page=${n}`,
    (n: number) => `${base.origin}/?paged=${n}`,
  ]
  let pattern: ((n: number) => string) | null = null

  return {
    name,
    baseUrl: base.origin,

    async listPage(n: number): Promise<SearchResult[]> {
      if (n === 1) return parseGames(await fetchPage(base.href))
      if (pattern) return parseGames(await fetchPage(pattern(n)))
      const first = new Set(parseGames(await fetchPage(base.href)).map(g => g.url))
      for (const p of patterns) {
        try {
          const games = parseGames(await fetchPage(p(n)))
          if (games.some(g => !first.has(g.url))) {
            pattern = p
            return games
          }
        } catch {}
      }
      return []
    },

    async getHomepage(): Promise<HomepageSection[]> {
      return [{ label: 'Latest Games', games: parseGames(await fetchPage(base.href)) }]
    },

    async search(query: string): Promise<SearchResult[]> {
      try {
        const found = parseGames(await fetchPage(`${base.origin}/?s=${encodeURIComponent(query)}`), query)
        if (found.length) return found
      } catch {}
      return parseGames(await fetchPage(base.href), query)
    },

    async getGamePage(url: string): Promise<GamePage | null> {
      const html = await fetchPage(url)
      const $ = cheerio.load(html)
      const title = clean($('meta[property="og:title"]').attr('content') || $('h1').first().text().trim())
      if (!title) return null

      const download_links: GamePage['download_links'] = []
      $('a[href]').each((_, el) => {
        const href = $(el).attr('href') || ''
        const label = $(el).text().trim()
        const combined = (href + ' ' + label).toLowerCase()
        if (DOWNLOAD_HOSTS.some(h => combined.includes(h)) || /download/i.test(label)) {
          let host: string | null = null
          try { host = new URL(href).hostname.replace('www.', '') } catch {}
          download_links.push({ label: label || 'Download', url: abs(href) || href, host })
        }
      })

      return {
        title,
        description: $('meta[property="og:description"]').attr('content') || $('meta[name="description"]').attr('content') || null,
        image_url: abs($('meta[property="og:image"]').attr('content')),
        genre: null,
        size: null,
        download_links,
        screenshots: pageImages(html, url),
      }
    },
  }
}
