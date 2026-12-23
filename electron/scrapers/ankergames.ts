import * as cheerio from 'cheerio'
import { fetchPage, sitemapPages } from './http'
import type { Scraper, SearchResult, GamePage, HomepageSection, CategoryInfo } from './types'

const CATEGORIES: CategoryInfo[] = [
  { name: 'Action', slug: 'action' },
  { name: 'Adventure', slug: 'adventure' },
  { name: 'Horror', slug: 'horror' },
  { name: 'Indie', slug: 'indie' },
  { name: 'Open World', slug: 'open-world' },
  { name: 'RPG', slug: 'rpg' },
  { name: 'Racing', slug: 'racing' },
  { name: 'Shooter', slug: 'shooter' },
  { name: 'Simulation', slug: 'simulation' },
  { name: 'Sports', slug: 'sports' },
  { name: 'Strategy', slug: 'strategy' },
]

export const ankergames: Scraper = {
  name: 'AnkerGames',
  baseUrl: 'https://ankergames.net',
  browseList: { url: 'https://ankergames.net/games-list', match: '/game/' },

  // The games list only grows with "Load more", but the site's sitemap (made for search engines) lists every
  // game, with matching picture lists. All of it comes back as page 1, since new games are added at the end.
  async listPage(page: number): Promise<SearchResult[]> {
    if (page > 1) return []
    const pages = await sitemapPages('https://ankergames.net/sitemap.xml', /sitemap_post_\d+\.xml$/, /sitemap_image_\d+\.xml$/)
    return pages.filter(p => p.url.includes('/game/'))
      .map(p => ({ title: slugToTitle(p.url.split('/game/')[1]), url: p.url, image_url: p.image, source_site: 'AnkerGames', size: null, genre: null }))
      .filter(g => g.title.length >= 3)
  },

  async search(query: string): Promise<SearchResult[]> {
    const html = await fetchPage(`https://ankergames.net/games-list?q=${encodeURIComponent(query)}`)
    const results = parseGames(html)
    if (results.length) return results
    const listHtml = await fetchPage('https://ankergames.net/games-list')
    return parseGames(listHtml, query)
  },

  async getHomepage(): Promise<HomepageSection[]> {
    const html = await fetchPage('https://ankergames.net')
    const games = parseGames(html)
    return [{ label: 'Latest Games', games }]
  },

  async getCategories(): Promise<CategoryInfo[]> {
    return CATEGORIES
  },

  async getCategory(slug: string): Promise<SearchResult[]> {
    const html = await fetchPage(`https://ankergames.net/games-list?genre=${slug}`)
    return parseGames(html)
  },

  async getGamePage(url: string): Promise<GamePage | null> {
    const html = await fetchPage(url)
    const $ = cheerio.load(html)

    const title = $('h1').first().text().trim()
    if (!title) return null

    const description = $('meta[name="description"]').attr('content')
      || $('[class*="description"] p').first().text().trim() || null
    const image_url = $('meta[property="og:image"]').attr('content')
      || $('img[src*="uploads"], img[src*="poster"]').first().attr('src') || null

    const download_links: GamePage['download_links'] = []
    $('a[href]').each((_, el) => {
      const $a = $(el)
      const href = $a.attr('href') || ''
      const label = $a.text().trim()
      if (isDownloadLink(href, label)) {
        download_links.push({ label: label || 'Download', url: href, host: extractHost(href) })
      }
    })

    return { title, description, image_url, genre: null, size: null, download_links }
  },
}

export function slugToTitle(slug: string): string {
  return slug
    .replace(/-/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
    .replace(/\b(Of|The|And|In|On|At|To|For|A|An)\b/g, m => m.toLowerCase())
    .replace(/^./, c => c.toUpperCase())
    .replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix|Xi|Xii|Xiii|Xiv|Xv|Xvi)\b/g, m => m.toUpperCase())
}

function parseGames(html: string, query?: string): SearchResult[] {
  const $ = cheerio.load(html)
  const results: SearchResult[] = []
  const q = query?.toLowerCase()
  const seen = new Set<string>()

  $('a[href*="/game/"]').each((_, el) => {
    const href = $(el).attr('href') || ''
    if (!href.includes('/game/')) return

    const url = href.startsWith('http') ? href : `https://ankergames.net${href}`
    if (seen.has(url)) return
    seen.add(url)

    const slug = href.split('/game/')[1]?.split('?')[0]?.split('#')[0] || ''
    if (!slug) return

    const title = slugToTitle(slug)
    if (title.length < 3) return

    const $container = $(el).closest('div, section, article')
    const $img = $container.find('img[src*="uploads"], img[src*="poster"]').first()
    const image_url = $img.attr('src') || null

    if (!q || title.toLowerCase().includes(q)) {
      results.push({ title, url, image_url, source_site: 'AnkerGames', size: null, genre: null })
    }
  })

  return results
}

function isDownloadLink(href: string, label: string): boolean {
  const hosts = ['mega.nz', 'mediafire.com', 'gofile.io', '1fichier.com', 'pixeldrain.com',
    'buzzheavier.com', 'datanodes.to', 'qiwi.gg', 'krakenfiles.com']
  const combined = (href + ' ' + label).toLowerCase()
  return hosts.some(h => combined.includes(h)) || /download/i.test(label)
}

function extractHost(url: string): string | null {
  try { return new URL(url).hostname.replace('www.', '') } catch { return null }
}
