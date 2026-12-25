import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { recomps } from '../api'
import { install, play, remove, rename, run, uninstall } from '../actions'
import { ago, artFor, heroFor, installedWhen, portName } from '../format'
import { hasUpdate, useStore } from '../store'
import { setBackdrop } from '../../components/Backdrop'
import { cardClass, gridClass } from '../components/AppCard'
import { AppState } from '../components/AppState'
import { useKeptPlace } from '../components/useKeptPlace'
import { Art, Button, Empty, Spinner } from '../components/ui'
import { MoreIcon, PlayIcon, SearchIcon } from '../components/Icons'
import type { Entry } from '../types'

const filters = {
  all: { label: 'All', test: (_: Entry) => true },
  installed: { label: 'Installed', test: (e: Entry) => !!e.installed },
  missing: { label: 'Not installed', test: (e: Entry) => !e.installed },
  updates: { label: 'Updates', test: hasUpdate },
}
const kept = { search: '', filter: 'all' as keyof typeof filters, sort: 'recent' }

function Menu({ entry, close }: { entry: Entry; close: () => void }) {
  const navigate = useNavigate()
  const slug = entry.app?.slug
  const items: [string, (() => void) | false][] = [
    ['Play', !!entry.installed && !entry.running && (() => play(entry.key))],
    ['Update', hasUpdate(entry) && !!slug && (() => install(slug, { releaseId: entry.update!.releaseId }))],
    ['Open folder', !!entry.installed && (() => run(recomps.openFolder(entry.key)))],
    ['App page', !!slug && (() => navigate(`/recomps/app/${slug}`))],
    ['Rename', () => rename(entry)],
    ['Uninstall', !!entry.installed && (() => uninstall(entry))],
    ['Remove from library', !entry.installed && (() => remove(entry))],
  ]
  return (
    <div data-gamepad-trap className="absolute bottom-10 right-2 z-20 w-48 rounded-lg border border-white/10 bg-surface-dark py-1 shadow-2xl"
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}
      onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close() }}
      ref={el => { if (el && !el.contains(document.activeElement)) el.querySelector('button')?.focus() }}>
      {items.map(([label, action]) => action && (
        <button key={label} onClick={() => { close(); action() }} className="block w-full px-3 py-2 text-left text-sm hover:bg-white/10">{label}</button>
      ))}
    </div>
  )
}

function Card({ entry }: { entry: Entry }) {
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  const slug = entry.app?.slug
  const closeMenu = () => {
    setMenu(false)
    document.querySelector<HTMLElement>(`[data-menu="${CSS.escape(entry.key)}"]`)?.focus()
  }
  useEffect(() => {
    if (!menu) return
    const outside = (e: MouseEvent) => { if (!(e.target as Element).closest('[data-gamepad-trap], [data-menu]')) setMenu(false) }
    window.addEventListener('mousedown', outside)
    return () => window.removeEventListener('mousedown', outside)
  }, [menu])
  // content-visibility would cut the open menu off.
  return (
    <div className={`relative ${menu ? 'flex min-w-0 flex-col p-2 z-10' : cardClass}`} onContextMenu={e => { e.preventDefault(); setMenu(true) }}>
      <button data-focus-id={entry.key} onClick={() => (slug ? navigate(`/recomps/app/${slug}`) : setMenu(true))} className="block w-full rounded-xl text-left">
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/10">
          <Art sources={artFor(entry.app)} name={portName(entry)} className={`h-full w-full ${entry.installed ? '' : 'opacity-60'}`} />
          {hasUpdate(entry) && <span className="absolute right-1.5 top-1.5 rounded bg-go px-1.5 text-[0.65rem] font-bold">Update</span>}
          {entry.withdrawn && <span className="absolute left-1.5 top-1.5 rounded bg-red-600 px-1.5 text-[0.65rem] font-bold">Withdrawn</span>}
        </div>
        <p className="mt-2 truncate text-sm font-bold">{portName(entry)}</p>
        <p className="truncate text-xs text-gray-400">{entry.app?.games?.[0]?.title ?? ' '}</p>
      </button>
      <div className="mt-2 flex gap-1.5">
        <div className="min-w-0 flex-1">{slug && <AppState app={entry.app} entry={entry} slug={slug} />}</div>
        <Button data-menu={entry.key} className="shrink-0 !px-2 !py-1.5" aria-label={`Menu for ${portName(entry)}`} aria-expanded={menu} onClick={() => (menu ? closeMenu() : setMenu(true))}><MoreIcon /></Button>
      </div>
      {menu && <Menu entry={entry} close={closeMenu} />}
    </div>
  )
}

function Hero({ entry }: { entry: Entry }) {
  const navigate = useNavigate()
  const hero = heroFor(entry.app)
  useEffect(() => { setBackdrop(hero.find(Boolean)) }, [hero.find(Boolean)]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative mb-4 h-52 overflow-hidden rounded-2xl border border-white/10">
      <Art sources={hero} name="" className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 bg-gradient-to-r from-surface-dark via-surface-dark/70 to-transparent" />
      <div className="relative flex h-full flex-col justify-end p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">Continue playing</p>
        <p className="truncate text-2xl font-black">{portName(entry)} <span className="text-sm font-normal text-muted">{entry.installed!.version}</span></p>
        <p className="text-sm text-gray-300">Played {ago(entry.lastPlayed)}</p>
        <div className="mt-3 flex gap-2">
          <Button kind="primary" className="min-w-[9rem]" disabled={entry.running} onClick={() => play(entry.key)}><PlayIcon />{entry.running ? 'Running' : 'Play'}</Button>
          {entry.app && <Button onClick={() => navigate(`/recomps/app/${entry.app!.slug}`)}>App page</Button>}
        </div>
      </div>
    </div>
  )
}

export function Library() {
  const { library, loaded } = useStore()
  const navigate = useNavigate()
  const [search, setSearch] = useState(kept.search)
  const [filter, setFilter] = useState(kept.filter)
  const [sort, setSort] = useState(kept.sort)
  Object.assign(kept, { search, filter, sort })
  useKeptPlace('library', loaded)

  if (!loaded) return <Spinner />
  if (!library.length) return (
    <Empty title="Your library is empty">
      <p>Games you get or add show up here, and work without the internet.</p>
      <Button kind="primary" onClick={() => navigate('/recomps/discover')}>Go to Discover</Button>
    </Empty>
  )

  const last = library.filter(e => e.installed && e.lastPlayed).sort((a, b) => b.lastPlayed! - a.lastPlayed!)[0]
  const needle = search.trim().toLowerCase()
  const shown = library
    .filter(e => filters[filter].test(e) && `${portName(e)} ${e.app?.games?.map(g => g.title).join(' ') ?? ''}`.toLowerCase().includes(needle))
    .sort((a, b) => (sort === 'name' ? portName(a).localeCompare(portName(b)) : installedWhen(b) - installedWhen(a)))
  const field = 'rounded-lg border border-white/10 bg-surface px-3 py-2 text-sm text-white focus:border-accent'

  return (
    <div className="flex gap-6">
      <aside className="w-40 shrink-0">
        <div className="sticky top-4 space-y-1">
          {(['all', 'installed', 'updates'] as const).map(k => (
            <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold ${filter === k ? 'bg-accent/25 text-white' : 'text-gray-300 hover:bg-white/5'}`}>
              {filters[k].label}<span className="text-xs text-muted tabular-nums">{library.filter(filters[k].test).length}</span>
            </button>
          ))}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {last && <Hero entry={last} />}
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[12rem] flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search your library" aria-label="Search your library" className={`${field} w-full pl-9`} />
          </div>
          <select value={filter} onChange={e => setFilter(e.target.value as keyof typeof filters)} aria-label="Show" className={field}>
            {Object.entries(filters).map(([v, f]) => <option key={v} value={v}>{f.label}</option>)}
          </select>
          <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort" className={field}>
            <option value="recent">Recent</option>
            <option value="name">Name</option>
          </select>
        </div>
        {shown.length ? <div className={gridClass}>{shown.map(e => <Card key={e.key} entry={e} />)}</div>
          : <Empty title="Nothing here"><p>Nothing in your library matches.</p></Empty>}
      </div>
    </div>
  )
}
