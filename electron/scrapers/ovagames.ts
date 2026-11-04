import * as cheerio from 'cheerio'
import { fetchPage, pageImages } from './http'
import type { Scraper, SearchResult, GamePage, HomepageSection, CategoryInfo } from './types'

const CATEGORIES: CategoryInfo[] = [
  { name: 'Action', slug: 'action' },
  { name: 'Adventure', slug: 'adventure' },
  { name: 'Anime', slug: 'anime' },
  { name: 'Arcade', slug: 'arcade' },
  { name: 'Casual', slug: 'casual' },
  { name: 'Fighting', slug: 'fighting' },
  { name: 'Horror', slug: 'horror' },
  { name: 'Platformer', slug: 'platformer' },
  { name: 'Puzzle', slug: 'puzzle' },
  { name: 'Racing', slug: 'racing' },
  { name: 'RPG', slug: 'rpg' },
  { name: 'Shooter', slug: 'shooter' },
  { name: 'Simulation', slug: 'simulation' },
  { name: 'Sports', slug: 'sports' },
  { name: 'Strategy', slug: 'strategy' },
  { name: 'Visual Novel', slug: 'visual-novel' },
]

export const ovagames: Scraper = {
  name: 'OVAGames',
  baseUrl: 'https://www.ovagames.com',

  async search(query: string): Promise<SearchResult[]> {
    const html = await fetchPage(`https://www.ovagames.com/?s=${encodeURIComponent(query)}`)
    return parseGameList(html)
  },

  async listPage(page: number): Promise<SearchResult[]> {
    return parseGameList(await fetchPage(page === 1 ? 'https://www.ovagames.com' : `https://www.ovagames.com/page/${page}`))
  },

  async getHomepage(): Promise<HomepageSection[]> {
    const html = await fetchPage('https://www.ovagames.com')
    const newest = parseGameList(html)
    return [{ label: 'New Releases', games: newest }]
  },

  async getCategories(): Promise<CategoryInfo[]> {
    return CATEGORIES
  },

  async getCategory(slug: string): Promise<SearchResult[]> {
    const html = await fetchPage(`https://www.ovagames.com/category/${slug}`)
    return parseGameList(html)
  },

  async getGamePage(url: string): Promise<GamePage | null> {
    const html = await fetchPage(url)
    const $ = cheerio.load(html)

    const title = $('h1.entry-title, h1').first().text().trim()
    if (!title) return null

    // OVAGames puts the post (and its download tabs) in .post-wrapper.
    const $content = ['.entry-content', '.post-content', 'article', '.post-wrapper'].map(sel => $(sel)).find(x => x.length) || $('body')
    const description = $content.find('p').first().text().trim() || null
    const $img = $content.find('img').first()
    const image_url = $img.attr('src') || null
    const genre = extractField($content.text(), 'Genre')
    const size = extractField($content.text(), 'Size')

    const download_links: GamePage['download_links'] = []
    $content.find('a[href]').each((_, el) => {
      const $a = $(el)
      const href = $a.attr('href') || ''
      const label = $a.text().trim()
      if (isDownloadLink(href, label)) {
        download_links.push({ label: label || href, url: href, host: extractHost(href) })
      }
    })

    return { title: cleanTitle(title), description, image_url, genre, size, download_links, screenshots: pageImages(html, url) }
  },
}

function parseGameList(html: string): SearchResult[] {
  const $ = cheerio.load(html)
  const results: SearchResult[] = []

  $('h2 a[href*="ovagames.com"]').each((_, el) => {
    const $el = $(el)
    const title = ($el.attr('title') || '').replace(/^Permanent Link to\s*/i, '').trim() || $el.text().trim()
    const url = $el.attr('href') || ''
    const $parent = $el.closest('article, .post, div')
    const $img = $parent.find('img').first()
    const image_url = $img.attr('src') || $img.attr('data-src') || null

    if (title && url) {
      results.push({
        title: cleanTitle(title),
        url,
        image_url,
        source_site: 'OVAGames',
        size: null,
        genre: null,
      })
    }
  })
  return results
}

function cleanTitle(title: string): string {
  return title
    .replace(/MULTi\d+-\w+/i, '')
    .replace(/-?(ElAmigos|DODI|FitGirl|GOG|CODEX|PLAZA|SKIDROW)/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractField(text: string, field: string): string | null {
  const match = text.match(new RegExp(`${field}\\s*:\\s*(.+)`, 'i'))
  return match ? match[1].split('\n')[0].trim() : null
}

function isDownloadLink(href: string, label: string): boolean {
  const hosts = ['mega.nz', 'mediafire.com', 'gofile.io', '1fichier.com', 'pixeldrain.com',
    'buzzheavier.com', 'datanodes.to', 'qiwi.gg', 'krakenfiles.com']
  const combined = (href + ' ' + label).toLowerCase()
  // OVAGames links go through link shorteners/filecrypt and only name the host in the link text.
  const named = /\b(datanodes|mediafire|gofile|google drive|filekeeper|fileq|pixeldrain|buzzheavier|qiwi|mega|1fichier|torrent)\b/
  return hosts.some(h => combined.includes(h)) || combined.includes('download') || (/^https?:/.test(href) && named.test(label.toLowerCase()))
}

function extractHost(url: string): string | null {
  try { return new URL(url).hostname.replace('www.', '') } catch { return null }
}
