import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { HomepageSection, SearchResult, UnifiedGame } from '../types'
import { deduplicateLocal } from '../utils/dedup'
import { GameTile, Shelf } from '../components/GameTile'
import { useFavorites } from '../hooks/useFavorites'
import { setBackdrop } from '../components/Backdrop'

interface SiteData {
  site: string
  sections: HomepageSection[]
}

const CATEGORIES = ['Action', 'Adventure', 'Horror', 'RPG', 'Shooter', 'Simulation', 'Strategy', 'Racing', 'Sports', 'Indie', 'Open World', 'Survival']

// The last good results, shown straight away on the next visit while fresh ones load.
let cachedSites: SiteData[] = []
let cachedTrending: SearchResult[] = []

export default function Home() {
  const [siteData, setSiteData] = useState(cachedSites)
  const [loading, setLoading] = useState(true)
  const { isFav, toggle } = useFavorites()
  const [enriched, setEnriched] = useState<Map<string, string>>(new Map())
  const [featured, setFeatured] = useState<UnifiedGame | null>(null)
  const [trendingRaw, setTrendingRaw] = useState(cachedTrending)
  const navigate = useNavigate()

  // Empty answers (every site failed) never replace what is already there.
  const load = () => {
    if (!window.api) return
    setLoading(true)
    const trend = window.api.getTrending().then(r => { if (r.length) setTrendingRaw(cachedTrending = r) }).catch(() => {})
    const home = window.api.getHomepage().then(data => {
      if (data.some(s => s.sections.some(sec => sec.games.length))) setSiteData(cachedSites = data)
    }).catch(() => {})
    Promise.all([trend, home]).then(() => setLoading(false))
  }
  useEffect(load, [])

  const allGames: SearchResult[] = []
  for (const site of siteData) {
    for (const section of site.sections) {
      allGames.push(...section.games)
    }
  }
  const unified = deduplicateLocal(allGames)

  function getCover(g: UnifiedGame): string | null {
    return enriched.get(g.title) || g.cover_url || null
  }

  const open = (g: UnifiedGame) => navigate(`/unified/${g.id}`, { state: g })
  // Trending: Steam's current best sellers that the sites have. New: each site's latest uploads, taken in turn.
  const trending = useMemo(() => deduplicateLocal(trendingRaw), [trendingRaw])
  const newGames = useMemo(() => {
    const lists = siteData.map(s => s.sections.flatMap(sec => sec.games))
    const mixed: SearchResult[] = []
    for (let i = 0; lists.some(l => l[i]); i++) for (const l of lists) if (l[i]) mixed.push(l[i])
    const inTrending = new Set(trending.map(g => g.normalized_title))
    return deduplicateLocal(mixed).filter(g => !inTrending.has(g.normalized_title)).slice(0, 24)
  }, [siteData, trending])
  const hero = featured || trending[0] || newGames[0]

  // Look up Steam's tall covers for all games (cached, so only new titles hit the network).
  useEffect(() => {
    const need = [...trending, ...newGames, ...unified].filter(g => !enriched.has(g.title)).slice(0, 60).map(g => g.title)
    if (!window.api || !need.length) return
    window.api.batchGetCovers(need).then(covers => {
      setEnriched(prev => new Map([...prev, ...Object.entries(covers)]))
    }).catch(() => {})
  }, [trending.length, newGames.length, unified.length])

  useEffect(() => {
    if (!featured && hero) setBackdrop(getCover(hero))
  }, [hero?.id, enriched.size])

  const row = (games: UnifiedGame[]) => games.map(g => (
    <GameTile key={g.id} title={g.title} cover={getCover(g)} className="w-44 flex-shrink-0"
      subtitle={`${g.sources.length} source${g.sources.length > 1 ? 's' : ''}`}
      onClick={() => open(g)} onSelect={() => setFeatured(g)}
      favorited={isFav(g.title)}
      onFavorite={() => toggle({ title: g.title, cover_url: g.cover_url, unified_id: g.id })} />
  ))

  const empty = !siteData.length && !trendingRaw.length

  if (empty && !loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <p className="text-gray-300">Couldn't load any games. Check your internet connection and try again.</p>
        <button onClick={load} className="px-6 py-2 bg-accent hover:bg-accent-hover rounded-lg font-medium transition-colors">Retry</button>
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
      {loading && !siteData.length && <p className="text-sm text-muted animate-pulse">Loading more games from all sites…</p>}

      {/* Featured game: whatever tile is selected below */}
      {hero && (
        <section className="flex items-end gap-8 min-h-[13rem] pt-2">
          <div className="w-36 flex-shrink-0 aspect-[3/4] rounded-lg overflow-hidden shadow-2xl shadow-black/60 bg-surface-light">
            {getCover(hero) && <img key={hero.id} src={getCover(hero)!} alt="" className="fade-in w-full h-full object-cover" />}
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

      {siteData.map(site => site.sections.map(section => {
        const games = deduplicateLocal(section.games)
        return games.length > 0 && (
          <Shelf key={`${site.site}-${section.label}`} title={`${section.label} — ${site.site}`}
            onSeeAll={() => navigate(`/all?site=${encodeURIComponent(site.site)}`)}>{row(games)}</Shelf>
        )
      }))}

      <section>
        <h2 className="text-lg font-semibold text-white mb-3">Browse by Category</h2>
        <div className="flex flex-wrap gap-3">
          {CATEGORIES.map(cat => (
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
