import axios from 'axios'
import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import * as cheerio from 'cheerio'
import { SCENE, sameGame, titleKey } from '../src/utils/dedup'

export interface StoreLink { store: string; url: string }

export interface GameMetadata {
  name: string
  cover_url: string | null
  description: string | null
  genre: string | null
  released: string | null
  rating: number | null
  metacritic: number | null
  screenshots: string[]
  background: string | null
  developers: string[]
  publishers: string[]
  features: string[]
  about_html: string | null
  requirements_min: string | null
  requirements_rec: string | null
  protondb: { tier: string; total: number } | null
  deck: number | null
  steam_appid: number | null
  store_links: StoreLink[]
}

async function deckRating(appId: number) {
  if (process.platform !== 'linux') return null
  try {
    const { data } = await axios.get('https://store.steampowered.com/saleaction/ajaxgetdeckappcompatibilityreport', {
      params: { nAppID: appId, l: 'english' }, timeout: 8000,
    })
    return typeof data?.results?.resolved_category === 'number' ? data.results.resolved_category : null
  } catch {
    return null
  }
}

async function protonRating(appId: number) {
  if (process.platform !== 'linux') return null
  try {
    const { data } = await axios.get(`https://www.protondb.com/api/v1/reports/summaries/${appId}.json`, { timeout: 8000 })
    return data?.tier ? { tier: String(data.tier), total: Number(data.total) || 0 } : null
  } catch {
    return null
  }
}

// Steam store HTML cut down to plain formatting, pictures and videos. Anything not listed here is dropped, as this
// is shown inside the app's own window.
const TAGS = new Set('p br b strong i em u h1 h2 h3 h4 ul ol li div span blockquote table tbody thead tr td th img video source'.split(' '))
const ATTRS = new Set(['src', 'poster', 'type', 'width', 'height', 'autoplay', 'muted', 'loop', 'playsinline', 'controls'])
function safeHtml(html?: string): string | null {
  if (!html) return null
  const $ = cheerio.load(html, null, false)
  $('script, style, iframe, object, embed, form, svg, math, noscript, template, textarea, title').remove()
  $.root().find('*').addBack().contents().each((_, n) => { if (n.type === 'comment') $(n).remove() })
  $('*').each((_, el: any) => {
    if (!TAGS.has(el.tagName.toLowerCase())) return void $(el).replaceWith($(el).contents())
    for (const [k, v] of Object.entries(el.attribs as Record<string, string>)) {
      if (!ATTRS.has(k) || ((k === 'src' || k === 'poster') && !/^https:\/\//i.test(v))) $(el).removeAttr(k)
    }
  })
  return $.html()
}

export function cleanSearchTitle(title: string): string {
  return title
    .normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/MULTi\d+-?\w*/i, '')
    .replace(SCENE, '')
    .replace(/Free Download\s*\(.*?\)/gi, '')
    .replace(/\s+(\w+\s+)?Edition\b.*$/i, '')
    .replace(/\s*\bv\d[\d.]*.*/i, '')
    .replace(/[^a-zA-Z0-9 ':&-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Only at the end and after another word: "Gold Rush" keeps its Gold.
    .replace(/([ :-]+(Deluxe|Anniversary|Ultimate|Premium|Gold|Complete|GOTY|Remastered)( Edition)?)+[ :-]*$/i, '')
}

const coverCache = new Map<string, string | null>()

// Steam answers a search for a game it doesn't sell with something else entirely, so only a result that really
// is the game counts.
async function steamGame(title: string): Promise<{ id: number; name: string; tiny_image?: string } | null> {
  const clean = cleanSearchTitle(title)
  if (!clean) return null
  const { data } = await axios.get('https://store.steampowered.com/api/storesearch/', {
    params: { term: clean, l: 'english', cc: 'US' }, timeout: 10000,
  })
  return pickGame(title, data?.items || [], (x: any) => x.name)
}

function pickGame<T>(title: string, list: T[], name: (x: T) => string): T | null {
  const games = list.filter(x => !/soundtrack|\bost\b|art ?book|\bdemo\b|wallpaper/i.test(name(x)))
  return games.find(x => titleKey(name(x)) === titleKey(title)) ?? games.find(x => sameGame(name(x), cleanSearchTitle(title))) ?? null
}

export async function findSteamAppId(title: string): Promise<number | null> {
  return steamGame(title).then(g => g?.id ?? null, () => null)
}

async function gogGame(title: string): Promise<{ title: string; storeLink: string; coverVertical?: string } | null> {
  const { data } = await axios.get('https://catalog.gog.com/v1/catalog', {
    params: { query: `like:${cleanSearchTitle(title)}`, limit: 10, productType: 'in:game,pack', countryCode: 'US', currencyCode: 'USD', locale: 'en-US' }, timeout: 8000,
  })
  const game = pickGame(title, (data?.products || []) as any[], x => x.title)
  return game && /^https:\/\/www\.gog\.com\//.test(game.storeLink) ? game : null
}

export async function getMetadata(title: string): Promise<GameMetadata | null> {
  try {
    const [item, gog] = await Promise.all([steamGame(title), gogGame(title).catch(() => null)])
    const links: StoreLink[] = gog ? [{ store: 'GOG', url: gog.storeLink }] : []
    if (!item) {
      // Epic has no public search to check against, so this opens its own search for the game.
      if (!gog) links.push({ store: 'Search Epic Games', url: `https://store.epicgames.com/en-US/browse?q=${encodeURIComponent(cleanSearchTitle(title))}` })
      return {
        name: title, cover_url: gog?.coverVertical || null, description: null, genre: null, released: null, rating: null, metacritic: null,
        screenshots: [], background: null, developers: [], publishers: [], features: [], about_html: null, requirements_min: null,
        requirements_rec: null, protondb: null, deck: null, steam_appid: null, store_links: links,
      }
    }

    const [detailRes, protondb, deck] = await Promise.all([
      axios.get('https://store.steampowered.com/api/appdetails', {
        params: { appids: item.id, l: 'english', cc: 'US' },
        timeout: 10000,
      }),
      protonRating(item.id),
      deckRating(item.id),
    ])

    const data = detailRes.data?.[item.id]?.data
    if (!data) return null

    return {
      name: data.name || title,
      cover_url: data.header_image || null,
      description: data.short_description
        ?.replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') || null,
      genre: data.genres?.map((g: any) => g.description).join(', ') || null,
      released: data.release_date?.date || null,
      rating: null,
      metacritic: data.metacritic?.score || null,
      screenshots: (data.screenshots || []).map((s: any) => s.path_full).filter(Boolean),
      background: data.background_raw || data.background || null,
      developers: data.developers || [],
      publishers: data.publishers || [],
      features: [...new Set<string>((data.categories || []).map((c: any) => c.description))],
      about_html: safeHtml(data.about_the_game || data.detailed_description),
      requirements_min: safeHtml(data.pc_requirements?.minimum),
      requirements_rec: safeHtml(data.pc_requirements?.recommended),
      protondb,
      steam_appid: item.id,
      deck,
      store_links: [{ store: 'Steam', url: `https://store.steampowered.com/app/${item.id}/` }, ...links],
    }
  } catch {
    return null
  }
}

// Steam's tall cover art; the tile falls back to header.jpg when a game has none.
const steamCover = (id: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`

// Found covers are kept on disk so each game is only looked up once. Failed lookups (busy, offline) aren't kept,
// so they're tried again later.
const coverFile = path.join(app.getPath('userData'), 'covers2.json') // covers.json held covers of wrong games
try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(coverFile, 'utf8')))) coverCache.set(k, v as string | null) } catch {}
let saveTimer: ReturnType<typeof setTimeout> | undefined
const saveCovers = () => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => fs.promises.writeFile(coverFile, JSON.stringify(Object.fromEntries(coverCache))).catch(() => {}), 3000)
}

// A few lookups at a time so Steam doesn't start refusing them.
let active = 0
const waiting: (() => void)[] = []
async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= 4) await new Promise<void>(r => waiting.push(r))
  active++
  try { return await fn() } finally { active--; waiting.shift()?.() }
}

async function lookupCover(title: string): Promise<string | null> {
  const clean = cleanSearchTitle(title)
  if (coverCache.has(clean)) return coverCache.get(clean) ?? null
  return limited(async () => {
    try {
      const item = await steamGame(title)
      // Newer games only have art at addresses Steam has to tell us, so check the usual one exists first.
      let cover: string | null = null
      if (item) {
        const tall = steamCover(item.id)
        const { status } = await axios.head(tall, { timeout: 8000, validateStatus: () => true })
        // No tall picture on Steam: GOG may have one, otherwise the wide one has to do.
        cover = status === 200 ? tall : (await gogGame(title).catch(() => null))?.coverVertical || (await axios.get('https://store.steampowered.com/api/appdetails', {
          params: { appids: item.id, filters: 'basic' }, timeout: 8000,
        })).data?.[item.id]?.data?.header_image || item.tiny_image || null
      } else {
        cover = (await gogGame(title))?.coverVertical || null
      }
      coverCache.set(clean, cover)
      saveCovers()
      return cover
    } catch {
      return null
    }
  })
}

export async function batchGetCovers(titles: string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {}
  await Promise.all(titles.map(async t => { const c = await lookupCover(t); if (c) result[t] = c }))
  return result
}
