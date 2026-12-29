import { useRemembered } from '../../hooks/usePageMemory'
import { SettingsRows } from '../../panels/games'

const SECTIONS = [['look', 'Look'], ['downloads', 'Downloads'], ['sites', 'Game sites'], ['mods', 'Mods'], ['profile', 'Profile']] as const

export function Settings() {
  const [at, set] = useRemembered<(typeof SECTIONS)[number][0]>('settings', 'look')
  return (
    <div className="dl-cross">
      <nav data-pad-side aria-label="Settings sections">
        <h1>Settings</h1>
        {SECTIONS.map(([id, label]) => <button key={id} type="button" className="dl-pick" aria-current={at === id || undefined} onClick={() => set(id)}>{label}</button>)}
      </nav>
      <div className="dl-cross-pane"><div className="dl-inner">{SECTIONS.map(([id]) => <div key={id} hidden={at !== id}><SettingsRows section={id} /></div>)}</div></div>
    </div>
  )
}
