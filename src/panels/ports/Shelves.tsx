import { setDiscover, useStore } from '../../recomps/store'
import { orderShelves } from '../../recomps/discover'
import { Sheet } from '../../recomps/actions'
import { Button, IconButton } from '../../ui'
import { move } from './Playlists'
import { Toggle } from './menus'

export function Shelves({ done }: { done: () => void }) {
  const ui = useStore(s => s.discover!)
  const list = orderShelves(ui.order), ids = list.map(s => s.id)
  return (
    <Sheet title="Shelves" actions={<><Button onClick={() => setDiscover({ order: [], off: [] })}>Reset</Button><Button kind="main" onClick={done}>Done</Button></>}>
      {list.map((s, i) => {
        const on = !ui.off.includes(s.id)
        return (
          <div key={s.id} className="p-shelves flex items-center gap-2">
            <span className={`flex-1 ${on ? '' : 'ui-row-note'}`}>{s.title}</span>
            <Toggle on={on} aria-label={`Show ${s.title}`} onClick={() => setDiscover({ off: on ? [...ui.off, s.id] : ui.off.filter(x => x !== s.id) })}>{on ? 'Shown' : 'Hidden'}</Toggle>
            <Button size="small" aria-label={`Move ${s.title} up`} aria-disabled={!i} onClick={() => setDiscover({ order: move(ids, s.id, i - 1) })}>↑</Button>
            <Button size="small" aria-label={`Move ${s.title} down`} aria-disabled={i === list.length - 1} onClick={() => setDiscover({ order: move(ids, s.id, i + 1) })}>↓</Button>
          </div>
        )
      })}
    </Sheet>
  )
}
