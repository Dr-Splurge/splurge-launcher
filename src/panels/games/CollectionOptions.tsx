import { useState } from 'react'
import { Button } from '../../ui'
import type { Collection } from '../../hooks/useCollections'
import { useCollection } from '../../core/useCollection'
import { Dot } from '../shared/Dot'
import { AddGames } from './AddGames'
import { NameForm } from './NameForm'

// Colour, name, adding and deleting. Give it key={collection.id}.
export function CollectionOptions({ collection }: { collection: Collection }) {
  const { colors, armed, rename, setColor, remove } = useCollection(collection.id)
  const [editing, setEditing] = useState<boolean | null>(null) // false = just closed, so focus returns to its button
  const [showAdd, setShowAdd] = useState(false)
  const [showColors, setShowColors] = useState(false)
  const n = collection.games.length
  return (
    <div className="p-collection-options flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button title="Change color" aria-label="Change color" aria-expanded={showColors} onClick={() => setShowColors(!showColors)}><Dot color={collection.color} /></Button>
        {editing
          ? <NameForm initial={collection.name} action="Save" onDone={name => { if (name) rename(name); setEditing(false) }} />
          : <Button kind="quiet" icon="edit" title="Rename" autoFocus={editing === false} onClick={() => setEditing(true)}>{collection.name}</Button>}
        <span>{n} game{n !== 1 ? 's' : ''}</span>
        <Button icon="plus" onClick={() => setShowAdd(true)}>Add Games</Button>
        <Button kind={armed ? 'danger' : 'plain'} onClick={remove}>{armed ? 'Press again to delete' : 'Delete'}</Button>
      </div>
      {showColors && (
        <div className="flex flex-wrap gap-2">
          {colors.map(c => <Button key={c} size="small" aria-label={`Color ${c}`} aria-pressed={c === collection.color} onClick={() => { setColor(c); setShowColors(false) }}><Dot color={c} /></Button>)}
        </div>
      )}
      {showAdd && <AddGames collection={collection} onClose={() => setShowAdd(false)} />}
    </div>
  )
}
