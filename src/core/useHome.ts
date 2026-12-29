import { useCallback, useEffect, useMemo, useState } from 'react'
import type { HomepageSection, SearchResult, UnifiedGame } from '../types'
import { deduplicateLocal } from '../utils/dedup'
import { setBackdrop } from '../components/Backdrop'
import { useGameActions } from './useGameActions'

interface SiteData {
  site: string
  sections: HomepageSection[]
}

const CATEGORIES = ['Action', 'Adventure', 'Horror', 'RPG', 'Shooter', 'Simulation', 'Strategy', 'Racing', 'Sports', 'Indie', 'Open World', 'Survival']

// The last good results, shown straight away on the next visit while fresh ones load.
let cachedSites: SiteData[] = []
let cachedTrending: SearchResult[] = []

export function useHome() {
  const [siteData, setSiteData] = useState(cachedSites)
  const [loading, setLoading] = useState(true)
  const { isFav, open, toggleFav } = useGameActions()
  const [enriched, setEnriched] = useState<Map<string, string>>(new Map())
  const [featured, setFeatured] = useState<UnifiedGame | null>(null)
  const [trendingRaw, setTrendingRaw] = useState(cachedTrending)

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

  const cover = useCallback((g: UnifiedGame): string | null => enriched.get(g.title) || g.cover_url || null, [enriched])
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
    if (!featured && hero) setBackdrop(cover(hero))
  }, [hero?.id, enriched.size])

  const shelves = siteData.flatMap(site => site.sections.map(section => ({
    key: `${site.site}-${section.label}`, title: section.label, site: site.site, games: deduplicateLocal(section.games),
  }))).filter(s => s.games.length > 0)

  return {
    trending, newGames, shelves, categories: CATEGORIES, hero, featured: !!featured, select: setFeatured, cover, isFav, toggleFav, open,
    loading, hasSites: siteData.length > 0, empty: !siteData.length && !trendingRaw.length, reload: load,
  }
}
