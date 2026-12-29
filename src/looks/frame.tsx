// What both Frames show: places, downloads, tool buttons and hints. Each look lays them out itself.
import { useLayoutEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { isRecomps, placeFor, places } from '../core/nav'
import { usePortsBar } from '../core/ports/bar'
import { useDownloads } from '../core/useDownloads'
import { barButtons } from '../recomps/components/bar'
import { isActive, useStore } from '../recomps/store'
import { Glyph, type IconName } from '../ui'

export function useFrame() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const side: 'games' | 'ports' = isRecomps(pathname) ? 'ports' : 'games'
  useLayoutEffect(() => { document.documentElement.dataset.side = side }, [side])
  return { pathname, navigate, side, places: places(side), here: placeFor(side, pathname)?.id }
}

const toolIcons: Record<string, IconName> = { add: 'plus', updates: 'refresh', fullscreen: 'external' }

// Downloads and Settings are places of their own here; the rest keep the user's order and label choice.
export function useTools() {
  const bar = usePortsBar()
  const tools = bar.ids.filter(id => toolIcons[id]).map(id => ({ id, icon: toolIcons[id], label: barButtons[id].label, act: barButtons[id].act! }))
  return { ...bar, tools, labels: !!bar.prefs.barLabels }
}

// `count` is the badge; `active` the download to show a line for.
export function useActivity(side: 'games' | 'ports') {
  const games = useDownloads().items.filter(i => !i.clearable)
  const { badge } = usePortsBar()
  const job = useStore(s => s.jobs.find(isActive))
  if (side === 'games') {
    const first = games.find(i => i.dl.status === 'downloading') ?? games[0]
    return { count: games.length, active: first && { title: first.title ?? 'Download', percent: first.percent } }
  }
  return { count: badge, active: job && { title: job.name, percent: job.total ? Math.round((job.received / job.total) * 100) : 0 } }
}

export function Hints({ className, part }: { className: string; part?: 'left' | 'right' }) {
  const { navigate, side } = useFrame()
  const search = () => (side === 'ports' ? navigate('/recomps/discover', { state: { search: Date.now() } }) : navigate('/search'))
  const hint = (k: string[], label: string, onClick?: () => void) => {
    const inside = <>{k.map(g => <Glyph key={g} k={g} />)}<span>{label}</span></>
    return onClick ? <button type="button" tabIndex={-1} onClick={onClick}>{inside}</button> : <span>{inside}</span>
  }
  return (
    <div className={className}>
      {part !== 'right' && <>{hint(['A'], 'Select')}{hint(['B'], 'Back', () => navigate(-1))}</>}
      {part !== 'left' && <>{side === 'games' && hint(['X'], 'Favorite')}{hint(['Y'], 'Search', search)}{hint(['LB', 'RB'], 'Switch tab')}</>}
    </div>
  )
}
