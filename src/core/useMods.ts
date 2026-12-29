import { useEffect, useState } from 'react'
import type { InstalledMod, ModInfo, ModSort, ModState } from '../types'

export type MineSort = 'order' | 'name' | 'installed' | 'updated' | 'enabled' | 'updates'
const clean = (e: any) => e?.message?.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') || 'Something went wrong'

// gameId is the library copy; without one the mods can be browsed but not installed.
export function useMods(title: string, gameId: string | null) {
  const [mods, setMods] = useState<ModInfo[] | null>(null)
  const [st, setSt] = useState<ModState | null>(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const [community, setCommunity] = useState<string | null>(null)
  const [communities, setCommunities] = useState<{ identifier: string; name: string }[]>([])
  const [updates, setUpdates] = useState<Record<string, string> | null>(null)
  const [prefix, setPrefix] = useState<string | null>(null)
  const [sort, setSort] = useState<ModSort>('downloads')
  const [category, setCategory] = useState('')
  const [cats, setCats] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [more, setMore] = useState(false)
  const [mineSort, setMineSort] = useState<MineSort>('order')
  const [mineCat, setMineCat] = useState('')
  const installed = st?.mods ?? []
  const mineCats = [...new Set(installed.flatMap(m => m.categories ?? []))].sort()
  const time = (s?: string) => Date.parse(s || '') || 0
  const MINE_BY: Record<MineSort, (a: InstalledMod, b: InstalledMod) => number> = {
    order: () => 0,
    name: (a, b) => a.name.localeCompare(b.name),
    installed: (a, b) => time(b.installed_at) - time(a.installed_at),
    updated: (a, b) => time(b.updated_at || b.installed_at) - time(a.updated_at || a.installed_at),
    enabled: (a, b) => +b.enabled - +a.enabled,
    updates: (a, b) => +!!updates?.[b.id] - +!!updates?.[a.id],
  }
  const shown = installed.filter(m => !mineCat || m.categories?.includes(mineCat)).sort(MINE_BY[mineSort])
  // ▲ ▼ change the real load order, so they only make sense while the list shows it.
  const ordering = mineSort === 'order' && !mineCat

  useEffect(() => {
    if (!gameId) return
    window.api.getInstalledMods(gameId).then(setSt)
    if (window.api.platform === 'linux') window.api.modPrefixDir(gameId).then(setPrefix)
    return window.api.onModStatus(d => { if (d.gameId === gameId) setMsg(d.message) })
  }, [gameId])

  // Every change goes through here: one at a time, with any error shown under the list.
  const run = async (fn: () => Promise<ModState>) => {
    setBusy(true)
    try { setSt(await fn()) } catch (e) { setMsg(clean(e)) }
    setBusy(false)
  }

  const search = async (o: { query?: string; sort?: ModSort; category?: string; page?: number } = {}) => {
    const req = { query, sort, category, page: 1, ...o }
    setLoading(true)
    if (req.page === 1) setMsg(null)
    const r = await window.api.searchMods(title, req).catch(e => ({ mods: [] as ModInfo[], more: false, note: clean(e), community: null }))
    setMods(cur => req.page > 1 && cur ? [...cur, ...r.mods.filter(m => !cur.some(c => c.id === m.id))] : r.mods)
    setMore(r.more)
    setPage(req.page)
    setMsg(r.note)
    setCommunity(r.community)
    setLoading(false)
  }

  const loadCats = () => window.api.modCategories(title).then(setCats).catch(() => setCats([]))

  // The first look at the catalogue, when the list is first opened.
  const start = () => {
    if (mods) return
    search()
    loadCats()
    window.api.modCommunities().then(c => setCommunities([...c].sort((a, b) => a.name.localeCompare(b.name)))).catch(() => {})
  }

  const pickCommunity = async (id: string) => {
    await window.api.setModCommunity(title, id)
    setCategory('')
    loadCats()
    search({ category: '' })
  }

  // Press once to arm, again within 5 seconds to do it (pop-ups don't work with a controller).
  const confirm = (key: string, act: () => void) => {
    if (armed !== key) {
      setArmed(key)
      setTimeout(() => setArmed(a => a === key ? null : a), 5000)
      return
    }
    setArmed(null)
    act()
  }

  const checkUpdates = async () => {
    setBusy(true)
    setUpdates(await window.api.checkModUpdates(gameId!).catch(() => ({})))
    setBusy(false)
  }

  const updateAll = (ids: string[]) => run(async () => {
    const s = await window.api.updateMods(gameId!, ids)
    setUpdates(u => u && Object.fromEntries(Object.entries(u).filter(([k]) => !ids.includes(k))))
    return s
  })

  const has = (m: ModInfo) => installed.some(i => i.id === m.id)
  const pending = Object.keys(updates ?? {})

  const createProfile = (name: string) => run(() => window.api.createModProfile(gameId!, name))
  const switchProfile = (name: string) => run(() => window.api.switchModProfile(gameId!, name))
  // Deletes the profile in use, after moving to another.
  const deleteProfile = () => {
    const other = st!.profiles.find(p => p !== st!.profile)!
    confirm('profile', () => run(async () => {
      const name = st!.profile
      await window.api.switchModProfile(gameId!, other)
      return window.api.deleteModProfile(gameId!, name)
    }))
  }

  return {
    state: st, installed, msg, busy, armed, updates, pending, has, prefixDir: prefix,
    mine: { shown, sort: mineSort, setSort: setMineSort, category: mineCat, setCategory: setMineCat, categories: mineCats, ordering },
    check: checkUpdates, updateAll,
    toggle: (id: string) => run(() => window.api.toggleMod(gameId!, id)),
    move: (id: string, dir: -1 | 1) => run(() => window.api.moveMod(gameId!, id, dir)),
    remove: (id: string) => confirm(id, () => run(() => window.api.deleteMods(gameId!, [id]))),
    profile: { switch: switchProfile, create: createProfile, delete: deleteProfile },
    keepUnused: () => setSt(s => s && { ...s, unused: [] }),
    removeUnused: () => run(() => window.api.deleteMods(gameId!, st!.unused.map(m => m.id))),
    find: {
      start, query, setQuery, run: () => search(),
      sort, setSort: (v: ModSort) => { setSort(v); search({ sort: v }) },
      category, setCategory: (v: string) => { setCategory(v); search({ category: v }) },
      cats, results: mods, more, loadMore: () => search({ page: page + 1 }), loading,
      communities, community, pick: pickCommunity,
    },
    install: (id: string) => run(() => window.api.installMod(gameId!, id)),
    openPage: (url: string) => window.api.openModPage(url),
    openFolder: (path: string) => window.api.openFolder(path),
  }
}
