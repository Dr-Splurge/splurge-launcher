import { Button, Dialog, Field } from '../../ui'
import { useCollections, type Collection } from '../../hooks/useCollections'
import { useSearchToAdd } from '../../core/useCollection'
import { useReturnFocus } from '../shared/useReturnFocus'

export function AddGames({ collection, onClose }: { collection: Collection; onClose: () => void }) {
  const { query, set, run, results, searching } = useSearchToAdd()
  const { addGame, collectionsFor } = useCollections()
  useReturnFocus()
  return (
    <Dialog wide label="Add games" onClose={onClose}>
      <div className="p-add-games flex flex-col gap-3">
        <h2>Add games to "{collection.name}"</h2>
        <div className="flex gap-2">
          <Field icon="search" className="flex-1" data-autofocus value={query} onChange={e => set(e.target.value)} onKeyDown={e => e.key === 'Enter' && run()}
            placeholder="Search for a game…" aria-label="Search for a game" />
          {/* aria-disabled, not disabled: the focus stays in the popup. */}
          <Button kind="main" aria-disabled={searching} onClick={run}>{searching ? '…' : 'Search'}</Button>
        </div>
        <div className="flex flex-col">
          {results.map(g => {
            const added = collectionsFor(g.title).includes(collection.id)
            return (
              <button key={g.id} type="button" aria-disabled={added} className="ui-row p-add-game w-full text-left"
                onClick={() => { if (!added) addGame(collection.id, { title: g.title, cover_url: g.cover_url, unified_id: g.id }) }}>
                {g.cover_url ? <img src={g.cover_url} alt="" className="h-12 w-9 shrink-0 object-cover" /> : <span className="h-12 w-9 shrink-0" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{g.title}</span>
                  <span className="block truncate">{g.sources.map(s => s.site).join(', ')}</span>
                </span>
                <span>{added ? 'Added' : '+ Add'}</span>
              </button>
            )
          })}
        </div>
        <Button onClick={onClose}>Done</Button>
      </div>
    </Dialog>
  )
}
