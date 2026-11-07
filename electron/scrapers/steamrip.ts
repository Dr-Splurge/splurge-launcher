import * as cheerio from 'cheerio'
import { fetchPage, sitemapPages } from './http'
import type { Scraper, SearchResult, GamePage, HomepageSection, CategoryInfo } from './types'

const CATEGORIES: CategoryInfo[] = [
  { name: 'Action', slug: 'action' },
  { name: 'Adventure', slug: 'adventure' },
  { name: 'Anime', slug: 'anime' },
  { name: 'Building', slug: 'building' },
  { name: 'FPS', slug: 'fps' },
  { name: 'Horror', slug: 'horror' },
  { name: 'Indie', slug: 'indie' },
  { name: 'Multiplayer', slug: 'multiplayer' },
  { name: 'Open World', slug: 'open-world' },
  { name: 'Racing', slug: 'racing' },
  { name: 'RPG', slug: 'rpg' },
  { name: 'Sci-fi', slug: 'sci-fi' },
  { name: 'Shooters', slug: 'shooting' },
  { name: 'Simulation', slug: 'simulation' },
  { name: 'Sports', slug: 'sports' },
  { name: 'Strategy', slug: 'strategy' },
  { name: 'Survival', slug: 'survival' },
  { name: 'VR', slug: 'vr' },
]

export const steamrip: Scraper = {
  name: 'SteamRIP',
  baseUrl: 'https://steamrip.com',
  browseList: { url: 'https://steamrip.com/games-list-page/', match: 'free-download' },

  // Game pages block apps, but the sitemap (made for search engines) lists every game; it all comes back as
  // page 1, since new games are added at the end. Names come from the address ("hades-ii-free-download" → "Hades Ii").
  async listPage(page: number): Promise<SearchResult[]> {
    if (page > 1) return []
    const pages = await sitemapPages('https://steamrip.com/wp-sitemap.xml', /wp-sitemap-posts-post-\d+\.xml$/)
    return pages.filter(p => /-free-download/.test(p.url)).map(p => ({
      title: (p.url.split('/').filter(Boolean).pop() || '').replace(/-free-download.*$/, '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      url: p.url, image_url: null, source_site: 'SteamRIP', size: null, genre: null,
    }))
  },

  async search(query: string): Promise<SearchResult[]> {
    const html = await fetchPage(`https://steamrip.com/?s=${encodeURIComponent(query)}`)
    return parseGameList(html)
  },

  async getHomepage(): Promise<HomepageSection[]> {
    const [mainHtml, topHtml, updatedHtml] = await Promise.all([
      fetchPage('https://steamrip.com'),
      fetchPage('https://steamrip.com/top-games/'),
      fetchPage('https://steamrip.com/updated-games/'),
    ])
    return [
      { label: 'New Releases', games: parseGameList(mainHtml) },
      { label: 'Top Games', games: parseGameList(topHtml) },
      { label: 'Recently Updated', games: parseGameList(updatedHtml) },
    ]
  },

  async getCategories(): Promise<CategoryInfo[]> {
    return CATEGORIES
  },

  async getCategory(slug: string): Promise<SearchResult[]> {
    const html = await fetchPage(`https://steamrip.com/category/${slug}/`)
    return parseGameList(html)
  },

  async getGamePage(url: string): Promise<GamePage | null> {
    const html = await fetchPage(url)
    const $ = cheerio.load(html)

    const title = $('h1.entry-title, h1').first().text().trim()
    if (!title) return null

    const $content = $('.entry-content, .post-content, article')
    const description = $content.find('p').slice(0, 3).text().trim() || null
    const $img = $content.find('img').first()
    const image_url = $img.attr('src') || null
    const text = $content.text()
    const genre = extractField(text, 'Genre')
    const size = extractField(text, 'Size') || extractField(text, 'File Size')

    const download_links: GamePage['download_links'] = []
    $content.find('a[href]').each((_, el) => {
      const $a = $(el)
      const href = $a.attr('href') || ''
      const label = $a.text().trim()
      if (isDownloadHost(href) || label.toLowerCase().includes('download')) {
        download_links.push({ label: label || 'Download', url: href, host: extractHost(href) })
      }
    })

    return { title: cleanTitle(title), description, image_url, genre, size, download_links }
  },
}

function parseGameList(html: string): SearchResult[] {
  const $ = cheerio.load(html)
  const results: SearchResult[] = []

  $('article, .post-item, li').each((_, el) => {
    const $el = $(el)
    const $a = $el.find('h2 a, a.post-title').first()
    if (!$a.length) {
      const $link = $el.find('a[href*="free-download"]').first()
      if (!$link.length) return
      const title = $link.text().trim() || $link.find('img').attr('alt') || ''
      let url = $link.attr('href') || ''
      if (url && !url.startsWith('http')) url = `https://steamrip.com/${url.replace(/^\//, '')}`
      const image_url = $link.find('img').attr('src') || $link.find('img').attr('data-src') || null
      const sizeMatch = $el.text().match(/(\d+[\d.]*\s*[GMTK]B)/i)
      if (title && url.includes('steamrip.com')) {
        results.push({ title: cleanTitle(title), url, image_url, source_site: 'SteamRIP', size: sizeMatch?.[1] || null, genre: null })
      }
      return
    }

    const title = $a.text().trim()
    let url = $a.attr('href') || ''
    if (url && !url.startsWith('http')) url = `https://steamrip.com/${url.replace(/^\//, '')}`
    const $img = $el.find('img').first()
    const image_url = $img.attr('src') || $img.attr('data-src') || null
    const sizeMatch = $el.text().match(/(\d+[\d.]*\s*[GMTK]B)/i)

    if (title && url.includes('steamrip.com')) {
      results.push({ title: cleanTitle(title), url, image_url, source_site: 'SteamRIP', size: sizeMatch?.[1] || null, genre: null })
    }
  })

  return results
}

function cleanTitle(title: string): string {
  return title.replace(/Free Download\s*\(.*?\)/gi, '').replace(/\s+/g, ' ').trim()
}

function extractField(text: string, field: string): string | null {
  const match = text.match(new RegExp(`${field}\\s*[:\\-]\\s*(.+)`, 'i'))
  return match ? match[1].split('\n')[0].trim() : null
}

function isDownloadHost(href: string): boolean {
  const hosts = ['mega.nz', 'mediafire.com', 'gofile.io', '1fichier.com', 'pixeldrain.com',
    'buzzheavier.com', 'datanodes.to', 'qiwi.gg', 'krakenfiles.com', 'filecrypt.cc']
  return hosts.some(h => href.toLowerCase().includes(h))
}

function extractHost(url: string): string | null {
  try { return new URL(url).hostname.replace('www.', '') } catch { return null }
}
