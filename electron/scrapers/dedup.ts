import { v4 as uuid } from 'uuid'
import type { SearchResult, UnifiedGame, GameSource } from './types'

const ROMAN: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10', xi: '11', xii: '12', xiii: '13', xiv: '14', xv: '15' }

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/free\s*download\b.*/gi, '')
    .replace(/-?\b(ElAmigos|DODI|FitGirl|GOG|CODEX|PLAZA|SKIDROW|RELOADED|TiNYiSO|TENOKE|DARKSiDERS|RUNE|P2P|Razor1911)\b/gi, '')
    .replace(/\bMULTi\d+\b/gi, '')
    .replace(/['']/g, "'")
    .replace(/[:®™©\-–—_.]/g, ' ')
    .replace(/\s*(edition|deluxe|goty|game of the year|remastered|definitive|ultimate|premium|gold|complete|anniversary|enhanced|standard|digital|directors?\s*cut)\s*/gi, ' ')
    .replace(/\s*v[\d.]+\s*/gi, ' ')
    .replace(/\s*\(.*?\)\s*/g, ' ')
    .replace(/\s*\[.*?\]\s*/g, ' ')
    .replace(/\b(the|a|an)\b/gi, '')
    .replace(/\band\b/gi, '')
    .replace(/\bfull\s*game\b/gi, '')
    .replace(/\bpc\b/gi, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\b(ii|iii|iv|vi|vii|viii|ix|xi|xii|xiii|xiv|xv)\b/g, (_, r: string) => ROMAN[r] || r)
    .replace(/\s+/g, ' ')
    .trim()
}

export function deduplicateGames(results: SearchResult[]): UnifiedGame[] {
  const map = new Map<string, UnifiedGame>()

  for (const r of results) {
    const norm = normalizeTitle(r.title)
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
      if (!existing.cover_url && r.image_url) existing.cover_url = r.image_url
      if (!existing.size && r.size) existing.size = r.size
    } else {
      map.set(norm, {
        id: uuid(),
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
