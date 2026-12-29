import { useState } from 'react'
import { Button, Dialog } from '../../ui'
import { useCollections, type CollectionGame } from '../../hooks/useCollections'
import { Dot } from '../shared/Dot'
import { useReturnFocus } from '../shared/useReturnFocus'
import { NameForm } from './NameForm'

function List({ game, onClose }: { game: CollectionGame; onClose: () => void }) {
  const { collections, collectionsFor, addGame, removeGame, create } = useCollections()
  const [naming, setNaming] = useState<boolean | null>(null) // false = just closed, so focus returns to its button
  const memberOf = collectionsFor(game.title)
  useReturnFocus()

  const handleNew = (name?: string) => {
    setNaming(false)
    if (name) addGame(create(name), game)
  }

  return (
    <Dialog label="Collections" onClose={onClose}>
      <div className="p-collection-menu-list flex flex-col gap-2">
        <h2>Collections</h2>
        {collections.map(c => {
          const member = memberOf.includes(c.id)
          return (
            <button key={c.id} type="button" aria-pressed={member} onClick={() => member ? removeGame(c.id, game.title) : addGame(c.id, game)} className="ui-row p-collection w-full text-left">
              <Dot color={c.color} />
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              {member && <span>✓</span>}
            </button>
          )
        })}
        {collections.length === 0 && <p>No collections yet.</p>}
        {naming
          ? <NameForm action="Create" onDone={handleNew} />
          : <Button icon="plus" autoFocus={naming === false} onClick={() => setNaming(true)}>New collection</Button>}
        <Button kind="quiet" onClick={onClose}>Close</Button>
      </div>
    </Dialog>
  )
}

export function CollectionMenu({ game }: { game: CollectionGame }) {
  const { collectionsFor } = useCollections()
  const [open, setOpen] = useState(false)
  const n = collectionsFor(game.title).length
  return (
    <span className="p-collection-menu">
      <Button size="small" icon={n ? undefined : 'plus'} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {n ? `In ${n} collection${n > 1 ? 's' : ''}` : 'Collection'}
      </Button>
      {open && <List game={game} onClose={() => setOpen(false)} />}
    </span>
  )
}
