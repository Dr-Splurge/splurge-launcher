// What the buttons do on the screen that is showing, for the handler and the hint bar.
import { useEffect, useSyncExternalStore } from 'react'

export interface Actions { x?: [string, () => void]; y?: [string, () => void]; back?: () => boolean } // back: true when handled
let current: Actions = {}, shown = ''
const listeners = new Set<() => void>()
const set = (next: Actions) => {
  current = next
  const labels = `${next.x?.[0] ?? ''}|${next.y?.[0] ?? ''}`
  if (labels !== shown) { shown = labels; listeners.forEach(l => l()) }
}
export const actions = () => current
export function useActions(next: Actions) {
  useEffect(() => { set(next); return () => { if (current === next) set({}) } })
}
export const useLabels = () => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => shown).split('|')
