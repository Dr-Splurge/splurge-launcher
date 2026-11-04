import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { CategoryInfo, UnifiedGame } from '../types'
import { GameTile } from '../components/GameTile'

export default function Categories() {
  const { slug: urlSlug } = useParams()
  const [categories, setCategories] = useState<CategoryInfo[]>([])
  const [selected, setSelected] = useState<string | null>(urlSlug || null)
  const [games, setGames] = useState<UnifiedGame[]>([])
  const [enriched, setEnriched] = useState<Map<string, string>>(new Map())
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!window.api) return
    window.api.getCategories().then(setCategories).catch(() => {})
  }, [])

  useEffect(() => {
    if (urlSlug && urlSlug !== selected) {
      selectCategory(urlSlug)
    }
  }, [urlSlug])

  useEffect(() => {
    if (!window.api || games.length === 0) return
    const needsCover = games.filter(g => !g.cover_url).slice(0, 30)
    if (!needsCover.length) return
    const titles = needsCover.map(g => g.title)
    window.api.batchGetCovers(titles).then(covers => {
      setEnriched(prev => {
        const next = new Map(prev)
        for (const g of needsCover) {
          if (covers[g.title]) next.set(g.id, covers[g.title])
        }
        return next
      })
    }).catch(() => {})
  }, [games])

  function selectCategory(slug: string) {
    setSelected(slug)
    setLoading(true)
    setEnriched(new Map())
    window.api.getCategory(slug).then(g => {
      setGames(g)
      setLoading(false)
    }).catch(() => setLoading(false))
  }

  return (
    <div>
      <h1 className="text-3xl font-bold text-white mb-6">Browse by Category</h1>

      <div className="flex flex-wrap gap-2 mb-8">
        {categories.map(c => (
          <button
            key={c.slug}
            onClick={() => selectCategory(c.slug)}
            className={`px-5 py-2.5 rounded-md transition-colors ${
              selected === c.slug
                ? 'bg-accent text-white'
                : 'bg-surface-light text-gray-300 hover:bg-accent/50 hover:text-white'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        </div>
      ) : selected && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-6">
          {games.map(g => (
            <GameTile key={g.id} title={g.title} cover={g.cover_url || enriched.get(g.id) || null}
              subtitle={`${g.sources.length} source${g.sources.length > 1 ? "s" : ""}`}
              onClick={() => navigate(`/unified/${g.id}`, { state: g })} />
          ))}
          {games.length === 0 && (
            <p className="text-muted col-span-full text-center py-12">No games found in this category.</p>
          )}
        </div>
      )}
    </div>
  )
}
