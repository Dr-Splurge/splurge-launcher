import { startTransition, useEffect, useState } from 'react'
import { KEY, readLook, type Look } from './saved'

export type { Look }
let current = readLook(localStorage.getItem(KEY))
const listeners = new Set<() => void>()

const apply = () => Object.assign(document.documentElement.dataset, current)
// Before the first render, so nothing is drawn unstyled.
apply()

export function setLook(next: Partial<Look>) {
  current = readLook(JSON.stringify({ ...current, ...next }))
  localStorage.setItem(KEY, JSON.stringify(current))
  apply()
  listeners.forEach(l => l())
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
