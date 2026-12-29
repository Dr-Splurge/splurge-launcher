// The library screen's state and data.
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { recomps } from '../../recomps/api'
import { run } from '../../recomps/actions'
import { gameName, portName, words } from '../../recomps/format'
import { bestPort, groupEntries, members, sortEntries, stackByGame } from '../../recomps/match'
import { hasUpdate, setUi, useReleaseDates, useStore } from '../../recomps/store'
import { useConsoleName } from '../../panels/ports/Filters'
import { appMenu, type MenuItem } from '../../panels/ports/menus'
import { move, newPlaylist } from '../../panels/ports/Playlists'
import { useKeptPlace } from '../../recomps/components/useKeptPlace'
import { showPorts, type Act } from '../../panels/ports/Cards'
import type { Entry } from '../../recomps/types'

// Kept while the app is open.
const kept = { search: '', view: 'all', picked: '', own: true }
const openers = new Set<(id: string) => void>()

// Shows a playlist from anywhere: a library that is up switches now, a new one starts on it.
export function openPlaylist(id: string) {
  kept.view = id
  openers.forEach(open => open(id))
  location.hash = '/recomps/library' // HashRouter follows this
}

// `front` lets a look move some cards first (only in the plain grid), so selection and prev/next agree with it.
export function useLib(front?: (items: Entry[][]) => Entry[][]) {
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
  useEffect(() => {
    const open = (id: string) => { setView(id); setSelection(null) }
    openers.add(open)
    return () => { openers.delete(open) }
  }, [])
  useEffect(() => { recomps.refreshLists().catch(e => console.error(e)) }, [])
  const [background, setBackground] = useState<string | null>(null)
  useEffect(() => { recomps.background().then(setBackground, () => {}) }, [])

  useReleaseDates(ui?.sort === 'release')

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
    if (ui.group === 'none') return [{ id: '', label: '', items: front && ui.layout === 'grid' && !inOwnOrder ? front(items) : items }]
    const of = { console: (p: Entry[]) => p[0].app?.consoles?.[0], maker: (p: Entry[]) => p[0].app?.makers?.[0], genre: (p: Entry[]) => p[0].app?.genres?.[0] }[ui.group]
    return groupEntries(items, of, ui.group === 'console' ? consoleName : words, ui.pinned)
  }, [ui, search, list, sets, view, inOwnOrder, consoleName, front])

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

  const fresh = shownLibrary.filter(e => hasUpdate(e) && !ui?.notNow.includes(e.update!.releaseId))
  const dismissFresh = () => setUi({ notNow: [...ui!.notNow, ...fresh.map(e => e.update!.releaseId)].slice(-200) })
  const last = shownLibrary.filter(e => e.installed && e.lastPlayed).sort((a, b) => b.lastPlayed! - a.lastPlayed!)[0]
  const selectAll = () => setSelection(new Set(shown.flat().map(e => e.key)))
  // The search and filters as a playlist that fills itself.
  const saveSearch = () => newPlaylist('smart', [], { ...ui!.filter, text: search.trim() || undefined }).then(p => { if (p) { setView(p.id); setSearch(''); setUi({ filter: {} }); setShowFilters(false) } })
  return { library, loaded, playlists, ui, navigate, search, setSearch, setView, setPicked, setOwnOrder, showFilters, setShowFilters, selection, setSelection, background, shownLibrary, sets, list, view, playlist, manual, followed, inOwnOrder, groups, closed, shown, open, openEntry, selected, now, act, order, fresh, dismissFresh, last, selectAll, saveSearch }
}
