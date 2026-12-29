// TV mode: the tabs, the page, and the buttons that work right now. Each look's tv.css places them.
import { useLayoutEffect, type ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import { useLook } from '../../looks/look'
import { buttonNames, padSource, type Binds } from '../pure'
import './tv.css'
import { actions } from './actions'
import { AppScreen } from './AppScreen'
import { leaveTv } from './entry'
import { buttonName, type Button, type PadStyle } from './logic'
import { Discover, DownloadsPage, Home, LibraryGrid, Playlists } from './pages'
import { TvSettings } from './TvSettings'
import { BASE, lastTab, places, useTvTabs } from '../../core/tv/tabs'

function Key({ button, style, binds = {}, swap }: { button: Button; style: PadStyle; binds?: Binds; swap: boolean }) {
  const slot = button === 'Start' ? 9 : buttonNames.indexOf(button)
  const at = padSource(slot, binds, swap)
  // A moved button shows the one to press now; otherwise the pad's own print (which covers swapped A and B).
  const moved = at !== padSource(slot, {}, swap)
  const name = !moved ? buttonName(button, style, swap) : at < 8 ? buttonName(buttonNames[at] as Button, style) : buttonNames[at]
  const face = name.length === 1
  return <span className={`tv-key ${face ? 'tv-key-face' : ''}`}>{name}</span>
}

export function TvApp({ notice }: { notice: ReactNode }) {
  const { pathname, main, prefs, shell, labelX, labelY, tabs, isTab, active, go, openMenu, back, search } = useTvTabs()

  // Daylight keeps the tabs in a column beside the page, Hat Trick in a band under it.
  const column = useLook().look === 'daylight'
  // App counts TV as a page not redrawn yet (.shell-old), which pins the dark tokens: in Light that is dark on dark.
  useLayoutEffect(() => {
    const main = document.querySelector('main')
    main?.classList.remove('shell-old')
    return () => main?.classList.add('shell-old')
  }, [])

  const hint = (keys: Button[], label: string, onClick?: () => void) => (
    <button key={keys.join()} tabIndex={-1} onClick={onClick} disabled={!onClick} className="tv-hint">
      {keys.map(k => <Key key={k} button={k} style={shell.style} binds={prefs.binds} swap={prefs.swapAB} />)}{label}
    </button>
  )

  return (
    <div className="tv-frame">
      <p className="tv-brand">{column ? 'Splurge Launcher' : tabs.find(t => t.to === lastTab)?.label}</p>
      <div className="tv-status">
        {active.length > 0 && <button onClick={() => go(`${BASE}/downloads`)} className="tv-busy">{active.length} downloading</button>}
        <span className="tv-clock">{shell.time}</span>
        <button onClick={() => leaveTv()} className="tv-leave">Leave TV mode</button>
      </div>
      <nav className="tv-tabs" data-pad-side={column || undefined}>
        <Key button="LB" style={shell.style} binds={prefs.binds} swap={false} />
        <div className="tv-tablist shelf">
          {tabs.map(t => (
            <button key={t.to} data-tab={t.to} aria-current={lastTab === t.to ? 'page' : undefined} onClick={() => go(t.to)} className="tv-tab">{t.label}</button>
          ))}
        </div>
        <Key button="RB" style={shell.style} binds={prefs.binds} swap={false} />
      </nav>
      <div className="tv-body">
        <div className="empty:hidden">{notice}</div>
        <main key={pathname} ref={main}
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
      </div>
      <footer className="tv-hints">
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
