import { useEffect, useState } from 'react'
import type { ModOverview } from '../types'

export function useModOverview() {
  const [data, setData] = useState<ModOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [hasKey, setHasKey] = useState(true)
  const [updates, setUpdates] = useState<Record<string, number> | null>(null)
  const [checking, setChecking] = useState(false)
  const [find, setFind] = useState('')
  const [all, setAll] = useState(false)

  useEffect(() => {
    if (!window.api) return
    window.api.modOverview().then(setData).catch(e => setError(e.message || 'Could not load mod info'))
    window.api.getSettings().then(s => setHasKey(!!s.nexus_api_key))
  }, [])

  const mine = data?.mine ?? []
  const modded = mine.filter(g => g.mods > 0)
  const ready = mine.filter(g => g.mods === 0 && (g.community || g.nexus))
  const q = find.trim().toLowerCase()
  const popular = (data?.popular ?? []).filter(p => !q || p.name.toLowerCase().includes(q))
  const shownPopular = all || q ? popular : popular.slice(0, 24)

  const checkAll = async () => {
    setChecking(true)
    const found: Record<string, number> = {}
    for (const g of modded) found[g.id] = Object.keys(await window.api.checkModUpdates(g.id).catch(() => ({}))).length
    setUpdates(found)
    setChecking(false)
  }
  const totalUpdates = Object.values(updates ?? {}).reduce((a, b) => a + b, 0)

  return {
    loading: !data && !error, error, modded, ready, mineCount: mine.length, hasKey, updates, totalUpdates, checking, checkAll,
    popular: { find, setFind, all, showAll: () => setAll(true), matches: popular, shown: shownPopular, total: data?.popular.length ?? 0, searching: !!q },
  }
}
