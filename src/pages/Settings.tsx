import { useEffect, useState } from 'react'
import type { SiteInfo } from '../types'

const gb = (bytes: number) => `${Math.round(bytes / 1024 ** 3)} GB`

export function Settings() {
  const [settings, setSettings] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)
  const [sites, setSites] = useState<SiteInfo[]>([])
  const [newUrl, setNewUrl] = useState('')
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [siteMsg, setSiteMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [drives, setDrives] = useState<Awaited<ReturnType<typeof window.api.listDrives>>>([])
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [disabledSites, setDisabledSites] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!window.api) return
    window.api.getSettings().then(s => {
      setSettings(s)
      try { setDisabledSites(new Set(JSON.parse(s.disabled_sites || '[]'))) } catch {}
    })
    window.api.listSites().then(setSites)
    window.api.listDrives().then(setDrives)
  }, [])

  const toggleSite = async (name: string) => {
    const next = new Set(disabledSites)
    if (next.has(name)) next.delete(name); else next.add(name)
    setDisabledSites(next)
    await window.api.setSetting('disabled_sites', JSON.stringify([...next]))
  }

  const handleAddSite = async () => {
    if (!newUrl.trim() || adding) return
    setAdding(true)
    setSiteMsg(null)
    const r = await window.api.addSite(newUrl, newName)
    setAdding(false)
    if (r.ok) {
      setSiteMsg({ ok: true, text: `Added — found ${r.count} games. They'll show on the home page.` })
      setNewUrl('')
      setNewName('')
      setSites(await window.api.listSites())
    } else {
      setSiteMsg({ ok: false, text: r.error || 'Could not add that site.' })
    }
  }

  const handleRemoveSite = async (key: string) => {
    await window.api.removeSite(key)
    setSites(await window.api.listSites())
  }

  const handleChange = async (key: string, value: string) => {
    setSettings(s => ({ ...s, [key]: value }))
    await window.api.setSetting(key, value)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleSelectDownloadPath = async () => {
    const folder = await window.api.selectFolder()
    if (folder) handleChange('download_path', folder)
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-3xl font-bold mb-6">Settings</h1>

      <div className="space-y-6">
        <div>
          <label className="block text-sm font-medium mb-2">Download Location</label>
          <div className="flex gap-3">
            <input
              type="text"
              value={settings.download_path || ''}
              readOnly
              className="flex-1 bg-surface/80 border border-white/10 rounded-md px-4 py-3 text-white"
            />
            <button onClick={handleSelectDownloadPath}
              className="px-5 py-3 bg-surface hover:bg-surface-light border border-white/10 rounded-lg text-sm transition-colors">
              Browse
            </button>
          </div>
          {drives.length > 0 && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {drives.map(d => {
                const used = settings.download_path?.startsWith(d.path)
                return (
                  <button key={d.path} onClick={() => handleChange('download_path', d.games)}
                    className={`text-left rounded-lg p-3 border transition-colors ${used ? 'border-accent bg-accent/10' : 'border-white/10 bg-surface/80 hover:bg-surface-light'}`}>
                    <div className="flex justify-between text-sm">
                      <span className="font-medium">{d.label}</span>
                      <span className="text-muted">{gb(d.free)} free of {gb(d.total)}</span>
                    </div>
                    <div className="mt-2 h-1.5 bg-surface-dark rounded-full overflow-hidden">
                      <div className="h-full bg-accent" style={{ width: `${100 - (d.free / d.total) * 100}%` }} />
                    </div>
                    <p className="text-xs text-muted mt-1">{used ? 'Games go here' : 'Put games here'}</p>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Max Concurrent Downloads</label>
          <select
            value={settings.max_concurrent_downloads || '2'}
            onChange={e => handleChange('max_concurrent_downloads', e.target.value)}
            className="bg-surface/80 border border-white/10 rounded-md px-4 py-3 text-white"
          >
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
            <option value="5">5</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Game Sites</label>
          <p className="text-xs text-muted mb-2">Follows the starred game download sites on FMHY (checked daily). Sites you add yourself stay too. Toggle off any site to hide its games everywhere.</p>
          <div className="space-y-2 mb-3">
            {sites.map(s => {
              const enabled = !disabledSites.has(s.name)
              return (
              <div key={s.key} className={`flex items-center gap-3 bg-surface/80 border rounded-lg px-4 py-2 transition-opacity ${enabled ? 'border-white/10' : 'border-white/5 opacity-50'}`}>
                <button onClick={() => toggleSite(s.name)} role="switch" aria-checked={enabled} aria-label={`Show games from ${s.name}`}
                  className={`relative w-9 h-5 rounded-full shrink-0 transition-colors ${enabled ? 'bg-accent' : 'bg-white/10'}`}>
                  <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${enabled ? 'translate-x-4' : ''}`} />
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white truncate">{s.name}</p>
                  <p className="text-xs text-muted truncate">{s.url}</p>
                </div>
                {s.custom ? (
                  <button onClick={() => handleRemoveSite(s.key)}
                    className="px-3 py-1 text-xs rounded-lg border border-white/10 hover:bg-red-500/20 hover:text-red-300 transition-colors">
                    Remove
                  </button>
                ) : (
                  <span className="text-xs text-muted">FMHY ⭐</span>
                )}
              </div>
              )
            })}
          </div>
          <div className="flex gap-3">
            <input
              type="text"
              value={newUrl}
              onChange={e => setNewUrl(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAddSite()}
              placeholder="Site address, e.g. example.com"
              className="flex-1 bg-surface/80 border border-white/10 rounded-md px-4 py-3 text-white placeholder-muted"
            />
            <input
              type="text"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAddSite()}
              placeholder="Name (optional)"
              className="w-40 bg-surface/80 border border-white/10 rounded-md px-4 py-3 text-white placeholder-muted"
            />
            <button onClick={handleAddSite} disabled={adding || !newUrl.trim()}
              className="px-5 py-3 bg-accent hover:bg-accent/80 disabled:opacity-50 rounded-lg text-sm text-white transition-colors">
              {adding ? 'Checking…' : 'Add Site'}
            </button>
          </div>
          {siteMsg && (
            <p className={`text-sm mt-2 ${siteMsg.ok ? 'text-green-400' : 'text-red-400'}`}>{siteMsg.text}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Mods</label>
          <p className="text-xs text-muted mb-2">
            Thunderstore works without an account. For Nexus Mods, paste your personal API key
            (nexusmods.com → your profile → Site preferences → API Keys). Nexus mods open on their website to download.
          </p>
          <input type="password" defaultValue={settings.nexus_api_key || ''} key={settings.nexus_api_key ? 'k' : 'n'}
            onBlur={e => handleChange('nexus_api_key', e.target.value.trim())}
            placeholder="Nexus Mods API key (optional)"
            className="w-full bg-surface/80 border border-white/10 rounded-md px-4 py-3 text-white placeholder-muted" />
          <label className="flex items-center gap-3 mt-3 text-sm">
            <input type="checkbox" checked={settings.mods_auto_deps !== '0'}
              onChange={e => handleChange('mods_auto_deps', e.target.checked ? '1' : '0')} className="w-4 h-4 accent-accent" />
            Also install the mods a mod needs (like BepInEx)
          </label>
          <label className="flex items-center gap-3 mt-2 text-sm">
            <input type="checkbox" checked={settings.mods_links === '1'}
              onChange={e => { setSettings(s => ({ ...s, mods_links: e.target.checked ? '1' : '0' })); window.api.setModLinks(e.target.checked) }}
              className="w-4 h-4 accent-accent" />
            Open "Mod Manager Download" links from Thunderstore and Nexus in this app
          </label>
          <p className="text-xs text-muted mt-1 ml-7">Leave off if you use r2modman or Vortex: only one app can open these links.</p>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Profile</label>
          <p className="text-xs text-muted mb-3">Save your collections, favorites, game list and settings to a file. Importing one brings back collections, favorites and settings; games have to be downloaded again.</p>
          <div className="flex gap-3">
            <button onClick={async () => {
              setProfileMsg(null)
              const localData: Record<string, any> = {}
              try { localData.favorites = JSON.parse(localStorage.getItem('splurge-favorites') || '[]') } catch {}
              try { localData.collections = JSON.parse(localStorage.getItem('splurge-collections') || '[]') } catch {}
              const r = await window.api.exportProfile(localData)
              if (r.ok) setProfileMsg({ ok: true, text: `Exported to ${r.path}` })
            }}
              className="px-5 py-3 bg-accent hover:bg-accent-hover rounded-lg text-sm font-semibold transition-colors">
              Export Profile
            </button>
            <button onClick={async () => {
              setProfileMsg(null)
              const r = await window.api.importProfile()
              if (!r.ok) { if (r.error) setProfileMsg({ ok: false, text: r.error }); return }
              const d = r.data
              if (d.favorites) localStorage.setItem('splurge-favorites', JSON.stringify(d.favorites))
              if (d.collections) localStorage.setItem('splurge-collections', JSON.stringify(d.collections))
              setProfileMsg({ ok: true, text: 'Profile imported. Restart the app to see all changes.' })
            }}
              className="px-5 py-3 bg-surface hover:bg-surface-light border border-white/10 rounded-lg text-sm font-semibold transition-colors">
              Import Profile
            </button>
          </div>
          {profileMsg && (
            <p className={`text-sm mt-2 ${profileMsg.ok ? 'text-green-400' : 'text-red-400'}`}>{profileMsg.text}</p>
          )}
        </div>

        {saved && (
          <p className="text-green-400 text-sm">Settings saved</p>
        )}
      </div>
    </div>
  )
}
