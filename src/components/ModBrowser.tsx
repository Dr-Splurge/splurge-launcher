import { useEffect, useState } from 'react'
import type { InstalledMod, ModInfo, ModSort, ModState } from '../types'

const SORTS: [ModSort, string][] = [['downloads', 'Most downloaded'], ['rated', 'Top rated'], ['trending', 'Trending'], ['newest', 'Newest'], ['updated', 'Recently updated']]
type MineSort = 'order' | 'name' | 'installed' | 'updated' | 'enabled' | 'updates'
const MINE: [MineSort, string][] = [['order', 'Load order'], ['name', 'Name'], ['installed', 'Newest installed'], ['updated', 'Recently updated'], ['enabled', 'Turned on first'], ['updates', 'Updates first']]
const sel = 'bg-surface-dark border border-white/10 rounded px-3 py-1.5 text-white'

const fmt = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n)
const btn = 'px-3 py-1.5 text-xs rounded-lg border border-white/10 hover:bg-surface-light disabled:opacity-40 transition-colors'
const clean = (e: any) => e?.message?.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') || 'Something went wrong'

function InstalledModRow({ m, i, installed, ordering, busy, updates, armed, gameId, onRun, onConfirm, onUpdateAll }: {
  m: InstalledMod; i: number; installed: InstalledMod[]; ordering: boolean; busy: boolean
  updates: Record<string, string> | null; armed: string | null; gameId: string
  onRun: (fn: () => Promise<ModState>) => void; onConfirm: (key: string, act: () => void) => void; onUpdateAll: (ids: string[]) => void
}) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div key={m.id} className="bg-surface/80 border border-white/10 rounded-lg px-4 py-2.5">
      <div className="flex items-center gap-2">
        <span className={`w-2 h-2 rounded-full mr-1 ${m.enabled ? 'bg-green-400' : 'bg-muted'}`} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{m.name}</p>
          <p className="text-xs text-muted">
            {m.author} · v{m.version}{m.framework && ' · mod loader'}{m.auto && !m.framework && ' · needed by another mod'}{!m.enabled && ' · off'}
            {updates?.[m.id] && <span className="text-go"> · v{updates[m.id]} available</span>}
          </p>
        </div>
        {m.description && (
          <button onClick={() => setExpanded(!expanded)} className={btn} title={expanded ? 'Hide description' : 'Show description'}>
            {expanded ? 'Less' : 'Info'}
          </button>
        )}
        {m.page_url && (
          <button onClick={() => window.api.openModPage(m.page_url!)} className={btn} title="Open mod page">
            Page ↗
          </button>
        )}
        {updates?.[m.id] && <button disabled={busy} onClick={() => onUpdateAll([m.id])} className={btn}>Update</button>}
        {!m.framework && (
          <>
            {ordering && <>
            <button disabled={busy || i === 0 || installed[i - 1].framework} onClick={() => onRun(() => window.api.moveMod(gameId, m.id, -1))} className={btn} title="Move up">▲</button>
            <button disabled={busy || i === installed.length - 1} onClick={() => onRun(() => window.api.moveMod(gameId, m.id, 1))} className={btn} title="Move down">▼</button>
            </>}
            <button disabled={busy} onClick={() => onRun(() => window.api.toggleMod(gameId, m.id))} className={btn}>
              {m.enabled ? 'Turn off' : 'Turn on'}
            </button>
          </>
        )}
        <button disabled={busy} onClick={() => onConfirm(m.id, () => onRun(() => window.api.deleteMods(gameId, [m.id])))}
          className={`${btn} ${armed === m.id ? 'bg-red-600 text-white' : 'hover:bg-red-500/20 hover:text-red-300'}`}>
          {armed === m.id ? (m.framework ? 'Again: removes ALL mods' : 'Press again') : 'Delete'}
        </button>
      </div>
      {expanded && m.description && (
        <p className="text-xs text-gray-300 mt-2 ml-5">{m.description}</p>
      )}
    </div>
  )
}

function InstalledModList({ mods, installed, ordering, busy, updates, armed, gameId, onRun, onConfirm, onUpdateAll }: {
  mods: InstalledMod[]; installed: InstalledMod[]; ordering: boolean; busy: boolean
  updates: Record<string, string> | null; armed: string | null; gameId: string
  onRun: (fn: () => Promise<ModState>) => void; onConfirm: (key: string, act: () => void) => void; onUpdateAll: (ids: string[]) => void
}) {
  return (
    <div className="space-y-2">
      {mods.map(m => (
        <InstalledModRow key={m.id} m={m} i={installed.indexOf(m)} installed={installed} ordering={ordering}
          busy={busy} updates={updates} armed={armed} gameId={gameId}
          onRun={onRun} onConfirm={onConfirm} onUpdateAll={onUpdateAll} />
      ))}
    </div>
  )
}

// gameId is the library copy; without one the mods can be browsed but not installed.
export function ModBrowser({ title, gameId }: { title: string; gameId: string | null }) {
  const [open, setOpen] = useState(false)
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
  const [newProfile, setNewProfile] = useState<string | null>(null)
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

  const toggleOpen = () => {
    if (!open && !mods) {
      search()
      loadCats()
      window.api.modCommunities().then(c => setCommunities([...c].sort((a, b) => a.name.localeCompare(b.name)))).catch(() => {})
    }
    setOpen(!open)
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

  return (
    <section className="relative mt-8">
      <button onClick={toggleOpen} className="flex items-center gap-2 text-xl font-bold mb-4 hover:text-accent transition-colors">
        <svg className={`w-5 h-5 transition-transform ${open ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
        </svg>
        Mods
        {installed.length > 0 && <span className="text-sm font-normal text-muted">({installed.length} installed)</span>}
      </button>

      {gameId && st && (installed.length > 0 || st.profiles.length > 1) && (
        <div className="max-w-3xl mb-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Profile</span>
            <select value={st.profile} disabled={busy} onChange={e => run(() => window.api.switchModProfile(gameId, e.target.value))}
              className="bg-surface-dark border border-white/10 rounded px-3 py-1.5 text-white">
              {st.profiles.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            {newProfile === null ? (
              <button onClick={() => setNewProfile('')} disabled={busy} className={btn}>New profile</button>
            ) : (
              <>
                <input autoFocus value={newProfile} onChange={e => setNewProfile(e.target.value)} placeholder="Profile name"
                  onKeyDown={e => e.key === 'Enter' && newProfile.trim() && (run(() => window.api.createModProfile(gameId, newProfile)), setNewProfile(null))}
                  className="bg-surface-dark border border-white/10 rounded px-3 py-1.5 text-white w-40" />
                <button disabled={!newProfile.trim() || busy} className={btn}
                  onClick={() => { run(() => window.api.createModProfile(gameId, newProfile)); setNewProfile(null) }}>Save copy</button>
                <button onClick={() => setNewProfile(null)} className={btn}>Cancel</button>
              </>
            )}
            {st.profiles.length > 1 && (
              <button disabled={busy} className={`${btn} ${armed === 'profile' ? 'bg-red-600 text-white' : ''}`}
                onClick={() => {
                  const other = st.profiles.find(p => p !== st.profile)!
                  confirm('profile', () => run(async () => {
                    const name = st.profile
                    await window.api.switchModProfile(gameId, other)
                    return window.api.deleteModProfile(gameId, name)
                  }))
                }}>
                {armed === 'profile' ? 'Press again to delete' : 'Delete profile'}
              </button>
            )}
            <span className="flex-1" />
            {pending.length > 0
              ? <button onClick={() => updateAll(pending)} disabled={busy} className={`${btn} bg-go border-go text-white hover:bg-go-hover`}>Update all ({pending.length})</button>
              : <button onClick={checkUpdates} disabled={busy} className={btn}>{updates ? 'All up to date' : 'Check for updates'}</button>}
            {prefix && <button onClick={() => window.api.openFolder(prefix)} className={btn} title="The game's Windows-side folders (AppData, Documents) under Proton">Proton files</button>}
          </div>

          {st.unused.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-sm bg-surface/80 border border-white/10 rounded-lg px-4 py-2.5">
              <span className="flex-1 text-gray-300">Nothing else needs {st.unused.map(m => m.name).join(', ')} now.</span>
              <button disabled={busy} onClick={() => run(() => window.api.deleteMods(gameId, st.unused.map(m => m.id)))} className={btn}>Remove {st.unused.length > 1 ? 'them' : 'it'}</button>
              <button onClick={() => setSt({ ...st, unused: [] })} className={btn}>Keep</button>
            </div>
          )}

          {st.clashes.length > 0 && (
            <div className="text-xs text-amber-300 space-y-0.5">
              {st.clashes.map(c => <p key={c}>{c}</p>)}
              <p className="text-muted">When two mods change the same file, the one lower in the list wins. Use ▲ ▼ to choose.</p>
            </div>
          )}

          {installed.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">Show</span>
              <select value={mineSort} onChange={e => setMineSort(e.target.value as MineSort)} className={sel}>
                {MINE.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {mineCats.length > 0 && (
                <select value={mineCat} onChange={e => setMineCat(e.target.value)} className={sel}>
                  <option value="">All categories</option>
                  {mineCats.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
              {!ordering && <span className="text-xs text-muted">Switch to Load order to move mods with ▲ ▼</span>}
            </div>
          )}

          <InstalledModList mods={shown} installed={installed} ordering={ordering} busy={busy}
            updates={updates} armed={armed} gameId={gameId}
            onRun={run} onConfirm={confirm} onUpdateAll={updateAll} />
        </div>
      )}

      {msg && <p className="text-sm text-gray-300 mb-3 max-w-3xl">{msg}</p>}

      {open && (
        <div className="space-y-4">
          <div className="flex gap-3 max-w-3xl">
            <input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()}
              placeholder={`Search mods for ${title}…`}
              className="flex-1 bg-surface/80 border border-white/10 rounded-md px-4 py-3 text-white placeholder-muted" />
            <button onClick={() => search()} disabled={loading}
              className="px-6 py-3 bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-lg font-medium transition-colors">
              {loading ? 'Searching…' : 'Search'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm max-w-3xl">
            <span className="text-muted">Sort</span>
            <select value={sort} onChange={e => { const v = e.target.value as ModSort; setSort(v); search({ sort: v }) }} className={sel}>
              {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            {cats.length > 0 && (
              <select value={category} onChange={e => { setCategory(e.target.value); search({ category: e.target.value }) }} className={sel}>
                <option value="">All categories</option>
                {cats.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            {sort === 'trending' && <span className="text-xs text-muted">Thunderstore has no trending list, so it shows top rated.</span>}
          </div>

          {communities.length > 0 && (
            <label className="flex items-center gap-3 text-sm text-muted max-w-3xl">
              Thunderstore game
              <select value={community || ''} onChange={e => pickCommunity(e.target.value)}
                className="flex-1 bg-surface-dark border border-white/10 rounded px-3 py-2 text-white">
                {!community && <option value="">Not matched — pick the game</option>}
                {communities.map(c => <option key={c.identifier} value={c.identifier}>{c.name}</option>)}
              </select>
            </label>
          )}

          {!gameId && <p className="text-sm text-muted">Download the game first to install mods.</p>}
          {mods?.length === 0 && !loading && (
            <p className="text-sm text-muted">No mods found. This game may not be on Thunderstore{' '}
              (or Nexus Mods, if you've added your key in Settings).</p>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {mods?.map(m => (
              <div key={m.id} className="flex gap-3 bg-surface/80 border border-white/10 rounded-lg p-3">
                {m.thumbnail
                  ? <img src={m.thumbnail} alt="" loading="lazy" className="w-16 h-16 rounded-md object-cover flex-shrink-0 bg-surface-dark" />
                  : <div className="w-16 h-16 rounded-md bg-surface-dark flex-shrink-0" />}
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-2">
                    <p className="font-medium text-sm truncate">{m.name}</p>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-dark text-muted flex-shrink-0">
                      {m.source === 'thunderstore' ? 'Thunderstore' : 'Nexus'}
                    </span>
                  </div>
                  <p className="text-xs text-muted truncate">by {m.author}{m.categories.length > 0 && ` · ${m.categories.slice(0, 3).join(', ')}`}</p>
                  <p className="text-xs text-gray-300 mt-1 line-clamp-2">{m.description}</p>
                  <div className="flex items-center gap-3 mt-2 text-xs text-muted">
                    <span>{fmt(m.downloads)} downloads</span>
                    {m.version && <span>v{m.version}</span>}
                    <span className="flex-1" />
                    {has(m) ? <span className="text-green-400">Installed</span>
                      : m.installable && gameId ? (
                        <button onClick={() => run(() => window.api.installMod(gameId, m.id))} disabled={busy}
                          className="px-3 py-1 bg-go hover:bg-go-hover disabled:opacity-50 rounded-md font-medium text-white transition-colors">
                          {busy ? 'Working…' : 'Install'}
                        </button>
                      ) : (
                        <button onClick={() => window.api.openModPage(m.page_url)} title={m.source === 'nexus' ? 'Press "Mod Manager Download" there' : ''}
                          className="px-3 py-1 bg-surface-light hover:bg-accent/30 rounded-md text-white transition-colors">
                          Open page
                        </button>
                      )}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {more && (
            <button onClick={() => search({ page: page + 1 })} disabled={loading}
              className="px-6 py-2.5 bg-surface hover:bg-surface-light border border-white/10 disabled:opacity-50 rounded-lg text-sm transition-colors">
              {loading ? 'Loading…' : 'Load more'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
