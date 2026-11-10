import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { SearchResult } from '../types'
import { deduplicateLocal } from '../utils/dedup'
import { GameTile } from '../components/GameTile'
import { useFavorites } from '../hooks/useFavorites'
import { useRememberedScroll } from '../hooks/usePageMemory'

// Every Steam top seller (top 300) that one of the sites has, best-selling first.
export default function Trending() {
  const navigate = useNavigate()
  const { isFav, toggle } = useFavorites()
  const [raw, setRaw] = useState<SearchResult[] | null>(null)
  const [covers, setCovers] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!window.api) return
    window.api.getTrending(300).then(setRaw).catch(() => setRaw([]))
  }, [])

  const games = useMemo(() => deduplicateLocal(raw || []), [raw])
  useRememberedScroll(games.length > 0)

  useEffect(() => {
    if (games.length && window.api) window.api.batchGetCovers(games.map(g => g.title)).then(setCovers).catch(() => {})
  }, [games])

  return (
    <div>
      <h1 className="text-3xl font-bold text-white mb-1">Trending</h1>
      <p className="text-muted mb-6">Steam's current best sellers that are on your sites, best-selling first.</p>
      {!raw ? (
        <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
      ) : !games.length ? (
        <p className="text-muted">Couldn't reach Steam's best-seller list right now.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-6">
          {games.map((g, i) => (
            <GameTile key={g.id} title={g.title} cover={covers[g.title] || g.cover_url || null}
              subtitle={`#${i + 1} · ${g.sources.map(s => s.site).join(', ')}`}
              onClick={() => navigate(`/unified/${g.id}`, { state: g })}
              favorited={isFav(g.title)}
              onFavorite={() => toggle({ title: g.title, cover_url: g.cover_url, unified_id: g.id })} />
          ))}
        </div>
      )}
    </div>
  )
}
