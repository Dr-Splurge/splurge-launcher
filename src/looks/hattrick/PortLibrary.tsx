// Ports library: ink pills, a wall of blocks sized by real playtime, list layout, playlists, select many.
import { useState, type CSSProperties } from 'react'
import { ago, canInstall, gameName, portName } from '../../recomps/format'
import { bestPort, sorts, type GroupId, type SortId } from '../../recomps/match'
import { entryFor, hasUpdate, setUi, useStore, type LibraryUi } from '../../recomps/store'
import { play, run } from '../../recomps/actions'
import { recomps } from '../../recomps/api'
import { useLib } from '../../core/ports/library'
import { bulkActions } from '../../core/ports/bulk'
import { addApp } from '../../panels/ports/AddApp'
import { AppState } from '../../panels/ports/AppState'
import { ListRow, type Act } from '../../panels/ports/Cards'
import { filterCount, FilterFields } from '../../panels/ports/Filters'
import { manageTags } from '../../panels/ports/menus'
import { Picture } from '../../panels/ports/Picture'
import { addPlaylist, dragSort, playlistMenu } from '../../panels/ports/Playlists'
import { viewOptions } from '../../panels/ports/ViewOptions'
import { StopButton } from '../../recomps/components/ui'
import { Badge, Button, Chip, Dialog, Empty, Icon, IconButton, Link, Rating, Sheet, Spinner, Switch } from '../../ui'
import { useRemembered } from '../../hooks/usePageMemory'
import { area, layout } from './Library'
import { PortView } from './PortPage'
import { Tile } from './portTile'
import type { Entry } from '../../recomps/types'

type Order = { ids: string[]; save: (keys: string[]) => void }
type BlockProps = { ports: Entry[]; act: Act; selecting: boolean; selected: boolean; order?: Order; size?: string; style?: CSSProperties; picture: LibraryUi['picture'] }

const hours = (ms: number) => (ms >= 36e5 ? `${Math.round(ms / 36e5)} h played` : ms >= 6e4 ? `${Math.round(ms / 6e4)} min played` : '')
const played = (ports: Entry[]) => ports.reduce((n, e) => n + (e.playMs ?? 0), 0)

function Block({ ports, act, selecting, selected, order, size = 's', style, picture }: BlockProps) {
  const entry = bestPort(ports), name = portName(entry)
  return (
    <div className="ht-cell ht-pcell" data-size={size} style={style} onContextMenu={e => { e.preventDefault(); act.menu(ports) }}
      {...(order && dragSort(entry.key, order.ids, order.save))}>
      <button type="button" className="ht-cover" data-focus-id={entry.key} aria-pressed={selecting ? selected : undefined} onClick={e => act.open(ports, e)}>
        <span data-fav hidden onClick={e => { e.stopPropagation(); act.toggle(ports) }} />
        <span className="ht-art" data-off={!entry.installed || undefined} data-picture={picture}>
          <Picture entry={entry} kind={picture} name={name} className="h-full w-full" />
          <span className="ht-marks">
            {selecting && <Badge tone="info">{selected ? <Icon name="check" /> : 'Pick'}</Badge>}
            {ports.some(hasUpdate) && <Badge tone="info">Update</Badge>}
            {entry.withdrawn && <Badge tone="bad">Withdrawn</Badge>}
            {entry.missing && <Badge tone="warn">Drive not connected</Badge>}
            {ports.length > 1 && <Badge tone="info">{ports.length} ports</Badge>}
          </span>
        </span>
        <span className="ht-cap">
          <strong>{name}</strong>
          {entry.app && <Rating app={entry.app} />}
          <span>{(size !== 's' && hours(played(ports))) || gameName(entry)}</span>
        </span>
      </button>
      {!selecting && (
        <div className="ht-over">
          <div><AppState app={entry.app} entry={entry} slug={entry.app?.slug ?? entry.key} /></div>
          <IconButton icon="more" label={`Menu for ${name}`} onClick={() => act.menu(ports)} />
        </div>
      )}
    </div>
  )
}

// The most played take the big blocks; everything else keeps the chosen order.
function arrange(items: Entry[][]) { // handed to useLib, so ranges and prev/next follow what is on screen
  const top = items.filter(p => played(p) > 0).sort((a, b) => played(b) - played(a)).slice(0, 3)
  return [...top, ...items.filter(p => !top.includes(p))]
}

export function PortLibrary() {
  const [same, setSame] = useRemembered('ht-same-size-ports', false)
  const [wasLayout, setWasLayout] = useRemembered<'grid' | 'row'>('ht-ports-layout', 'grid')
  const lib = useLib(same ? undefined : arrange)
  const { library, loaded, playlists, ui, navigate, search, setSearch, setView, setPicked, setOwnOrder, showFilters, setShowFilters, selection, setSelection,
    shownLibrary, background, sets, view, playlist, manual, followed, inOwnOrder, groups, closed, shown, open, openEntry, selected, act, order, fresh, dismissFresh, last, selectAll, saveSearch } = lib
  const running = useStore(s => !!s.library?.find(e => e.key === last?.key)?.running)

  if (!loaded || !ui) return <div className="ht-screen"><Spinner /></div>
  const art = background && <img src={background} alt="" className="ht-bg" />
  if (!library.length && !playlists.length) return (
    <div className="ht-screen ht-ports">
      {art}
      <h1>Your ports</h1>
      <Empty title="Your library is empty">
        <p>Get a port from Discover, add an app of your own, or follow a list.</p>
        <Button kind="main" onClick={() => navigate('/recomps/discover')}>Go to Discover</Button>
        <Button onClick={addApp}>Add an app of your own…</Button>
        <Button onClick={addPlaylist}>Follow or import a list…</Button>
      </Empty>
    </div>
  )

  const list = ui.layout === 'list' && !followed
  const selecting = !!selection
  const n = filterCount(ui.filter)
  const all = playlists.map(p => p.id)
  const go = (id: string) => { setView(id); setSelection(null) }
  const views = Object.entries(sets.fixed).map(([id, v]) => [id, id === 'all' ? 'Everything' : v.label, v.entries.length] as const)
  const block = (ports: Entry[], size?: string, style?: CSSProperties) => (
    <Block key={bestPort(ports).key} ports={ports} act={act} selecting={selecting} selected={ports.every(e => selection?.has(e.key))} order={order}
      size={size} style={style} picture={ui.picture} />
  )
  const sizing = { '--ht-size': ui.size / 100, gap: `${ui.gap}rem` } as CSSProperties

  const wall = (items: Entry[][]) => {
    if (!items.length) return null // the block layout has no shape for none
    if (same || inOwnOrder || ui.group !== 'none') return <div className="ht-wall ht-same" style={sizing}>{items.map(p => block(p))}</div>
    const { slots, rest } = layout(items.length, false)
    const total = items.reduce((t, p) => t + played(p), 0)
    return (
      <div className="ht-wall" style={sizing}>
        {items.map((p, i) => block(p, slots[i] ? (slots[i][2] > 2 ? 'xl' : slots[i][2] > 1 ? 'l' : 's') : 's', slots[i] && area(slots[i])))}
        {rest && (
          <div className="ht-rest" style={rest}>
            <strong>{items.length} {items.length === 1 ? 'port' : 'ports'}</strong>
            {total >= 36e5 && <span>{hours(total)}</span>}
            <Button size="small" onClick={() => navigate('/recomps/discover')}>Find more</Button>
          </div>
        )}
      </div>
    )
  }

  // A followed list also names apps that aren't in the library yet.
  const listed = followed ? (playlist!.items ?? []).filter(i => `${i.app?.projectName ?? i.custom?.name} ${i.app?.name ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())) : []
  const followedList = () => !listed.length ? <Empty title="Nothing here">{search ? 'Nothing in this list matches.' : 'This list is empty.'}</Empty> : (
    <div className="ht-tiles" data-list>
      {listed.map((i, at) => {
        const entry = i.app && entryFor(library, i.app)
        if (entry) return block([entry])
        if (i.app) return (
          <div key={i.app.slug}>
            <Tile app={i.app} />
            {canInstall(i.app) && <Button size="small" onClick={() => run(recomps.add(i.app!.slug))}>Add to library</Button>}
          </div>
        )
        return <div key={at} className="ht-custom"><strong>{i.custom?.name}</strong><span>{i.custom?.provider} · {i.custom?.repository}</span>{i.url && <Link url={i.url}>Open</Link>}</div>
      })}
    </div>
  )

  const content = groups.map(g => (
    <section key={g.id} className="ht-group">
      {ui.group !== 'none' && (
        <div className="ht-grouphead">
          <button type="button" className="ht-pill" aria-expanded={!closed(g.id)}
            onClick={() => setUi({ collapsed: closed(g.id) ? ui.collapsed.filter(c => c !== `${ui.group}:${g.id}`) : [...ui.collapsed, `${ui.group}:${g.id}`] })}>
            <Icon name={closed(g.id) ? 'chevronRight' : 'chevronDown'} />{g.label} {g.items.length}
          </button>
          {g.id && <Button size="small" aria-pressed={ui.pinned === g.id} onClick={() => setUi({ pinned: ui.pinned === g.id ? '' : g.id })}>{ui.pinned === g.id ? 'Unpin' : 'Pin to top'}</Button>}
        </div>
      )}
      {!closed(g.id) && (list
        ? <div className="ht-rows">{g.items.map(p => <ListRow key={bestPort(p).key} ports={p} act={act} selecting={selecting} selected={p.every(e => selection?.has(e.key))} open={p === open} order={order} />)}</div>
        : ui.layout === 'row' ? <div className="ht-row" style={sizing} onWheel={e => { if (!e.shiftKey) e.currentTarget.scrollLeft += e.deltaY }}>{g.items.map(p => block(p))}</div>
        : wall(g.items))}
    </section>
  ))
  const nothing = <Empty title="Nothing here">{search || n ? 'Nothing matches the search and filters.' : view === 'hidden' ? 'No hidden apps.' : manual ? 'Add apps from their menu.' : 'Nothing to show.'}</Empty>
  const body = followed ? followedList() : !shown.length && !groups.some(g => g.items.length) ? nothing : content

  return (
    <div className="ht-screen ht-ports" onKeyDown={e => { if (e.key === 'Escape' && selection) setSelection(null) }}>
      {art}
      <h1 className="sr-only">Your ports</h1>
      <div className="ht-bar">
        <div className="ht-pills">
          {views.map(([id, label, count]) => <button key={id} type="button" className="ht-pill" data-focus-id={`view:${id}`} aria-pressed={view === id && !playlist} onClick={() => go(id)}>{label} <b>{count}</b></button>)}
          {sets.lists.map(({ p, entries }) => (
            <button key={p.id} type="button" className="ht-pill ht-list-pill" data-focus-id={`view:${p.id}`} aria-pressed={playlist?.id === p.id} onClick={() => go(p.id)}
              {...dragSort(p.id, all, next => run(recomps.orderPlaylists(next)))} onContextMenu={e => { e.preventDefault(); playlistMenu(p, playlists) }}>
              {p.name} <b>{p.kind === 'followed' ? p.items?.length ?? 0 : entries.length}</b>
            </button>
          ))}
          <button type="button" className="ht-pill ht-ink" onClick={addPlaylist}>New playlist</button>
        </div>
      </div>
      <div className="ht-bar">
        <label className="ht-search"><Icon name="search" /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search your library" aria-label="Search your library" /></label>
        {followed ? <Button onClick={viewOptions}>View</Button> : <>
          <Button aria-haspopup="dialog" onClick={() => setShowFilters(true)}>Sort and filters{n ? ` (${n})` : ''}</Button>
          <Button aria-pressed={list} onClick={() => { if (!list) setWasLayout(ui.layout as 'grid' | 'row'); setUi({ layout: list ? wasLayout : 'list' }) }}>List</Button>
          <Switch label="Same size" on={same} set={setSame} />
        </>}
        {!followed && <Button aria-pressed={selecting} onClick={() => setSelection(selection ? null : new Set())}>Select</Button>}
        <Button onClick={addApp}>Add an app</Button>
      </div>

      <div className="ht-notes">
      {fresh.length > 0 && !selection && (
        <div className="ht-note">
          <strong>{fresh.length} {fresh.length === 1 ? 'update' : 'updates'} ready</strong>
          <Button size="small" onClick={() => navigate('/recomps/downloads')}>See updates</Button>
          <Button size="small" onClick={dismissFresh}>Not now</Button>
        </div>
      )}
      {last && view === 'all' && !list && !playlist && (
        <div className="ht-note ht-carry">
          <span><strong>Continue playing {portName(last)}</strong>{last.lastPlayed ? ` · ${ago(last.lastPlayed)}` : ''}</span>
          {last.app && <Rating app={last.app} variant="line" />}
          {running ? <StopButton appKey={last.key} /> : <Button size="small" icon="play" onClick={() => play(last.key)}>Continue</Button>}
          {last.app && <Button size="small" onClick={() => navigate(`/recomps/app/${last.app!.slug}`)}>Its page</Button>}
        </div>
      )}
      </div>
      {playlist && (
        <div className="ht-head">
          <h2>{playlist.name}</h2>
          <span className="ht-sub">
            {followed ? [`Followed list${playlist.owner ? ` by ${playlist.owner}` : ''}`, 'updates by itself', playlist.unavailable ? `${playlist.unavailable} no longer available` : '', playlist.description].filter(Boolean).join(' · ')
              : playlist.kind === 'smart' ? 'Smart playlist: fills itself from its rules' : playlist.description || 'Drag cards, or use their menu, to reorder'}
          </span>
          <Button size="small" onClick={() => playlistMenu(playlist, playlists)}>Playlist options</Button>
        </div>
      )}

      {list ? (
        <div className="ht-split">
          <div className="ht-side">{body}</div>
          <div className="ht-pane">
            {openEntry && <>
              {open!.length > 1 && <div className="ht-pills">{open!.map(e => <button key={e.key} type="button" className="ht-pill" aria-pressed={e === openEntry} onClick={() => setPicked(e.key)}>{portName(e)}</button>)}</div>}
              {openEntry.app ? <PortView key={openEntry.app.slug} slug={openEntry.app.slug} embedded />
                : <Empty title={portName(openEntry)}><Button onClick={() => act.menu([openEntry])}>Options…</Button></Empty>}
            </>}
          </div>
        </div>
      ) : body}

      {selection && (
        <div className="ht-select" role="toolbar" aria-label="Selected apps">
          <strong>{selected.length} selected</strong>
          <Button size="small" onClick={selectAll}>All</Button>
          {bulkActions(selected, view, setSelection).map(([label, onClick]) => <Button key={label} size="small" disabled={!selected.length} onClick={onClick}>{label}</Button>)}
          <Button size="small" kind="main" onClick={() => setSelection(null)}>Done</Button>
        </div>
      )}

      {showFilters && !followed && (
        <Dialog wide label="Sort and filters" onClose={() => setShowFilters(false)}>
          <Sheet title="Sort and filters" actions={<>
            <Button disabled={!n && !search.trim()} onClick={saveSearch}>Save as smart playlist…</Button>
            <Button disabled={!n} onClick={() => setUi({ filter: {} })}>Clear filters</Button>
            <Button kind="main" onClick={() => setShowFilters(false)}>Done</Button>
          </>}>
            <h3>Sort</h3>
            <div className="ht-chips">
              {manual && <Chip on={inOwnOrder} onClick={() => setOwnOrder(true)}>Playlist order</Chip>}
              {(Object.keys(sorts) as SortId[]).map(id => <Chip key={id} on={!inOwnOrder && ui.sort === id} onClick={() => { setOwnOrder(false); setUi({ sort: id, reverse: false }) }}>{sorts[id].label}</Chip>)}
              <Button size="small" disabled={inOwnOrder} aria-pressed={ui.reverse} onClick={() => setUi({ reverse: !ui.reverse })}>Reverse order {!!sorts[ui.sort].desc !== ui.reverse ? '↓' : '↑'}</Button>
            </div>
            <h3>Groups</h3>
            <div className="ht-chips">
              {([['none', 'No groups'], ['console', 'By console'], ['maker', 'By maker'], ['genre', 'By genre']] as [GroupId, string][]).map(([id, label]) =>
                <Chip key={id} on={ui.group === id} onClick={() => setUi({ group: id, pinned: '' })}>{label}</Chip>)}
            </div>
            <FilterFields value={ui.filter} library={shownLibrary} onChange={filter => setUi({ filter })} />
            <div className="ht-chips">
              <Button size="small" onClick={manageTags}>Manage tags…</Button>
              <Button size="small" onClick={viewOptions}>Pictures, sizes and layout…</Button>
            </div>
          </Sheet>
        </Dialog>
      )}
    </div>
  )
}
