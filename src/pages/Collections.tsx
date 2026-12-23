import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { GameTile } from '../components/GameTile'
import { NameInput } from '../components/CollectionPicker'
import { useCollections, type Collection, type CollectionGame } from '../hooks/useCollections'
import { useFavorites } from '../hooks/useFavorites'
import type { UnifiedGame } from '../types'
import { deduplicateLocal } from '../utils/dedup'

function AddGameModal({ collection, onClose }: { collection: Collection; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<UnifiedGame[]>([])
  const [searching, setSearching] = useState(false)
  const { addGame } = useCollections()
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  const search = async () => {
    if (!query.trim() || !window.api) return
    setSearching(true)
    try {
      setResults(deduplicateLocal(await window.api.search(query)))
    } catch { /* */ }
    setSearching(false)
  }

  const existing = new Set(collection.games.map(g => g.title))

  return (
    <div data-gamepad-trap className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={onClose}
      onKeyDown={e => e.key === 'Escape' && onClose()}>
      <div tabIndex={-1} className="bg-surface-dark border border-white/10 rounded-xl p-6 w-full max-w-lg max-h-[80vh] flex flex-col outline-none" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-white mb-4">Add games to "{collection.name}"</h3>
        <div className="flex gap-2 mb-4">
          <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && search()}
            placeholder="Search for a game…"
            className="flex-1 bg-surface border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder-muted" />
          <button onClick={() => !searching && search()} aria-disabled={searching}
            className="px-4 py-2 bg-accent hover:bg-accent-hover rounded-lg text-sm font-semibold aria-disabled:opacity-50">
            {searching ? '…' : 'Search'}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-1">
          {/* aria-disabled, not disabled: a disabled button drops focus, and the controller would leave the popup.
              Adding a game twice does nothing (addGame skips it). */}
          {results.map(g => (
            <button key={g.id} aria-disabled={existing.has(g.title)}
              onClick={() => addGame(collection.id, { title: g.title, cover_url: g.cover_url, unified_id: g.id })}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${
                existing.has(g.title) ? 'opacity-40' : 'hover:bg-white/5'
              }`}>
              {g.cover_url && <img src={g.cover_url} alt="" className="w-8 h-10 object-cover rounded" />}
              <div className="min-w-0">
                <p className="text-sm text-white truncate">{g.title}</p>
                <p className="text-xs text-muted">{g.sources.map(s => s.site).join(', ')}</p>
              </div>
              {existing.has(g.title) ? <span className="ml-auto text-xs text-muted">Added</span>
                : <span className="ml-auto text-xs text-accent">+ Add</span>}
            </button>
          ))}
        </div>
        <button onClick={onClose} className="mt-4 w-full py-2 rounded-lg bg-white/5 text-gray-300 hover:bg-white/10 text-sm">Done</button>
      </div>
    </div>
  )
}

function CollectionView({ collection }: { collection: Collection }) {
  const navigate = useNavigate()
  const { isFav, toggle } = useFavorites()
  const { removeGame, rename, setColor, remove, COLORS } = useCollections()
  const [editing, setEditing] = useState<boolean | null>(null) // false = just closed, so focus returns to its button
  const [showAdd, setShowAdd] = useState<boolean | null>(null)
  // This button stays mounted behind the popup, so autoFocus can't bring focus back to it.
  const addButton = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (showAdd === false) addButton.current?.focus() }, [showAdd])
  const [showColors, setShowColors] = useState(false)
  const [armed, setArmed] = useState(false)
  const [covers, setCovers] = useState<Record<string, string>>({})

  useEffect(() => {
    const need = collection.games.slice(0, 40).map(g => g.title)
    if (need.length && window.api) window.api.batchGetCovers(need).then(setCovers).catch(() => {})
  }, [collection.games.length])

  const save = (name?: string) => {
    if (name) rename(collection.id, name)
    setEditing(false)
  }

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <button className="w-4 h-4 rounded-full shrink-0" style={{ background: collection.color }}
          onClick={() => setShowColors(!showColors)} title="Change color" aria-label="Change color" />
        {editing ? (
          <div className="w-72"><NameInput initial={collection.name} action="Save" onDone={save} /></div>
        ) : (
          <h2 className="text-2xl font-bold text-white">
            <button onClick={() => setEditing(true)} autoFocus={editing === false} title="Rename">{collection.name}</button>
          </h2>
        )}
        <span className="text-sm text-muted">{collection.games.length} game{collection.games.length !== 1 ? 's' : ''}</span>
        <div className="ml-auto flex gap-2">
          <button onClick={() => setShowAdd(true)} ref={addButton}
            className="px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-sm font-semibold transition-colors">
            + Add Games
          </button>
          <button onClick={() => {
              if (armed) return remove(collection.id)
              setArmed(true)
              setTimeout(() => setArmed(false), 5000)
            }}
            className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${armed ? 'bg-red-600 text-white' : 'bg-white/5 hover:bg-red-500/30 text-gray-300 hover:text-red-300'}`}>
            {armed ? 'Press again to delete' : 'Delete'}
          </button>
        </div>
      </div>

      {showColors && (
        <div className="flex gap-2 mb-4">
          {COLORS.map(c => (
            <button key={c} onClick={() => { setColor(collection.id, c); setShowColors(false) }}
              className={`w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 ${c === collection.color ? 'border-white scale-110' : 'border-transparent'}`}
              style={{ background: c }} aria-label={`Color ${c}`} />
          ))}
        </div>
      )}

      {collection.games.length === 0 ? (
        <p className="text-muted text-sm">No games yet. Click "Add Games" to search and add some.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-6">
          {collection.games.map(g => (
            <div key={g.title} className="relative group/card">
              <GameTile title={g.title} cover={covers[g.title] || g.cover_url || null}
                onClick={() => g.unified_id ? navigate(`/unified/${g.unified_id}?title=${encodeURIComponent(g.title)}`) : g.game_id ? navigate(`/game/${g.game_id}`) : undefined}
                favorited={isFav(g.title)}
                onFavorite={() => toggle({ title: g.title, cover_url: g.cover_url, unified_id: g.unified_id, game_id: g.game_id })} />
              <button onClick={() => removeGame(collection.id, g.title)}
                className="absolute top-2 left-2 w-7 h-7 flex items-center justify-center rounded-full bg-black/60 text-white/70 opacity-0 group-hover/card:opacity-100 focus:opacity-100 hover:bg-red-500 hover:text-white transition-all text-xs"
                title="Remove from collection">
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {showAdd && <AddGameModal collection={collection} onClose={() => setShowAdd(false)} />}
    </div>
  )
}

export default function Collections() {
  const { collections, create } = useCollections()
  const [params, setParams] = useSearchParams()
  const activeId = params.get('id')
  const active = collections.find(c => c.id === activeId)
  const [naming, setNaming] = useState<boolean | null>(null)

  const newCollection = (name?: string) => {
    setNaming(false)
    if (name) setParams({ id: create(name) })
  }

  if (active) return <CollectionView collection={active} />

  return (
    <div>
      <div className="flex items-center gap-4 mb-6">
        <h1 className="text-3xl font-bold text-white">Collections</h1>
        {naming ? (
          <div className="w-72"><NameInput action="Create" onDone={newCollection} /></div>
        ) : (
          <button onClick={() => setNaming(true)} autoFocus={naming === false}
            className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover font-semibold text-sm transition-colors">
            + New Collection
          </button>
        )}
      </div>

      {collections.length === 0 ? (
        <p className="text-muted">No collections yet. Create one to organize your games into custom groups.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-5">
          {collections.map(col => (
            <button key={col.id} onClick={() => setParams({ id: col.id })}
              className="text-left p-5 rounded-xl border border-white/10 bg-surface/50 hover:bg-surface-light transition-colors group">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-4 h-4 rounded-full shrink-0" style={{ background: col.color }} />
                <h3 className="text-lg font-semibold text-white truncate group-hover:text-accent transition-colors">{col.name}</h3>
              </div>
              <p className="text-sm text-muted mb-3">{col.games.length} game{col.games.length !== 1 ? 's' : ''}</p>
              {col.games.length > 0 && (
                <div className="flex -space-x-2">
                  {col.games.slice(0, 5).map(g => (
                    g.cover_url ? (
                      <img key={g.title} src={g.cover_url} alt="" className="w-8 h-10 object-cover rounded border border-surface-dark" />
                    ) : (
                      <div key={g.title} className="w-8 h-10 rounded border border-surface-dark bg-surface-light flex items-center justify-center text-[0.5rem] text-muted">{g.title[0]}</div>
                    )
                  ))}
                  {col.games.length > 5 && <div className="w-8 h-10 rounded border border-surface-dark bg-surface-light flex items-center justify-center text-xs text-muted">+{col.games.length - 5}</div>}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
