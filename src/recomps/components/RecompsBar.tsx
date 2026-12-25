import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { BarEnd, barClass, barStyle, Brand, noDrag } from '../../components/TopBar'
import { Glyph } from '../../components/Glyph'
import { recompsLinks } from '../nav'
import { hasUpdate, isActive, useStore } from '../store'
import { BackIcon, DownloadIcon, GearIcon } from './Icons'

export function RecompsBar() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { library, jobs, total } = useStore()
  const at = recompsLinks.findIndex(l => pathname.startsWith(l.to))
  const step = (by: number) => navigate(recompsLinks[(Math.max(0, at) + by + recompsLinks.length) % recompsLinks.length].to)
  const badge = jobs.filter(isActive).length + library.filter(e => !e.hidden && hasUpdate(e)).length
  const counts = [library.filter(e => !e.hidden).length, total]

  return (
    <nav className={barClass} style={barStyle}>
      <Brand top="RECOMPS" bottom="& PORTS" />
      <div className="flex-1 flex items-center justify-center gap-1 min-w-0" style={noDrag}>
        <button tabIndex={-1} onClick={() => step(-1)} className="mr-1 opacity-70 hover:opacity-100" title="Previous page"><Glyph k="LB" /></button>
        {recompsLinks.slice(0, 2).map(({ to, label }, i) => (
          <NavLink key={to} to={to} className={({ isActive: on }) =>
            `relative px-3 py-1.5 rounded-md text-xs font-semibold tracking-wide whitespace-nowrap ${on ? 'text-white bg-white/10' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
            {label}
            <span className="ml-1.5 inline-block min-w-[1.5rem] text-[0.65rem] text-muted tabular-nums">{counts[i] ?? ''}</span>
          </NavLink>
        ))}
        <span className="mx-1 h-5 w-px bg-white/15" />
        {recompsLinks.slice(2).map(({ to, label }, i) => (
          <NavLink key={to} to={to} title={label} aria-label={label} className={({ isActive: on }) =>
            `relative flex h-8 w-8 items-center justify-center rounded-md ${on ? 'text-white bg-white/10' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
            {i === 0 ? <DownloadIcon /> : <GearIcon />}
            {i === 0 && badge > 0 && <span className="absolute -right-1 -top-0.5 min-w-[1rem] rounded-full bg-go px-1 text-center text-[0.6rem] font-bold text-white">{badge}</span>}
          </NavLink>
        ))}
        <button tabIndex={-1} onClick={() => step(1)} className="ml-1 opacity-70 hover:opacity-100" title="Next page"><Glyph k="RB" /></button>
      </div>
      <button onClick={() => navigate('/')} style={noDrag}
        className="flex shrink-0 items-center gap-1.5 rounded-full border border-accent/50 px-3 py-1 text-xs font-semibold text-white hover:bg-accent/25 whitespace-nowrap">
        <BackIcon className="h-3.5 w-3.5" />Back to Games
      </button>
      <BarEnd />
    </nav>
  )
}
