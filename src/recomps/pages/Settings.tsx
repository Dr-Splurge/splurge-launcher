import { Credit, field } from '../components/ui'
import { PortSettingsRows } from '../../panels/ports/PortSettingsRows'
import { usePortSettings } from '../../core/ports/settings'

export function Settings() {
  const { search, setSearch, input } = usePortSettings()
  return (
    <div className="mx-auto max-w-3xl space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-black">Settings</h1>
        <input ref={input} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search settings (Ctrl+F)" aria-label="Search settings" className={`${field} w-64`} />
      </div>
      <PortSettingsRows search={search} />
      <Credit />
    </div>
  )
}
