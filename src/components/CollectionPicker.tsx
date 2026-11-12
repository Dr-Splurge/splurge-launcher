import { useState } from 'react'
import { useCollections, type CollectionGame } from '../hooks/useCollections'

interface Props {
  game: CollectionGame
}

export function CollectionPicker({ game }: Props) {
  const { collections, collectionsFor, addGame, removeGame, create } = useCollections()
  const [open, setOpen] = useState(false)
  const memberOf = collectionsFor(game.title)

  if (!open) {
    return (
      <button onClick={() => setOpen(true)}
        className={`px-3 py-1 rounded-full text-xs transition-colors ${
          memberOf.length > 0
            ? 'bg-accent/20 text-accent hover:bg-accent/30'
            : 'bg-surface text-gray-300 hover:bg-surface-light'
        }`}>
        {memberOf.length > 0 ? `In ${memberOf.length} collection${memberOf.length > 1 ? 's' : ''}` : '+ Collection'}
      </button>
    )
  }

  const toggle = (id: string) => {
    if (memberOf.includes(id)) removeGame(id, game.title)
    else addGame(id, game)
  }

  const handleNew = () => {
    const name = prompt('New collection name:')
    if (!name?.trim()) return
    const id = create(name.trim())
    addGame(id, game)
  }

  return (
    <div className="relative inline-block">
      <button onClick={() => setOpen(false)}
        className="px-3 py-1 rounded-full text-xs bg-accent text-white">
        Collections ✕
      </button>
      <div className="absolute top-full left-0 mt-1 w-56 bg-surface-dark border border-white/10 rounded-lg shadow-xl z-30 py-1">
        {collections.map(c => (
          <button key={c.id} onClick={() => toggle(c.id)}
            className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-white/5 transition-colors">
            <div className="w-3 h-3 rounded-full shrink-0" style={{ background: c.color }} />
            <span className="flex-1 truncate text-white">{c.name}</span>
            {memberOf.includes(c.id) && <span className="text-accent text-xs">✓</span>}
          </button>
        ))}
        {collections.length === 0 && <p className="px-3 py-2 text-xs text-muted">No collections yet.</p>}
        <button onClick={handleNew}
          className="w-full px-3 py-2 text-left text-sm text-accent hover:bg-white/5 border-t border-white/10 transition-colors">
          + New collection
        </button>
      </div>
    </div>
  )
}
