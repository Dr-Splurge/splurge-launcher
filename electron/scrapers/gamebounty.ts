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
  { name: 'Shooter', slug: 'shooter' },
  { name: 'Simulation', slug: 'simulation' },
  { name: 'Sports', slug: 'sports' },
  { name: 'Strategy', slug: 'strategy' },
]

export const gamebounty: Scraper = {
  name: 'GameBounty',
  baseUrl: 'https://gamebounty.world',

  async search(query: string): Promise<SearchResult[]> {
    const html = await fetchPage(`https://gamebounty.world/search?q=${encodeURIComponent(query)}`)
    const results = parseGames(html)
    if (results.length) return results
    const mainHtml = await fetchPage('https://gamebounty.world')
    return parseGames(mainHtml, query)
  },

  async listPage(page: number): Promise<SearchResult[]> {
    return parseGames(await fetchPage(`https://gamebounty.world/?page=${page}`))
  },

  async getHomepage(): Promise<HomepageSection[]> {
    const html = await fetchPage('https://gamebounty.world')
    const games = parseGames(html)
    return [{ label: 'Latest Games', games }]
  },

  async getCategories(): Promise<CategoryInfo[]> {
    return CATEGORIES
  },

  async getCategory(slug: string): Promise<SearchResult[]> {
    const html = await fetchPage(`https://gamebounty.world/category/${slug}`)
    return parseGames(html)
  },

  async getGamePage(url: string): Promise<GamePage | null> {
    const html = await fetchPage(url)
    const $ = cheerio.load(html)

    const title = $('h1').first().text().trim()
    if (!title) return null

    const description = $('meta[name="description"]').attr('content')
      || $('[class*="description"] p, .game-desc p').first().text().trim() || null
    const image_url = $('meta[property="og:image"]').attr('content')
      || $('img[class*="cover"], img[class*="hero"]').first().attr('src') || null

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

  $('a[href*="free-pc-download"], a[href*="/game/"]').each((_, el) => {
    const $el = $(el)
    const href = $el.attr('href') || ''
    if (!href.includes('free-pc-download') && !href.includes('/game/')) return

    const $img = $el.find('img').first()
    const title = $img.attr('alt') || ''
    if (!title || title.length < 3) return

    const image_url = $img.attr('src') || null
    const url = href.startsWith('http') ? href : `https://gamebounty.world${href}`

    if (seen.has(url)) return
    seen.add(url)

    if (!q || title.toLowerCase().includes(q)) {
      results.push({ title, url, image_url, source_site: 'GameBounty', size: null, genre: null })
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
