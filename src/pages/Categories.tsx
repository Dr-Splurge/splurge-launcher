import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

// Every category (Steam genres and popular tags) with how many of the catalog's games are in it. Picking one
// opens All Games filtered to it, so the whole catalog is shown with the usual filters and endless scrolling.
export default function Categories() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const [cats, setCats] = useState<{ key: string; label: string; count: number }[] | null>(null)

  useEffect(() => {
    // Old links (/category/<name>) go straight to that category.
    if (slug) return void navigate(`/all?genre=${encodeURIComponent(slug)}`, { replace: true })
    window.api?.getGenres().then(r => setCats(r.genres.filter(g => g.count > 0)))
  }, [slug])

  return (
    <div>
      <h1 className="text-3xl font-bold text-white mb-6">Browse by Category</h1>
      {!cats ? (
        <div className="flex items-center justify-center h-48">
          <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        </div>
      ) : cats.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
          {cats.map(c => (
            <button key={c.key} onClick={() => navigate(`/all?genre=${c.key}`)}
              className="text-left px-5 py-4 rounded-lg bg-surface/80 hover:bg-accent/40 transition-colors">
              <span className="block text-lg font-semibold text-white">{c.label}</span>
              <span className="text-sm text-muted">{c.count.toLocaleString()} games</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-muted">Getting the category lists… this takes a few minutes the first time.</p>
      )}
    </div>
  )
}
