import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFavorites } from '../hooks/useFavorites'
import type { UnifiedGame } from '../types'

// What every list of games from the sites does with one of them.
export function useGameActions() {
  const navigate = useNavigate()
  const { isFav, toggle } = useFavorites()
  const open = useCallback((g: UnifiedGame) => navigate(`/unified/${g.id}`, { state: g }), [navigate])
  const toggleFav = useCallback((g: UnifiedGame) => toggle({ title: g.title, cover_url: g.cover_url, unified_id: g.id }), [toggle])
  return { isFav, open, toggleFav }
}
