// The TV tabs: Home, All and consoles, Playlists, Discover, Downloads.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { errorText, recomps } from '../api'
import { ask, pick, Sheet } from '../actions'
import { Button, Empty, Failed, Spinner } from '../components/ui'
import { Logo, useHero } from '../components/Picture'
import { useConsoleName } from '../components/Filters'
import { discoverDefaults, orderShelves, visible, type Shelf } from '../discover'
import { ago, gameName, playtime, thisOs, verdict } from '../format'
import { members, releaseTime, sortEntries, sorts, type SortId } from '../match'
import { entryFor, hasUpdate, useReleaseDates, useStore } from '../store'
import { Downloads } from '../pages/Downloads'
import { useActions } from './actions'
import { setTv, tvUi } from './entry'
import { appItem, entryItem, Grid, Row, type Item } from './tiles'
import type { AppQuery, CatalogApp, Facets } from '../types'

const togglePin = (key: string) => {
  const pinned = tvUi().pinned
  setTv({ pinned: pinned.includes(key) ? pinned.filter(k => k !== key) : [...pinned, key].slice(-50) })
}
export { togglePin }

// The first page of a catalog query, minus what was hidden from Discover.
function useCatalog(query: AppQuery, on = true) {
  const [apps, setApps] = useState<CatalogApp[]>([])
  const hidden = useStore(s => s.discover) ?? discoverDefaults
  const key = JSON.stringify(query)
  useEffect(() => {
    if (on) recomps.apps(JSON.parse(key)).then(r => setApps(r.data.items), e => console.error(e))
  }, [key, on])
  return visible(apps, hidden, () => false)
}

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
  const library = useStore(s => s.library), loaded = useStore(s => s.loaded)
  const pinned = useStore(s => s.window.tv?.pinned) ?? []
  const [focused, setFocused] = useState<Item>()
  const scroller = useRef<HTMLDivElement>(null)
  const fresh = useCatalog({ sort: 'added', platforms: thisOs(), limit: 20 })
  const updated = useCatalog({ sort: 'updated', platforms: thisOs(), limit: 20 })

  const mine = library.filter(e => !e.hidden)
  const played = mine.filter(e => e.installed && e.lastPlayed).sort((a, b) => b.lastPlayed! - a.lastPlayed!).slice(0, 20)
  const rows: [string, string, Item[]][] = [
    ['continue', 'Continue playing', played.map(entryItem)],
    ['updates', 'Updates waiting', mine.filter(hasUpdate).map(entryItem)],
    ['pinned', 'Pinned', pinned.flatMap(k => library.find(e => e.key === k) ?? []).map(entryItem)],
    ['installed', 'Installed', mine.filter(e => e.installed && !played.includes(e)).map(entryItem)],
    ['new', 'New in the catalog', fresh.map(a => appItem(a, library))],
    ['updated', 'Just updated', updated.map(a => appItem(a, library))],
  ]
  const shown = rows.filter(r => r[2].length)
  const current = shown.flatMap(r => r[2]).find(i => i.id === focused?.id) ?? shown[0]?.[2][0]
  const entry = current?.entry
  useActions({ x: entry ? [pinned.includes(entry.key) ? 'Unpin' : 'Pin', () => togglePin(entry.key)] : undefined })

  // LT and RT: the row above or below.
  useEffect(() => {
    const jump = (e: Event) => {
      const all = [...scroller.current?.querySelectorAll('section[data-row]') ?? []]
      const at = all.findIndex(s => s.contains(document.activeElement))
      all[Math.max(0, Math.min(all.length - 1, at + (e as CustomEvent<number>).detail))]?.querySelector<HTMLElement>('[data-i]')?.focus()
    }
    window.addEventListener('tv-jump', jump)
    return () => window.removeEventListener('tv-jump', jump)
  }, [])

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

const tvSorts: SortId[] = ['name', 'recent', 'played', 'playtime', 'rating', 'added', 'release']
let sortBy: SortId = 'name'

export function LibraryGrid() {
  const { console: id } = useParams()
  const library = useStore(s => s.library)
  const [sort, setSort] = useState(sortBy)
  const released = useStore(s => s.ui?.released)
  useReleaseDates(sort === 'release')
  const list = sortEntries(library.filter(e => !e.hidden && (!id || (id === 'none' ? !e.app?.consoles?.length : e.app?.consoles?.includes(id)))), sort, false, released)
  useActions({
    x: ['Sort', async () => {
      const chosen = await pick('Sort by', tvSorts.map(s => ({ id: s, label: sorts[s].label, note: s === sort ? 'now' : undefined })))
      if (chosen) setSort(sortBy = chosen as SortId)
    }],
  })
  if (!list.length) return <div className="p-10"><Empty title="Nothing here yet"><p>Apps you add from Discover show up here.</p></Empty></div>
  return <Grid key={sort} id={`library-${sort}`} items={list.map(entryItem)} letters={sort === 'name'} />
}

export function Playlists() {
  const playlists = useStore(s => s.playlists), library = useStore(s => s.library)
  const rows = playlists.map(p => ({
    p, items: p.kind === 'followed'
      ? (p.items ?? []).flatMap(i => (i.app ? [appItem(i.app, library)] : []))
      : members(p, library).filter(e => !e.hidden).map(entryItem),
  }))
  if (!rows.length) return <div className="p-10"><Empty title="No playlists yet"><p>Choose Playlists on an app to start one.</p></Empty></div>
  return (
    <div className="min-h-0 flex-1 overflow-y-auto py-4">
      {rows.map(({ p, items }) => items.length
        ? <Row key={p.id} id={p.id} title={p.name} items={items} />
        : <section key={p.id} className="px-10 pb-6"><h2 className="text-lg font-bold">{p.name}</h2><p className="text-sm text-muted">Empty.</p></section>)}
    </div>
  )
}

const catalogSorts = { added: 'Newest', updated: 'Recently updated', rating: 'Top rated', name: 'Name', release: 'Game release date' } as const
// Kept while the app is open.
const kept = { text: '', sort: 'added' as keyof typeof catalogSorts, console: '' }

// A shelf is only asked for once it is nearly on screen.
function TvShelf({ shelf, scroller }: { shelf: Shelf; scroller: React.RefObject<HTMLDivElement> }) {
  const [near, setNear] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const library = useStore(s => s.library)
  const apps = useCatalog({ ...shelf.query, platforms: thisOs(), limit: 16 }, near)
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); seen.disconnect() } }, { root: scroller.current, rootMargin: '600px' })
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [scroller])
  return (
    <div ref={box} className="min-h-[18.5rem]">
      {apps.length > 0 && <Row id={shelf.id} title={shelf.title} items={apps.map(a => appItem(a, library))} />}
    </div>
  )
}

// Game release dates by game, for the sort the catalog can't do. Asked one at a time, only for what is loaded.
const gameDates = new Map<string, number>()
function useByRelease(apps: CatalogApp[], on: boolean) {
  const [, redraw] = useState(0)
  const slugs = on ? apps.map(a => a.games?.[0]?.slug ?? '').join() : ''
  useEffect(() => {
    let live = true
    ;(async () => {
      for (const slug of new Set(slugs.split(',').filter(s => s && !gameDates.has(s)))) {
        const r = await recomps.game(slug)
        if (!live) return
        gameDates.set(slug, releaseTime(r.data.game))
        redraw(n => n + 1)
        await new Promise(done => setTimeout(done, 300))
      }
    })().catch(e => console.error(e))
    return () => { live = false }
  }, [slugs])
  const of = (a: CatalogApp) => gameDates.get(a.games?.[0]?.slug ?? '') || 0
  return on ? [...apps].sort((a, b) => of(b) - of(a)) : apps
}

function Results({ query, byRelease }: { query: AppQuery; byRelease: boolean }) {
  const library = useStore(s => s.library), hidden = useStore(s => s.discover) ?? discoverDefaults
  const [state, setState] = useState<{ apps: CatalogApp[]; cursor?: string | null; done: boolean; error?: string }>({ apps: [], done: false })
  const busy = useRef(false)
  const key = JSON.stringify(query)
  const load = useCallback(async (cursor?: string) => {
    if (busy.current) return
    busy.current = true
    try {
      const { data } = await recomps.apps({ ...JSON.parse(key), cursor })
      setState(old => ({ apps: [...new Map([...old.apps, ...data.items].map(a => [a.slug, a])).values()], cursor: data.nextCursor, done: data.isDone || !data.nextCursor }))
    } catch (e) { setState(old => ({ ...old, error: errorText(e) })) }
    busy.current = false
  }, [key])
  useEffect(() => { load() }, [load])
  const more = useCallback(() => { if (!state.done && !state.error && state.cursor) load(state.cursor) }, [load, state])
  const shown = useByRelease(visible(state.apps, hidden, a => !!entryFor(library, a)), byRelease)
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
  const { state } = useLocation() as { state: { search?: number } | null }
  const saved = useStore(s => s.discover) ?? discoverDefaults
  const navigate = useNavigate()
  const [, redraw] = useState(0)
  const [text, setText] = useState(kept.text)
  const [term, setTerm] = useState(kept.text.trim())
  const [consoles, setConsoles] = useState<Facets['consoles']>([])
  const input = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const name = useConsoleName()
  useEffect(() => { recomps.facets().then(f => setConsoles(f.data.consoles), () => {}) }, [])
  useEffect(() => { kept.text = text; const t = setTimeout(() => setTerm(text.trim()), 400); return () => clearTimeout(t) }, [text])

  // Y: into the search box with the keyboard up (the Deck's own on the Deck).
  const type = () => {
    const el = input.current!
    el.readOnly = false
    delete el.dataset.padReadonly
    el.blur()
    el.focus()
    if (!window.api?.deck) window.dispatchEvent(new CustomEvent('gamepad-keyboard', { detail: el }))
  }
  useEffect(() => { if (state?.search) { navigate('.', { replace: true, state: null }); setTimeout(type, 100) } }, [state?.search]) // eslint-disable-line react-hooks/exhaustive-deps
  const panel = () => choosePanel(consoles, () => redraw(n => n + 1))
  useActions({ x: ['Console and sort', panel], y: ['Search', type] })

  const front = !term && !kept.console && kept.sort === 'added'
  const query: AppQuery = { search: term || undefined, sort: term ? undefined : kept.sort === 'release' ? 'added' : kept.sort, consoles: kept.console || undefined, platforms: thisOs(), limit: 30 }
  return (
    <>
      <div className="flex shrink-0 items-center gap-3 px-10 py-2">
        <input ref={input} value={text} onChange={e => setText(e.target.value)} type="search" placeholder="Search games and ports" aria-label="Search"
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-surface px-4 py-2 text-base text-white" />
        <Button data-focus-id="panel" onClick={panel}>{kept.console ? name(kept.console) : 'All consoles'} · {catalogSorts[kept.sort]}</Button>
        {!front && <Button onClick={() => { setText(''); setTerm(''); Object.assign(kept, { sort: 'added', console: '' }); redraw(n => n + 1) }}>Clear</Button>}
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
