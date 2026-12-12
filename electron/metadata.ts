import axios from 'axios'
import { app } from 'electron'
import fs from 'fs'
import path from 'path'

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
  steam_appid: number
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

// Steam store HTML, minus anything that could run code or navigate the app window.
function safeHtml(html?: string): string | null {
  if (!html) return null
  return html
    .replace(/<(script|style|iframe|object|embed|form)[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?(a|script|iframe|object|embed|form|input|button|link|meta)\b[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
}

export function cleanSearchTitle(title: string): string {
  return title
    .replace(/MULTi\d+-?\w*/i, '')
    .replace(/-?(ElAmigos|DODI|FitGirl|GOG|CODEX|PLAZA|SKIDROW|RELOADED|TiNYiSO)/gi, '')
    .replace(/Free Download\s*\(.*?\)/gi, '')
    .replace(/\s+(\w+\s+)?Edition\b.*$/i, '')
    .replace(/\s*(Deluxe|Anniversary|Ultimate|Premium|Gold|Complete|GOTY|Remastered)\b/gi, '')
    .replace(/\s*v[\d.]+.*/i, '')
    .replace(/[^a-zA-Z0-9 ':&-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const coverCache = new Map<string, string | null>()

export async function findSteamAppId(title: string): Promise<number | null> {
  try {
    const { data } = await axios.get('https://store.steampowered.com/api/storesearch/', {
      params: { term: cleanSearchTitle(title), l: 'english', cc: 'US' }, timeout: 10000,
    })
    return data?.items?.[0]?.id ?? null
  } catch {
    return null
  }
}

async function findGogLink(title: string): Promise<StoreLink | null> {
  try {
    const { data } = await axios.get('https://embed.gog.com/games/ajax/filtered', {
      params: { search: title, limit: 5 }, timeout: 8000,
    })
    const match = data?.products?.[0]
    if (!match?.url) return null
    const name = (match.title || '').toLowerCase().replace(/[^a-z0-9]/g, '')
    const clean = title.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (!name.includes(clean) && !clean.includes(name)) return null
    return { store: 'GOG', url: `https://www.gog.com${match.url}` }
  } catch { return null }
}

async function findEpicLink(title: string): Promise<StoreLink | null> {
  try {
    const { data } = await axios.get('https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions', {
      params: { locale: 'en-US', country: 'US', allowCountries: 'US' }, timeout: 8000,
    }).catch(() => ({ data: null }))
    // Epic doesn't have a public search API; provide a search link instead of trying to match
    return null
  } catch { return null }
}

async function findStoreLinks(title: string, steamAppId: number | null): Promise<StoreLink[]> {
  const links: StoreLink[] = []
  if (steamAppId) links.push({ store: 'Steam', url: `https://store.steampowered.com/app/${steamAppId}/` })
  const gog = await findGogLink(cleanSearchTitle(title)).catch(() => null)
  if (gog) links.push(gog)
  return links
}

export async function getMetadata(title: string): Promise<GameMetadata | null> {
  try {
    const clean = cleanSearchTitle(title)
    const searchRes = await axios.get('https://store.steampowered.com/api/storesearch/', {
      params: { term: clean, l: 'english', cc: 'US' },
      timeout: 10000,
    })

    const item = searchRes.data?.items?.[0]
    if (!item?.id) return null

    const [detailRes, protondb, deck, storeLinks] = await Promise.all([
      axios.get('https://store.steampowered.com/api/appdetails', {
        params: { appids: item.id, l: 'english', cc: 'US' },
        timeout: 10000,
      }),
      protonRating(item.id),
      deckRating(item.id),
      findStoreLinks(title, item.id),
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
      store_links: storeLinks,
    }
  } catch {
    return null
  }
}

// Steam's tall cover art; the tile falls back to header.jpg when a game has none.
const steamCover = (id: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`

// Found covers are kept on disk so each game is only looked up once. Failed lookups (busy, offline) aren't kept,
// so they're tried again later.
const coverFile = path.join(app.getPath('userData'), 'covers.json')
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

const search = async (term: string) => (await axios.get('https://store.steampowered.com/api/storesearch/', {
  params: { term, l: 'english', cc: 'US' }, timeout: 8000,
})).data?.items?.[0]

async function lookupCover(title: string): Promise<string | null> {
  const clean = cleanSearchTitle(title)
  if (coverCache.has(clean)) return coverCache.get(clean) ?? null
  return limited(async () => {
    try {
      let item = await search(clean)
      const noNums = clean.replace(/\s\d+\b/g, '')
      if (!item && noNums !== clean) item = await search(noNums)
      // Newer games only have art at addresses Steam has to tell us, so check the usual one exists first.
      let cover: string | null = null
      if (item?.id) {
        const tall = steamCover(item.id)
        const { status } = await axios.head(tall, { timeout: 8000, validateStatus: () => true })
        cover = status === 200 ? tall : (await axios.get('https://store.steampowered.com/api/appdetails', {
          params: { appids: item.id, filters: 'basic' }, timeout: 8000,
        })).data?.[item.id]?.data?.header_image || item.tiny_image || null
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
