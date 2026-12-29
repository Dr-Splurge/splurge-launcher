// The TV tabs: Home, All and consoles, Playlists, Discover, Downloads.
import { type ReactNode } from 'react'
import { ask, Sheet } from '../actions'
import { Button, Empty, Failed, Spinner } from '../components/ui'
import { Logo, useHero } from '../../panels/ports/Picture'
import { orderShelves, type Shelf } from '../discover'
import { ago, gameName, playtime, verdict } from '../format'
import { hasUpdate } from '../store'
import { Downloads } from '../pages/Downloads'
import { appItem, entryItem, Grid, Row, type Item } from './tiles'
import type { AppQuery, Facets } from '../types'
import { catalogSorts, kept, useTvDiscover, useTvHome, useTvLibrary, useTvPlaylists, useTvResults, useTvShelf } from '../../core/tv/pages'

function Hero({ item }: { item?: Item }) {
  const entry = item?.entry, app = item?.app
  const hero = useHero(entry, app)
  if (!item) return null
  const state = entry?.running ? 'Running' : entry && hasUpdate(entry) ? 'Update waiting' : entry?.installed ? 'Installed' : entry ? 'In your library' : app ? verdict(app).text : ''
  return (
    <div className="relative h-[13rem] shrink-0 overflow-hidden">
      {hero && <img key={hero} src={hero} alt="" className="fade-in absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-r from-surface-dark via-surface-dark/75 to-surface-dark/10" />
      <div className="absolute inset-0 bg-gradient-to-t from-surface-dark to-transparent" />
      <Logo entry={entry} app={app} className="absolute right-10 top-1/2 max-h-32 max-w-[20rem] -translate-y-1/2" />
      <div className="relative flex h-full max-w-[60%] flex-col justify-end px-10 pb-2">
        <p className="truncate text-3xl font-black">{item.name}</p>
        <p className="truncate text-base text-gray-200">{entry ? gameName(entry) : app?.games?.[0]?.title ?? ''}</p>
        <p className="truncate text-sm text-gray-300">{[state, entry && playtime(entry.playMs), entry?.lastPlayed && `Played ${ago(entry.lastPlayed)}`].filter(Boolean).join(' · ')}</p>
      </div>
    </div>
  )
}

export function Home() {
  const { library, loaded, setFocused, scroller, shown, current, entry } = useTvHome()
  if (!shown.length) return loaded ? <div className="p-10"><Empty title="Nothing here yet"><p>Open Discover to find something to play.</p></Empty></div> : <Spinner />
  return (
    <>
      <Hero item={current} />
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto pb-8 pt-2">
        {shown.map(([id, title, items]) => <Row key={id} id={id} title={title} items={items} onFocus={setFocused} />)}
      </div>
    </>
  )
}

export function LibraryGrid() {
  const { id, library, sort, list } = useTvLibrary()
  if (!list.length) return <div className="p-10"><Empty title="Nothing here yet"><p>Apps you add from Discover show up here.</p></Empty></div>
  return <Grid key={sort} id={`library-${sort}`} items={list.map(entryItem)} letters={sort === 'name'} />
}

export function Playlists() {
  const { playlists, library, rows } = useTvPlaylists()
  if (!rows.length) return <div className="p-10"><Empty title="No playlists yet"><p>Choose Playlists on an app to start one.</p></Empty></div>
  return (
    <div className="min-h-0 flex-1 overflow-y-auto py-4">
      {rows.map(({ p, items }) => items.length
        ? <Row key={p.id} id={p.id} title={p.name} items={items} />
        : <section key={p.id} className="px-10 pb-6"><h2 className="text-lg font-bold">{p.name}</h2><p className="text-sm text-muted">Empty.</p></section>)}
    </div>
  )
}

// A shelf is only asked for once it is nearly on screen.
function TvShelf({ shelf, scroller }: { shelf: Shelf; scroller: React.RefObject<HTMLDivElement> }) {
  const { box, library, apps } = useTvShelf(shelf, scroller)
  return (
    <div ref={box} className="min-h-[18.5rem]">
      {apps.length > 0 && <Row id={shelf.id} title={shelf.title} items={apps.map(a => appItem(a, library))} />}
    </div>
  )
}

function Results({ query, byRelease }: { query: AppQuery; byRelease: boolean }) {
  const { library, state, setState, load, more, shown } = useTvResults(query, byRelease)
  if (state.error && !shown.length) return <div className="p-10"><Failed message={state.error} retry={() => { setState({ apps: [], done: false }); load() }} /></div>
  if (!shown.length) return state.done ? <div className="p-10"><Empty title="Nothing matches"><p>Try another search or console.</p></Empty></div> : <Spinner />
  return <Grid id="results" items={shown.map(a => appItem(a, library))} onEnd={more} />
}

function choosePanel(consoles: Facets['consoles'], changed: () => void) {
  const option = (on: boolean, label: ReactNode, onClick: () => void, key: string) =>
    <Button key={key} kind={on ? 'primary' : 'plain'} data-autofocus={on || undefined} onClick={onClick}>{label}</Button>
  ask(done => {
    const choose = (patch: Partial<typeof kept>) => { Object.assign(kept, patch); changed(); done() }
    return (
      <Sheet title="Console and sort" actions={<Button onClick={() => done()}>Close</Button>}>
        <p className="font-bold">Sort</p>
        <div className="flex flex-wrap gap-2">{Object.entries(catalogSorts).filter(([v]) => v !== 'release' || kept.console).map(([v, l]) => option(kept.sort === v, l, () => choose({ sort: v as typeof kept.sort }), v))}</div>
        <p className="font-bold">Console</p>
        <div className="flex flex-wrap gap-2">{[{ id: '', name: 'All' }, ...consoles].map(c => option(kept.console === c.id, c.name, () => choose({ console: c.id, ...(!c.id && kept.sort === 'release' ? { sort: 'added' as const } : {}) }), c.id))}</div>
      </Sheet>
    )
  }, true)
}

export function Discover() {
  const { saved, text, setText, term, consoles, input, scroller, name, type, panel, front, query, clear } = useTvDiscover(choosePanel)
  return (
    <>
      <div className="flex shrink-0 items-center gap-3 px-10 py-2">
        <input ref={input} value={text} onChange={e => setText(e.target.value)} type="search" placeholder="Search games and ports" aria-label="Search"
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-surface px-4 py-2 text-base text-white" />
        <Button data-focus-id="panel" onClick={panel}>{kept.console ? name(kept.console) : 'All consoles'} · {catalogSorts[kept.sort]}</Button>
        {!front && <Button onClick={clear}>Clear</Button>}
      </div>
      {front ? (
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto py-2">
          {orderShelves(saved.order).filter(s => !saved.off.includes(s.id)).map(s => <TvShelf key={s.id} shelf={s} scroller={scroller} />)}
        </div>
      ) : <Results key={JSON.stringify(query)} query={query} byRelease={!term && kept.sort === 'release'} />}
    </>
  )
}

export const DownloadsPage = () => <div className="tv-reuse min-h-0 flex-1 overflow-y-auto px-10 py-4"><Downloads /></div>
