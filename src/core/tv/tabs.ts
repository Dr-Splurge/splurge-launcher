// TV mode's tabs, buttons, clock and focus.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { recomps } from '../../recomps/api'
import { menu } from '../../panels/ports/menus'
import { pick } from '../../recomps/actions'
import { useConsoleName } from '../../panels/ports/Filters'
import { isActive, useStore } from '../../recomps/store'
import { actions, useLabels } from '../../recomps/tv/actions'
import { leaveTv, tvUi } from '../../recomps/tv/entry'
import { consoleTabs, padStyle, type PadStyle } from '../../recomps/tv/logic'

export const BASE = '/recomps/tv'
export let lastTab = BASE
export const places = new Map<string, string>() // page -> what was focused there

// The window goes full screen for TV mode and back to how it was afterwards.
function useFullscreen() {
  useEffect(() => {
    let live = true, was: boolean | null = null
    recomps.shell().then(s => { if (live) { was = s.fullscreen; recomps.setFullscreen(true) } }, () => {})
    return () => { live = false; if (was !== null) recomps.setFullscreen(was) }
  }, [])
}

const padNow = () => [...navigator.getGamepads()].find(p => p?.connected)

export function useTvTabs() {
  useFullscreen()
  // TV mode has no look Frame to say which side this is; the looks colour Ports by it.
  useLayoutEffect(() => { document.documentElement.dataset.side = 'ports' }, [])
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const library = useStore(s => s.library), jobs = useStore(s => s.jobs)
  const prefs = useStore(s => s.window)
  const consoleName = useConsoleName()
  const [shell, setShell] = useState({ time: '', style: 'xbox' as PadStyle, popup: false })
  const [labelX, labelY] = useLabels()

  const present = [...new Set(library.filter(e => !e.hidden).flatMap(e => e.app?.consoles ?? []))].map(id => ({ id, name: consoleName(id) }))
  const consoles = [
    ...consoleTabs(present, tvUi().tabs),
    ...(tvUi().other && library.some(e => !e.hidden && !e.app?.consoles?.length) ? [{ id: 'none', name: 'Other' }] : []),
  ]
  const tabs = [
    { to: BASE, label: 'Home' }, { to: `${BASE}/all`, label: 'All' },
    ...consoles.map(c => ({ to: `${BASE}/console/${c.id}`, label: c.name })),
    { to: `${BASE}/playlists`, label: 'Playlists' }, { to: `${BASE}/discover`, label: 'Discover' },
    { to: `${BASE}/downloads`, label: 'Downloads' }, { to: `${BASE}/settings`, label: 'Settings' },
  ]
  const isTab = tabs.some(t => t.to === pathname)
  if (isTab) lastTab = pathname
  const active = jobs.filter(isActive)

  const go = (to: string) => navigate(to, { replace: true })
  const step = (by: number) => go(tabs[(Math.max(0, tabs.findIndex(t => t.to === lastTab)) + by + tabs.length) % tabs.length].to)
  const jumpToConsole = async () => {
    const id = await pick('Jump to console', consoles.map(c => ({ id: c.id, label: c.name })), 'No app in your library has a console yet.')
    if (id) go(`${BASE}/console/${id}`)
  }
  const openMenu = () => menu('TV mode', [
    ['Jump to console…', jumpToConsole],
    ['Leave TV mode', () => leaveTv()],
    ['Back to Games', () => leaveTv('/')],
    ['TV settings', () => go(`${BASE}/settings`)],
  ])
  const back = () => {
    if (actions().back?.()) return
    if (!isTab) navigate(-1)
    else if (pathname === BASE) openMenu()
    else go(BASE)
  }
  const search = () => {
    if (actions().y) return actions().y![1]()
    navigate(`${BASE}/discover`, { replace: isTab, state: { search: Date.now() } })
  }

  const handlers = useRef({ back, search, step, openMenu })
  handlers.current = { back, search, step, openMenu }

  useEffect(() => {
    const popup = () => !!document.querySelector('[data-gamepad-trap]')
    const button = (e: Event) => {
      const b = (e as CustomEvent<number>).detail
      // The popup gets its usual A, B and X; the shoulders must not leave TV mode from under it.
      if (popup()) { if (b === 4 || b === 5) e.preventDefault(); return }
      const h = handlers.current
      if (b === 1) h.back()
      else if (b === 2) actions().x?.[1]()
      else if (b === 3) h.search()
      else if (b === 4 || b === 5) h.step(b === 4 ? -1 : 1)
      else if (b === 9) h.openMenu()
      else return
      e.preventDefault()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !popup()) handlers.current.back()
    }
    // The triggers, the clock, which controller it is, and putting the focus back if what had it went away.
    let frame = 0, last = 0
    const held = [false, false]
    const loop = (t: number) => {
      frame = requestAnimationFrame(loop)
      const pad = padNow()
      if (document.hasFocus()) [6, 7].forEach((b, i) => {
        const down = !!pad?.buttons[b]?.pressed
        if (down && !held[i] && !popup()) window.dispatchEvent(new CustomEvent('tv-jump', { detail: i ? 1 : -1 }))
        held[i] = down
      })
      if (t - last < 250) return
      last = t
      const next = { time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), style: padStyle(pad?.id), popup: popup() }
      setShell(old => (old.time === next.time && old.style === next.style && old.popup === next.popup ? old : next))
      if (document.activeElement === document.body && !next.popup) main.current?.querySelector<HTMLElement>('[data-i], button, input')?.focus()
    }
    frame = requestAnimationFrame(loop)
    window.addEventListener('gamepad-button', button)
    window.addEventListener('keydown', key)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('gamepad-button', button); window.removeEventListener('keydown', key) }
  }, [])

  // Each page starts where it was left, waiting for its content if need be.
  useEffect(() => {
    let tries = 0, timer: ReturnType<typeof setTimeout>
    const place = () => {
      const el = main.current
      if (!el || document.querySelector('[data-gamepad-trap]')) return
      // An app's screen starts on its big button; other pages where they were left.
      const want = pathname.startsWith(`${BASE}/app/`) ? undefined : places.get(pathname)
      const found = want ? el.querySelector<HTMLElement>(`[data-focus-id="${CSS.escape(want)}"]`) : null
      const target = found ?? ((!want || tries > 10) ? el.querySelector<HTMLElement>('[data-tv-main] button, [data-i]') ?? (tries > 4 ? el.querySelector<HTMLElement>('button:not([disabled]), input, select') : null) : null)
      // focus() alone leaves a partly showing tile cut off at the edge.
      if (target) { target.focus(); target.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }
      else if (tries++ < 20) timer = setTimeout(place, 100)
    }
    timer = setTimeout(place)
    return () => clearTimeout(timer)
  }, [pathname])

  useEffect(() => { document.querySelector(`[data-tab="${lastTab}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [pathname, tabs.length])
  return { pathname, main, prefs, shell, labelX, labelY, tabs, isTab, active, go, openMenu, back, search }
}
