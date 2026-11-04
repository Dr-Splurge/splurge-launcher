import axios from 'axios'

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
  // How well it runs on Linux/Steam Deck through Proton (protondb.com); only looked up on Linux.
  protondb: { tier: string; total: number } | null
  // Steam's own Steam Deck rating: 3 Verified, 2 Playable, 1 Unsupported, 0 unknown; only looked up on Linux.
  deck: number | null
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

export async function getMetadata(title: string): Promise<GameMetadata | null> {
  try {
    const clean = cleanSearchTitle(title)
    const searchRes = await axios.get('https://store.steampowered.com/api/storesearch/', {
      params: { term: clean, l: 'english', cc: 'US' },
      timeout: 10000,
    })

    const item = searchRes.data?.items?.[0]
    if (!item?.id) return null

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
      deck,
    }
  } catch {
    return null
  }
}

export async function batchGetCovers(titles: string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {}

  for (const title of titles) {
    const clean = cleanSearchTitle(title)
    if (coverCache.has(clean)) {
      const cached = coverCache.get(clean)
      if (cached) result[title] = cached
      continue
    }

    try {
      const searchRes = await axios.get('https://store.steampowered.com/api/storesearch/', {
        params: { term: clean, l: 'english', cc: 'US' },
        timeout: 8000,
      })
      let item = searchRes.data?.items?.[0]
      const noNums = clean.replace(/\s\d+\b/g, '')
      if (!item && noNums !== clean) {
        const retry = await axios.get('https://store.steampowered.com/api/storesearch/', {
          params: { term: noNums, l: 'english', cc: 'US' },
          timeout: 8000,
        })
        item = retry.data?.items?.[0]
      }
      let headerImg: string | null = null
      if (item?.id) {
        const detail = await axios.get('https://store.steampowered.com/api/appdetails', {
          params: { appids: item.id, filters: 'basic' },
          timeout: 8000,
        })
        headerImg = detail.data?.[item.id]?.data?.header_image || item.tiny_image || null
      }
      coverCache.set(clean, headerImg)
      if (headerImg) result[title] = headerImg

      await new Promise(r => setTimeout(r, 200))
    } catch {
      coverCache.set(clean, null)
    }
  }

  return result
}
