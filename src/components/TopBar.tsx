import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Glyph } from './Glyph'
import logoImg from '../assets/logo.png'

export const links = [
  { to: '/', label: 'Home' },
  { to: '/library', label: 'Library' },
  { to: '/mods', label: 'Mods' },
  { to: '/favorites', label: 'Favorites' },
  { to: '/collections', label: 'Collections' },
  { to: '/all', label: 'All Games' },
  { to: '/search', label: 'Search' },
  { to: '/categories', label: 'Categories' },
  { to: '/downloads', label: 'Downloads' },
  { to: '/settings', label: 'Settings' },
]

export const tabIndexFor = (path: string, tabs: { to: string }[] = links) =>
  Math.max(0, tabs.findIndex(l => (l.to === '/' ? path === '/' : path.startsWith(l.to))))

export const noDrag = { WebkitAppRegion: 'no-drag' } as React.CSSProperties

function Clock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(t)
  }, [])
  return <span className="text-sm text-gray-300 tabular-nums whitespace-nowrap">{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
}

export const barClass = 'relative z-20 flex items-center h-11 px-4 gap-3 select-none overflow-visible bg-gradient-to-b from-black/50 to-transparent'
export const barStyle = { WebkitAppRegion: 'drag' } as React.CSSProperties

export function Brand({ top, bottom }: { top: string; bottom: string }) {
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <img src={logoImg} alt="" className="h-7 w-7 object-contain" draggable={false} />
      <span className="font-black tracking-wider text-[0.6rem] leading-tight text-white/90 whitespace-nowrap">
        {top}<br /><span className="text-accent">{bottom}</span>
      </span>
    </div>
  )
}

// Clock and window buttons.
export function BarEnd() {
  return (
    <div className="flex items-center gap-3 shrink-0 justify-end" style={noDrag}>
      <Clock />
      {window.api?.deck ? (
        // Steam Deck: always full screen, so a plain Exit (reachable with the controller) replaces the window buttons.
        <button onClick={() => window.api.close()}
          className="px-2.5 py-1 rounded-md text-xs font-semibold text-gray-300 hover:text-white hover:bg-red-500/70 transition-colors">
          Exit
        </button>
      ) : (
      <div className="flex -mr-3">
        {[
          { on: () => window.api.minimize(), icon: <rect y="4.5" width="10" height="1" fill="currentColor" />, hover: 'hover:bg-white/10', name: 'Minimize' },
          { on: () => window.api.maximize(), icon: <rect x=".5" y=".5" width="9" height="9" fill="none" stroke="currentColor" />, hover: 'hover:bg-white/10', name: 'Maximize' },
          { on: () => window.api.close(), icon: <path d="M0 0l10 10M10 0L0 10" stroke="currentColor" strokeWidth="1.2" />, hover: 'hover:bg-red-500/80', name: 'Close' },
        ].map(b => (
          <button key={b.name} tabIndex={-1} title={b.name} onClick={b.on}
            className={`w-10 h-9 flex items-center justify-center rounded text-gray-300 transition-colors ${b.hover}`}>
            <svg width="10" height="10" viewBox="0 0 10 10">{b.icon}</svg>
          </button>
        ))}
      </div>
      )}
    </div>
  )
}

// Big Picture style top bar: page tabs (LB / RB to switch), clock, window buttons. Drag it to move the window.
export function TopBar() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const step = (by: number) => navigate(links[(tabIndexFor(pathname) + by + links.length) % links.length].to)
  // In a narrow window the tabs scroll: keep the open one in sight.
  useEffect(() => { document.querySelector('nav a[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [pathname])

  return (
    <nav className={barClass} style={barStyle}>
      <Brand top="SPLURGE" bottom="LAUNCHER" />

      <div className="flex-1 flex items-center [justify-content:safe_center] gap-0.5 min-w-0 overflow-x-auto scrollbar-hide" style={noDrag}>
        <button tabIndex={-1} onClick={() => step(-1)} className="mr-1 shrink-0 opacity-70 hover:opacity-100" title="Previous tab">
          <Glyph k="LB" />
        </button>
        {links.map(({ to, label }) => (
          <NavLink key={to} to={to} end={to === '/'}
            className={({ isActive }) =>
              `relative px-2 py-1.5 rounded-md text-xs font-semibold tracking-wide whitespace-nowrap transition-colors ${
                isActive ? 'text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}>
            {({ isActive }) => (
              <>
                {label}
                {isActive && <span className="absolute left-2 right-2 -bottom-0.5 h-[2px] rounded-full bg-accent" />}
              </>
            )}
          </NavLink>
        ))}
        <button tabIndex={-1} onClick={() => step(1)} className="ml-1 shrink-0 opacity-70 hover:opacity-100" title="Next tab">
          <Glyph k="RB" />
        </button>
      </div>

      {/* The other mode, set apart from the tabs. Not in `links`, so LB / RB never lands on it. */}
      {/* From 1280px wide there is room beside the tabs, so it takes no space of its own and they stay where they were. */}
      <div className="flex shrink-0 items-center justify-end gap-2 min-[1280px]:w-0 min-[1280px]:-ml-3" style={noDrag}>
        <span className="h-5 w-px shrink-0 bg-white/20 min-[1280px]:hidden min-[1400px]:block" />
        <button onClick={() => navigate('/recomps')}
          className="shrink-0 whitespace-nowrap rounded-full border border-accent/50 bg-accent/10 px-2.5 py-0.5 text-[0.65rem] min-[1400px]:py-1 min-[1400px]:text-xs font-bold leading-tight text-white hover:bg-accent/30 transition-colors">
          Recomps <br className="min-[1400px]:hidden" />and Ports
        </button>
      </div>

      <BarEnd />
    </nav>
  )
}
