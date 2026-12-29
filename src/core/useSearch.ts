import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { SearchResult, UnifiedGame } from '../types'
import { deduplicateLocal } from '../utils/dedup'
import { useRemembered, useRememberedScroll } from '../hooks/usePageMemory'
import { useGameActions } from './useGameActions'

export function useSearch() {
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

  const cover = useCallback((g: UnifiedGame) => covers[g.title] || g.cover_url || null, [covers])
  return { query, setQuery, run: doSearch, games, searched, loading, failed, cover, ...useGameActions() }
}
