import { useNavigate } from 'react-router-dom'
import { GameTile } from '../components/GameTile'
import { useFavorites } from '../hooks/useFavorites'

export default function Favorites() {
  const navigate = useNavigate()
  const { favorites, toggle, isFav } = useFavorites()

  if (favorites.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center">
        <svg className="w-16 h-16 text-muted/30 mb-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
        <h2 className="text-xl font-semibold mb-2">No favorites yet</h2>
        <p className="text-muted mb-4">Hover over any game and click the heart (X on a controller, F on a keyboard) to save it here</p>
        <button onClick={() => navigate('/all')} className="px-6 py-2 bg-accent hover:bg-accent-hover rounded-lg transition-colors font-medium">
          Browse Games
        </button>
      </div>
    )
  }

  return (
    <div>
      <h1 className="text-3xl font-bold mb-6">Favorites</h1>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-6">
        {favorites.map(fav => (
          <GameTile key={fav.title} title={fav.title} cover={fav.cover_url}
            onClick={() => navigate(fav.unified_id ? `/unified/${fav.unified_id}?title=${encodeURIComponent(fav.title)}` :`/game/${fav.game_id}`)}
            favorited={isFav(fav.title)}
            onFavorite={() => toggle(fav)} />
        ))}
      </div>
    </div>
  )
}
