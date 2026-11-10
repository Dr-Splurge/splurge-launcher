import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Game } from '../types'
import { GameTile } from '../components/GameTile'
import { useFavorites } from '../hooks/useFavorites'

export function Library() {
  const [games, setGames] = useState<Game[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const { isFav, toggle } = useFavorites()

  useEffect(() => {
    if (!window.api) { setLoading(false); return }
    window.api.getGames().then(g => { setGames(g); setLoading(false) })
  }, [])

  if (loading) return <div className="text-muted">Loading library...</div>

  if (games.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center">
        <svg className="w-16 h-16 text-muted/30 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1">
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
        <h2 className="text-xl font-semibold mb-2">Your library is empty</h2>
        <p className="text-muted mb-4">Search for games to start building your collection</p>
        <button
          onClick={() => navigate('/search')}
          className="px-6 py-2 bg-accent hover:bg-accent-hover rounded-lg transition-colors font-medium"
        >
          Browse Games
        </button>
      </div>
    )
  }

  return (
    <div>
      <h1 className="text-3xl font-bold mb-6">My Library</h1>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-6">
        {games.map(game => (
          <GameTile key={game.id} title={game.title} cover={game.cover_url} subtitle={game.source_site || undefined}
            onClick={() => navigate(`/game/${game.id}`)}
            favorited={isFav(game.title)}
            onFavorite={() => toggle({ title: game.title, cover_url: game.cover_url, game_id: game.id })} />
        ))}
      </div>
    </div>
  )
}
