// Discover's front page: shelves and featured slides.
import { useEffect, useRef, useState } from 'react'
import { recomps, errorText } from '../../recomps/api'
import { thisOs } from '../../recomps/format'
import { entryFor, useStore } from '../../recomps/store'
import { visible, type Shelf } from '../../recomps/discover'
import { useOpenApp } from '../../recomps/components/AppCard'
import type { AppQuery, CatalogApp } from '../../recomps/types'

// Kept while the app is open, so coming back shows the shelves at once.
const kept = new Map<string, { items: CatalogApp[]; stale: boolean }>()
const hiddenDevs = () => useStore(s => s.discover!.hiddenDevs).map(d => d.key).join() || undefined

export function useShelf(query: AppQuery, near: boolean) {
  const key = JSON.stringify(query)
  const [data, setData] = useState(kept.get(key))
  const [error, setError] = useState('')
  const [tries, setTries] = useState(0)
  useEffect(() => {
    setData(kept.get(key))
    if (!near) return
    let live = true
    setError('')
    // The saved shelf shows at once; the fresh one follows.
    const show = (r: Awaited<ReturnType<typeof recomps.apps>>) => {
      const next = { items: r.data.items, stale: r.stale }
      kept.set(key, next)
      if (live) setData(next)
      return r.old
    }
    recomps.apps(JSON.parse(key), true).then(async r => { if (show(r)) show(await recomps.apps(JSON.parse(key))) })
      .catch(e => { if (live) setError(errorText(e)) })
    return () => { live = false }
  }, [key, near, tries])
  return { data, error: data ? '' : error, retry: () => setTries(t => t + 1) }
}

export function useFeatured() {
  const open = useOpenApp()
  const ui = useStore(s => s.discover!), library = useStore(s => s.library)
  const { data, error, retry } = useShelf({ sort: 'rating', verdicts: 'runs', platforms: thisOs(), limit: 24, hideDevelopers: hiddenDevs() }, true)
  const slides = visible(data?.items ?? [], ui, a => !!entryFor(library, a)).filter(a => a.libraryArt?.hero).slice(0, 5)
  const [at, setAt] = useState(0)
  const [held, setHeld] = useState(false)
  const n = slides.length
  useEffect(() => {
    if (held || n < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setAt(i => (i + 1) % n), 7000)
    return () => clearInterval(t)
  }, [held, n])
  const step = (by: number) => setAt((at + by + n) % n)
  return { open, ui, library, data, error, retry, slides, at, setAt, setHeld, n, step }
}

export function useNearShelf(shelf: Shelf) {
  const ui = useStore(s => s.discover!), library = useStore(s => s.library)
  const box = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); seen.disconnect() } }, { root: document.querySelector('main'), rootMargin: '300px' })
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [])
  const { data, error, retry } = useShelf({ ...shelf.query, platforms: thisOs(), limit: 24, hideDevelopers: hiddenDevs() }, near)
  const items = visible(data?.items ?? [], ui, a => !!entryFor(library, a))
  const scroll = (by: number) => row.current?.scrollBy({ left: by * row.current.clientWidth * 0.8, behavior: 'smooth' })
  return { ui, library, box, row, near, data, error, retry, items, scroll }
}
