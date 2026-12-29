import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { bulkActions } from '../../core/ports/bulk'
import { useLib } from '../../core/ports/library'
import { setBackdrop } from '../../components/Backdrop'
import { addApp } from '../../panels/ports/AddApp'
import { AppCard } from '../../panels/ports/AppCard'
import { Card, ListRow } from '../../panels/ports/Cards'
import { filterCount, FilterFields } from '../../panels/ports/Filters'
import { manageTags } from '../../panels/ports/menus'
import { useHero } from '../../panels/ports/Picture'
import { addPlaylist, playlistMenu, PlaylistNav } from '../../panels/ports/Playlists'
import { viewOptions } from '../../panels/ports/ViewOptions'
import { play, run } from '../../recomps/actions'
import { recomps } from '../../recomps/api'
import { ago, canInstall, gameName, portName } from '../../recomps/format'
import { bestPort, sorts, type GroupId, type SortId } from '../../recomps/match'
import { entryFor, setUi } from '../../recomps/store'
import { StopButton } from '../../recomps/components/ui'
import type { Entry } from '../../recomps/types'
import { Button, Empty, Field, IconButton, Link, Rating, Spinner } from '../../ui'
import { Head, Sect } from './common'
import { PortView } from './PortPage'

const baseWidth = { box: 10, wide: 15, icon: 8 }

function Continue({ entry }: { entry: Entry }) {
  const navigate = useNavigate() // not useLib: a second copy overwrites what the library keeps
  const hero = useHero(entry)
  useEffect(() => { setBackdrop(hero) }, [hero])
  return (
    <section className="dp-slide dp-continue" aria-label="Continue playing">
      {hero && <img src={hero} alt="" />}
      <div>
        <p>Continue playing</p>
        <h2>{portName(entry)} <small>{entry.installed!.version}</small></h2>
        <p>{[gameName(entry), `Played ${ago(entry.lastPlayed)}`].filter(Boolean).join(' · ')}</p>
        {entry.app && <Rating app={entry.app} variant="line" />}
        <div className="dp-inline">
          {entry.running ? <StopButton appKey={entry.key} /> : <Button kind="main" onClick={() => play(entry.key)}>Play</Button>}
          {entry.app && <Button onClick={() => navigate(`/recomps/app/${entry.app!.slug}`)}>Details</Button>}
        </div>
      </div>
    </section>
  )
}
// Back from elsewhere: the list scrolls on its own, so bring the picked port into view.
const showPicked = (el: HTMLElement | null) => {
  const go = () => el?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' })
  go()
  requestAnimationFrame(() => requestAnimationFrame(go)) // again: unpainted rows only guess their height
}


export function PortsLibrary() {
  const lib = useLib()
  const { library, loaded, playlists, ui, navigate, search, setSearch, setView, setPicked, setOwnOrder, showFilters, setShowFilters, selection, setSelection, shownLibrary, sets, view, playlist, manual, followed, inOwnOrder, groups, closed, open, openEntry, selected, act, order, fresh, dismissFresh, last, selectAll, saveSearch, background } = lib
  if (!loaded || !ui) return <Spinner />
  const art = background && <img src={background} alt="" className="dp-bg" />
  if (!library.length && !playlists.length) return (
    <div className="dl-page">
      {art}
      <Empty title="Your library is empty">
        Find a port in Discover, add your own, or follow a list.<br />
        <span className="dp-inline"><Button kind="main" onClick={() => navigate('/recomps/discover')}>Go to Discover</Button><Button onClick={addApp}>Add an app of your own…</Button><Button onClick={() => addPlaylist()}>Follow or import a list…</Button></span>
      </Empty>
    </div>
  )
  const list = ui.layout === 'list' && !followed
  const n = filterCount(ui.filter)
  const width = (baseWidth[ui.picture] * ui.size) / 100
  const grid = { gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${width}rem), 1fr))`, gap: `${ui.gap}rem` }

  const top = list || ui.playlistsAt === 'top'
  const nav = <PlaylistNav top={top} at={view} open={id => { setView(id); setSelection(null) }}
    views={Object.entries(sets.fixed).map(([id, v]) => ({ id, label: v.label, count: v.entries.length }))}
    lists={sets.lists.map(({ p, entries }) => ({ id: p.id, label: p.name, playlist: p, count: p.kind === 'followed' ? p.items?.length ?? 0 : entries.length }))} />

  const head = <>
    <Head title="Library">
      <span className="dp-inline">
        <IconButton icon="plus" label="Add an app" onClick={addApp} />
        <Button size="small" onClick={viewOptions}>View</Button>
        {!followed && <Button size="small" aria-pressed={!!selection} onClick={() => setSelection(selection ? null : new Set())}>Select</Button>}
      </span>
    </Head>
    {top && nav}
    <div className="dp-tools">
      <Field icon="search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search your library" aria-label="Search your library" />
      {!followed && <>
        <span className="ui-choice"><select value={inOwnOrder ? 'own' : ui.sort} aria-label="Sort"
          onChange={e => { setOwnOrder(e.target.value === 'own'); if (e.target.value !== 'own') setUi({ sort: e.target.value as SortId, reverse: false }) }}>
          {manual && <option value="own">Playlist order</option>}
          {Object.entries(sorts).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
        </select></span>
        <IconButton icon={!!sorts[ui.sort].desc !== ui.reverse ? 'chevronDown' : 'chevronUp'} disabled={inOwnOrder} label="Reverse the order" aria-pressed={ui.reverse} onClick={() => setUi({ reverse: !ui.reverse })} />
        <span className="ui-choice"><select value={ui.group} aria-label="Group by" onChange={e => setUi({ group: e.target.value as GroupId, pinned: '' })}>
          <option value="none">No groups</option><option value="console">By console</option><option value="maker">By maker</option><option value="genre">By genre</option>
        </select></span>
        <Button aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>Filters{n > 0 && ` (${n})`}</Button>
      </>}
    </div>
    {showFilters && !followed && <div className="dp-panel">
      <FilterFields value={ui.filter} library={shownLibrary} onChange={filter => setUi({ filter })} />
      <div className="dp-inline">
        <Button kind="quiet" onClick={manageTags}>Manage tags…</Button>
        <Button kind="quiet" disabled={!n && !search.trim()} onClick={saveSearch}>Save as smart playlist…</Button>
        <Button disabled={!n} onClick={() => setUi({ filter: {} })}>Clear filters</Button>
      </div>
    </div>}
    {fresh.length > 0 && !selection && <div className="dp-banner" role="status">
      <b>{fresh.length} update{fresh.length > 1 ? 's' : ''} ready</b>
      <Button size="small" onClick={() => navigate('/recomps/downloads')}>See updates</Button>
      <Button size="small" kind="quiet" onClick={dismissFresh}>Not now</Button>
    </div>}
    {playlist && <div className="dp-playlist">
      <div>
        <h2>{playlist.name}</h2>
        <p className="dl-note">{followed ? [`Followed list${playlist.owner ? ` by ${playlist.owner}` : ''}`, 'updates by itself', playlist.unavailable ? `${playlist.unavailable} no longer available` : '', playlist.description].filter(Boolean).join(' · ') : playlist.kind === 'smart' ? 'Smart playlist: fills itself from its rules' : playlist.description || 'Drag cards, or use their menu, to reorder'}</p>
      </div>
      <Button size="small" onClick={() => playlistMenu(playlist, playlists)}>Playlist options</Button>
    </div>}
  </>

  const cards = (items: Entry[][]) => items.map(ports => {
    const key = ports[0].key, on = !!selection && ports.every(e => selection.has(e.key))
    return list ? <ListRow key={key} ports={ports} act={act} selected={on} selecting={!!selection} order={order} open={ports === open} />
      : <Card key={key} ports={ports} picture={ui.picture} act={act} selected={on} selecting={!!selection} order={order} />
  })

  const items = followed ? (playlist!.items ?? []).filter(i => `${i.app?.projectName ?? i.custom?.name} ${i.app?.name ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())) : []
  const body = followed ? (!items.length ? <Empty title="Nothing here">{search ? 'Nothing in this list matches.' : 'This list is empty.'}</Empty>
    : <div className="dp-grid" style={grid}>{items.map((i, at) => {
      const entry = i.app && entryFor(library, i.app)
      if (entry) return <Card key={entry.key} ports={[entry]} picture={ui.picture} act={act} selected={false} selecting={false} />
      if (i.app) return <div key={i.app.slug}><AppCard app={i.app} />{canInstall(i.app) && <Button size="small" onClick={() => run(recomps.add(i.app!.slug))}>Add to library</Button>}</div>
      return <div key={at} className="dp-panel"><b>{i.custom!.name}</b><p className="dl-note">{i.custom!.provider} · {i.custom!.repository}</p>{i.url && <Link url={i.url}>Open page</Link>}</div>
    })}</div>)
    : !groups.some(g => g.items.length) ? <Empty title="Nothing here">{search || n ? 'Nothing matches the search and filters.' : view === 'hidden' ? 'No hidden apps.' : manual ? 'Add apps from their menu or with Select.' : 'Nothing is in this view yet.'}</Empty>
    : groups.map(g => (
      <section key={g.id}>
        {ui.group !== 'none' && <div className="dl-sect">
          <Button size="small" kind="quiet" icon={closed(g.id) ? 'chevronRight' : 'chevronDown'} aria-expanded={!closed(g.id)}
            onClick={() => setUi({ collapsed: closed(g.id) ? ui.collapsed.filter(c => c !== `${ui.group}:${g.id}`) : [...ui.collapsed, `${ui.group}:${g.id}`] })}>{g.label} {g.items.length}</Button>
          {g.id && <Button size="small" kind="quiet" aria-pressed={ui.pinned === g.id} onClick={() => setUi({ pinned: ui.pinned === g.id ? '' : g.id })}>{ui.pinned === g.id ? 'Unpin' : 'Pin'}</Button>}
        </div>}
        {!closed(g.id) && (list ? <div>{cards(g.items)}</div>
          : ui.layout === 'row' ? <div className="dp-row" style={{ gap: `${ui.gap}rem` }} onWheel={e => { if (!e.shiftKey) e.currentTarget.scrollLeft += e.deltaY }}>
            {cards(g.items).map(c => <div key={c.key} style={{ width: `${width * 1.4}rem`, flex: 'none' }}>{c}</div>)}</div>
          : <div className="dp-grid" style={grid}>{cards(g.items)}</div>)}
      </section>
    ))

  const bulk = selection && !followed && <div className="dp-bulk" role="toolbar" aria-label="Selected apps">
    <b>{selected.length} selected</b>
    {bulkActions(selected, view, setSelection).map(([label, go]) => <Button key={label} size="small" disabled={!selected.length} onClick={go}>{label}</Button>)}
    <Button size="small" onClick={selectAll}>All</Button>
    <Button size="small" kind="main" onClick={() => setSelection(null)}>Done</Button>
  </div>
  const keys = (e: React.KeyboardEvent) => { if (e.key !== 'Escape') return; if (selection) setSelection(null); else setShowFilters(false) }

  if (!list) return (
    <div className="dl-page" onKeyDown={keys}>
      {art}
      {last && view === 'all' && <Continue entry={last} />}
      {top ? <>{head}{body}{bulk}</> : <div className="dp-side">{nav}<div>{head}{body}{bulk}</div></div>}
    </div>
  )
  const slug = openEntry?.app?.slug
  return (
    <div className="dl-split" onKeyDown={keys}>
      {art}
      <div className="dl-list-col">
        <div className="dl-list-head">{head}</div>
        <div className="dl-list" ref={showPicked}>{body}{bulk}</div>
      </div>
      <div className="dl-pane">
        {!openEntry ? <Empty title="Nothing to show yet">The port you pick on the left shows here.</Empty> : <div className="dl-detail">
          {open!.length > 1 && <><Sect title="Ports of this game" /><div className="dp-inline">{open!.map(e => <Button key={e.key} size="small" aria-pressed={e === openEntry} onClick={() => setPicked(e.key)}>{portName(e)}</Button>)}</div></>}
          {slug ? <PortView key={slug} slug={slug} embedded /> : <><h2>{portName(openEntry)}</h2><p className="dl-note">Added by you</p><div className="dl-actions">
            {openEntry.running ? <StopButton appKey={openEntry.key} /> : openEntry.installed && <Button kind="main" onClick={() => play(openEntry.key)}>Play</Button>}
            <Button onClick={() => act.menu([bestPort([openEntry])])}>Options…</Button></div></>}
        </div>}
      </div>
    </div>
  )
}
