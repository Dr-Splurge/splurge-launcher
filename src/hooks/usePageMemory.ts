import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

// Remembers a page's state (filters, how many games are loaded) and its scroll position for each visit in the
// history, so going Back to it from a game returns to exactly where you were. A new visit starts fresh.
const saved = new Map<string, { state: Record<string, unknown>; scroll: number }>()
const entry = (key: string) => saved.get(key) ?? saved.set(key, { state: {}, scroll: 0 }).get(key)!
const main = () => document.querySelector('main')

// Every page opens at the top; pages that remember their spot scroll back to it themselves.
export function useScrollReset() {
  const key = useLocation().key
  useLayoutEffect(() => { const m = main(); if (m && !saved.get(key)?.scroll) m.scrollTop = 0 }, [key])
}

// Like useState, but the value comes back when returning to this visit.
export function useRemembered<T>(name: string, initial: T) {
  const key = useLocation().key
  const [value, setValue] = useState<T>(() => (saved.has(key) && name in saved.get(key)!.state ? saved.get(key)!.state[name] as T : initial))
  useEffect(() => { entry(key).state[name] = value }, [key, name, value])
  return [value, setValue] as const
}

// Keeps track of how far the page is scrolled, and scrolls back there once `ready` (the list has rendered).
export function useRememberedScroll(ready: boolean) {
  const key = useLocation().key
  const restored = useRef(false)
  // Layout effect: stops listening before the page is swapped out, so the next page's scroll isn't saved here.
  useLayoutEffect(() => {
    const m = main()
    if (!m) return
    const onScroll = () => { entry(key).scroll = m.scrollTop }
    m.addEventListener('scroll', onScroll, { passive: true })
    return () => m.removeEventListener('scroll', onScroll)
  }, [key])
  useEffect(() => {
    if (!ready || restored.current) return
    restored.current = true
    const top = saved.get(key)?.scroll
    if (top) requestAnimationFrame(() => { const m = main(); if (m) m.scrollTop = top })
  }, [ready, key])
}
