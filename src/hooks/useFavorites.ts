import { useCallback, useSyncExternalStore } from 'react'

export interface Favorite {
  title: string
  cover_url: string | null
  /** unified game id — navigates to /unified/<id> */
  unified_id?: string
  /** library game id — navigates to /game/<id> */
  game_id?: string
  added_at: string
}

const KEY = 'splurge-favorites'
const listeners = new Set<() => void>()
let cache: Favorite[] | null = null

function read(): Favorite[] {
  if (cache) return cache
  try { cache = JSON.parse(localStorage.getItem(KEY) || '[]') } catch { cache = [] }
  return cache!
}

function write(favs: Favorite[]) {
  cache = favs
  localStorage.setItem(KEY, JSON.stringify(favs))
  listeners.forEach(l => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

export function useFavorites() {
  const favs = useSyncExternalStore(subscribe, read)

  const isFav = useCallback((title: string) => favs.some(f => f.title === title), [favs])

  const toggle = useCallback((fav: Omit<Favorite, 'added_at'>) => {
    const cur = read()
    if (cur.some(f => f.title === fav.title)) {
      write(cur.filter(f => f.title !== fav.title))
    } else {
      write([...cur, { ...fav, added_at: new Date().toISOString() }])
    }
  }, [])

  return { favorites: favs, isFav, toggle }
}
