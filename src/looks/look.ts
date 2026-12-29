import { startTransition, useEffect, useState } from 'react'
import { showToast } from '../recomps/actions'
import type { LookModule } from './Screens'
import { KEY, readLook, type Look } from './saved'

export type { Look }
let current = readLook(localStorage.getItem(KEY))
const listeners = new Set<() => void>()

const apply = () => Object.assign(document.documentElement.dataset, current)
// Before the first render, so nothing is drawn unstyled.
apply()

// A failure is kept, not retried: Vite would load the chunk again without the styles that failed.
const loaders: Record<Look['look'], () => Promise<LookModule>> = { daylight: () => import('./daylight'), hattrick: () => import('./hattrick') }
const loading: Partial<Record<Look['look'], Promise<LookModule>>> = {}
export const loaded: Partial<Record<Look['look'], LookModule>> = {}
export const loadLook = (look: Look['look']) => (loading[look] ??= loaders[look]().then(m => (loaded[look] = m)))

const names = { daylight: 'Daylight', hattrick: 'Hat Trick' }
function failed(look: Look['look'], e: unknown) {
  console.error(e)
  showToast({ text: `${names[look]} could not load` })
}

function show(next: Partial<Look>) {
  current = readLook(JSON.stringify({ ...current, ...next }))
  apply()
  listeners.forEach(l => l())
}

// Only what was asked for is saved, so a stand-in look never replaces the chosen one.
function choose(next: Partial<Look>) {
  localStorage.setItem(KEY, JSON.stringify(readLook(JSON.stringify({ ...readLook(localStorage.getItem(KEY)), ...next }))))
  show(next)
}

// Another look is applied once it is here; until then, and if it fails, the old one stays.
let asked = 0
export function setLook(next: Partial<Look>) {
  const n = ++asked, { look } = readLook(JSON.stringify({ ...current, ...next }))
  if (look === current.look || loaded[look]) return choose(next)
  loadLook(look).then(() => { if (n === asked) choose(next) }, e => failed(look, e))
}

// At start: the saved look, or the other one if it can't load.
export async function openLook() {
  const { look } = current
  const other = look === 'daylight' ? 'hattrick' : 'daylight'
  try {
    await loadLook(look)
    // The other too, so switching is instant.
    loadLook(other).catch(e => console.error(e))
  } catch (e) {
    failed(look, e)
    await loadLook(other)
    show({ look: other })
  }
}

// State and not an external store: a transition keeps the old screen up while the new look loads.
export function useLook() {
  const [look, set] = useState(current)
  useEffect(() => {
    const changed = () => startTransition(() => set(current))
    listeners.add(changed)
    changed()
    return () => { listeners.delete(changed) }
  }, [])
  return look
}
