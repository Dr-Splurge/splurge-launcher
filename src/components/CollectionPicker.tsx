import { useState } from 'react'
import { useCollections, type CollectionGame } from '../hooks/useCollections'

// Inline name box (Electron has no prompt()). Enter confirms, Escape or B cancels; the controller stays inside it.
export function NameInput({ initial = '', action, onDone }: { initial?: string; action: string; onDone: (name?: string) => void }) {
  const [value, setValue] = useState(initial)
  const confirm = () => { if (value.trim()) onDone(value.trim()) }
  return (
    <div data-gamepad-trap className="flex flex-wrap gap-2"
      onKeyDown={e => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return
        e.stopPropagation()
        if (e.key === 'Escape') onDone()
        // Enter on the Cancel button must still cancel.
        else if (e.target instanceof HTMLInputElement) { e.preventDefault(); confirm() }
      }}>
      <input autoFocus value={value} onChange={e => setValue(e.target.value)} placeholder="Collection name"
        className="w-full min-w-0 bg-surface border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder-muted focus:border-accent" />
      <button onClick={confirm} className="px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-sm font-semibold text-white">{action}</button>
      <button onClick={() => onDone()} className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-gray-300">Cancel</button>
    </div>
  )
}

interface Props {
  game: CollectionGame
}

export function CollectionPicker({ game }: Props) {
  const { collections, collectionsFor, addGame, removeGame, create } = useCollections()
  const [open, setOpen] = useState<boolean | null>(null)
  const [naming, setNaming] = useState<boolean | null>(null) // false = just closed, so focus returns to its button
  const memberOf = collectionsFor(game.title)

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} autoFocus={open === false}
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

  const handleNew = (name?: string) => {
    setNaming(false)
    if (name) addGame(create(name), game)
  }

  return (
    <div data-gamepad-trap className="relative inline-block"
      onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); setNaming(null) } }}>
      <button autoFocus onClick={() => setOpen(false)}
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
        {naming ? (
          <div className="px-3 py-2 border-t border-white/10"><NameInput action="Create" onDone={handleNew} /></div>
        ) : (
          <button onClick={() => setNaming(true)} autoFocus={naming === false}
            className="w-full px-3 py-2 text-left text-sm text-accent hover:bg-white/5 border-t border-white/10 transition-colors">
            + New collection
          </button>
        )}
      </div>
    </div>
  )
}
