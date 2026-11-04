import * as cheerio from 'cheerio'
import { fetchPage, pageImages } from './http'
import type { Scraper, SearchResult, GamePage, HomepageSection, CategoryInfo } from './types'

const CATEGORIES: CategoryInfo[] = [
  { name: 'Action', slug: 'action' },
  { name: 'Adventure', slug: 'adventure' },
  { name: 'Horror', slug: 'horror' },
  { name: 'Indie', slug: 'indie' },
  { name: 'Open World', slug: 'open-world' },
  { name: 'RPG', slug: 'rpg' },
  { name: 'Racing', slug: 'racing' },
  { name: 'Shooters', slug: 'shooters' },
  { name: 'Simulation', slug: 'simulation' },
  { name: 'Sports', slug: 'sports' },
  { name: 'Strategy', slug: 'strategy' },
]

export const astralgames: Scraper = {
  name: 'AstralGames',
  baseUrl: 'https://astralgames.net',

  async search(query: string): Promise<SearchResult[]> {
    const html = await fetchPage(`https://astralgames.net/all-games?q=${encodeURIComponent(query)}`)
    return parseGames(html, query)
  },

  async listPage(page: number): Promise<SearchResult[]> {
    return parseGames(await fetchPage(`https://astralgames.net/all-games?page=${page}`))
  },

  async getHomepage(): Promise<HomepageSection[]> {
    const html = await fetchPage('https://astralgames.net')
    const games = parseGames(html)
    return [{ label: 'Latest Games', games }]
  },

  async getCategories(): Promise<CategoryInfo[]> {
    return CATEGORIES
  },

  async getCategory(slug: string): Promise<SearchResult[]> {
    const html = await fetchPage(`https://astralgames.net/all-games?genre=${slug}`)
    return parseGames(html)
  },

  async getGamePage(url: string): Promise<GamePage | null> {
    const html = await fetchPage(url)
    const $ = cheerio.load(html)

    const title = $('h1').first().text().trim()
    if (!title) return null

    const description = $('meta[name="description"]').attr('content')
      || $('p').first().text().trim() || null
    const image_url = $('meta[property="og:image"]').attr('content')
      || $('img').first().attr('src') || null

    const download_links: GamePage['download_links'] = []
    $('a[href]').each((_, el) => {
      const $a = $(el)
      const href = $a.attr('href') || ''
      const label = $a.text().trim()
      if (isDownloadLink(href, label)) {
        download_links.push({ label: label || 'Download', url: href, host: extractHost(href) })
      }
    })

    return { title, description, image_url, genre: null, size: null, download_links, screenshots: pageImages(html, url) }
  },
}

function parseGames(html: string, query?: string): SearchResult[] {
  const $ = cheerio.load(html)
  const results: SearchResult[] = []
  const q = query?.toLowerCase()
  const seen = new Set<string>()

  $('a[href*="/game/"]').each((_, el) => {
    const $el = $(el)
    const href = $el.attr('href') || ''
    if (!href.includes('/game/')) return

    const $img = $el.find('img[alt]').first()
    const title = $img.attr('alt') || ''
    if (!title || title.length < 3 || title === 'View Game') return

    let imgSrc = $img.attr('src') || null
    if (imgSrc && imgSrc.startsWith('/')) imgSrc = `https://astralgames.net${imgSrc}`
    const url = href.startsWith('http') ? href : `https://astralgames.net${href}`

    if (seen.has(url)) return
    seen.add(url)

    if (!q || title.toLowerCase().includes(q)) {
      results.push({ title, url, image_url: imgSrc, source_site: 'AstralGames', size: null, genre: null })
    }
  })

  return results
}

function isDownloadLink(href: string, label: string): boolean {
  const hosts = ['mega.nz', 'mediafire.com', 'gofile.io', '1fichier.com', 'pixeldrain.com',
    'buzzheavier.com', 'datanodes.to', 'qiwi.gg', 'krakenfiles.com']
  const combined = (href + ' ' + label).toLowerCase()
  return hosts.some(h => combined.includes(h)) || /download.*link/i.test(combined)
}

function extractHost(url: string): string | null {
  try { return new URL(url).hostname.replace('www.', '') } catch { return null }
}
