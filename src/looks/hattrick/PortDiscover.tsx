// Ports Discover: search and filter pills, a big colour slide block, console blocks, shelves and the results wall.
import { useState } from 'react'
import { hideApp } from '../../panels/ports/menus'
import { useOpenApp } from '../../panels/ports/AppCard'
import { DiscoverFilters } from '../../panels/ports/DiscoverFilters'
import { Shelves } from '../../panels/ports/Shelves'
import { sorts, useDiscover, useHiddenApps } from '../../core/ports/discover'
import { useFeatured, useNearShelf } from '../../core/ports/shelf'
import { groupByGame, orderShelves, type Shelf } from '../../recomps/discover'
import { heroFor } from '../../recomps/format'
import { ask } from '../../recomps/actions'
import { entryFor, setDiscover, useStore } from '../../recomps/store'
import { Credit } from '../../recomps/components/ui'
import type { AppQuery, CatalogApp } from '../../recomps/types'
import { Button, Chip, Dialog, Empty, Failed, Icon, IconButton, Rating, Sheet, Spinner } from '../../ui'
import { Fan, ground } from './common'
import { Tile, Tiles } from './portTile'

const Old = () => <p className="ht-note">Can't reach the catalog, so this may be out of date.</p>

function Slides() {
  const { open, data, error, retry, slides, at, setAt, setHeld, n, step } = useFeatured()
  const [paused, setPaused] = useState(false)
  if (!n) return error ? <Failed message={error} retry={retry} /> : !data ? <div className="ht-slide ht-skel" /> : null
  const app = slides[at % n]
  return (
    <section aria-label="Featured" className="ht-slide" style={ground(app.projectName)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(paused)} onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(paused)}>
      <div className="ht-slide-words">
        <h2 title={app.projectName}>{app.projectName}</h2>
        <p>{app.description ?? app.games?.[0]?.title}</p>
        <Rating app={app} variant="line" />
        <div className="ht-slide-acts">
          <button type="button" className="ht-play" data-focus-id="slide" onClick={() => open(app.slug)}><Icon name="chevronRight" />View</button>
          {n > 1 && <>
            <IconButton icon="chevronLeft" label="Previous" onClick={() => step(-1)} />
            <span className="ht-dots">{slides.map((s, i) => <button key={s.slug} type="button" tabIndex={-1} aria-label={s.projectName} aria-current={s === app} onClick={() => setAt(i)} />)}</span>
            <IconButton icon="chevronRight" label="Next" onClick={() => step(1)} />
            <Button size="small" aria-pressed={paused} onClick={() => { setPaused(!paused); setHeld(true) }}>{paused ? 'Resume slides' : 'Pause slides'}</Button>
          </>}
        </div>
      </div>
      <div className="ht-slide-art"><img key={app.slug} src={heroFor(app).find(Boolean)} alt="" /></div>
    </section>
  )
}

// One block per console in the catalog; those you own ports for come first and bigger, with their covers.
function Consoles({ consoles, seeAll }: { consoles: { id: string; name: string }[]; seeAll: (q: AppQuery) => void }) {
  const library = useStore(s => s.library)
  const [all, setAll] = useState(false)
  const mine = consoles.map(c => ({ ...c, own: (library ?? []).filter(e => e.app?.consoles?.includes(c.id)) }))
  const sorted = [...mine].sort((a, b) => b.own.length - a.own.length)
  if (!sorted.length) return null
  return (
    <section aria-label="Consoles">
      <h2>Consoles</h2>
      <div className="ht-consoles">
        {(all ? sorted : sorted.slice(0, 8)).map(c => (
          <button key={c.id} type="button" data-big={c.own.length > 0 || undefined} onClick={() => seeAll({ consoles: c.id })}>
            <strong>{c.name}</strong>
            {c.own.length > 0 && <span>{c.own.length} in your library</span>}
            <Fan games={c.own.slice(0, 3).map(e => ({ title: e.name, cover: e.app?.libraryArt?.capsule ?? null }))} />
          </button>
        ))}
      </div>
      {sorted.length > 8 && <Button size="small" onClick={() => setAll(!all)}>{all ? 'Fewer consoles' : `All ${sorted.length} consoles`}</Button>}
    </section>
  )
}

function Row({ shelf, seeAll }: { shelf: Shelf; seeAll: (q: AppQuery) => void }) {
  const { library, box, row, data, error, retry, items, scroll } = useNearShelf(shelf)
  if (data && !items.length) return null
  return (
    <section ref={box} className="ht-shelf" aria-label={shelf.title}>
      <div className="ht-head">
        <h2 className="ht-grow">{shelf.title}</h2>
        <Button size="small" onClick={() => seeAll(shelf.query)}>See all</Button>
        <IconButton icon="chevronLeft" label={`Scroll ${shelf.title} left`} onClick={() => scroll(-1)} />
        <IconButton icon="chevronRight" label={`Scroll ${shelf.title} right`} onClick={() => scroll(1)} />
      </div>
      {data?.stale && <Old />}
      {error ? <Failed message={error} retry={retry} /> : !data ? <Spinner />
        : <div ref={row} className="ht-row" data-list>{items.map(a => <Tile key={a.catalogId || a.id} app={a} entry={entryFor(library, a)} />)}</div>}
    </section>
  )
}

function Front({ consoles, seeAll }: { consoles: { id: string; name: string }[]; seeAll: (q: AppQuery) => void }) {
  const ui = useStore(s => s.discover)
  // Opened straight from start-up, the saved choices are not read yet.
  if (!ui) return <Spinner />
  return <>
    <Slides />
    <Consoles consoles={consoles} seeAll={seeAll} />
    {orderShelves(ui.order).filter(s => !ui.off.includes(s.id)).map(s => <Row key={s.id} shelf={s} seeAll={seeAll} />)}
    <Button onClick={() => ask(done => <Shelves done={() => done()} />)}>Edit shelves…</Button>
  </>
}

function HiddenOnly() {
  const { library, saved, apps } = useHiddenApps()
  if (!saved.hiddenApps.length && !saved.hiddenDevs.length) return <Empty title="Nothing is hidden" />
  return (
    <>
      <div className="ht-tiles" data-list>
        {saved.hiddenApps.map(({ slug, name }) => {
          const app = apps[slug]
          return app ? <Tile key={slug} app={app} entry={entryFor(library, app)} />
            : <div key={slug} className="ht-custom"><strong>{name}</strong><Button size="small" onClick={() => setDiscover({ hiddenApps: saved.hiddenApps.filter(x => x.slug !== slug) })}>Show again</Button></div>
        })}
      </div>
      {saved.hiddenDevs.map(d => (
        <p key={d.key} className="ht-note">All apps by {d.name}
          <Button size="small" onClick={() => setDiscover({ hiddenDevs: saved.hiddenDevs.filter(x => x.key !== d.key) })}>Show again</Button></p>
      ))}
    </>
  )
}

export function PortDiscover() {
  const d = useDiscover()
  const { library, saved, navigate, selection, setSelection, text, setText, term, sort, setSort, panel, setPanel, results, setResults, facets, games, input, sentinel, f, current, front, load, onlyHidden, toggle1, seeAll, chosen, addChosen, shown, set, chips, clear, toggleGames, toggleFront } = d
  const openApp = useOpenApp()
  const card = (a: CatalogApp) => <Tile key={a.slug} app={a} entry={entryFor(library, a)} selecting={!!selection} selected={selection?.has(a.slug)} onToggle={toggle1} />

  // In "Show games", ports of one game share a block; a lone port opens straight away.
  const gameCard = (ports: CatalogApp[]) => {
    const game = ports[0].games?.[0]
    if (!game) return card(ports[0])
    const one = ports.length === 1 ? ports[0] : undefined
    const art = game.art ?? ports[0].libraryArt?.capsule ?? ports[0].artwork
    return (
      <div key={game.slug} className="ht-tile">
        <button type="button" className="ht-cover" data-focus-id={game.slug} data-app={one?.slug} onClick={e => (one ? openApp(one.slug, e.currentTarget) : navigate(`/recomps/game/${game.slug}`))}>
          <span className="ht-art">{art && <img src={art} alt="" loading="lazy" />}</span>
          <span className="ht-cap"><strong>{game.title}</strong>{one && <Rating app={one} />}<span>{one ? one.projectName : `${ports.length} ports`}</span></span>
        </button>
      </div>
    )
  }

  return (
    <div className="ht-screen ht-ports ht-pdisc" onKeyDown={e => { if (e.key === 'Escape') { if (selection) setSelection(null); else setPanel(false) } }}>
      <h1 className="sr-only">Discover ports</h1>
      <div className="ht-bar">
        <label className="ht-search"><Icon name="search" /><input ref={input} type="search" value={text} onChange={e => setText(e.target.value)} placeholder="Search games and ports" aria-label="Search games and ports" /></label>
      </div>
      <div className="ht-bar">
        <Button aria-haspopup="dialog" onClick={() => setPanel(true)}>Filters{chips.length ? ` (${chips.length})` : ''}</Button>
        <Button aria-pressed={saved.games} onClick={toggleGames}>Show games</Button>
        <Button onClick={toggleFront}>{front ? 'All apps' : 'Front page'}</Button>
        {!front && !saved.games && <Button aria-pressed={!!selection} onClick={() => setSelection(selection ? null : new Map())}>Select</Button>}
      </div>

      {chips.length > 0 && (
        <div className="ht-chips">
          {chips.map(([label, patch]) => <button key={label} type="button" className="ht-pill" aria-label={`Remove filter ${label}`} onClick={() => set(patch)}>{label}<Icon name="close" /></button>)}
          {chips.length > 1 && <Button size="small" onClick={clear}>Clear all</Button>}
        </div>
      )}

      {games.length > 0 && (
        <section aria-label="Games">
          <h2>Games</h2>
          <div className="ht-games">
            {games.map(g => (
              <button key={g.id} type="button" onClick={() => navigate(`/recomps/game/${g.slug}`)}>
                <span>{(g.libraryArt?.capsule ?? g.artwork) && <img src={g.libraryArt?.capsule ?? g.artwork} alt="" />}</span>
                <span><strong>{g.title}</strong><span>{[g.year, g.appCount != null && `${g.appCount} port${g.appCount === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</span></span>
              </button>
            ))}
          </div>
        </section>
      )}

      {onlyHidden ? <HiddenOnly /> : front ? <Front consoles={facets?.consoles ?? []} seeAll={seeAll} /> : (
        <>
          {current?.stale && <Old />}
          {shown.length > 0 && <div className="ht-tiles" data-list>{saved.games ? groupByGame(shown).map(gameCard) : shown.map(card)}</div>}
          {current?.error ? <Failed message={current.error} retry={() => { setResults({ ...current, error: undefined }); if (!current.items.length) load() }} />
            : current && !current.done && f.mine === 'in' ? <p className="ht-note">Showing those found in what is loaded so far.<Button size="small" onClick={() => load(current.cursor ?? undefined)}>Look further</Button></p>
            : !current || !current.done ? <Spinner />
            : shown.length === 0 && (
              <Empty title="Nothing matches">
                <p>Try another search or remove a filter.{current.items.length > 0 && ' Some apps are hidden from Discover.'}</p>
                {chips.length > 0 && <Button onClick={clear}>Clear all filters</Button>}
              </Empty>
            )}
          <div ref={sentinel} style={{ height: 1 }} />
        </>
      )}

      {selection && !front && !onlyHidden && (
        <div className="ht-select" role="toolbar" aria-label="Selected apps">
          <strong>{chosen.length} selected</strong>
          <Button size="small" disabled={!chosen.length} onClick={() => addChosen(false)}>Add to library</Button>
          <Button size="small" disabled={!chosen.length} onClick={() => addChosen(true)}>Add to playlist…</Button>
          <Button size="small" disabled={!chosen.length} onClick={() => { hideApp(chosen); setSelection(null) }}>Hide</Button>
          <Button size="small" kind="main" onClick={() => setSelection(null)}>Done</Button>
        </div>
      )}
      <Credit />

      {panel && (
        <Dialog wide label="Filters" onClose={() => setPanel(false)}>
          <Sheet title="Filters" actions={<>
            {chips.length > 0 && <Button onClick={clear}>Clear all</Button>}
            <Button kind="main" onClick={() => setPanel(false)}>Done</Button>
          </>}>
            <h3>Sort</h3>
            <div className="ht-chips">
              {(Object.entries(sorts) as [typeof sort, string][]).map(([id, label]) => <Chip key={id} on={!term && sort === id} disabled={!!term} onClick={() => setSort(id)}>{label}</Chip>)}
            </div>
            <DiscoverFilters d={d} />
          </Sheet>
        </Dialog>
      )}
    </div>
  )
}
