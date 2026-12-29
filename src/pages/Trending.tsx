import { GameTile } from '../components/GameTile'
import { useTrending } from '../core/useTrending'

// Every Steam top seller (top 300) that one of the sites has, best-selling first.
export default function Trending() {
  const { games, cover, isFav, open, toggleFav } = useTrending()

  return (
    <div>
      <h1 className="text-3xl font-bold text-white mb-1">Trending</h1>
      <p className="text-muted mb-6">Steam's current best sellers that are on your sites, best-selling first.</p>
      {!games ? (
        <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
      ) : !games.length ? (
        <p className="text-muted">Couldn't reach Steam's best-seller list right now.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-6">
          {games.map((g, i) => (
            <GameTile key={g.id} title={g.title} cover={cover(g)}
              subtitle={`#${i + 1} · ${g.sources.map(s => s.site).join(', ')}`}
              onClick={() => open(g)}
              favorited={isFav(g.title)}
              onFavorite={() => toggleFav(g)} />
          ))}
        </div>
      )}
    </div>
  )
}
