import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Game } from '../types'
import { useFavorites } from '../hooks/useFavorites'
import { useCollections } from '../hooks/useCollections'

export interface LibraryItem {
  title: string
  cover_url: string | null
  unified_id?: string
  game_id?: string
  source?: string
  added?: string
  lastPlayed?: string
}

type SortBy = 'name' | 'added' | 'lastPlayed'

const fromGame = (g: Game): LibraryItem =>
  ({ title: g.title, cover_url: g.cover_url, game_id: g.id, source: g.source_site || undefined, added: g.added_at, lastPlayed: g.last_played || undefined })

// view: 'all', 'installed', 'favorites' or a collection's id.
export function useLibrary(view = 'all') {
  const navigate = useNavigate()
  const { favorites, isFav, toggle } = useFavorites()
  const { collections } = useCollections()
  const ofGames = view === 'all' || view === 'installed'
  const [games, setGames] = useState<Game[]>([])
  const [loading, setLoading] = useState(ofGames)
  const [by, setBy] = useState<SortBy | null>(null) // null = the order they are stored in
  const [dir, setDir] = useState<1 | -1>(1)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!ofGames) return
    if (!window.api) { setLoading(false); return }
    window.api.getGames().then(g => { setGames(g); setLoading(false) })
  }, [ofGames])

  let items: LibraryItem[] = view === 'all' ? games.map(fromGame)
    : view === 'installed' ? games.filter(g => g.exe_path).map(fromGame)
    : view === 'favorites' ? favorites.map(f => ({ ...f, added: f.added_at }))
    : collections.find(c => c.id === view)?.games ?? []
  const q = search.trim().toLowerCase()
  if (q) items = items.filter(i => i.title.toLowerCase().includes(q))
  if (by) items = [...items].sort((a, b) => dir * (by === 'name' ? a.title.localeCompare(b.title) : (a[by] || '').localeCompare(b[by] || '')))

  const open = useCallback((i: LibraryItem) => {
    if (i.unified_id) navigate(`/unified/${i.unified_id}?title=${encodeURIComponent(i.title)}`)
    else if (i.game_id) navigate(`/game/${i.game_id}`)
  }, [navigate])
  const toggleFav = useCallback((i: LibraryItem) =>
    toggle({ title: i.title, cover_url: i.cover_url, unified_id: i.unified_id, game_id: i.game_id }), [toggle])

  return {
    games, loading, views: ['all', 'installed', 'favorites', ...collections.map(c => c.id)], items,
    sort: { by, dir, set: (b: SortBy | null, d: 1 | -1 = 1) => { setBy(b); setDir(d) } },
    search, setSearch, open, isFav, toggleFav,
  }
}
