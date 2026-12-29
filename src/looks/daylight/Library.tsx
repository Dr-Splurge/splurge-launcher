import type { CSSProperties } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useBackdrop } from '../../core/backdrop'
import { useCollection } from '../../core/useCollection'
import { useLibrary } from '../../core/useLibrary'
import { useCollections } from '../../hooks/useCollections'
import { useFavorites } from '../../hooks/useFavorites'
import { useRemembered } from '../../hooks/usePageMemory'
import { CollectionMenu, CollectionOptions } from '../../panels/games'
import { askText } from '../../recomps/actions'
import { Button, CoverTile, Empty, Field, Icon, IconButton, Skeleton, Tabs } from '../../ui'
import { ago, FavButton, RowButton, Thumb } from './common'
import { GameDetail } from './Game'

type Lib = ReturnType<typeof useLibrary>
type Item = Lib['items'][number]
const keyOf = (i: Item) => i.game_id || i.unified_id || i.title

// A new key on every visit, so uninstalling from the pane reloads the list.
export function Library() {
  const { key } = useLocation()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const id = params.get('id')
  if (pathname === '/collections' && !id) return <CollectionList />
  return <Split key={key} route={pathname === '/collections' ? id! : pathname === '/favorites' ? 'favorites' : null} />
}

function Split({ route }: { route: string | null }) {
  const navigate = useNavigate()
  const [tab, setTab] = useRemembered('tab', 'all')
  const view = route || tab
  const all = useLibrary('all')
  const lib = useLibrary(view)
  const col = useCollection(view)
  const { favorites } = useFavorites()
  const [grid, setGrid] = useRemembered('grid', false)
  const [finding, setFinding] = useRemembered('finding', false)
  const [picked, setPicked] = useRemembered('picked', '')

  const isList = !!col.collection
  // A saved store entry stays a store entry, even with a local game of the same name.
  const game = (i: Item) => i.unified_id ? undefined : all.games.find(g => i.game_id ? g.id === i.game_id : g.title === i.title)
  const at = lib.items.find(i => keyOf(i) === picked) || lib.items[0]
  const sel = at && keyOf(at)
  const open = (i: Item) => { const g = game(i); g ? navigate(`/game/${g.id}`) : lib.open(i) }
  const pick = (i: Item) => keyOf(i) === sel ? open(i) : setPicked(keyOf(i))
  const cover = (i: Item) => col.covers[i.title] || i.cover_url
  useBackdrop('games', at && cover(at))

  const sortBy = (by: 'name' | 'lastPlayed' | 'added', label: string) => (
    <button type="button" aria-pressed={lib.sort.by === by} onClick={() => lib.sort.set(by, lib.sort.by === by ? (lib.sort.dir === 1 ? -1 : 1) : by === 'name' ? 1 : -1)}>
      {label}{lib.sort.by === by && <Icon name={lib.sort.dir === 1 ? 'chevronUp' : 'chevronDown'} />}
    </button>
  )

  const emptyWith = (title: string, text: string, action: string, run: () => void) =>
    <Empty title={title}>{text}<br /><Button onClick={run}>{action}</Button></Empty>
  const empty = lib.search ? emptyWith('No match', `Nothing here is called "${lib.search}".`, 'Clear search', () => lib.setSearch(''))
    : view === 'favorites' ? emptyWith('No favorites yet', 'Press the heart on a game (X on a controller, F on a keyboard) to keep it here.', 'Browse games', () => navigate('/browse'))
      : isList ? <Empty title="This list is empty">Add the games you want to keep together with Add Games above.</Empty>
        : emptyWith('Your library is empty', 'Games you download appear here.', 'Browse games', () => navigate('/browse'))

  if (route && route !== 'favorites' && !col.collection) return <Navigate to="/collections" replace />

  return (
    <div className="dl-split">
      <div className="dl-list-col" data-sort={lib.sort.by}>
        <div className="dl-list-head">
          <div className="dl-top">
            <h1 title={col.collection?.name}>{col.collection?.name || (view === 'favorites' && route ? 'Favorites' : 'Library')}</h1>
            {!route && <IconButton icon="collection" label="Your collections" onClick={() => navigate('/collections')} />}
            <IconButton icon="search" label="Search your library" onClick={() => { if (finding) lib.setSearch(''); setFinding(!finding) }} />
            <IconButton icon={grid ? 'list' : 'grid'} label={grid ? 'List view' : 'Grid view'} onClick={() => setGrid(!grid)} />
          </div>
          {finding && <Field icon="search" autoFocus placeholder="Search your library" aria-label="Search your library" value={lib.search} onChange={e => lib.setSearch(e.target.value)} />}
          {col.collection && <CollectionOptions key={col.collection.id} collection={col.collection} />}
          {!route && <Tabs items={[
            { id: 'all', label: `All ${all.games.length}` },
            { id: 'installed', label: `Installed ${all.games.filter(g => g.exe_path).length}` },
            { id: 'favorites', label: `Favorites ${favorites.length}` },
          ]} at={tab} set={setTab} />}
          {!grid && lib.items.length > 0 && <div className="dl-cols">{sortBy('name', 'Name')}{sortBy('lastPlayed', 'Last played')}{sortBy('added', 'Added')}</div>}
        </div>
        <div className="dl-list" data-grid={grid || undefined}>
          {lib.loading ? <Skeleton shape="row" count={6} />
            : !lib.items.length ? empty
              : grid ? lib.items.map(i => (
                <CoverTile key={keyOf(i)} title={i.title} cover={<Thumb title={i.title} url={cover(i)} />} fav={lib.isFav(i.title)} onFav={() => lib.toggleFav(i)}
                  selected={keyOf(i) === sel} data-autofocus={keyOf(i) === sel || undefined} onOpen={() => pick(i)} />
              )) : lib.items.map(i => {
                const g = game(i)
                return (
                  <RowButton key={keyOf(i)} className="dl-row" title={i.title} fav={lib.isFav(i.title)} onFav={() => lib.toggleFav(i)}
                    aria-current={keyOf(i) === sel || undefined} data-autofocus={keyOf(i) === sel || undefined} onClick={() => pick(i)}>
                    <Thumb title={i.title} url={cover(i)} className="dl-thumb" />
                    <span className="dl-what"><b>{i.title}</b><span>{g ? (g.exe_path ? g.source_site || 'Added by you' : 'Not set up') : 'Not installed'}</span></span>
                    <span className="dl-played">{ago(g?.last_played)}</span>
                    <span className="dl-added">{ago(g?.added_at || i.added)}</span>
                  </RowButton>
                )
              })}
        </div>
      </div>
      <div className="dl-pane">
        {!at ? <Empty title="Nothing to show yet">The game you pick on the left shows here.</Empty> : <>
          {isList && <Button kind="quiet" size="small" icon="close" className="dl-unlist" onClick={() => col.removeGame(at.title)}>Remove from this list</Button>}
          {game(at)?.exe_path ? <GameDetail key={game(at)!.id} id={game(at)!.id} /> : (
            <div className="dl-detail">
              <Thumb key={sel} title={at.title} url={cover(at)} shape="wide" className="dl-art" />
              <h2 title={at.title}>{at.title}</h2>
              <p>{game(at) ? 'Not set up yet' : 'Not installed'}</p>
              <div className="dl-actions">
                <Button kind="main" onClick={() => open(at)}>{game(at) ? 'Set up game' : 'View game'}</Button>
                <FavButton fav={lib.isFav(at.title)} toggle={() => lib.toggleFav(at)} />
                <CollectionMenu key={sel} game={{ title: at.title, cover_url: at.cover_url, unified_id: at.unified_id, game_id: at.game_id }} />
              </div>
            </div>
          )}
        </>}
      </div>
    </div>
  )
}

function CollectionList() {
  const navigate = useNavigate()
  const { collections, create } = useCollections()
  const add = async () => {
    const name = await askText('New collection', 'Name')
    if (name) navigate(`/collections?id=${create(name)}`)
  }
  return (
    <div className="dl-page">
      <div className="dl-head"><div><h1>Collections</h1></div><Button icon="plus" onClick={add}>New collection</Button></div>
      {!collections.length ? <Empty title="No collections yet">Add the games you want to keep together.</Empty> : (
        <div className="dl-cards">
          {collections.map(c => (
            <button key={c.id} type="button" title={c.name} onClick={() => navigate(`/collections?id=${c.id}`)}>
              <span className="dl-stack">{c.games.slice(0, 5).map(g => <Thumb key={g.title} title={g.title} url={g.cover_url} />)}{c.games.length > 5 && <span className="dl-over">+{c.games.length - 5}</span>}</span>
              <span className="dl-card-name"><span className="dl-dot" style={{ '--dot': c.color } as CSSProperties} /><b>{c.name}</b></span>
              <span>{c.games.length} {c.games.length === 1 ? 'game' : 'games'}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
