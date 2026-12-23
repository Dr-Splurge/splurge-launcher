import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { SearchResult } from '../types'
import { deduplicateLocal } from '../utils/dedup'
import { GameTile } from '../components/GameTile'
import { useFavorites } from '../hooks/useFavorites'
import { Glyph } from '../components/Glyph'
import { useRemembered, useRememberedScroll } from '../hooks/usePageMemory'

export function Search() {
  const navigate = useNavigate()
  const { isFav, toggle } = useFavorites()
  // The search and its results come back when returning from a game.
  const [query, setQuery] = useRemembered('query', '')
  const [results, setResults] = useRemembered<SearchResult[]>('results', [])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useRemembered('searched', false)
  const [covers, setCovers] = useState<Record<string, string>>({})

  const [failed, setFailed] = useState(false)
  const latest = useRef(0)

  const doSearch = async (q = query) => {
    if (!q.trim()) return
    const request = ++latest.current
    setLoading(true)
    setSearched(true)
    setFailed(false)
    try {
      const found = await window.api.search(q)
      if (request !== latest.current) return // a newer search has taken over
      setResults(found)
    } catch (err) {
      if (request !== latest.current) return
      console.error('Search failed:', err)
      setResults([])
      setFailed(true)
    }
    setLoading(false)
  }

  // Other pages (like Mods) can open a search straight away with /search?q=...
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    const q = params.get('q')
    if (!q || !window.api) return
    setQuery(q)
    doSearch(q)
    setParams({}, { replace: true })
  }, [params])

  const games = useMemo(() => deduplicateLocal(results), [results])
  useRememberedScroll(games.length > 0)

  useEffect(() => {
    const need = games.slice(0, 40).map(g => g.title)
    if (need.length && window.api) window.api.batchGetCovers(need).then(setCovers).catch(() => {})
  }, [games])

  return (
    <div>
      <h1 className="text-3xl font-bold mb-6">Search</h1>

      <div className="flex gap-3 mb-8 max-w-4xl">
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && doSearch()}
          placeholder="Search every site…"
          className="flex-1 bg-surface/80 border border-white/10 rounded-md px-5 py-4 text-lg text-white placeholder-muted focus:border-accent transition-colors"
        />
        <button onClick={() => doSearch()} disabled={loading}
          className="px-8 py-4 bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-md font-semibold text-lg transition-colors">
          {loading ? 'Searching…' : 'Search'}
        </button>
      </div>

      {!searched && (
        <p className="flex items-center gap-2 text-muted">
          With a controller, select the box and press <Glyph k="A" /> to type.
        </p>
      )}

      {loading && (
        <div className="flex items-center gap-3 text-gray-300 py-8">
          <div className="w-6 h-6 border-[3px] border-accent/30 border-t-accent rounded-full animate-spin" />
          Searching every site…
        </div>
      )}

      {!loading && searched && games.length === 0 && (
        failed
          ? <div role="alert" className="text-center text-red-300 py-12">Search failed, try again.</div>
          : <div className="text-center text-muted py-12">No results found for "{query}"</div>
      )}

      {!loading && games.length > 0 && (
        <>
          <p className="text-muted mb-4">{games.length} game{games.length > 1 ? 's' : ''} found</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-6">
            {games.map(g => (
              <GameTile key={g.id} title={g.title} cover={covers[g.title] || g.cover_url || null}
                subtitle={g.sources.map(s => s.site).join(', ')}
                onClick={() => navigate(`/unified/${g.id}`, { state: g })}
                favorited={isFav(g.title)}
                onFavorite={() => toggle({ title: g.title, cover_url: g.cover_url, unified_id: g.id })} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
