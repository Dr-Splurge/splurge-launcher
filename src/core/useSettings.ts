import { useEffect, useState } from 'react'
import type { SiteInfo } from '../types'
import { setLook } from '../looks/look'
import { KEY, profileLook, readLook } from '../looks/saved'
import { showToast } from '../recomps/actions'

export function useSettings() {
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

  const exportProfile = async () => {
    setProfileMsg(null)
    const localData: Record<string, any> = {}
    try { localData.favorites = JSON.parse(localStorage.getItem('splurge-favorites') || '[]') } catch {}
    try { localData.collections = JSON.parse(localStorage.getItem('splurge-collections') || '[]') } catch {}
    localData.look = readLook(localStorage.getItem(KEY))
    const r = await window.api.exportProfile(localData)
    if (r.ok) setProfileMsg({ ok: true, text: `Exported to ${r.path}` })
  }

  const importProfile = async () => {
    setProfileMsg(null)
    const r = await window.api.importProfile()
    if (!r.ok) { if (r.error) setProfileMsg({ ok: false, text: r.error }); return }
    const d = r.data
    if (d.favorites) localStorage.setItem('splurge-favorites', JSON.stringify(d.favorites))
    if (d.collections) localStorage.setItem('splurge-collections', JSON.stringify(d.collections))
    const look = profileLook(d)
    const text = 'Profile imported. Restart the app to see all changes.'
    // Another look remounts this screen and loses the message, so the app's toast says it.
    if (look && look.look !== readLook(localStorage.getItem(KEY)).look) showToast({ text })
    if (look) setLook(look)
    setProfileMsg({ ok: true, text })
  }

  return {
    values: settings, set: handleChange, saved, drives, pickFolder: handleSelectDownloadPath,
    sites: {
      list: sites, disabled: disabledSites, toggle: toggleSite, url: newUrl, setUrl: setNewUrl, name: newName, setName: setNewName,
      add: handleAddSite, adding, msg: siteMsg, remove: handleRemoveSite,
    },
    nexus: (key: string) => handleChange('nexus_api_key', key.trim()),
    modLinks: (on: boolean) => { setSettings(s => ({ ...s, mods_links: on ? '1' : '0' })); window.api.setModLinks(on) },
    profile: { export: exportProfile, import: importProfile, msg: profileMsg },
  }
}
