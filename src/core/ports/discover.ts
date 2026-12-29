// Discover's search, filters, results and selection.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { errorText, recomps } from '../../recomps/api'
import { aiName, osName, thisOs, typeName, words } from '../../recomps/format'
import { entryFor, setDiscover, useStore } from '../../recomps/store'
import { discoverDefaults, visible } from '../../recomps/discover'
import { appPlaylists } from '../../recomps/components/menus'
import { run, showError } from '../../recomps/actions'
import { useOpenApp } from '../../recomps/components/AppCard'
import { useKeptPlace } from '../../recomps/components/useKeptPlace'
import type { AppQuery, CatalogApp, Entry, Facets, Game } from '../../recomps/types'

export const sorts = { added: 'Newest', updated: 'Recently updated', rating: 'Top rated', name: 'Name' } as const
export const genres = ['action', 'adventure', 'arcade', 'card-board', 'fighting', 'hack-and-slash', 'horror', 'party', 'platformer', 'puzzle', 'racing', 'rpg', 'sandbox', 'shooter', 'simulator', 'sports', 'stealth', 'strategy', 'survival']
export const formats: Record<string, string> = { archive: 'Archive', exe: 'Program', msi: 'Installer', appimage: 'AppImage', flatpak: 'Flatpak', dmg: 'Mac disk image', apk: 'Android package' }
export const verdicts: Record<string, string> = { runs: 'Runs well', minor: 'Minor problems', major: 'Major problems', broken: 'Not working', unrated: 'No reports' }

export interface Filters {
  consoles: string[]; platforms: string; projectTypes: string; genres: string[]; formats: string; verdicts: string
  easy: boolean; ai: '' | 'no-generated' | 'no-ai'; developer: string; developerName: string
  makers: string[]; mine: '' | 'in' | 'out' // mine is checked here, not by the catalog
}
export const noFilters: Filters = { consoles: [], platforms: '', projectTypes: '', genres: [], formats: '', verdicts: '', easy: false, ai: '', developer: '', developerName: '', makers: [], mine: '' }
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

export function useHiddenApps() {
  const library = useStore(s => s.library), saved = useStore(s => s.discover) ?? discoverDefaults
  const [apps, setApps] = useState<Record<string, CatalogApp | null>>({})
  const slugs = saved.hiddenApps.map(a => a.slug).join()
  useEffect(() => {
    for (const slug of slugs ? slugs.split(',') : []) recomps.app(slug).then(r => setApps(old => ({ ...old, [slug]: r.data.entry })), () => setApps(old => ({ ...old, [slug]: null })))
  }, [slugs])
  return { library, saved, apps }
}

const unique = (list: CatalogApp[]) => [...new Map(list.map(a => [a.catalogId || a.id, a])).values()]

export function useDiscover() {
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

  const clear = () => setFilters(noFilters)
  const toggleGames = () => { setBrowse(true); setSelection(null); setDiscover({ games: !saved.games }) }
  const toggleFront = () => { if (front) setBrowse(true); else { setBrowse(false); setDiscover({ games: false }); setText(''); setTerm(''); setSort('added'); setFilters({ ...noFilters, platforms: thisOs() }) } }
  return { library, ready, saved, navigate, selection, setSelection, text, setText, term, sort, setSort, filters, panel, setPanel, results, setResults, facets, games, input, sentinel, f, key, current, front, load, openApp, onlyHidden, setOnlyHidden, toggle1, seeAll, chosen, addChosen, shown, set, toggle, brands, developers, chips, clear, toggleGames, toggleFront }
}
