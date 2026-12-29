import { useEffect, useRef } from 'react'
import { useDiscover, useHiddenApps } from '../../core/ports/discover'
import { useFeatured, useNearShelf } from '../../core/ports/shelf'
import { useRemembered } from '../../hooks/usePageMemory'
import { AppCard, gridClass } from '../../panels/ports/AppCard'
import { DiscoverFilters } from '../../panels/ports/DiscoverFilters'
import { hideApp } from '../../panels/ports/menus'
import { Shelves } from '../../panels/ports/Shelves'
import { ask } from '../../recomps/actions'
import { Art, Credit } from '../../recomps/components/ui'
import { groupByGame, orderShelves, type Shelf } from '../../recomps/discover'
import { heroFor } from '../../recomps/format'
import { entryFor, setDiscover, useStore } from '../../recomps/store'
import type { AppQuery, CatalogApp } from '../../recomps/types'
import { Button, Chip, Empty, Failed, IconButton, Rating, Spinner } from '../../ui'
import { Head, Sect } from './common'

const offline = <p className="dl-note">The catalog could not be reached. Showing saved copies.</p>

function Slides() {
  const { open, data, error, retry, slides, at, setAt, setHeld, n, step } = useFeatured()
  const [paused, setPaused] = useRemembered('slidesPaused', false)
  // useFeatured only knows "held": pause holds it for as long as it is on.
  useEffect(() => { if (paused) setHeld(true) }, [paused, setHeld])
  if (!n) return <div className="dp-slide">{error ? <Failed message={error} retry={retry} /> : !data && <Spinner />}</div>
  const app = slides[at % n]
  return (
    <section className="dp-slide" aria-label="Featured" onFocus={() => setHeld(true)} onBlur={() => setHeld(paused)}
      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(paused)}>
      <img key={app.slug} src={heroFor(app).find(Boolean)} alt="" />
      <div>
        <h2>{app.projectName}</h2>
        <p>{app.description ?? app.games?.[0]?.title}</p>
        <Rating app={app} variant="line" />
        <div className="dp-inline">
          <Button kind="main" data-focus-id="slide" onClick={() => open(app.slug)}>View</Button>
          {n > 1 && <>
            <IconButton icon="chevronLeft" label="Previous" onClick={() => step(-1)} />
            {slides.map((s, i) => <button key={s.slug} type="button" tabIndex={-1} className="dp-dot" aria-label={s.projectName} aria-current={s === app || undefined} onClick={() => setAt(i)} />)}
            <IconButton icon="chevronRight" label="Next" onClick={() => step(1)} />
            <Button size="small" aria-pressed={paused} onClick={() => { setPaused(!paused); setHeld(!paused) }}>{paused ? 'Play slides' : 'Pause slides'}</Button>
          </>}
        </div>
      </div>
    </section>
  )
}

function ShelfRow({ shelf, seeAll }: { shelf: Shelf; seeAll: (q: AppQuery) => void }) {
  const { library, box, row, data, error, retry, items, scroll } = useNearShelf(shelf)
  if (data && !items.length) return null
  return (
    <section ref={box} className="dp-shelf" aria-label={shelf.title}>
      <Sect title={shelf.title}>
        <span className="dp-inline">
          <Button size="small" kind="quiet" onClick={() => seeAll(shelf.query)}>See all</Button>
          <IconButton icon="chevronLeft" label={`Scroll ${shelf.title} left`} onClick={() => scroll(-1)} />
          <IconButton icon="chevronRight" label={`Scroll ${shelf.title} right`} onClick={() => scroll(1)} />
        </span>
      </Sect>
      {data?.stale && offline}
      {error ? <Failed message={error} retry={retry} /> : !data ? <Spinner />
        : <div ref={row} data-list className="dp-row">{items.map(a => <AppCard key={a.catalogId || a.id} app={a} entry={entryFor(library, a)} />)}</div>}
    </section>
  )
}

function Front({ seeAll }: { seeAll: (q: AppQuery) => void }) {
  const ui = useStore(s => s.discover!)
  return <>
    <Slides />
    {orderShelves(ui.order).filter(s => !ui.off.includes(s.id)).map(s => <ShelfRow key={s.id} shelf={s} seeAll={seeAll} />)}
    <div className="dp-more"><Button onClick={() => ask(done => <Shelves done={() => done()} />)}>Edit shelves…</Button></div>
  </>
}

// What was hidden: apps as cards (their menu brings them back), developers as a list.
function HiddenOnly() {
  const { library, saved, apps } = useHiddenApps()
  if (!saved.hiddenApps.length && !saved.hiddenDevs.length) return <Empty title="Nothing is hidden" />
  return <>
    <div className={gridClass} data-list>
      {saved.hiddenApps.map(({ slug, name }) => {
        const app = apps[slug]
        return app ? <AppCard key={slug} app={app} entry={entryFor(library, app)} />
          : <p key={slug}>{name} <Button size="small" onClick={() => setDiscover({ hiddenApps: saved.hiddenApps.filter(x => x.slug !== slug) })}>Show again</Button></p>
      })}
    </div>
    {saved.hiddenDevs.map(d => <p key={d.key} className="dp-inline">All apps by {d.name} <Button size="small" onClick={() => setDiscover({ hiddenDevs: saved.hiddenDevs.filter(x => x.key !== d.key) })}>Show again</Button></p>)}
  </>
}

export function PortsDiscover() {
  const d = useDiscover()
  const { library, ready, saved, navigate, selection, setSelection, text, setText, term, sort, setSort, panel, setPanel, setResults, games, input, sentinel, f, current, front, load, openApp, onlyHidden, toggle1, seeAll, chosen, addChosen, shown, set, chips, clear, toggleGames, toggleFront } = d
  const card = (a: CatalogApp) => <AppCard key={a.catalogId || a.id} app={a} entry={entryFor(library, a)} selecting={!!selection} selected={selection?.has(a.slug)} onToggle={toggle1} />
  const box = useRef<HTMLDivElement>(null)
  return (
    <div ref={box} className="dl-page" onKeyDown={e => { if (e.key !== 'Escape') return; if (selection) setSelection(null); else setPanel(false) }}>
      <Head title="Discover" />
      <div className="dp-tools">
        <span className="ui-field"><input ref={input} type="search" value={text} onChange={e => setText(e.target.value)} placeholder="Search games and ports, or paste a link" aria-label="Search" /></span>
        <span className="ui-choice"><select value={sort} onChange={e => setSort(e.target.value as typeof sort)} disabled={!!term} aria-label="Sort" title={term ? 'Search results come in best-match order' : 'Sort'}>
          <option value="added">Newest</option><option value="updated">Recently updated</option><option value="rating">Top rated</option><option value="name">Name</option>
        </select></span>
        <Button aria-expanded={panel} onClick={() => setPanel(!panel)}>Filters{chips.length > 0 && ` (${chips.length})`}</Button>
        <Button aria-pressed={saved.games} onClick={toggleGames}>Show games</Button>
        <Button onClick={toggleFront}>{front ? 'All apps' : 'Front page'}</Button>
        {!front && !saved.games && <Button aria-pressed={!!selection} onClick={() => setSelection(selection ? null : new Map())}>Select</Button>}
      </div>
      {panel && <DiscoverFilters d={d} />}
      {chips.length > 0 && <div className="dp-chips">
        {chips.map(([label, patch]) => <Chip key={label} aria-label={`Remove filter ${label}`} onClick={() => set(patch)}>{label} ✕</Chip>)}
        {chips.length > 1 && <Button size="small" kind="quiet" onClick={clear}>Clear all</Button>}
      </div>}
      {games.length > 0 && <>
        <Sect title="Games" />
        <div className="dp-games">
          {games.map(g => (
            <button key={g.id} type="button" onClick={() => navigate(`/recomps/game/${g.slug}`)}>
              <Art sources={[g.libraryArt?.capsule, g.artwork]} name="" className="dp-mini" />
              <span><b>{g.title}</b><span>{[g.year, g.appCount != null && `${g.appCount} port${g.appCount === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</span></span>
            </button>
          ))}
        </div>
      </>}
      {onlyHidden ? <HiddenOnly /> : front ? (ready ? <Front seeAll={seeAll} /> : <Spinner />) : <>
        {current?.stale && offline}
        {shown.length > 0 && <div className={gridClass} data-list>
          {saved.games ? groupByGame(shown).map(ports => {
            const game = ports[0].games?.[0], one = ports.length === 1
            if (!game) return card(ports[0])
            return (
              <button key={game.slug} type="button" className="dp-game" data-focus-id={game.slug} data-app={one ? ports[0].slug : undefined}
                onClick={e => (one ? openApp(ports[0].slug, e.currentTarget) : navigate(`/recomps/game/${game.slug}`))}>
                <Art sources={[game.art, ports[0].libraryArt?.capsule, ports[0].artwork]} name={game.title} className="dp-gameart" />
                <b>{game.title}</b><span>{one ? ports[0].projectName : `${ports.length} ports`}</span>
                {one && <Rating app={ports[0]} />}
              </button>
            )
          }) : shown.map(card)}
        </div>}
        {current?.error ? <Failed message={current.error} retry={() => { setResults({ ...current, error: undefined }); if (!current.items.length) load() }} />
          : current && !current.done && f.mine === 'in' ? <Empty title="Showing those found in what is loaded so far"><Button onClick={() => load(current.cursor!)}>Look further</Button></Empty>
          : !current || !current.done ? <Spinner />
          : shown.length === 0 && <Empty title="Nothing matches">Try another search or remove a filter.{current.items.length > 0 && ' Some apps are hidden from Discover.'}{chips.length > 0 && <><br /><Button onClick={clear}>Clear all filters</Button></>}</Empty>}
        <div ref={sentinel} style={{ height: 1 }} />
      </>}
      {selection && !front && !onlyHidden && (
        <div className="dp-bulk" role="toolbar" aria-label="Selected apps">
          <b>{chosen.length} selected</b>
          <Button disabled={!chosen.length} onClick={() => addChosen(false)}>Add to library</Button>
          <Button disabled={!chosen.length} onClick={() => addChosen(true)}>Add to playlist…</Button>
          <Button disabled={!chosen.length} onClick={() => { hideApp(chosen); setSelection(null) }}>Hide</Button>
          <Button kind="main" onClick={() => setSelection(null)}>Done</Button>
        </div>
      )}
      <Credit />
    </div>
  )
}
