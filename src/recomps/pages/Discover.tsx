import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { errorText, recomps } from '../api'
import { aiName, osName, thisOs, typeName, words } from '../format'
import { entryFor, setDiscover, useStore } from '../store'
import { discoverDefaults, groupByGame, visible } from '../discover'
import { appPlaylists, hideApp, Toggle } from '../components/menus'
import { run, showError } from '../actions'
import { Front } from './discover/Front'
import { AppCard, gridClass, useOpenApp } from '../components/AppCard'
import { useKeptPlace } from '../components/useKeptPlace'
import { Art, Button, Credit, Empty, Failed, Offline, Spinner } from '../components/ui'
import { SearchIcon } from '../components/Icons'
import type { AppQuery, CatalogApp, Entry, Facets, Game } from '../types'

const sorts = { added: 'Newest', updated: 'Recently updated', rating: 'Top rated', name: 'Name' } as const
const genres = ['action', 'adventure', 'arcade', 'card-board', 'fighting', 'hack-and-slash', 'horror', 'party', 'platformer', 'puzzle', 'racing', 'rpg', 'sandbox', 'shooter', 'simulator', 'sports', 'stealth', 'strategy', 'survival']
const formats: Record<string, string> = { archive: 'Archive', exe: 'Program', msi: 'Installer', appimage: 'AppImage', flatpak: 'Flatpak', dmg: 'Mac disk image', apk: 'Android package' }
const verdicts: Record<string, string> = { runs: 'Runs well', minor: 'Minor problems', major: 'Major problems', broken: 'Not working', unrated: 'No reports' }

interface Filters {
  consoles: string[]; platforms: string; projectTypes: string; genres: string[]; formats: string; verdicts: string
  easy: boolean; ai: '' | 'no-generated' | 'no-ai'; developer: string; developerName: string
  makers: string[]; mine: '' | 'in' | 'out' // mine is checked here, not by the catalog
}
const noFilters: Filters = { consoles: [], platforms: '', projectTypes: '', genres: [], formats: '', verdicts: '', easy: false, ai: '', developer: '', developerName: '', makers: [], mine: '' }
interface Results { key: string; items: CatalogApp[]; cursor?: string | null; done: boolean; stale: boolean; error?: string }

// Kept while the app is open, so leaving Discover and coming back changes nothing.
const kept = {
  text: '', term: '', sort: 'added' as keyof typeof sorts, filters: null as Filters | null, panel: false,
  browse: false, results: null as Results | null, facets: undefined as Facets | undefined,
}
function useKept<K extends keyof typeof kept>(name: K, initial: () => (typeof kept)[K] = () => kept[name]) {
  const [value, setValue] = useState<(typeof kept)[K]>(initial)
  useEffect(() => { kept[name] = value }, [name, value])
  return [value, setValue] as const
}

// What was hidden from Discover: apps as cards (their menu brings them back), developers as a list.
function HiddenOnly() {
  const library = useStore(s => s.library), saved = useStore(s => s.discover) ?? discoverDefaults
  const [apps, setApps] = useState<Record<string, CatalogApp | null>>({})
  const slugs = saved.hiddenApps.map(a => a.slug).join()
  useEffect(() => {
    for (const slug of slugs ? slugs.split(',') : []) recomps.app(slug).then(r => setApps(old => ({ ...old, [slug]: r.data.entry })), () => setApps(old => ({ ...old, [slug]: null })))
  }, [slugs])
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

const unique = (list: CatalogApp[]) => [...new Map(list.map(a => [a.catalogId || a.id, a])).values()]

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
      </button>
    </div>
  )
}

export function Discover() {
  const library = useStore(s => s.library)
  const ready = useStore(s => !!s.discover), saved = useStore(s => s.discover) ?? discoverDefaults
  const navigate = useNavigate()
  const { state } = useLocation() as { state: { search?: number } | null }
  const [browse, setBrowse] = useKept('browse')
  const [selection, setSelection] = useState<Map<string, CatalogApp> | null>(null)
  const [text, setText] = useKept('text')
  const [term, setTerm] = useKept('term')
  const [sort, setSort] = useKept('sort')
  const [filters, setFilters] = useKept('filters', () => kept.filters ?? { ...noFilters, platforms: thisOs() })
  const [panel, setPanel] = useKept('panel')
  const [results, setResults] = useKept('results')
  const [facets, setFacets] = useKept('facets')
  const [games, setGames] = useState<(Game & { appCount?: number })[]>([])
  const input = useRef<HTMLInputElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)
  const loading = useRef<string | null>(null)
  const latest = useRef('')
  const f = filters!

  const query: AppQuery = {
    search: term || undefined, sort: term ? undefined : sort, limit: 24,
    makers: f.makers.join() || undefined,
    consoles: f.consoles.join() || undefined, platforms: f.platforms || undefined, projectTypes: f.projectTypes || undefined,
    genres: f.genres.join() || undefined, formats: f.formats || undefined, verdicts: f.verdicts || undefined,
    setup: f.easy ? 'easy' : undefined, ai: f.ai || undefined, developer: f.developer || undefined,
    hideDevelopers: saved.hiddenDevs.map(d => d.key).join() || undefined,
  }
  const key = JSON.stringify(query)
  latest.current = key
  const current = results?.key === key ? results : null
  const changed = JSON.stringify(f) !== JSON.stringify({ ...noFilters, platforms: thisOs() })
  const front = !browse && !saved.games && !term && !changed && sort === 'added'

  // One page at a time; an answer for a search that has since changed is dropped.
  const load = useCallback(async (cursor?: string) => {
    const tag = key + (cursor ?? '')
    if (loading.current === tag) return
    loading.current = tag
    try {
      const { data, stale } = await recomps.apps({ ...JSON.parse(key), cursor })
      if (latest.current !== key) return
      setResults(old => {
        const before = cursor && old?.key === key ? old.items : []
        return { key, items: unique([...before, ...data.items]), cursor: data.nextCursor, done: data.isDone || !data.nextCursor, stale }
      })
    } catch (e) {
      if (latest.current !== key) return
      setResults(old => ({ ...(cursor && old?.key === key ? old : { key, items: [], done: false, stale: false }), error: errorText(e) }))
    } finally {
      if (loading.current === tag) loading.current = null
    }
  }, [key, setResults])

  useEffect(() => {
    if (current || front) return
    document.querySelector('main')!.scrollTop = 0
    load()
  }, [key, !current, front, load]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (f.mine === 'in' || !current || current.done || current.error || !sentinel.current) return
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) load(current.cursor!) }, { root: document.querySelector('main'), rootMargin: '1500px' })
    seen.observe(sentinel.current)
    return () => seen.disconnect()
  }, [current, load, front, f.mine])

  const openApp = useOpenApp()
  // A pasted app link opens that app instead of being searched for.
  useEffect(() => {
    const t = setTimeout(async () => {
      if (!/quiverlauncher\.com\/apps\//i.test(text)) return setTerm(text.trim())
      setText(''); setTerm('')
      try {
        const slug = await recomps.appFromLink(text.trim())
        if (!slug) return void await showError('That link is not an app page.', 'Could not open it')
        await recomps.app(slug)
        openApp(slug)
      } catch (e) { await showError(`No app was found at that link. ${errorText(e)}`, 'Could not open it') }
    }, 300)
    return () => clearTimeout(t)
  }, [text, setTerm]) // eslint-disable-line react-hooks/exhaustive-deps
  const [onlyHidden, setOnlyHidden] = useState(false)
  useEffect(() => {
    setGames([])
    if (term.length < 2) return
    let live = true
    recomps.games(term).then(r => { if (live) setGames(r.data.items.slice(0, 4)) }, () => {})
    return () => { live = false }
  }, [term])
  useEffect(() => { if (!facets) recomps.facets().then(r => setFacets(r.data), () => {}) }, [facets, setFacets])
  useEffect(() => { if (state?.search) input.current?.focus() }, [state?.search])
  useKeptPlace('discover', front || !!current)
  const toggle1 = useCallback((app: CatalogApp) => setSelection(old => {
    const next = new Map(old ?? [])
    if (!next.delete(app.slug)) next.set(app.slug, app)
    return next
  }), [])
  const seeAll = (q: AppQuery) => {
    setFilters({ ...noFilters, platforms: thisOs(), consoles: q.consoles?.split(',') ?? [], verdicts: q.verdicts ?? '', easy: q.setup === 'easy' })
    setSort(q.sort ?? 'added'); setBrowse(true)
    document.querySelector('main')!.scrollTop = 0
  }
  const chosen = [...(selection?.values() ?? [])]
  const addChosen = async (playlists: boolean) => {
    const entries: Entry[] = []
    for (const a of chosen) if (!await run(recomps.add(a.slug).then(e => entries.push(e)))) return
    setSelection(null)
    if (playlists) await appPlaylists(entries)
  }
  const owned = (a: CatalogApp) => !!entryFor(library, a)
  const shown = visible(current?.items ?? [], { ...saved, hideOwned: saved.hideOwned && f.mine !== 'in' }, owned).filter(a => !f.mine || owned(a) === (f.mine === 'in'))
  const card = (a: CatalogApp) => <AppCard key={a.catalogId || a.id} app={a} entry={entryFor(library, a)}
    selecting={!!selection} selected={selection?.has(a.slug)} onToggle={toggle1} />

  const set = (patch: Partial<Filters>) => setFilters({ ...f, ...patch })
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])
  const brands = [...new Set(facets?.consoles.map(c => c.brand))]
  const developers = [...new Map([...(f.developer ? [[f.developer, f.developerName] as const] : []),
    ...(current?.items.flatMap(a => (a.developer ? [[a.developer.key, a.developer.name] as const] : [])) ?? [])])]
    .sort((a, b) => a[1].localeCompare(b[1]))

  const chips: [string, Partial<Filters>][] = [
    ...f.consoles.map(c => [facets?.consoles.find(x => x.id === c)?.name ?? c, { consoles: toggle(f.consoles, c) }] as [string, Partial<Filters>]),
    ...f.makers.map(m => [m === 'OtherPlatforms' ? 'Other makers' : m, { makers: toggle(f.makers, m) }] as [string, Partial<Filters>]),
    ...(f.mine ? [[f.mine === 'in' ? 'In my library only' : 'Not in my library', { mine: '' }] as [string, Partial<Filters>]] : []),
    ...(f.platforms ? [[osName[f.platforms as keyof typeof osName], { platforms: '' }] as [string, Partial<Filters>]] : []),
    ...(f.projectTypes ? [[typeName[f.projectTypes], { projectTypes: '' }] as [string, Partial<Filters>]] : []),
    ...f.genres.map(g => [words(g), { genres: toggle(f.genres, g) }] as [string, Partial<Filters>]),
    ...(f.formats ? [[formats[f.formats], { formats: '' }] as [string, Partial<Filters>]] : []),
    ...(f.verdicts ? [[verdicts[f.verdicts], { verdicts: '' }] as [string, Partial<Filters>]] : []),
    ...(f.easy ? [['Easy setup only', { easy: false }] as [string, Partial<Filters>]] : []),
    ...(f.ai ? [[f.ai === 'no-ai' ? 'No AI' : `No ${aiName('generated')}`, { ai: '' }] as [string, Partial<Filters>]] : []),
    ...(f.developer ? [[f.developerName, { developer: '' }] as [string, Partial<Filters>]] : []),
  ]

  const field = 'rounded-lg border border-white/10 bg-surface px-3 py-2 text-sm text-white focus:border-accent'
  const select = (label: string, value: string, options: [string, string][], onChange: (v: string) => void) => (
    <label className="flex flex-col gap-1 text-xs text-muted">{label}
      <select value={value} onChange={e => onChange(e.target.value)} className={field}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
  const any = (o: Record<string, string>): [string, string][] => [['', 'Any'], ...Object.entries(o)]
  const pill = (on: boolean, label: string, onClick: () => void, disabled = false) => (
    <button key={label} onClick={onClick} aria-pressed={on} disabled={disabled}
      className={`rounded-full px-2.5 py-1 text-xs disabled:opacity-40 ${on ? 'bg-accent text-white' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>{label}</button>
  )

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
        <Button aria-pressed={saved.games} kind={saved.games ? 'primary' : 'plain'} onClick={() => { setBrowse(true); setSelection(null); setDiscover({ games: !saved.games }) }}>Show games</Button>
        <Button onClick={() => { if (front) setBrowse(true); else { setBrowse(false); setDiscover({ games: false }); setText(''); setTerm(''); setSort('added'); setFilters({ ...noFilters, platforms: thisOs() }) } }}>{front ? 'All apps' : 'Front page'}</Button>
        {!front && !saved.games && <Button aria-pressed={!!selection} kind={selection ? 'primary' : 'plain'} onClick={() => setSelection(selection ? null : new Map())}>Select</Button>}
      </div>

      {panel && (
        <div className="mt-3 max-h-[45vh] space-y-4 overflow-y-auto rounded-xl border border-white/10 bg-surface/80 p-4">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
            {select('Platform', f.platforms, any({ windows: 'Windows', linux: 'Linux', macos: 'macOS', android: 'Android', ios: 'iOS' }), v => set({ platforms: v }))}
            {select('Type', f.projectTypes, any(typeName), v => set({ projectTypes: v }))}
            {select('Format', f.formats, any(formats), v => set({ formats: v }))}
            {select('Player verdict', f.verdicts, any(verdicts), v => set({ verdicts: v }))}
            {select('AI use', f.ai, [['', 'Any'], ['no-generated', 'Hide AI generated'], ['no-ai', 'Hide all AI use']], v => set({ ai: v as Filters['ai'] }))}
            {select('Developer', f.developer, [['', 'Any'], ...developers], v => set({ developer: v, developerName: developers.find(d => d[0] === v)?.[1] ?? '' }))}
            {select('My library', f.mine, [['', 'Any'], ['in', 'In my library only'], ['out', 'Not in my library']], v => set({ mine: v as Filters['mine'] }))}
          </div>
          <div>
            <p className="mb-1 text-xs text-muted">Maker</p>
            <div className="flex flex-wrap gap-1.5">{brands.map(m => pill(f.makers.includes(m), m === 'OtherPlatforms' ? 'Other' : m, () => set({ makers: toggle(f.makers, m) })))}</div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pill(f.easy, 'Easy setup only', () => set({ easy: !f.easy }))}
            <Toggle on={saved.hideOwned} onClick={() => setDiscover({ hideOwned: !saved.hideOwned })}>Hide apps in my library</Toggle>
            <Toggle on={onlyHidden} onClick={() => { setOnlyHidden(!onlyHidden); setSelection(null) }}>Only hidden</Toggle>
          </div>
          {brands.map(brand => (
            <div key={brand}>
              <p className="mb-1 text-xs text-muted">{brand === 'OtherPlatforms' ? 'Other' : brand}</p>
              <div className="flex flex-wrap gap-1.5">
                {facets!.consoles.filter(c => c.brand === brand).map(c =>
                  pill(f.consoles.includes(c.id), c.name, () => set({ consoles: toggle(f.consoles, c.id) }), !f.consoles.includes(c.id) && f.consoles.length >= 8))}
              </div>
            </div>
          ))}
          <div>
            <p className="mb-1 text-xs text-muted">Genre</p>
            <div className="flex flex-wrap gap-1.5">{genres.map(g => pill(f.genres.includes(g), words(g), () => set({ genres: toggle(f.genres, g) })))}</div>
          </div>
        </div>
      )}

      <div className="mt-3 flex min-h-[1.75rem] flex-wrap items-center gap-1.5">
        {chips.map(([label, patch]) => (
          <button key={label} onClick={() => set(patch)} aria-label={`Remove filter ${label}`} className="rounded-full bg-accent/20 px-3 py-1 text-xs text-white hover:bg-accent/40">{label} <span aria-hidden>✕</span></button>
        ))}
        {chips.length > 1 && <button onClick={() => setFilters(noFilters)} className="rounded-full px-2 py-1 text-xs text-muted hover:text-white">Clear all</button>}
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
            : shown.length === 0 && <Empty title="Nothing matches"><p>Try another search or remove a filter.{current.items.length > 0 && ' Some apps are hidden from Discover.'}</p>{chips.length > 0 && <Button onClick={() => setFilters(noFilters)}>Clear all filters</Button>}</Empty>}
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
