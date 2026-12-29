// TV mode: tabs across the top, the page, and the buttons that work right now along the bottom.
import { type ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import { buttonNames, padSource, type Binds } from '../pure'
import { actions } from './actions'
import { AppScreen } from './AppScreen'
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
  return <span className={`inline-flex h-6 items-center justify-center border border-white/40 bg-white/10 text-xs font-bold leading-none ${face ? 'w-6 rounded-full' : 'min-w-[2rem] rounded-md px-1.5'}`}>{name}</span>
}

export function TvApp({ notice }: { notice: ReactNode }) {
  const { pathname, main, prefs, shell, labelX, labelY, tabs, isTab, active, go, openMenu, back, search } = useTvTabs()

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
