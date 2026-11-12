import { useCallback, useSyncExternalStore } from 'react'

export interface CollectionGame {
  title: string
  cover_url: string | null
  unified_id?: string
  game_id?: string
}

export interface Collection {
  id: string
  name: string
  color: string
  games: CollectionGame[]
  created_at: string
}

const KEY = 'splurge-collections'
const listeners = new Set<() => void>()
let cache: Collection[] | null = null

function read(): Collection[] {
  if (cache) return cache
  try { cache = JSON.parse(localStorage.getItem(KEY) || '[]') } catch { cache = [] }
  return cache!
}

function write(cols: Collection[]) {
  cache = cols
  localStorage.setItem(KEY, JSON.stringify(cols))
  listeners.forEach(l => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

const COLORS = ['#c252ff', '#ff6b35', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#6366f1']

export function useCollections() {
  const collections = useSyncExternalStore(subscribe, read)

  const create = useCallback((name: string) => {
    const cur = read()
    const col: Collection = {
      id: crypto.randomUUID(),
      name,
      color: COLORS[cur.length % COLORS.length],
      games: [],
      created_at: new Date().toISOString(),
    }
    write([...cur, col])
    return col.id
  }, [])

  const remove = useCallback((id: string) => {
    write(read().filter(c => c.id !== id))
  }, [])

  const rename = useCallback((id: string, name: string) => {
    write(read().map(c => c.id === id ? { ...c, name } : c))
  }, [])

  const setColor = useCallback((id: string, color: string) => {
    write(read().map(c => c.id === id ? { ...c, color } : c))
  }, [])

  const addGame = useCallback((id: string, game: CollectionGame) => {
    write(read().map(c => {
      if (c.id !== id || c.games.some(g => g.title === game.title)) return c
      return { ...c, games: [...c.games, game] }
    }))
  }, [])

  const removeGame = useCallback((id: string, title: string) => {
    write(read().map(c => c.id === id ? { ...c, games: c.games.filter(g => g.title !== title) } : c))
  }, [])

  const collectionsFor = useCallback((title: string) =>
    collections.filter(c => c.games.some(g => g.title === title)).map(c => c.id),
  [collections])

  return { collections, create, remove, rename, setColor, addGame, removeGame, collectionsFor, COLORS }
}
