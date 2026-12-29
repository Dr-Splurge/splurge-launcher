// The TV tabs' state and data.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { errorText, recomps } from '../../recomps/api'
import { pick } from '../../recomps/actions'
import { useConsoleName } from '../../recomps/components/Filters'
import { discoverDefaults, visible, type Shelf } from '../../recomps/discover'
import { thisOs } from '../../recomps/format'
import { members, releaseTime, sortEntries, sorts, type SortId } from '../../recomps/match'
import { entryFor, hasUpdate, useReleaseDates, useStore } from '../../recomps/store'
import { useActions } from '../../recomps/tv/actions'
import { setTv, tvUi } from '../../recomps/tv/entry'
import { appItem, entryItem, type Item } from '../../recomps/tv/tiles'
import type { AppQuery, CatalogApp, Facets } from '../../recomps/types'

export const togglePin = (key: string) => {
  const pinned = tvUi().pinned
  setTv({ pinned: pinned.includes(key) ? pinned.filter(k => k !== key) : [...pinned, key].slice(-50) })
}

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

export function useTvHome() {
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
  return { library, loaded, setFocused, scroller, shown, current, entry }
}

const tvSorts: SortId[] = ['name', 'recent', 'played', 'playtime', 'rating', 'added', 'release']
let sortBy: SortId = 'name'

export function useTvLibrary() {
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
  return { id, library, sort, list }
}

export function useTvPlaylists() {
  const playlists = useStore(s => s.playlists), library = useStore(s => s.library)
  const rows = playlists.map(p => ({
    p, items: p.kind === 'followed'
      ? (p.items ?? []).flatMap(i => (i.app ? [appItem(i.app, library)] : []))
      : members(p, library).filter(e => !e.hidden).map(entryItem),
  }))
  return { playlists, library, rows }
}

export const catalogSorts = { added: 'Newest', updated: 'Recently updated', rating: 'Top rated', name: 'Name', release: 'Game release date' } as const
// Kept while the app is open.
export const kept = { text: '', sort: 'added' as keyof typeof catalogSorts, console: '' }

export function useTvShelf(shelf: Shelf, scroller: React.RefObject<HTMLDivElement>) {
  const [near, setNear] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const library = useStore(s => s.library)
  const apps = useCatalog({ ...shelf.query, platforms: thisOs(), limit: 16 }, near)
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); seen.disconnect() } }, { root: scroller.current, rootMargin: '600px' })
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [scroller])
  return { box, library, apps }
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

export function useTvResults(query: AppQuery, byRelease: boolean) {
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
  return { library, state, setState, load, more, shown }
}

export function useTvDiscover(choosePanel: (consoles: Facets['consoles'], changed: () => void) => void) {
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
  const clear = () => { setText(''); setTerm(''); Object.assign(kept, { sort: 'added', console: '' }); redraw(n => n + 1) }
  return { saved, text, setText, term, consoles, input, scroller, name, type, panel, front, query, clear }
}
