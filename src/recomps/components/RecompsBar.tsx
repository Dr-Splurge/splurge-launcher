import { useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { BarEnd, barClass, barStyle, Brand, noDrag } from '../../components/TopBar'
import { Glyph } from '../../components/Glyph'
import { recompsLinks } from '../nav'
import { hasUpdate, isActive, useStore } from '../store'
import { BackIcon } from './Icons'
import { barButtons, barIds } from './bar'
import { menu } from './menus'
import { MoreIcon } from './Icons'
import { MusicControls } from './MusicControls'
import { enterTv } from '../tv/entry'

export function RecompsBar() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { library, jobs, total, window: prefs } = useStore()
  const at = recompsLinks.findIndex(l => pathname.startsWith(l.to))
  const step = (by: number) => navigate(recompsLinks[(Math.max(0, at) + by + recompsLinks.length) % recompsLinks.length].to)
  const badge = jobs.filter(isActive).length + library.filter(e => !e.hidden && hasUpdate(e)).length
  const counts = [library.filter(e => !e.hidden).length, total]

  // What doesn't fit moves into "More", last button first. Settings stays.
  const ids = barIds(prefs.bar)
  const row = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const seen = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    seen.observe(row.current!)
    return () => seen.disconnect()
  }, [])
  const fitKey = [ids, prefs.barLabels, prefs.scale, width, counts, badge].join()
  const [cut, setCut] = useState({ key: '', n: 0 })
  const n = cut.key === fitKey ? cut.n : 0
  const movable = ids.filter(id => id !== 'settings')
  const extra = movable.slice(movable.length - Math.min(n, movable.length))
  const tight = n > movable.length // still no room: drop the button hints and labels
  useLayoutEffect(() => {
    const el = row.current!
    if (el.scrollWidth > el.clientWidth + 1 && n <= movable.length) setCut({ key: fitKey, n: n + 1 })
  })
  const badgeDot = (count: number) => <span className="absolute -right-1 -top-0.5 min-w-[1rem] rounded-full bg-go px-1 text-center text-[0.6rem] font-bold text-white">{count}</span>
  const more = () => menu('More', extra.map(id => {
    const { label, to, act } = barButtons[id]
    return [id === 'downloads' && badge ? `${label} (${badge})` : label, to ? () => navigate(to) : act!]
  }))

  return (
    <nav className={barClass} style={barStyle}>
      <Brand top="RECOMPS" bottom="& PORTS" />
      <div ref={row} className="flex-1 flex items-center [justify-content:safe_center] gap-1 min-w-0 overflow-x-auto scrollbar-hide" style={noDrag}>
        <button tabIndex={-1} onClick={() => step(-1)} className="mr-1 shrink-0 opacity-70 hover:opacity-100" title="Previous page" hidden={tight}><Glyph k="LB" /></button>
        {recompsLinks.slice(0, 2).map(({ to, label }, i) => (
          <NavLink key={to} to={to} className={({ isActive: on }) =>
            `relative px-3 py-1.5 rounded-md text-xs font-semibold tracking-wide whitespace-nowrap ${on ? 'text-white bg-white/10' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
            {label}
            <span className="ml-1.5 inline-block min-w-[1.5rem] text-[0.65rem] text-muted tabular-nums">{counts[i] ?? ''}</span>
          </NavLink>
        ))}
        <span className="mx-1 h-5 w-px bg-white/15" />
        {ids.filter(id => !extra.includes(id)).map(id => {
          const { label, Icon, to, act } = barButtons[id]
          const labels = prefs.barLabels && !tight
          const look = (on: boolean) => `relative flex h-8 shrink-0 items-center justify-center rounded-md ${labels ? 'gap-1.5 px-2 text-xs font-semibold whitespace-nowrap' : 'w-8'} ${on ? 'text-white bg-white/10' : 'text-gray-400 hover:text-white hover:bg-white/5'}`
          return to ? (
            <NavLink key={id} to={to} title={label} aria-label={label} className={({ isActive: on }) => look(on)}>
              <Icon />{labels && label}
              {id === 'downloads' && badge > 0 && badgeDot(badge)}
            </NavLink>
          ) : <button key={id} title={label} aria-label={label} className={look(false)} onClick={act}><Icon />{labels && label}</button>
        })}
        {extra.length > 0 && <button title="More" aria-label="More" onClick={more} className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-white/5 hover:text-white">
          <MoreIcon />{extra.includes('downloads') && badge > 0 && badgeDot(badge)}
        </button>}
        <button tabIndex={-1} onClick={() => step(1)} className="ml-1 shrink-0 opacity-70 hover:opacity-100" title="Next page" hidden={tight}><Glyph k="RB" /></button>
      </div>
      <MusicControls />
      <button onClick={enterTv} style={noDrag} title="TV mode (F11)"
        className="shrink-0 rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-white hover:bg-white/10">TV</button>
      <button onClick={() => navigate('/')} style={noDrag}
        className="flex shrink-0 items-center gap-1.5 rounded-full border border-accent/50 px-3 py-1 text-xs font-semibold text-white hover:bg-accent/25 whitespace-nowrap">
        <BackIcon className="h-3.5 w-3.5" />Back to Games
      </button>
      <BarEnd />
    </nav>
  )
}
