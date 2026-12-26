import { useEffect, useSyncExternalStore } from 'react'
import { onRecomps, recomps } from './api'
import { releaseTime } from './match'
import type { GroupId, SortId } from './match'
import { discoverDefaults, type DiscoverUi } from './discover'
import type { TvUi } from './tv/logic'
import type { Binds, TagPrefs } from './pure'
import type { CatalogApp, Entry, Job, LibraryFilter, Playlist } from './types'

// The library page's saved choices (settings.ui.library).
export interface LibraryUi {
  layout: 'grid' | 'list' | 'row'; picture: 'box' | 'wide' | 'icon'; size: number; gap: number
  sort: SortId; reverse: boolean; group: GroupId; pinned: string; collapsed: string[]
  filter: LibraryFilter; onePerGame: boolean; playlistsAt: 'side' | 'top'
  released: Record<string, number> // game release dates seen so far, by app slug
  notNow: string[] // updates (release ids) whose banner was put away
}
const defaults: LibraryUi = {
  layout: 'grid', picture: 'box', size: 100, gap: 1, sort: 'recent', reverse: false, group: 'none', pinned: '', collapsed: [],
  filter: {}, onePerGame: false, playlistsAt: 'side', released: {}, notNow: [],
}

// Choices that only the window cares about (settings.ui.window).
export interface WindowUi {
  scale: number; scroll: number; swapAB: boolean; sounds: boolean; holdStop: boolean
  music: boolean; volume: number
  musicList?: string // a folder of the music folder; unset: all of it
  bar: string[] // the top bar's icon buttons, in order
  notNow: string[] // native build offers put away (key:version)
  tags?: TagPrefs // catalog tags put away
  binds?: Binds // controller buttons moved by the user
  barLabels?: boolean
  tv?: TvUi
}
export const windowDefaults: WindowUi = { scale: 100, scroll: 100, swapAB: false, sounds: false, holdStop: false, music: false, volume: 50, bar: ['downloads', 'settings'], notNow: [] }

interface State { library: Entry[]; jobs: Job[]; playlists: Playlist[]; loaded: boolean; total?: number; ui?: LibraryUi; discover?: DiscoverUi; window: WindowUi }
let state: State = { library: [], jobs: [], playlists: [], loaded: false, window: windowDefaults }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach(l => l()) }

let started = false
function start() {
  if (started || !window.recomps) return
  started = true
  onRecomps('library', library => set({ library, loaded: true }))
  onRecomps('jobs', jobs => set({ jobs }))
  onRecomps('playlists', playlists => set({ playlists }))
  recomps.library().then(library => set({ library, loaded: true }), () => set({ loaded: true }))
  recomps.jobs().then(jobs => set({ jobs }), () => {})
  recomps.playlists().then(playlists => set({ playlists }), () => {})
  reloadUi()
  recomps.facets().then(f => set({ total: f.data.total }), () => {})
}

let saving: ReturnType<typeof setTimeout>
// Also after a settings reset: whatever was about to be saved is dropped.
export function reloadUi() {
  clearTimeout(saving)
  return recomps.settings().then(
    s => set({
      ui: { ...defaults, ...(s.ui?.library as Partial<LibraryUi>) }, discover: { ...discoverDefaults, ...(s.ui?.discover as Partial<DiscoverUi>) },
      window: { ...windowDefaults, ...(s.ui?.window as Partial<WindowUi>) },
    }),
    () => set({ ui: defaults, discover: discoverDefaults }))
}
function saveUi() {
  clearTimeout(saving)
  // Read first: other pages keep their own keys in ui.
  saving = setTimeout(() => recomps.settings().then(s => recomps.setSettings({ ui: { ...s.ui, library: state.ui, discover: state.discover, window: state.window } })).catch(e => console.error(e)), 400)
}
export function setUi(patch: Partial<LibraryUi>) {
  if (!state.ui) return
  set({ ui: { ...state.ui, ...patch } })
  saveUi()
}
export function setDiscover(patch: Partial<DiscoverUi>) {
  if (!state.discover) return
  set({ discover: { ...state.discover, ...patch } })
  saveUi()
}

export function setWindow(patch: Partial<WindowUi>) {
  if (!state.ui) return // not read yet
  set({ window: { ...state.window, ...patch } })
  saveUi()
}

export const getState = () => state
const subscribe = (l: () => void) => { start(); listeners.add(l); return () => { listeners.delete(l) } }
// With a selector, the component only redraws when that value changes.
export function useStore<T = State>(select: (s: State) => T = s => s as T): T {
  return useSyncExternalStore(subscribe, () => select(state))
}

export const isActive = (j: Job) => j.state === 'queued' || j.state === 'downloading' || j.state === 'checking' || j.state === 'unpacking'
export const hasUpdate = (e: Entry) => !!e.installed && !!e.update && e.update.version !== e.skipVersion && e.updateMode !== 'pinned'
export const entryFor = (library: Entry[], app: Pick<CatalogApp, 'catalogId' | 'slug'>) =>
  library.find(e => e.key === app.catalogId || e.app?.slug === app.slug)
export const jobFor = (jobs: Job[], key?: string) => jobs.find(j => j.key === key && isActive(j))

// Resolves when the job is over (done, failed or cancelled).
export const waitForJob = (id: string) => new Promise<Job | undefined>(resolve => {
  let seen = false
  const check = () => {
    const job = state.jobs.find(j => j.id === id)
    if (job) seen = true
    if (job ? isActive(job) : !seen) return
    listeners.delete(check)
    resolve(job)
  }
  listeners.add(check)
  check()
})

// Game release dates aren't in the library's copy of an app: fetched one by one, only while sorting by them.
export function useReleaseDates(wanted: boolean) {
  const loaded = useStore(s => s.loaded)
  useEffect(() => {
    if (!wanted || !loaded) return
    let live = true
    ;(async () => {
      for (const { app } of state.library) {
        if (!app?.games?.length || app.slug in state.ui!.released) continue
        const detail = await recomps.app(app.slug)
        if (!live) return
        setUi({ released: { ...state.ui!.released, [app.slug]: releaseTime(detail.data.games?.[0]) } })
        await new Promise(r => setTimeout(r, 300))
      }
    })().catch(e => console.error(e))
    return () => { live = false }
  }, [wanted, loaded])
}
