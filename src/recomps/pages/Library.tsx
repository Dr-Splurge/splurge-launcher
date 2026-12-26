import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { recomps } from '../api'
import { confirm, hide, play, run, showError } from '../actions'
import { addApp } from '../components/AddApp'
import { addToSteam, removeFromSteam } from '../pc'
import { ago, bytes, canInstall, gameName, portName, words } from '../format'
import { bestPort, groupEntries, members, releaseTime, sortEntries, sorts, stackByGame, type GroupId, type SortId } from '../match'
import { entryFor, getState, hasUpdate, setUi, useStore, type LibraryUi } from '../store'
import { setBackdrop } from '../../components/Backdrop'
import { AppCard } from '../components/AppCard'
import { filterCount, FilterFields, useConsoleName } from '../components/Filters'
import { appMenu, appPlaylists, editTags, field, manageTags, type MenuItem } from '../components/menus'
import { Logo, useHero } from '../components/Picture'
import { addPlaylist, move, newPlaylist, playlistMenu, PlaylistNav } from '../components/Playlists'
import { useKeptPlace } from '../components/useKeptPlace'
import { Button, Empty, Link, Spinner, StopButton } from '../components/ui'
import { PlayIcon, SearchIcon } from '../components/Icons'
import { AppView } from './AppPage'
import { Card, ListRow, showPorts, type Act } from './library/Cards'
import { viewOptions } from './library/ViewOptions'
import type { Entry, FollowedItem, Playlist } from '../types'

// Kept while the app is open.
const kept = { search: '', view: 'all', picked: '', own: true }
const baseWidth = { box: 10, wide: 15, icon: 8 }

function Hero({ entry }: { entry: Entry }) {
  const navigate = useNavigate()
  const hero = useHero(entry)
  useEffect(() => { setBackdrop(hero) }, [hero])
  return (
    <div className="relative mb-3 h-44 overflow-hidden rounded-2xl border border-white/10 bg-surface">
      {hero && <img src={hero} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-r from-surface-dark via-surface-dark/70 to-transparent" />
      <Logo entry={entry} className="absolute right-6 top-1/2 max-h-24 max-w-[16rem] -translate-y-1/2" />
      <div className="relative flex h-full max-w-[65%] flex-col justify-end p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">Continue playing</p>
        <p className="truncate text-2xl font-black">{portName(entry)} <span className="text-sm font-normal text-muted">{entry.installed!.version}</span></p>
        <p className="truncate text-sm text-gray-300">{[gameName(entry), `Played ${ago(entry.lastPlayed)}`].filter(Boolean).join(' · ')}</p>
        <div className="mt-2 flex gap-2">
          {entry.running ? <StopButton appKey={entry.key} className="min-w-[9rem]" />
            : <Button kind="primary" className="min-w-[9rem]" onClick={() => play(entry.key)}><PlayIcon />Play</Button>}
          {entry.app && <Button onClick={() => navigate(`/recomps/app/${entry.app!.slug}`)}>App page</Button>}
        </div>
      </div>
    </div>
  )
}

// A followed list: its own order, apps you don't have yet included.
function Followed({ list, library, search, act, ui, grid }: { list: Playlist; library: Entry[]; search: string; act: Act; ui: LibraryUi; grid: React.CSSProperties }) {
  const name = (i: FollowedItem) => `${i.app?.projectName ?? i.custom?.name} ${i.app?.name ?? ''}`.toLowerCase()
  const items = (list.items ?? []).filter(i => name(i).includes(search.trim().toLowerCase()))
  if (!items.length) return <Empty title="Nothing here"><p>{search ? 'Nothing in this list matches.' : 'This list is empty.'}</p></Empty>
  return (
    <div className="-mx-2 grid items-start" style={grid}>
      {items.map((i, n) => {
        const entry = i.app && entryFor(library, i.app)
        if (entry) return <Card key={entry.key} ports={[entry]} picture={ui.picture} act={act} selected={false} selecting={false} />
        if (i.app) return (
          <div key={i.app.slug} className="min-w-0">
            <AppCard app={i.app} />
            {canInstall(i.app) && <div className="px-2"><Button className="w-full !py-1.5 !text-xs" onClick={() => run(recomps.add(i.app!.slug))}>Add to library</Button></div>}
          </div>
        )
        return (
          <div key={`custom-${n}`} className="m-2 rounded-xl border border-white/10 bg-surface/70 p-3 text-sm">
            <p className="break-words font-bold">{i.custom!.name}</p>
            <p className="mb-2 break-all text-xs text-muted">{i.custom!.provider} · {i.custom!.repository}</p>
            {i.url && <Link url={i.url}>Open page</Link>}
          </div>
        )
      })}
    </div>
  )
}

async function uninstallMany(entries: Entry[]) {
  const installed = entries.filter(e => e.installed && !e.running)
  if (!installed.length) return showError('None of the selected apps can be uninstalled now.', 'Nothing to uninstall')
  try {
    const info = await Promise.all(installed.map(e => recomps.uninstallInfo(e.key)))
    const yes = await confirm(`Uninstall ${installed.length} app${installed.length > 1 ? 's' : ''}?`, <>
      <p>This removes {bytes(info.reduce((sum, i) => sum + i.bytes, 0))}. Save files are kept, and the apps stay in your library.</p>
      <ul className="max-h-60 space-y-1 overflow-y-auto rounded-lg bg-black/30 px-3 py-2 text-xs">
        {installed.map((e, n) => <li key={e.key} className="break-all"><b className="text-white">{portName(e)}</b> · {info[n].dir} · {info[n].saves.length} save files kept{e.mods?.length ? ' · mods kept' : ''}</li>)}
      </ul>
    </>, 'Uninstall', true)
    if (yes) for (const e of installed) await run(recomps.uninstall(e.key))
  } catch (e) { await showError(String(e)) }
}
async function removeMany(entries: Entry[]) {
  const gone = entries.filter(e => !e.installed)
  if (!gone.length) return showError('Installed apps have to be uninstalled first.', 'Nothing to remove')
  const skipped = entries.length - gone.length
  const yes = await confirm(`Remove ${gone.length} app${gone.length > 1 ? 's' : ''}?`, <>
    <p>They are taken off your library list. No files are deleted.{skipped > 0 && ` ${skipped} installed app${skipped > 1 ? 's are' : ' is'} left alone.`}</p>
    <ul className="max-h-60 overflow-y-auto rounded-lg bg-black/30 px-3 py-2 text-xs">{gone.map(e => <li key={e.key}>{portName(e)}</li>)}</ul>
  </>, 'Remove', true)
  if (yes) for (const e of gone) await run(recomps.remove(e.key))
}

export function Library() {
  const library = useStore(s => s.library), loaded = useStore(s => s.loaded), playlists = useStore(s => s.playlists), ui = useStore(s => s.ui)
  const navigate = useNavigate()
  const consoleName = useConsoleName()
  const [search, setSearch] = useState(kept.search)
  const [viewId, setView] = useState(kept.view)
  const [picked, setPicked] = useState(kept.picked)
  const [ownOrder, setOwnOrder] = useState(kept.own) // in a playlist you made: its own order
  const [showFilters, setShowFilters] = useState(false)
  const [selection, setSelection] = useState<Set<string> | null>(null)
  Object.assign(kept, { search, view: viewId, picked, own: ownOrder })
  useKeptPlace('library', loaded && !!ui)
  useEffect(() => { recomps.refreshLists().catch(e => console.error(e)) }, [])
  const [background, setBackground] = useState<string | null>(null)
  useEffect(() => { recomps.background().then(setBackground, () => {}) }, [])

  // Game release dates aren't in the library's copy of an app: fetched one by one, only while sorting by them.
  const byRelease = ui?.sort === 'release'
  useEffect(() => {
    if (!byRelease || !loaded) return
    let live = true
    ;(async () => {
      for (const { app } of getState().library) {
        if (!app?.games?.length || app.slug in getState().ui!.released) continue
        const detail = await recomps.app(app.slug)
        if (!live) return
        setUi({ released: { ...getState().ui!.released, [app.slug]: releaseTime(detail.data.games?.[0]) } })
        await new Promise(r => setTimeout(r, 300))
      }
    })().catch(e => console.error(e))
    return () => { live = false }
  }, [byRelease, loaded])

  const shownLibrary = useMemo(() => library.filter(e => !e.hidden), [library])
  const sets = useMemo(() => {
    const lists = playlists.map(p => ({ p, entries: members(p, shownLibrary) }))
    const listed = new Set(lists.flatMap(l => l.entries.map(e => e.key)))
    return {
      lists,
      fixed: {
        all: { label: 'All', entries: shownLibrary },
        installed: { label: 'Installed', entries: shownLibrary.filter(e => e.installed) },
        updates: { label: 'Updates', entries: shownLibrary.filter(hasUpdate) },
        none: { label: 'Not in a playlist', entries: shownLibrary.filter(e => !listed.has(e.key)) },
        hidden: { label: 'Hidden', entries: library.filter(e => e.hidden) },
      } as Record<string, { label: string; entries: Entry[] }>,
    }
  }, [library, shownLibrary, playlists])
  const list = sets.lists.find(l => l.p.id === viewId)
  const view = list?.p.id ?? (sets.fixed[viewId] ? viewId : 'all')
  const playlist = list?.p
  const manual = playlist?.kind === 'manual', followed = playlist?.kind === 'followed'
  const inOwnOrder = manual && ownOrder

  // The cards, in order, in their groups.
  const groups = useMemo(() => {
    if (!ui) return []
    const needle = search.trim().toLowerCase()
    const found = (list?.entries ?? sets.fixed[view].entries).filter(e =>
      members({ id: '', name: '', kind: 'smart', keys: [], filter: ui.filter }, [e]).length > 0
      && `${portName(e)} ${gameName(e)} ${e.app?.games?.map(g => g.title).join(' ') ?? ''} ${e.tags?.join(' ') ?? ''}`.toLowerCase().includes(needle))
    const sorted = inOwnOrder ? found : sortEntries(found, ui.sort, ui.reverse, ui.released)
    const items = ui.onePerGame && !inOwnOrder ? stackByGame(sorted) : sorted.map(e => [e])
    if (ui.group === 'none') return [{ id: '', label: '', items }]
    const of = { console: (p: Entry[]) => p[0].app?.consoles?.[0], maker: (p: Entry[]) => p[0].app?.makers?.[0], genre: (p: Entry[]) => p[0].app?.genres?.[0] }[ui.group]
    return groupEntries(items, of, ui.group === 'console' ? consoleName : words, ui.pinned)
  }, [ui, search, list, sets, view, inOwnOrder, consoleName])

  const closed = (id: string) => ui!.group !== 'none' && ui!.collapsed.includes(`${ui!.group}:${id}`)
  const shown = ui ? groups.flatMap(g => (closed(g.id) ? [] : g.items)) : []
  const open = shown.find(p => p.some(e => e.key === picked)) ?? shown[0]
  const openEntry = open?.find(e => e.key === picked) ?? (open && bestPort(open))
  const selected = library.filter(e => selection?.has(e.key))

  // The cards are memoised, so the handlers they get never change; they read the latest values from here.
  const now = useRef({ shown, ui, selection, playlist, anchor: '', inOwnOrder })
  Object.assign(now.current, { shown, ui, selection, playlist, inOwnOrder })
  const act = useMemo<Act>(() => {
    const page = (e: Entry) => (e.app ? () => {
      const list = now.current.shown.map(p => bestPort(p).app?.slug).filter(Boolean)
      navigate(`/recomps/app/${e.app!.slug}`, { state: { list } })
    } : undefined)
    const toggle = (ports: Entry[], range = false) => {
      const { shown, selection, anchor } = now.current
      const next = new Set(selection ?? [])
      const at = (key: string) => shown.findIndex(p => p.some(e => e.key === key))
      const from = at(anchor), to = at(ports[0].key)
      if (range && from >= 0 && to >= 0) shown.slice(Math.min(from, to), Math.max(from, to) + 1).flat().forEach(e => next.add(e.key))
      else {
        const all = ports.every(e => next.has(e.key))
        ports.forEach(e => (all ? next.delete(e.key) : next.add(e.key)))
        now.current.anchor = ports[0].key
      }
      setSelection(next)
    }
    const self: Act = {
      toggle,
      open(ports, event?: MouseEvent) {
        const { ui, selection } = now.current
        const entry = bestPort(ports)
        if (selection || event?.ctrlKey || event?.metaKey || event?.shiftKey) return toggle(ports, event?.shiftKey)
        if (ui!.layout === 'list' && now.current.playlist?.kind !== 'followed') return setPicked(entry.key)
        if (ports.length > 1) return void showPorts(ports, e => (page(e) ?? (() => self.menu([e])))())
        ;(page(entry) ?? (() => self.menu(ports)))()
      },
      menu(ports) {
        if (ports.length > 1) return void showPorts(ports, e => page(e)?.())
        const [entry] = ports
        const { playlist: p, inOwnOrder } = now.current
        const extra: MenuItem[] = [['Select', !now.current.selection && (() => toggle(ports))]]
        if (p && p.kind !== 'followed') {
          const at = p.keys.indexOf(entry.key)
          const save = (keys: string[]) => () => run(recomps.savePlaylist({ ...p, keys }))
          extra.push(
            ['Move earlier', inOwnOrder && at > 0 && save(move(p.keys, entry.key, at - 1))],
            ['Move later', inOwnOrder && at >= 0 && at < p.keys.length - 1 && save(move(p.keys, entry.key, at + 1))],
            [`Remove from ${p.name.slice(0, 20)}`, at >= 0 && save(p.keys.filter(k => k !== entry.key))],
          )
        }
        appMenu(entry, extra, page(entry))
      },
    }
    return self
  }, [navigate])
  const order = useMemo(() => (inOwnOrder && playlist ? { ids: playlist.keys, save: (keys: string[]) => { run(recomps.savePlaylist({ ...playlist, keys })) } } : undefined), [inOwnOrder, playlist])

  if (!loaded || !ui) return <Spinner />
  if (!library.length && !playlists.length) return (
    <Empty title="Your library is empty">
      <p>Games you get or add show up here, and work without the internet.</p>
      <Button kind="primary" onClick={() => navigate('/recomps/discover')}>Go to Discover</Button>
      <Button onClick={addApp}>Add an app of your own…</Button>
      <Button onClick={addPlaylist}>Follow or import a list…</Button>
    </Empty>
  )

  const fresh = shownLibrary.filter(e => hasUpdate(e) && !ui.notNow.includes(e.update!.releaseId))
  const listLayout = ui.layout === 'list' && !followed
  const top = ui.playlistsAt === 'top' || listLayout
  const last = shownLibrary.filter(e => e.installed && e.lastPlayed).sort((a, b) => b.lastPlayed! - a.lastPlayed!)[0]
  const width = (baseWidth[ui.picture] * ui.size) / 100
  const grid = { gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${width}rem), 1fr))`, gap: `${ui.gap}rem` }
  const nav = <PlaylistNav top={top} at={view} open={id => { setView(id); setSelection(null) }}
    views={Object.entries(sets.fixed).map(([id, v]) => ({ id, label: v.label, count: v.entries.length }))}
    lists={sets.lists.map(({ p, entries }) => ({ id: p.id, label: p.name, playlist: p, count: p.kind === 'followed' ? p.items?.length ?? 0 : entries.length }))} />

  const cards = (items: Entry[][]) => items.map(ports => {
    const key = ports[0].key, on = !!selection && ports.every(e => selection.has(e.key))
    if (listLayout) return <ListRow key={key} ports={ports} act={act} selected={on} selecting={!!selection} order={order} open={ports === open} />
    const card = <Card key={key} ports={ports} picture={ui.picture} act={act} selected={on} selecting={!!selection} order={order} />
    if (ui.layout === 'grid') return card
    const focus = () => setBackdrop(bestPort(ports).app?.libraryArt?.hero ?? bestPort(ports).app?.artwork)
    return <div key={key} className="shrink-0 snap-start" style={{ width: `${width * 1.4}rem` }} onFocus={focus}>{card}</div>
  })
  const content = groups.map(g => (
    <section key={g.id}>
      {ui.group !== 'none' && (
        <div className="mt-2 flex items-center gap-2 border-b border-white/10 pb-1">
          <button aria-expanded={!closed(g.id)} className="rounded px-1 text-sm font-bold"
            onClick={() => setUi({ collapsed: closed(g.id) ? ui.collapsed.filter(c => c !== `${ui.group}:${g.id}`) : [...ui.collapsed, `${ui.group}:${g.id}`] })}>
            <span className="inline-block w-4 text-muted">{closed(g.id) ? '▸' : '▾'}</span>{g.label} <span className="text-xs font-normal text-muted">{g.items.length}</span>
          </button>
          {g.id && <Button kind="quiet" className="!px-2 !py-0.5 !text-xs" aria-pressed={ui.pinned === g.id} onClick={() => setUi({ pinned: ui.pinned === g.id ? '' : g.id })}>{ui.pinned === g.id ? 'Unpin' : 'Pin to top'}</Button>}
        </div>
      )}
      {!closed(g.id) && (listLayout ? <div className="space-y-0.5 py-1">{cards(g.items)}</div>
        : ui.layout === 'row' ? <div className="-mx-2 flex snap-x items-start overflow-x-auto pb-2" style={{ gap: `${ui.gap}rem` }}
          onWheel={e => { if (!e.shiftKey) e.currentTarget.scrollLeft += e.deltaY }}>{cards(g.items)}</div>
        : <div className="-mx-2 grid" style={grid}>{cards(g.items)}</div>)}
    </section>
  ))
  const nothing = <Empty title="Nothing here"><p>{search || filterCount(ui.filter) ? 'Nothing matches the search and filters.' : view === 'hidden' ? 'No hidden apps.' : manual ? 'Add apps from their menu.' : 'Nothing to show.'}</p></Empty>
  const n = filterCount(ui.filter)

  return (
    <div className="flex gap-4" onKeyDown={e => { if (e.key === 'Escape' && selection) setSelection(null); else if (e.key === 'Escape') setShowFilters(false) }}>
      {background && <img src={background} alt="" className="pointer-events-none fixed inset-0 -z-10 h-full w-full object-cover opacity-35" />}
      {!top && nav}
      <div className="min-w-0 flex-1">
        {fresh.length > 0 && !selection && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-go/40 bg-go/10 px-3 py-2 text-sm" role="status">
            <span className="flex-1 font-semibold">{fresh.length} update{fresh.length > 1 ? 's' : ''} ready</span>
            <Button className="!py-1 !text-xs" onClick={() => navigate('/recomps/downloads')}>See updates</Button>
            <Button kind="quiet" className="!py-1 !text-xs" onClick={() => setUi({ notNow: [...ui.notNow, ...fresh.map(e => e.update!.releaseId)].slice(-200) })}>Not now</Button>
          </div>
        )}
        {last && view === 'all' && !listLayout && <Hero entry={last} />}
        {top && nav}
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[10rem] flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search your library" aria-label="Search your library" className={`${field} w-full pl-9`} />
          </div>
          {!followed && <>
            <select value={inOwnOrder ? 'own' : ui.sort} aria-label="Sort" className={field}
              onChange={e => { setOwnOrder(e.target.value === 'own'); if (e.target.value !== 'own') setUi({ sort: e.target.value as SortId, reverse: false }) }}>
              {manual && <option value="own">Playlist order</option>}
              {Object.entries(sorts).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
            </select>
            <Button className="!px-3" disabled={inOwnOrder} aria-label="Reverse the order" aria-pressed={ui.reverse} onClick={() => setUi({ reverse: !ui.reverse })}>{!!sorts[ui.sort].desc !== ui.reverse ? '↓' : '↑'}</Button>
            <select value={ui.group} aria-label="Group by" className={field} onChange={e => setUi({ group: e.target.value as GroupId, pinned: '' })}>
              <option value="none">No groups</option><option value="console">By console</option><option value="maker">By maker</option><option value="genre">By genre</option>
            </select>
            <Button aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>Filters{n > 0 && <span className="rounded-full bg-accent px-1.5 text-xs">{n}</span>}</Button>
          </>}
          <Button onClick={viewOptions}>View</Button>
          <Button onClick={addApp}>Add an app</Button>
          {!followed && <Button aria-pressed={!!selection} kind={selection ? 'primary' : 'plain'} onClick={() => setSelection(selection ? null : new Set())}>Select</Button>}
        </div>

        {showFilters && !followed && (
          <div className="mb-3 rounded-xl border border-white/10 bg-surface/80 p-3">
            <FilterFields value={ui.filter} library={shownLibrary} onChange={filter => setUi({ filter })} />
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <Button kind="quiet" onClick={manageTags}>Manage tags…</Button>
              <Button kind="quiet" disabled={!n && !search.trim()} onClick={() => newPlaylist('smart', [], { ...ui.filter, text: search.trim() || undefined }).then(p => { if (p) { setView(p.id); setSearch(''); setUi({ filter: {} }); setShowFilters(false) } })}>Save as smart playlist…</Button>
              <Button disabled={!n} onClick={() => setUi({ filter: {} })}>Clear filters</Button>
            </div>
          </div>
        )}

        {playlist && (
          <div className="mb-2 flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-black">{playlist.name}</h1>
              <p className="truncate text-xs text-muted">{followed
                ? [`Followed list${playlist.owner ? ` by ${playlist.owner}` : ''}`, 'updates by itself', playlist.unavailable ? `${playlist.unavailable} no longer available` : '', playlist.description].filter(Boolean).join(' · ')
                : playlist.kind === 'smart' ? 'Smart playlist: fills itself from its rules' : 'Drag cards, or use their menu, to reorder'}</p>
            </div>
            <Button onClick={() => playlistMenu(playlist, playlists)}>Playlist options</Button>
          </div>
        )}

        {followed ? <Followed list={playlist!} library={library} search={search} act={act} ui={ui} grid={grid} />
          : !shown.length && !groups.some(g => g.items.length) ? nothing
          : listLayout ? (
            <div className="flex items-start gap-4">
              <div className="sticky top-0 max-h-[calc(100vh-10rem)] w-72 shrink-0 overflow-y-auto p-1">{content}</div>
              <div className="min-w-0 flex-1">
                {openEntry && <>
                  {open!.length > 1 && <div className="mb-2 flex flex-wrap gap-1.5">{open!.map(e => <Button key={e.key} kind={e === openEntry ? 'primary' : 'plain'} className="!py-1 !text-xs" onClick={() => setPicked(e.key)}>{portName(e)}</Button>)}</div>}
                  {openEntry.app ? <AppView key={openEntry.app.slug} slug={openEntry.app.slug} embedded />
                    : <Empty title={portName(openEntry)}><Button onClick={() => act.menu([openEntry])}>Options…</Button></Empty>}
                </>}
              </div>
            </div>
          ) : content}

        {selection && (
          <div className="sticky bottom-0 z-20 mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-surface p-2 shadow-2xl" role="toolbar" aria-label="Selected apps">
            <span className="px-2 text-sm font-semibold tabular-nums">{selected.length} selected</span>
            <Button onClick={() => setSelection(new Set(shown.flat().map(e => e.key)))}>All</Button>
            <span className="flex-1" />
            {([['Playlists…', () => appPlaylists(selected)], ['Tags…', () => editTags(selected)],
              view === 'hidden' ? ['Unhide', () => selected.forEach(e => run(recomps.setMeta(e.key, { hidden: false })))] : ['Hide', () => { hide(selected); setSelection(new Set()) }],
              ['Add to Steam…', () => addToSteam(selected)], ...selected.some(e => e.inSteam) ? [['Remove from Steam', () => removeFromSteam(selected.filter(e => e.inSteam))]] : [],
              ['Uninstall…', () => uninstallMany(selected)], ['Remove…', () => removeMany(selected)]] as [string, () => void][])
              .map(([label, go]) => <Button key={label} disabled={!selected.length} onClick={go}>{label}</Button>)}
            <Button kind="primary" onClick={() => setSelection(null)}>Done</Button>
          </div>
        )}
      </div>
    </div>
  )
}
