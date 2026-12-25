import { useSyncExternalStore } from 'react'
import { onRecomps, recomps } from './api'
import type { CatalogApp, Entry, Job } from './types'

interface State { library: Entry[]; jobs: Job[]; loaded: boolean; total?: number }
let state: State = { library: [], jobs: [], loaded: false }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach(l => l()) }

let started = false
function start() {
  if (started || !window.recomps) return
  started = true
  onRecomps('library', library => set({ library, loaded: true }))
  onRecomps('jobs', jobs => set({ jobs }))
  recomps.library().then(library => set({ library, loaded: true }), () => set({ loaded: true }))
  recomps.jobs().then(jobs => set({ jobs }), () => {})
  recomps.facets().then(f => set({ total: f.data.total }), () => {})
}

export function useStore() {
  return useSyncExternalStore(l => { start(); listeners.add(l); return () => { listeners.delete(l) } }, () => state)
}

export const isActive = (j: Job) => j.state === 'queued' || j.state === 'downloading' || j.state === 'checking' || j.state === 'unpacking'
export const hasUpdate = (e: Entry) => !!e.installed && !!e.update && e.update.version !== e.skipVersion && e.updateMode !== 'pinned'
export const entryFor = (library: Entry[], app: Pick<CatalogApp, 'catalogId' | 'slug'>) =>
  library.find(e => e.key === app.catalogId || e.app?.slug === app.slug)
export const jobFor = (jobs: Job[], key?: string) => jobs.find(j => j.key === key && isActive(j))
