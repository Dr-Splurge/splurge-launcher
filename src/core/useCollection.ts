import { useEffect, useState } from 'react'
import { useCollections, type CollectionGame } from '../hooks/useCollections'
import type { UnifiedGame } from '../types'
import { deduplicateLocal } from '../utils/dedup'

export function useCollection(id: string) {
  const { collections, rename, setColor, remove, addGame, removeGame, COLORS } = useCollections()
  const collection = collections.find(c => c.id === id)
  const [armed, setArmed] = useState(false)
  const [covers, setCovers] = useState<Record<string, string>>({})

  useEffect(() => {
    const need = (collection?.games ?? []).slice(0, 40).map(g => g.title)
    if (need.length && window.api) window.api.batchGetCovers(need).then(setCovers).catch(() => {})
  }, [collection?.games.length])

  return {
    collection, covers, colors: COLORS, armed,
    rename: (name: string) => rename(id, name),
    setColor: (color: string) => setColor(id, color),
    // First press arms it, a second within 5 seconds deletes.
    remove: () => {
      if (armed) return remove(id)
      setArmed(true)
      setTimeout(() => setArmed(false), 5000)
    },
    addGame: (game: CollectionGame) => addGame(id, game),
    removeGame: (title: string) => removeGame(id, title),
  }
}

// The "add games" search. Separate, so it starts empty each time its popup opens.
export function useSearchToAdd() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<UnifiedGame[]>([])
  const [searching, setSearching] = useState(false)

  const run = async () => {
    if (searching || !query.trim() || !window.api) return
    setSearching(true)
    try {
      setResults(deduplicateLocal(await window.api.search(query)))
    } catch { /* */ }
    setSearching(false)
  }

  return { query, set: setQuery, run, results, searching }
}
