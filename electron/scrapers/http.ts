import axios from 'axios'
import * as cheerio from 'cheerio'

const client = axios.create({
  timeout: 15000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
  },
  maxRedirects: 5,
})

export async function fetchPage(url: string): Promise<string> {
  const res = await client.get(url, { responseType: 'text' })
  return res.data
}

export async function fetchJson(url: string, params?: Record<string, string>): Promise<any> {
  const res = await client.get(url, { params, responseType: 'json' })
  return res.data
}

// Pictures in a game page's main content (screenshots, banners), skipping icons and ads.
export function pageImages(html: string, pageUrl: string): string[] {
  const $ = cheerio.load(html)
  const out = new Set<string>()
  $('body img').each((_, el) => {
    const $img = $(el)
    if ($img.closest('aside, nav, header, footer, #sidebar, .sidebar, .sidebar-box, .comment, .commentlist, .related, [class*="related"]').length) return
    const src = $img.attr('data-src') || $img.attr('data-lazy-src') || $img.attr('src') || ''
    // A picture that links to another page is a card for a different game.
    const link = $img.closest('a[href]').attr('href')
    if (link && !/\.(jpe?g|png|webp|avif)(\?|$)/i.test(link) && !link.startsWith('#')) return
    const w = /^\d+$/.test($img.attr('width') || '') ? parseInt($img.attr('width')!, 10) : 0
    if (!src || src.startsWith('data:') || /\.(svg|gif)(\?|$)|logo|icon|avatar|emoji|banner-ad|button/i.test(src) || (w && w < 200)) return
    try { out.add(new URL(src, pageUrl).href) } catch {}
  })
  return [...out].slice(0, 12)
}

export { client as httpClient }
