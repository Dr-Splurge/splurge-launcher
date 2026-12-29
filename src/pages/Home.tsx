import { useNavigate } from 'react-router-dom'
import type { UnifiedGame } from '../types'
import { GameTile, Shelf } from '../components/GameTile'
import { useHome } from '../core/useHome'

export default function Home() {
  const { trending, newGames, shelves, categories, hero, featured, select, cover, isFav, toggleFav, open, loading, hasSites, empty, reload } = useHome()
  const navigate = useNavigate()

  const row = (games: UnifiedGame[]) => games.map(g => (
    <GameTile key={g.id} title={g.title} cover={cover(g)} className="w-44 flex-shrink-0"
      subtitle={`${g.sources.length} source${g.sources.length > 1 ? 's' : ''}`}
      onClick={() => open(g)} onSelect={() => select(g)}
      favorited={isFav(g.title)}
      onFavorite={() => toggleFav(g)} />
  ))

  if (empty && !loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <p className="text-gray-300">Couldn't load any games. Check your internet connection and try again.</p>
        <button onClick={reload} className="px-6 py-2 bg-accent hover:bg-accent-hover rounded-lg font-medium transition-colors">Retry</button>
      </div>
    )
  }

  if (empty) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-300">Loading games from all sites…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {loading && !hasSites && <p className="text-sm text-muted animate-pulse">Loading more games from all sites…</p>}

      {/* Featured game: whatever tile is selected below */}
      {hero && (
        <section className="flex items-end gap-8 min-h-[13rem] pt-2">
          <div className="w-36 flex-shrink-0 aspect-[3/4] rounded-lg overflow-hidden shadow-2xl shadow-black/60 bg-surface-light">
            {cover(hero) && <img key={hero.id} src={cover(hero)!} alt="" className="fade-in w-full h-full object-cover" />}
          </div>
          <div className="pb-2 min-w-0">
            <p className="text-xs uppercase tracking-[0.2em] text-accent font-semibold mb-2">{featured ? 'Selected' : 'Featured'}</p>
            <h1 className="text-4xl font-bold text-white mb-3 truncate">{hero.title}</h1>
            <p className="text-gray-300 mb-4">Available from {hero.sources.map(s => s.site).join(', ')}</p>
            <button onClick={() => open(hero)}
              className="px-8 py-3 rounded-md bg-go hover:bg-go-hover text-white font-bold text-lg transition-colors">
              View Game
            </button>
          </div>
        </section>
      )}

      {trending.length > 0 && <Shelf title="Trending" onSeeAll={() => navigate('/trending')}>{row(trending)}</Shelf>}
      {newGames.length > 0 && <Shelf title="New Releases" onSeeAll={() => navigate('/all')}>{row(newGames)}</Shelf>}

      {shelves.map(s => (
        <Shelf key={s.key} title={`${s.title} — ${s.site}`}
          onSeeAll={() => navigate(`/all?site=${encodeURIComponent(s.site)}`)}>{row(s.games)}</Shelf>
      ))}

      <section>
        <h2 className="text-lg font-semibold text-white mb-3">Browse by Category</h2>
        <div className="flex flex-wrap gap-3">
          {categories.map(cat => (
            <button key={cat} onClick={() => navigate(`/category/${cat.toLowerCase().replace(/ /g, '-')}`)}
              className="px-5 py-2.5 bg-surface/80 rounded-md text-gray-200 hover:bg-accent hover:text-white transition-colors">
              {cat}
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
