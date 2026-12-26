// TV mode: tabs across the top, the page, and the buttons that work right now along the bottom.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { recomps } from '../api'
import { menu } from '../components/menus'
import { pick } from '../actions'
import { buttonNames, padSource, type Binds } from '../pure'
import { useConsoleName } from '../components/Filters'
import { isActive, useStore } from '../store'
import { actions, useLabels } from './actions'
import { AppScreen } from './AppScreen'
import { leaveTv, tvUi } from './entry'
import { buttonName, consoleTabs, padStyle, type Button, type PadStyle } from './logic'
import { Discover, DownloadsPage, Home, LibraryGrid, Playlists } from './pages'
import { TvSettings } from './TvSettings'

const BASE = '/recomps/tv'
let lastTab = BASE
const places = new Map<string, string>() // page -> what was focused there

// The window goes full screen for TV mode and back to how it was afterwards.
function useFullscreen() {
  useEffect(() => {
    let live = true, was: boolean | null = null
    recomps.shell().then(s => { if (live) { was = s.fullscreen; recomps.setFullscreen(true) } }, () => {})
    return () => { live = false; if (was !== null) recomps.setFullscreen(was) }
  }, [])
}

const padNow = () => [...navigator.getGamepads()].find(p => p?.connected)

function Key({ button, style, binds = {}, swap }: { button: Button; style: PadStyle; binds?: Binds; swap: boolean }) {
  const slot = button === 'Start' ? 9 : buttonNames.indexOf(button)
  const at = padSource(slot, binds, swap)
  // A moved button shows the one to press now; otherwise the pad's own print (which covers swapped A and B).
  const moved = at !== padSource(slot, {}, swap)
  const name = !moved ? buttonName(button, style, swap) : at < 8 ? buttonName(buttonNames[at] as Button, style) : buttonNames[at]
  const face = name.length === 1
  return <span className={`inline-flex h-6 items-center justify-center border border-white/40 bg-white/10 text-xs font-bold leading-none ${face ? 'w-6 rounded-full' : 'min-w-[2rem] rounded-md px-1.5'}`}>{name}</span>
}

export function TvApp({ notice }: { notice: ReactNode }) {
  useFullscreen()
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
      if (target) target.focus()
      else if (tries++ < 20) timer = setTimeout(place, 100)
    }
    timer = setTimeout(place)
    return () => clearTimeout(timer)
  }, [pathname])

  useEffect(() => { document.querySelector(`[data-tab="${lastTab}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [pathname, tabs.length])

  const hint = (keys: Button[], label: string, onClick?: () => void) => (
    <button key={label} tabIndex={-1} onClick={onClick} disabled={!onClick} className="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-gray-200 enabled:hover:bg-white/10">
      {keys.map(k => <Key key={k} button={k} style={shell.style} binds={prefs.binds} swap={prefs.swapAB} />)}{label}
    </button>
  )

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-surface-dark">
      <nav className="flex h-16 shrink-0 items-center gap-2 px-6">
        <Key button="LB" style={shell.style} binds={prefs.binds} swap={false} />
        <div className="shelf flex min-w-0 flex-1 gap-1 overflow-x-auto p-1.5">
          {tabs.map(t => (
            <button key={t.to} data-tab={t.to} aria-current={lastTab === t.to ? 'page' : undefined} onClick={() => go(t.to)}
              className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-base font-bold ${lastTab === t.to ? 'bg-accent text-white' : 'text-gray-400 hover:text-white'}`}>{t.label}</button>
          ))}
        </div>
        <Key button="RB" style={shell.style} binds={prefs.binds} swap={false} />
        {active.length > 0 && <button onClick={() => go(`${BASE}/downloads`)} className="shrink-0 rounded-full bg-go px-3 py-1 text-sm font-bold">{active.length} downloading</button>}
        <span className="shrink-0 pl-2 text-base font-semibold tabular-nums">{shell.time}</span>
      </nav>
      <div className="px-10 empty:hidden">{notice}</div>
      <main key={pathname} ref={main} className="flex min-h-0 flex-1 flex-col overflow-hidden"
        onFocus={e => { const id = (e.target as HTMLElement).dataset.focusId; if (id) places.set(pathname, id) }}>
        <Routes>
          <Route index element={<Home />} />
          <Route path="all" element={<LibraryGrid />} />
          <Route path="console/:console" element={<LibraryGrid />} />
          <Route path="playlists" element={<Playlists />} />
          <Route path="discover" element={<Discover />} />
          <Route path="downloads" element={<DownloadsPage />} />
          <Route path="settings" element={<TvSettings />} />
          <Route path="app/:slug" element={<AppScreen />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <footer className="flex h-11 shrink-0 select-none items-center justify-end gap-3 bg-black/40 px-6">
        {shell.popup ? <>{hint(['A'], 'Select')}{hint(['B'], 'Close')}</> : <>
          {hint(['Start'], 'Menu', openMenu)}
          {hint(['LB', 'RB'], 'Tabs')}
          {(pathname === BASE || pathname === `${BASE}/all` || pathname.startsWith(`${BASE}/console/`)) && hint(['LT', 'RT'], 'Jump')}
          {labelX && hint(['X'], labelX, () => actions().x?.[1]())}
          {hint(['Y'], labelY || 'Search', search)}
          {hint(['B'], isTab ? (pathname === BASE ? 'Menu' : 'Home') : 'Back', back)}
          {hint(['A'], 'Select')}
        </>}
      </footer>
    </div>
  )
}
