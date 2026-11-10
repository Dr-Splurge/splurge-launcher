import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ModOverview } from '../types'
import { GameTile } from '../components/GameTile'

const fmt = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n)
const grid = 'grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-5 gap-y-6'
const btn = 'px-4 py-2 rounded-lg text-sm bg-surface hover:bg-surface-light border border-white/10 disabled:opacity-50 transition-colors'
const link = 'text-[11px] px-2 py-0.5 rounded bg-surface hover:bg-accent/30 text-gray-300 transition-colors'

export default function Mods() {
  const navigate = useNavigate()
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

  if (error) return <p className="text-red-400">{error}</p>
  if (!data) return <p className="text-muted">Looking up which of your games can be modded…</p>

  const modded = data.mine.filter(g => g.mods > 0)
  const ready = data.mine.filter(g => g.mods === 0 && (g.community || g.nexus))
  const q = find.trim().toLowerCase()
  const popular = data.popular.filter(p => !q || p.name.toLowerCase().includes(q))
  const shownPopular = all || q ? popular : popular.slice(0, 24)

  const checkAll = async () => {
    setChecking(true)
    const found: Record<string, number> = {}
    for (const g of modded) found[g.id] = Object.keys(await window.api.checkModUpdates(g.id).catch(() => ({}))).length
    setUpdates(found)
    setChecking(false)
  }
  const totalUpdates = Object.values(updates ?? {}).reduce((a, b) => a + b, 0)

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1">
          <h1 className="text-3xl font-bold">Mods</h1>
          <p className="text-muted text-sm mt-1">
            {modded.length} {modded.length === 1 ? 'game' : 'games'} with mods · {modded.reduce((a, g) => a + g.mods, 0)} mods installed
            {updates && ` · ${totalUpdates ? `${totalUpdates} updates ready` : 'everything up to date'}`}
          </p>
        </div>
        {modded.length > 0 && <button onClick={checkAll} disabled={checking} className={btn}>{checking ? 'Checking…' : 'Check all for updates'}</button>}
        <button onClick={() => navigate('/settings')} className={btn}>Mod settings</button>
      </div>

      <section>
        <h2 className="text-xl font-semibold mb-1">Your modded games</h2>
        <p className="text-sm text-muted mb-4">Open one to turn mods on or off, change the load order, update, or switch profiles.</p>
        {modded.length ? (
          <div className={grid}>
            {modded.map(g => (
              <div key={g.id} className="relative">
                <GameTile className="w-full" title={g.title} cover={g.cover_url} onClick={() => navigate(`/game/${g.id}`)}
                  subtitle={`${g.mods} mods · ${g.on} on${g.profiles > 1 ? ` · ${g.profile}` : ''}`} />
                {!!updates?.[g.id] && (
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-go text-white text-xs font-bold shadow">{updates[g.id]} update{updates[g.id] > 1 ? 's' : ''}</span>
                )}
              </div>
            ))}
          </div>
        ) : <p className="text-sm text-gray-300">No mods yet. Pick a game below to add some.</p>}
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-1">Ready to mod</h2>
        <p className="text-sm text-muted mb-4">Games you have installed that have mods on Thunderstore{hasKey ? ' or Nexus Mods' : ''}.</p>
        {ready.length ? (
          <div className={grid}>
            {ready.map(g => (
              <GameTile key={g.id} title={g.title} cover={g.cover_url} onClick={() => navigate(`/game/${g.id}`)}
                subtitle={[g.community && 'Thunderstore', g.nexus && 'Nexus Mods'].filter(Boolean).join(' · ')} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-300">
            {data.mine.length ? 'None of your other installed games were found on the mod sites.' : 'Install a game first; ones with mods show up here.'}
            {' '}If a game is listed under a different name, open it and pick it under "Thunderstore game".
          </p>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-end gap-3 mb-4">
          <div className="flex-1">
            <h2 className="text-xl font-semibold mb-1">Popular games for modding</h2>
            <p className="text-sm text-muted">The most-modded games on Thunderstore. Pick one you don't have to find it on the game sites.</p>
          </div>
          <input value={find} onChange={e => setFind(e.target.value)} placeholder={`Find one of ${data.popular.length} games…`}
            className="w-72 bg-surface/80 border border-white/10 rounded-md px-4 py-2.5 text-white placeholder-muted" />
        </div>
        <div className={grid}>
          {shownPopular.map(p => (
            <div key={p.id}>
              <GameTile className="w-full" title={p.name} cover={p.cover}
                subtitle={p.owned ? 'In your library' : `${fmt(p.mods)} mods · ${fmt(p.downloads)} downloads`}
                onClick={() => p.owned ? navigate(`/game/${p.owned}`) : navigate(`/search?q=${encodeURIComponent(p.name)}`)} />
              <div className="flex flex-wrap gap-1 mt-1.5">
                <button onClick={() => window.api.openModPage(p.page)} className={link}>Mods site</button>
                {p.wiki && <button onClick={() => window.api.openModPage(p.wiki!)} className={link}>Wiki</button>}
                {p.discord && <button onClick={() => window.api.openModPage(p.discord!)} className={link}>Discord</button>}
              </div>
            </div>
          ))}
        </div>
        {!q && !all && popular.length > 24 && (
          <button onClick={() => setAll(true)} className={`${btn} mt-6`}>Show all {popular.length} games</button>
        )}
        {q && !popular.length && <p className="text-sm text-muted">No game matches "{find}".</p>}
      </section>

      {!hasKey && (
        <section className="bg-surface/80 border border-white/10 rounded-lg p-4 max-w-3xl text-sm text-gray-300">
          Add your Nexus Mods API key in <button onClick={() => navigate('/settings')} className="text-accent hover:underline">Settings</button> to
          include Nexus Mods games too (Skyrim, Fallout, Stardew Valley, Baldur's Gate 3 and thousands more).
        </section>
      )}
    </div>
  )
}
