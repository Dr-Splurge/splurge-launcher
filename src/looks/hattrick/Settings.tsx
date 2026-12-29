import { SettingsRows } from '../../panels/games'

export function Settings() {
  return (
    <div className="ht-screen ht-settings">
      <div className="ht-head"><h1>Settings</h1></div>
      {(['look', 'downloads', 'sites', 'mods', 'profile'] as const).map(s => <SettingsRows key={s} section={s} />)}
    </div>
  )
}
