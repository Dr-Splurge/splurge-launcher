import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { CatalogStatus, GameFeatures, SearchResult } from '../types'
import { deduplicateLocal } from '../utils/dedup'
import { GameTile } from '../components/GameTile'
import { useFavorites } from '../hooks/useFavorites'
import { useRemembered, useRememberedScroll } from '../hooks/usePageMemory'

const PAGE = 60

// Mixes sites together so the list isn't one site after another.
function interleave(games: SearchResult[]): SearchResult[] {
  const bySite = new Map<string, SearchResult[]>()
  for (const g of games) {
    if (!bySite.has(g.source_site)) bySite.set(g.source_site, [])
    bySite.get(g.source_site)!.push(g)
  }
  const lists = [...bySite.values()]
  const out: SearchResult[] = []
  for (let i = 0; out.length < games.length; i++) {
    for (const l of lists) if (l[i]) out.push(l[i])
  }
  return out
}

export default function AllGames() {
  const navigate = useNavigate()
  const { isFav, toggle } = useFavorites()
  const [games, setGames] = useState<SearchResult[]>([])
  const [status, setStatus] = useState<CatalogStatus[]>([])
  // Filters and how many games are loaded come back when returning from a game (see usePageMemory).
  const [filter, setFilter] = useRemembered('filter', '')
  // ?site=Name (from a Home row's See all) shows just that site; ?genre=key (from Categories) just that category.
  const [params] = useSearchParams()
  const siteParam = params.get('site') || ''
  const genre = params.get('genre') || ''
  const [site, setSite] = useRemembered('site', siteParam)
  const firstSite = useRef(true)
  useEffect(() => { if (firstSite.current) firstSite.current = false; else setSite(siteParam) }, [siteParam])
  const [limit, setLimit] = useRemembered('limit', PAGE)
  const [covers, setCovers] = useState<Map<string, string>>(new Map())
  const asked = useRef(new Set<string>())
  const lastLoad = useRef(0)
  const [feat, setFeat] = useState<GameFeatures | null>(null)
  const [want, setWant] = useRemembered<string[]>('want', [])
  const [cats, setCats] = useState<Awaited<ReturnType<typeof window.api.getGenres>> | null>(null)
  useEffect(() => { if (genre && window.api) window.api.getGenres().then(setCats) }, [genre])
  const genreLabel = cats?.genres.find(g => g.key === genre)?.label

  // Feature lists download from Steam in the background; re-check until they're complete.
  useEffect(() => {
    if (!window.api) return
    let timer: ReturnType<typeof setTimeout>
    const load = () => window.api.getFeatures().then(f => {
      setFeat(f)
      if (f.ready.length < f.features.length) timer = setTimeout(load, 15000)
    })
    load()
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!window.api) return
    window.api.getCatalog().then(setGames)
    window.api.getCatalogStatus().then(setStatus)
    return window.api.onCatalogProgress(s => {
      setStatus(s)
      if (Date.now() - lastLoad.current > 5000) {
        lastLoad.current = Date.now()
        window.api.getCatalog().then(setGames)
      }
    })
  }, [])

  const all = useMemo(() => deduplicateLocal(interleave(games)), [games])
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase()
    const has = (g: typeof all[number]) => {
      if (!want.length) return true
      const keys = new Set(g.sources.flatMap(s => feat?.byUrl[s.url] || []))
      return want.every(k => keys.has(k))
    }
    const inGenre = (g: typeof all[number]) => !genre || g.sources.some(s => cats?.byUrl[s.url]?.includes(genre))
    return all.filter(g => (!q || g.title.toLowerCase().includes(q)) && (!site || g.sources.some(s => s.site === site)) && has(g) && inGenre(g))
  }, [all, filter, site, want, feat, genre, cats])
  const visible = shown.slice(0, limit)
  useRememberedScroll(visible.length > 0 && (!genre || !!cats))

  useEffect(() => {
    const need = visible.filter(g => !asked.current.has(g.title)).map(g => g.title)
    if (!need.length || !window.api) return
    need.forEach(t => asked.current.add(t))
    window.api.batchGetCovers(need).then(c => setCovers(prev => new Map([...prev, ...Object.entries(c)])))
  }, [visible.map(g => g.id).join()])

  const crawling = status.filter(s => s.crawling)

  const moreRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = moreRef.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setLimit(l => l + PAGE), { rootMargin: '600px' })
    io.observe(el)
    return () => io.disconnect()
  }, [shown.length > limit, limit])

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold text-white mb-1">{genre ? `${genreLabel || 'Category'} games` : 'All Games'}</h1>
        <p className="text-muted text-sm">
          {genre
            ? <>{shown.length.toLocaleString()} games · <button onClick={() => navigate('/categories')} className="text-accent hover:underline">Other categories</button></>
            : `${all.length.toLocaleString()} games from every site`}
          {crawling.length > 0 && ` — still collecting from ${crawling.map(s => s.site).join(', ')}…`}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {status.map(s => s.collectable ? (
          <button key={s.site} onClick={() => window.api.collectSite(s.site)}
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
          onChange={e => { setFilter(e.target.value); setLimit(PAGE) }}
          placeholder="Filter games…"
          className="flex-1 bg-surface border border-white/10 rounded-lg px-4 py-2 text-white text-sm placeholder-muted"
        />
        <select value={site} onChange={e => { setSite(e.target.value); setLimit(PAGE) }}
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
                onClick={() => { setWant(w => on ? w.filter(k => k !== f.key) : [...w, f.key]); setLimit(PAGE) }}
                className={`px-3 py-1 rounded-full text-xs border transition-colors ${on ? 'bg-accent border-accent text-white' : 'border-white/10 text-gray-300 hover:bg-surface-light'}`}>
                {on && '✓ '}{f.label}
                {!feat.ready.includes(f.key) && <span className="opacity-60"> (loading…)</span>}
              </button>
            )
          })}
          {want.length > 0 && (
            <button onClick={() => setWant([])} className="text-xs text-muted hover:text-white ml-1">Clear</button>
          )}
          {feat.ready.length < feat.features.length && (
            <span className="text-xs text-muted ml-2">Getting feature lists from Steam. The first time takes up to half an hour.</span>
          )}
        </div>
      )}

      <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-6">
        {visible.map(g => (
          <GameTile key={g.id} title={g.title} cover={covers.get(g.title) || g.cover_url || null}
            subtitle={g.sources.map(s => s.site).join(', ')}
            onClick={() => navigate(`/unified/${g.id}`, { state: g })}
            favorited={isFav(g.title)}
            onFavorite={() => toggle({ title: g.title, cover_url: g.cover_url, unified_id: g.id })} />
        ))}
      </div>

      {/* Reaching the bottom loads the next batch (works with mouse wheel and controller alike). */}
      {shown.length > limit && <div ref={moreRef} className="h-10" />}
      {!shown.length && (
        <p className="text-muted text-sm">{games.length ? 'No games match that filter.' : 'Collecting games from the sites… this fills in over the next few minutes.'}</p>
      )}
    </div>
  )
}
