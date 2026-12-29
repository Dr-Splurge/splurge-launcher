// The places, counts and buttons of the Recomps and Ports top bar.
import { useLocation, useNavigate } from 'react-router-dom'
import { recompsLinks } from '../../recomps/nav'
import { hasUpdate, isActive, useStore } from '../../recomps/store'
import { barIds } from '../../recomps/components/bar'
import { enterTv } from '../../recomps/tv/entry'

export function usePortsBar() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { library, jobs, total, window: prefs } = useStore()
  const at = recompsLinks.findIndex(l => pathname.startsWith(l.to))
  const step = (by: number) => navigate(recompsLinks[(Math.max(0, at) + by + recompsLinks.length) % recompsLinks.length].to)
  const badge = jobs.filter(isActive).length + library.filter(e => !e.hidden && hasUpdate(e)).length
  const counts = [library.filter(e => !e.hidden).length, total]
  const ids = barIds(prefs.bar)
  const tv = enterTv
  const leave = () => navigate('/')
  return { prefs, step, badge, counts, ids, tv, leave }
}
