import type { CSSProperties } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Empty, IconButton, Switch } from '../../ui'
import { useLibrary, type LibraryItem } from '../../core/useLibrary'
import { useCollections } from '../../hooks/useCollections'
import { useRemembered, useRememberedScroll } from '../../hooks/usePageMemory'
import { CollectionOptions, NameForm } from '../../panels/games'
import { Dot } from '../../panels/shared/Dot'
import { Art, GameCard, Loading, useFlag } from './common'
import { ago, byRecency } from './Home'

type Slot = [col: number, row: number, w: number, h: number]
const XL: Slot = [1, 1, 3, 3], XL2: Slot = [4, 1, 3, 3], L1: Slot = [4, 1, 2, 2], L2: Slot = [6, 1, 2, 2]
const row3 = (n: number) => [4, 5, 6, 7, 8].slice(0, n).map((c): Slot => [c, 3, 1, 1])
// Eight columns. Up to nine games have their own layouts: the slots, then the one block that takes the rest.
const SMALL: [Slot[], Slot | null][] = [
  [[XL], [4, 1, 5, 3]],
  [[XL, XL2], [7, 1, 2, 3]],
  [[XL, XL2, [7, 1, 2, 2]], [7, 3, 2, 1]],
  [[XL, XL2, [7, 1, 1, 1], [8, 1, 1, 1]], [7, 2, 2, 2]],
  ...[0, 1, 2, 3, 4].map((n): [Slot[], Slot | null] => [[XL, L1, L2, [8, 1, 1, 1], [8, 2, 1, 1], ...row3(n)], n < 5 ? [4 + n, 3, 5 - n, 1] : null]),
]
const TEN: Slot[] = [XL, L1, L2, [8, 1, 1, 1], [8, 2, 1, 1], ...row3(5)]
export const area = ([c, r, w, h]: Slot): CSSProperties => ({ gridColumn: `${c} / span ${w}`, gridRow: `${r} / span ${h}` })
const restArea = (n: number, row: number | 'auto'): CSSProperties | null => {
  const span = (8 - (n % 8)) % 8
  return span ? { gridColumn: `${9 - span} / span ${span}`, gridRow: row } : null
}

export function layout(n: number, same: boolean) {
  if (same) return { slots: [] as Slot[], rest: restArea(n, 'auto') }
  if (n < 10) { const [slots, rest] = SMALL[n - 1]; return { slots, rest: rest && area(rest) } }
  return { slots: TEN, rest: restArea(n - 10, 4 + Math.floor((n - 10) / 8)) }
}

function Wall({ items, lib, same, onRemove }: { items: LibraryItem[]; lib: ReturnType<typeof useLibrary>; same: boolean; onRemove?: (title: string) => void }) {
  const navigate = useNavigate()
  const { slots, rest } = layout(items.length, same)
  return (
    <div className="ht-wall">
      {items.map((g, i) => {
        const slot = slots[i]
        return (
          <div key={g.game_id || g.unified_id || g.title} className="ht-cell" data-size={slot ? (slot[2] > 2 ? 'xl' : slot[2] > 1 ? 'l' : 's') : 's'} style={slot && area(slot)}>
            <GameCard title={g.title} cover={g.cover_url} sub={slot && slot[2] > 1 ? (g.lastPlayed ? ago(g.lastPlayed) : g.source) : undefined}
              fav={lib.isFav(g.title)} onFav={() => lib.toggleFav(g)} onOpen={() => lib.open(g)} />
            {onRemove && <IconButton className="ht-remove" icon="close" label={`Remove ${g.title} from this collection`} onClick={() => onRemove(g.title)} />}
          </div>
        )
      })}
      {rest && (
        <div className="ht-rest" style={rest}>
          <strong>{items.length} {items.length === 1 ? 'game' : 'games'}</strong>
          <Button size="small" onClick={() => navigate('/browse')}>Browse games</Button>
        </div>
      )}
    </div>
  )
}

export function Library() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const view = pathname === '/favorites' ? 'favorites' : pathname === '/collections' ? 'collections' : 'all'
  const id = view === 'collections' ? params.get('id') : null
  return <View key={id || view} view={view} id={id} />
}

function View({ view, id }: { view: 'all' | 'favorites' | 'collections'; id: string | null }) {
  const navigate = useNavigate()
  const { collections, create, removeGame } = useCollections()
  const collection = collections.find(c => c.id === id)
  const lib = useLibrary(collection ? collection.id : view === 'collections' ? 'all' : view)
  const [same, setSame] = useRemembered('ht-same-size', false)
  const [naming, askName, stopNaming] = useFlag()
  useRememberedScroll(!lib.loading)

  const items = view === 'all' ? byRecency(lib.items) : lib.items
  const list = view === 'collections' && !collection
  const loading = view === 'all' && lib.loading

  return (
    <div className="ht-screen ht-library">
      <div className="ht-head">
        <nav className="ui-segmented" aria-label="Library views">
          {([['all', 'Library', '/library'], ['favorites', 'Favorites', '/favorites'], ['collections', 'Collections', '/collections']] as const).map(([v, label, to]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => navigate(to)}>{label}{v === 'collections' && collections.length > 0 && ` (${collections.length})`}</button>
          ))}
        </nav>
        <span className="ht-grow" />
        {list && (naming
          ? <NameForm action="Create" onDone={name => { stopNaming(); if (name) navigate(`/collections?id=${create(name)}`) }} />
          : <Button kind="quiet" icon="plus" onClick={askName}>New collection</Button>)}
        {!list && items.length > 0 && <Switch label="Same size" on={same} set={setSame} />}
      </div>
      {collection && <CollectionOptions key={collection.id} collection={collection} />}

      {loading ? <Loading n={16} />
        : list ? (collections.length === 0
          ? <Empty title="No collections yet"><p>Create one to organize your games into custom groups.</p></Empty>
          : <div className="ht-collections">
            {collections.map(c => (
              <button key={c.id} type="button" className="ht-collection" onClick={() => navigate(`/collections?id=${c.id}`)}>
                <span><Dot color={c.color} /><strong title={c.name}>{c.name}</strong></span>
                <span>{c.games.length} {c.games.length === 1 ? 'game' : 'games'}</span>
                <span className="ht-thumbs">
                  {c.games.slice(0, 5).map(g => <Art key={g.title} title={g.title} cover={g.cover_url} />)}
                  {c.games.length > 5 && <b>+{c.games.length - 5}</b>}
                </span>
              </button>
            ))}
          </div>)
        : items.length ? <Wall items={items} lib={lib} same={same} onRemove={collection ? t => removeGame(collection.id, t) : undefined} />
        : view === 'favorites' ? (
          <Empty title="No favorites yet">
            <p>Press the heart on any game (X on a controller, F on a keyboard) to save it here</p>
            <Button kind="main" onClick={() => navigate('/browse')}>Browse games</Button>
          </Empty>
        ) : collection ? <Empty title="No games yet"><p>Use Add Games to search and add some.</p></Empty>
        : (
          <Empty title="Your library is empty">
            <p>Search for games to start building your collection</p>
            <Button kind="main" onClick={() => navigate('/browse')}>Browse games</Button>
          </Empty>
        )}
    </div>
  )
}
