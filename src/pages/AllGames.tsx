import { useNavigate } from 'react-router-dom'
import { GameTile } from '../components/GameTile'
import { useAllGames } from '../core/useAllGames'

export default function AllGames() {
  const navigate = useNavigate()
  const {
    visible, shown, total, loaded, hasMore, moreRef, filter, setFilter, site, setSite, want, toggleWant, clearWant,
    genre, genreLabel, status, collect, features: feat, cover, crawling, isFav, open, toggleFav,
  } = useAllGames()

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold text-white mb-1">{genre ? `${genreLabel || 'Category'} games` : 'All Games'}</h1>
        <p className="text-muted text-sm">
          {genre
            ? <>{shown.length.toLocaleString()} games · <button onClick={() => navigate('/categories')} className="text-accent hover:underline">Other categories</button></>
            : `${total.toLocaleString()} games from every site`}
          {crawling.length > 0 && ` — still collecting from ${crawling.map(s => s.site).join(', ')}…`}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {status.map(s => s.collectable ? (
          <button key={s.site} onClick={() => collect(s.site)}
            title="This site blocks apps. Opens its game list so you can collect games while you browse it."
            className={`px-3 py-1 rounded-full text-xs transition-colors ${s.count ? 'bg-surface text-gray-300 hover:bg-surface-light' : 'bg-accent/20 text-accent hover:bg-accent/30'}`}>
            {s.site}: {s.count ? `${s.count.toLocaleString()} · Collect more` : 'Collect games'}
          </button>
        ) : (
          <span key={s.site} title={s.error || ''}
            className={`px-3 py-1 rounded-full text-xs ${s.error ? 'bg-red-900/40 text-red-300' : 'bg-surface text-gray-300'}`}>
            {s.site}: {s.error ? s.error : `${s.count.toLocaleString()}${s.crawling ? ' (collecting…)' : ''}`}
          </span>
        ))}
      </div>
      {status.some(s => s.collectable && !s.count) && (
        <p className="text-sm text-muted -mt-2">
          Some sites block apps from reading them. Click <span className="text-accent">Collect games</span> to open the site's list.
          For SteamRIP, that one page has every game. For AnkerGames, click "Load More Games" on the site to add more.
        </p>
      )}

      <div className="flex gap-3">
        <input
          value={filter}
          onChange={e => { setFilter(e.target.value) }}
          placeholder="Filter games…"
          className="flex-1 bg-surface border border-white/10 rounded-lg px-4 py-2 text-white text-sm placeholder-muted"
        />
        <select value={site} onChange={e => { setSite(e.target.value) }}
          className="bg-surface border border-white/10 rounded-lg px-4 py-2 text-white text-sm">
          <option value="">All sites</option>
          {status.filter(s => s.count).map(s => <option key={s.site} value={s.site}>{s.site}</option>)}
        </select>
      </div>

      {feat && (
        <div className="flex flex-wrap items-center gap-2 -mt-2">
          <span className="text-sm text-muted mr-1">Only show:</span>
          {feat.features.map(f => {
            const on = want.includes(f.key)
            return (
              <button key={f.key} aria-pressed={on}
                onClick={() => toggleWant(f.key)}
                className={`px-3 py-1 rounded-full text-xs border transition-colors ${on ? 'bg-accent border-accent text-white' : 'border-white/10 text-gray-300 hover:bg-surface-light'}`}>
                {on && '✓ '}{f.label}
                {!feat.ready.includes(f.key) && <span className="opacity-60"> (loading…)</span>}
              </button>
            )
          })}
          {want.length > 0 && (
            <button onClick={clearWant} className="text-xs text-muted hover:text-white ml-1">Clear</button>
          )}
          {feat.ready.length < feat.features.length && (
            <span className="text-xs text-muted ml-2">Getting feature lists from Steam. The first time takes up to half an hour.</span>
          )}
        </div>
      )}

      <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-6">
        {visible.map(g => (
          <GameTile key={g.id} title={g.title} cover={cover(g)}
            subtitle={g.sources.map(s => s.site).join(', ')}
            onClick={() => open(g)}
            favorited={isFav(g.title)}
            onFavorite={() => toggleFav(g)} />
        ))}
      </div>

      {/* Reaching the bottom loads the next batch (works with mouse wheel and controller alike). */}
      {hasMore && <div ref={moreRef} className="h-10" />}
      {!shown.length && (
        <p className="text-muted text-sm">{loaded ? 'No games match that filter.' : 'Collecting games from the sites… this fills in over the next few minutes.'}</p>
      )}
    </div>
  )
}
