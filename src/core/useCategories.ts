import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

export function useCategories() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const [cats, setCats] = useState<{ key: string; label: string; count: number }[] | null>(null)

  useEffect(() => {
    // Old links (/category/<name>) go straight to that category.
    if (slug) return void navigate(`/all?genre=${encodeURIComponent(slug)}`, { replace: true })
    window.api?.getGenres().then(r => setCats(r.genres.filter(g => g.count > 0)))
  }, [slug])

  return { cats, open: (key: string) => navigate(`/all?genre=${key}`) }
}
