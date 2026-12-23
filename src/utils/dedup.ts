import type { SearchResult, UnifiedGame, GameSource } from '../types'

const ROMAN: Record<string, string> = { ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8', ix: '9', xi: '11', xii: '12', xiii: '13', xiv: '14', xv: '15', xvi: '16' }
// Only at the end and after a hyphen: "Darksiders" and "Rune" are also games.
export const SCENE = /-(elamigos|dodi|fitgirl|gog|codex|plaza|skidrow|reloaded|tinyiso|tenoke|darksiders|rune|p2p|razor1911|empress|flt|cpy|hoodlum|simplex|chronos|i_know)\s*$/i
// "Anniversary", "Complete" and the like only count with "Edition": Tomb Raider Anniversary is its own game.
const EDITION = /( (((digital|super) )?(deluxe|goty|game of year|definitive|ultimate|premium|gold|remastered|directors cut)( edition)?|(digital|anniversary|complete|enhanced|standard|special|collectors) edition|edition|pc|full game))+$/

function words(title: string): string {
  const out = title.toLowerCase()
    .replace(/[™®©Ⓡ]/gi, '')
    .normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/\bfree download\b.*/, '')
    .replace(/[\s-]multi\d+.*$/, '')
    .replace(SCENE, '')
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\bv\d+([. ]\d+)*[a-z]?\b|\bbuild \d+\b/g, ' ')
    .replace(/['’‘`´]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\b[a-z]( [a-z]\b){2,}/g, r => r.replace(/ /g, '')) // S.T.A.L.K.E.R.
    .replace(/\b(the|a|an|and)\b/g, ' ')
    .replace(/\s+/g, ' ').trim()
    .replace(EDITION, '')
    .replace(/(?<= )[ivx]+\b/g, r => ROMAN[r] ?? r)
    .replace(/ v$/, ' 5')
  return out || title.toLowerCase().replace(/\s+/g, ' ').trim()
}

// The same key for every way sites write one game's name.
export const titleKey = (title: string) => words(title).replace(/ /g, '')

// Whether a store's search result really is this game: same name, or one adds a subtitle, with the same numbers
// in both (a search for Alan Wake 2 must not accept Alan Wake).
export function sameGame(a: string, b: string): boolean {
  if (titleKey(a) === titleKey(b)) return true
  const [x, y] = [words(a) + ' ', words(b) + ' ']
  const digits = (s: string) => s.replace(/\D/g, '')
  return Math.min(x.length, y.length) > 4 && digits(x) === digits(y) && (x.startsWith(y) || y.startsWith(x))
}

// A title rebuilt from the page address ("Hades Ii"): the address words again, with no punctuation or capitals inside.
function fromSlug(title: string, url: string): boolean {
  const slug = url.split('/').filter(Boolean).pop()?.replace(/-free-download.*$/, '') || ''
  return title.toLowerCase() === slug.replace(/-/g, ' ').toLowerCase() && !/\p{Lu}{2}|[^\p{L}\p{N} ]/u.test(title.replace(/\b[IVX]+\b/g, ''))
}

// SteamRIP refuses to show its pictures inside other apps.
const blocked = (url: string) => /steamrip\.com/i.test(url)

export function deduplicateLocal(results: SearchResult[]): UnifiedGame[] {
  const map = new Map<string, UnifiedGame>()

  const slugTitled = new Set<string>()
  let i = 0
  for (const r of results) {
    const norm = titleKey(r.title)
    if (!norm) continue
    const existing = map.get(norm)
    const source: GameSource = {
      site: r.source_site,
      url: r.url,
      image_url: r.image_url,
      size: r.size,
    }

    if (existing) {
      if (!existing.sources.some(s => s.site === source.site)) {
        existing.sources.push(source)
      }
      if (r.image_url && (!existing.cover_url || (blocked(existing.cover_url) && !blocked(r.image_url)))) existing.cover_url = r.image_url
      if (slugTitled.has(norm) && !fromSlug(r.title, r.url)) {
        existing.title = r.title
        slugTitled.delete(norm)
      }
      if (!existing.size && r.size) existing.size = r.size
    } else {
      if (fromSlug(r.title, r.url)) slugTitled.add(norm)
      map.set(norm, {
        id: `local-${i++}`,
        title: r.title,
        normalized_title: norm,
        cover_url: r.image_url,
        description: null,
        genres: r.genre ? [r.genre] : [],
        size: r.size,
        sources: [source],
      })
    }
  }

  return Array.from(map.values())
}
