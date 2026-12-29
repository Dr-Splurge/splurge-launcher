// The TV tabs: Home, All and consoles, Playlists, Discover, Downloads.
import { type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ask, play, Sheet } from '../actions'
import { useLook } from '../../looks/look'
import { Button, Empty, Failed, Spinner } from '../../ui'
import { orderShelves, type Shelf } from '../discover'
import { About, appItem, compact, entryItem, Grid, pageOf, Row, tiny } from './tiles'
import type { AppQuery, Facets } from '../types'
import { catalogSorts, kept, useTvDiscover, useTvHome, useTvLibrary, useTvPlaylists, useTvResults, useTvShelf } from '../../core/tv/pages'

export function Home() {
  const { library, loaded, setFocused, scroller, shown, current, entry } = useTvHome()
  const navigate = useNavigate()
  const blocks = useLook().look === 'hattrick'
  if (!shown.length) return loaded ? <div className="tv-pad"><Empty title="Nothing here yet"><p>Open Discover to find something to play.</p><Button kind="main" onClick={() => navigate('/recomps/tv/discover')}>Open Discover</Button></Empty></div> : <Spinner />
  return (
    <>
      {!tiny() && <About className="tv-hero" item={current}>
        {blocks && current && (current.entry?.installed && !current.entry.running && !current.entry.missing
          ? <Button kind="main" icon="play" className="tv-go" onClick={() => play(current.entry!.key)}>Play</Button>
          : <Button kind="main" className="tv-go" onClick={() => navigate(pageOf(current))}>Open</Button>)}
      </About>}
      <div ref={scroller} className="tv-scroll tv-rows">
        {shown.map(([id, title, items]) => <Row key={id} id={id} title={title} items={items} onFocus={setFocused} wide={blocks || compact()} />)}
      </div>
    </>
  )
}

export function LibraryGrid() {
  const { id, library, sort, list } = useTvLibrary()
  if (!list.length) return <div className="tv-pad"><Empty title="Nothing here yet"><p>Apps you add from Discover show up here.</p></Empty></div>
  return <Grid key={sort} id={`library-${sort}`} items={list.map(entryItem)} letters={sort === 'name'} />
}

export function Playlists() {
  const { playlists, library, rows } = useTvPlaylists()
  if (!rows.length) return <div className="tv-pad"><Empty title="No playlists yet"><p>Choose Playlists on an app to start one.</p></Empty></div>
  return (
    <div className="tv-scroll">
      {rows.map(({ p, items }) => items.length
        ? <Row key={p.id} id={p.id} title={p.name} items={items} />
        : <section key={p.id}><h2 className="tv-h2">{p.name}</h2><p className="tv-h2 tv-soft">Empty.</p></section>)}
    </div>
  )
}

// A shelf is only asked for once it is nearly on screen.
function TvShelf({ shelf, scroller }: { shelf: Shelf; scroller: React.RefObject<HTMLDivElement> }) {
  const { box, library, apps } = useTvShelf(shelf, scroller)
  return (
    <div ref={box} className="tv-shelf">
      {apps.length > 0 && <Row id={shelf.id} title={shelf.title} items={apps.map(a => appItem(a, library))} />}
    </div>
  )
}

function Results({ query, byRelease }: { query: AppQuery; byRelease: boolean }) {
  const { library, state, setState, load, more, shown } = useTvResults(query, byRelease)
  if (state.error && !shown.length) return <div className="tv-pad"><Failed message={state.error} retry={() => { setState({ apps: [], done: false }); load() }} /></div>
  if (!shown.length) return state.done ? <div className="tv-pad"><Empty title="Nothing matches"><p>Try another search or console.</p></Empty></div> : <Spinner />
  return <Grid id="results" items={shown.map(a => appItem(a, library))} onEnd={more} />
}

function choosePanel(consoles: Facets['consoles'], changed: () => void) {
  const option = (on: boolean, label: ReactNode, onClick: () => void, key: string) =>
    <Button key={key} kind={on ? 'main' : 'plain'} data-autofocus={on || undefined} onClick={onClick}>{label}</Button>
  ask(done => {
    const choose = (patch: Partial<typeof kept>) => { Object.assign(kept, patch); changed(); done() }
    return (
      <Sheet title="Console and sort" actions={<Button onClick={() => done()}>Close</Button>}>
        <p className="tv-label">Sort</p>
        <div className="flex flex-wrap gap-2">{Object.entries(catalogSorts).filter(([v]) => v !== 'release' || kept.console).map(([v, l]) => option(kept.sort === v, l, () => choose({ sort: v as typeof kept.sort }), v))}</div>
        <p className="tv-label">Console</p>
        <div className="flex flex-wrap gap-2">{[{ id: '', name: 'All' }, ...consoles].map(c => option(kept.console === c.id, c.name, () => choose({ console: c.id, ...(!c.id && kept.sort === 'release' ? { sort: 'added' as const } : {}) }), c.id))}</div>
      </Sheet>
    )
  }, true)
}

export function Discover() {
  const { saved, text, setText, term, consoles, input, scroller, name, type, panel, front, query, clear } = useTvDiscover(choosePanel)
  return (
    <>
      <div className="tv-search">
        <input ref={input} value={text} onChange={e => setText(e.target.value)} type="search" placeholder="Search games and ports" aria-label="Search" />
        <Button data-focus-id="panel" onClick={panel}>{kept.console ? name(kept.console) : 'All consoles'} · {catalogSorts[kept.sort]}</Button>
        {!front && <Button onClick={clear}>Clear</Button>}
      </div>
      {front ? (
        <div ref={scroller} className="tv-scroll">
          {orderShelves(saved.order).filter(s => !saved.off.includes(s.id)).map(s => <TvShelf key={s.id} shelf={s} scroller={scroller} />)}
        </div>
      ) : <Results key={JSON.stringify(query)} query={query} byRelease={!term && kept.sort === 'release'} />}
    </>
  )
}
