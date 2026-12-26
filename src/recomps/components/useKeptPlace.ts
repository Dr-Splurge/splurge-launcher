import { useEffect, useLayoutEffect, useRef } from 'react'

// Scroll position and focused card per page, kept while the app is open (also across tab switches).
const places = new Map<string, { scroll: number; focus?: string }>()

export function useKeptPlace(page: string, ready: boolean) {
  const restored = useRef(false)
  useLayoutEffect(() => {
    const main = document.querySelector('main')
    if (!main) return
    const place = () => places.get(page) ?? places.set(page, { scroll: 0 }).get(page)!
    const onScroll = () => { if (restored.current) place().scroll = main.scrollTop }
    const onFocus = (e: FocusEvent) => { const id = (e.target as HTMLElement).dataset?.focusId; if (id) place().focus = id }
    main.addEventListener('scroll', onScroll, { passive: true })
    main.addEventListener('focusin', onFocus)
    return () => { main.removeEventListener('scroll', onScroll); main.removeEventListener('focusin', onFocus) }
  }, [page])
  useEffect(() => {
    if (!ready || restored.current) return
    requestAnimationFrame(() => {
      restored.current = true
      const main = document.querySelector('main'), place = places.get(page)
      if (!main || !place) return
      main.scrollTop = place.scroll
      // Not when something on the page already has it (Y focuses the search box).
      if (place.focus && !main.contains(document.activeElement)) main.querySelector<HTMLElement>(`[data-focus-id="${CSS.escape(place.focus)}"]`)?.focus({ preventScroll: true })
    })
  }, [ready, page])
}
