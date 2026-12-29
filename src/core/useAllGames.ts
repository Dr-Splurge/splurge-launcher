import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { CatalogStatus, GameFeatures, SearchResult, UnifiedGame } from '../types'
import { deduplicateLocal } from '../utils/dedup'
import { useRemembered, useRememberedScroll } from '../hooks/usePageMemory'
import { useGameActions } from './useGameActions'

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

export function useAllGames() {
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

  const cover = useCallback((g: UnifiedGame) => covers.get(g.title) || g.cover_url || null, [covers])
  const collect = useCallback((s: string) => window.api.collectSite(s), [])

  return {
    visible, shown, total: all.length, loaded: games.length, hasMore: shown.length > limit, moreRef,
    filter, setFilter: (v: string) => { setFilter(v); setLimit(PAGE) },
    site, setSite: (v: string) => { setSite(v); setLimit(PAGE) },
    want, toggleWant: (k: string) => { setWant(w => w.includes(k) ? w.filter(x => x !== k) : [...w, k]); setLimit(PAGE) },
    clearWant: () => setWant([]),
    genre, genreLabel, status, collect, features: feat, cover, crawling, ...useGameActions(),
  }
}
