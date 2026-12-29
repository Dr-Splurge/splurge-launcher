import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SearchResult, UnifiedGame } from '../types'
import { deduplicateLocal } from '../utils/dedup'
import { useRememberedScroll } from '../hooks/usePageMemory'
import { useGameActions } from './useGameActions'

export function useTrending() {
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

  const cover = useCallback((g: UnifiedGame) => covers[g.title] || g.cover_url || null, [covers])
  return { games: raw ? games : null, cover, ...useGameActions() }
}
