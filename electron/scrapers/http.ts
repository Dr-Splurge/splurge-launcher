import axios from 'axios'
import { session } from 'electron'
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

// Every page a site lists in its sitemap (made for search engines), so games can be collected without paging
// through the site. `pages` picks which sitemap files to read; pictures come from `images` files when the site has them.
export async function sitemapPages(index: string, pages: RegExp, images?: RegExp): Promise<{ url: string; image: string | null }[]> {
  const xml = async (url: string) => {
    // Through Chrome's own network code (with the site windows' cookies): these sites refuse Node's requests.
    const res = await session.fromPartition('persist:hosts').fetch(url)
    if (!res.ok) throw new Error(`Request failed with status code ${res.status}`)
    const text = await res.text()
    if (!/<(urlset|sitemapindex)\b/.test(text)) throw new Error('Blocked')
    return text
  }
  const blocks = (text: string) => [...text.matchAll(/<(?:url|sitemap)>([\s\S]*?)<\/(?:url|sitemap)>/g)].map(m => m[1])
  const loc = (block: string) => block.match(/<loc>\s*([^<\s]+)\s*<\/loc>/)?.[1] || ''
  const files = blocks(await xml(index)).map(loc)
  const pics = new Map<string, string>()
  for (const f of images ? files.filter(f => images.test(f)) : []) {
    for (const b of blocks(await xml(f))) {
      const img = b.match(/<image:loc>\s*([^<\s]+)\s*<\/image:loc>/)?.[1]
      if (img) pics.set(loc(b), img)
    }
  }
  const out: { url: string; image: string | null }[] = []
  for (const f of files.filter(f => pages.test(f))) {
    for (const b of blocks(await xml(f))) out.push({ url: loc(b), image: pics.get(loc(b)) || null })
  }
  return out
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
