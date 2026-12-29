// The top bar's icon buttons. Which show, and in what order, is the user's choice; Settings always stays.
import { recomps } from '../api'
import { run } from '../actions'
import { addApp } from '../../panels/ports/AddApp'
import { AddIcon, DownloadIcon, FullscreenIcon, GearIcon, RefreshIcon } from './Icons'

interface BarButton { label: string; Icon: typeof GearIcon; to?: string; act?: () => unknown }
export const barButtons: Record<string, BarButton> = {
  downloads: { label: 'Downloads', Icon: DownloadIcon, to: '/recomps/downloads' },
  add: { label: 'Add an app', Icon: AddIcon, act: addApp },
  updates: { label: 'Check for updates', Icon: RefreshIcon, act: () => run(recomps.checkUpdates()) },
  fullscreen: { label: 'Full screen', Icon: FullscreenIcon, act: () => run(recomps.shell().then(s => recomps.setFullscreen(!s.fullscreen))) },
  settings: { label: 'Settings', Icon: GearIcon, to: '/recomps/settings' },
}
export const barIds = (saved: string[]) => {
  const ids = saved.filter((id, i) => barButtons[id] && saved.indexOf(id) === i)
  return ids.includes('settings') ? ids : [...ids, 'settings']
}
