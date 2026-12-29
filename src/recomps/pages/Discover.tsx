import { useNavigate } from 'react-router-dom'
import { } from '../format'
import { entryFor, setDiscover } from '../store'
import { groupByGame } from '../discover'
import { hideApp } from '../../panels/ports/menus'
import { Front } from './discover/Front'
import { Rating } from '../../ui'
import { DiscoverFilters } from '../../panels/ports/DiscoverFilters'
import { AppCard, gridClass, useOpenApp } from '../../panels/ports/AppCard'
import { Art, Button, Credit, Empty, Failed, Offline, Spinner } from '../components/ui'
import { SearchIcon } from '../components/Icons'
import type { CatalogApp } from '../types'
import { sorts } from '../../core/ports/discover'
import type { Filters } from '../../core/ports/discover'
import { useHiddenApps } from '../../core/ports/discover'
import { useDiscover } from '../../core/ports/discover'

// What was hidden from Discover: apps as cards (their menu brings them back), developers as a list.
function HiddenOnly() {
  const { library, saved, apps } = useHiddenApps()
  if (!saved.hiddenApps.length && !saved.hiddenDevs.length) return <Empty title="Nothing is hidden" />
  return (
    <div className="mt-2 space-y-3">
      <div className={gridClass} data-list>
        {saved.hiddenApps.map(({ slug, name }) => {
          const app = apps[slug]
          return app ? <AppCard key={slug} app={app} entry={entryFor(library, app)} />
            : <div key={slug} className="p-2"><p className="text-sm font-bold">{name}</p><Button className="mt-2 !py-1 !text-xs" onClick={() => setDiscover({ hiddenApps: saved.hiddenApps.filter(x => x.slug !== slug) })}>Show again</Button></div>
        })}
      </div>
      {saved.hiddenDevs.map(d => (
        <p key={d.key} className="flex items-center gap-3 rounded-lg bg-white/5 px-4 py-2 text-sm"><span className="flex-1">All apps by {d.name}</span>
          <Button className="!py-1 !text-xs" onClick={() => setDiscover({ hiddenDevs: saved.hiddenDevs.filter(x => x.key !== d.key) })}>Show again</Button></p>
      ))}
    </div>
  )
}

function GameCard({ ports }: { ports: CatalogApp[] }) {
  const navigate = useNavigate()
  const openApp = useOpenApp()
  const one = ports.length === 1
  const game = ports[0].games![0]
  return (
    <div className="p-2">
      <button data-focus-id={game.slug} data-app={one ? ports[0].slug : undefined} onClick={e => (one ? openApp(ports[0].slug, e.currentTarget) : navigate(`/recomps/game/${game.slug}`))} className="block w-full rounded-xl text-left">
        <Art sources={[game.art, ports[0].libraryArt?.capsule, ports[0].artwork]} name={game.title} className="aspect-[2/3] w-full rounded-xl border border-white/10" />
        <p className="mt-2 truncate text-sm font-bold">{game.title}</p>
        <p className="truncate text-xs text-gray-400">{one ? ports[0].projectName : `${ports.length} ports`}</p>
        {one && <Rating app={ports[0]} className="mt-1" />}
      </button>
    </div>
  )
}

export function Discover() {
  const d = useDiscover()
  const { library, ready, saved, navigate, selection, setSelection, text, setText, term, sort, setSort, filters, panel, setPanel, results, setResults, games, input, sentinel, f, key, current, front, load, onlyHidden, toggle1, seeAll, chosen, addChosen, shown, set, chips, clear, toggleGames, toggleFront } = d
  const card = (a: CatalogApp) => <AppCard key={a.catalogId || a.id} app={a} entry={entryFor(library, a)}
    selecting={!!selection} selected={selection?.has(a.slug)} onToggle={toggle1} />

  const field = 'rounded-lg border border-white/10 bg-surface px-3 py-2 text-sm text-white focus:border-accent'
  return (
    <div onKeyDown={e => { if (e.key === 'Escape' && selection) setSelection(null); else if (e.key === 'Escape') setPanel(false) }}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input ref={input} type="search" value={text} onChange={e => setText(e.target.value)} placeholder="Search games and ports" aria-label="Search" className={`${field} w-full pl-9`} />
        </div>
        <select value={sort} onChange={e => setSort(e.target.value as keyof typeof sorts)} disabled={!!term} aria-label="Sort" title={term ? 'Search results come in best-match order' : 'Sort'} className={`${field} disabled:opacity-50`}>
          {Object.entries(sorts).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Button kind={panel ? 'primary' : 'plain'} aria-expanded={panel} onClick={() => setPanel(!panel)}>Filters{chips.length > 0 && ` (${chips.length})`}</Button>
        <Button aria-pressed={saved.games} kind={saved.games ? 'primary' : 'plain'} onClick={toggleGames}>Show games</Button>
        <Button onClick={toggleFront}>{front ? 'All apps' : 'Front page'}</Button>
        {!front && !saved.games && <Button aria-pressed={!!selection} kind={selection ? 'primary' : 'plain'} onClick={() => setSelection(selection ? null : new Map())}>Select</Button>}
      </div>

      {panel && <DiscoverFilters d={d} />}

      <div className="mt-3 flex min-h-[1.75rem] flex-wrap items-center gap-1.5">
        {chips.map(([label, patch]) => (
          <button key={label} onClick={() => set(patch)} aria-label={`Remove filter ${label}`} className="rounded-full bg-accent/20 px-3 py-1 text-xs text-white hover:bg-accent/40">{label} <span aria-hidden>✕</span></button>
        ))}
        {chips.length > 1 && <button onClick={clear} className="rounded-full px-2 py-1 text-xs text-muted hover:text-white">Clear all</button>}
      </div>

      {games.length > 0 && (
        <div className="mb-3 mt-2">
          <h2 className="mb-2 text-sm font-bold">Games</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
            {games.map(g => (
              <button key={g.id} onClick={() => navigate(`/recomps/game/${g.slug}`)} className="flex items-center gap-3 rounded-xl bg-surface/80 p-2 text-left hover:bg-surface-light">
                <Art sources={[g.libraryArt?.capsule, g.artwork]} name="" className="h-16 w-11 shrink-0 rounded-md" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{g.title}</span>
                  <span className="block text-xs text-muted">{[g.year, g.appCount != null && `${g.appCount} port${g.appCount === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {onlyHidden ? <HiddenOnly /> : front ? (ready ? <Front seeAll={seeAll} /> : <Spinner />) : (
        <div className="mt-2">
          {current?.stale && <Offline />}
          {shown.length > 0 && (
            <div className={gridClass} data-list>
              {saved.games ? groupByGame(shown).map(ports => (ports[0].games?.[0] ? <GameCard key={ports[0].games[0].slug} ports={ports} /> : card(ports[0]))) : shown.map(card)}
            </div>
          )}
          {current?.error ? <Failed message={current.error} retry={() => { setResults({ ...current, error: undefined }); if (!current.items.length) load() }} />
            : current && !current.done && f.mine === 'in' ? <div className="py-4 text-center"><p className="mb-2 text-sm text-muted">Showing those found in what is loaded so far.</p><Button onClick={() => load(current.cursor!)}>Look further</Button></div>
            : !current || !current.done ? <Spinner />
            : shown.length === 0 && <Empty title="Nothing matches"><p>Try another search or remove a filter.{current.items.length > 0 && ' Some apps are hidden from Discover.'}</p>{chips.length > 0 && <Button onClick={clear}>Clear all filters</Button>}</Empty>}
          <div ref={sentinel} className="h-px" />
        </div>
      )}
      {selection && !front && !onlyHidden && (
        <div className="sticky bottom-0 z-20 mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-surface p-2 shadow-2xl" role="toolbar" aria-label="Selected apps">
          <span className="flex-1 px-2 text-sm font-semibold tabular-nums">{chosen.length} selected</span>
          <Button disabled={!chosen.length} onClick={() => addChosen(false)}>Add to library</Button>
          <Button disabled={!chosen.length} onClick={() => addChosen(true)}>Add to playlist…</Button>
          <Button disabled={!chosen.length} onClick={() => { hideApp(chosen); setSelection(null) }}>Hide</Button>
          <Button kind="primary" onClick={() => setSelection(null)}>Done</Button>
        </div>
      )}
      <Credit />
    </div>
  )
}
