import { useState } from 'react'
import { useMods, type MineSort } from '../core/useMods'
import type { InstalledMod, ModSort } from '../types'

const SORTS: [ModSort, string][] = [['downloads', 'Most downloaded'], ['rated', 'Top rated'], ['trending', 'Trending'], ['newest', 'Newest'], ['updated', 'Recently updated']]
const MINE: [MineSort, string][] = [['order', 'Load order'], ['name', 'Name'], ['installed', 'Newest installed'], ['updated', 'Recently updated'], ['enabled', 'Turned on first'], ['updates', 'Updates first']]
const sel = 'bg-surface-dark border border-white/10 rounded px-3 py-1.5 text-white'

const fmt = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n)
const btn = 'px-3 py-1.5 text-xs rounded-lg border border-white/10 hover:bg-surface-light disabled:opacity-40 transition-colors'

function InstalledModRow({ m, i, mods }: { m: InstalledMod; i: number; mods: ReturnType<typeof useMods> }) {
  const { installed, busy, updates, armed } = mods
  const { ordering } = mods.mine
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
          <button onClick={() => mods.openPage(m.page_url!)} className={btn} title="Open mod page">
            Page ↗
          </button>
        )}
        {updates?.[m.id] && <button disabled={busy} onClick={() => mods.updateAll([m.id])} className={btn}>Update</button>}
        {!m.framework && (
          <>
            {ordering && <>
            <button disabled={busy || i === 0 || installed[i - 1].framework} onClick={() => mods.move(m.id, -1)} className={btn} title="Move up">▲</button>
            <button disabled={busy || i === installed.length - 1} onClick={() => mods.move(m.id, 1)} className={btn} title="Move down">▼</button>
            </>}
            <button disabled={busy} onClick={() => mods.toggle(m.id)} className={btn}>
              {m.enabled ? 'Turn off' : 'Turn on'}
            </button>
          </>
        )}
        <button disabled={busy} onClick={() => mods.remove(m.id)}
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

function InstalledModList({ mods }: { mods: ReturnType<typeof useMods> }) {
  return (
    <div className="space-y-2">
      {mods.mine.shown.map(m => <InstalledModRow key={m.id} m={m} i={mods.installed.indexOf(m)} mods={mods} />)}
    </div>
  )
}

// gameId is the library copy; without one the mods can be browsed but not installed.
export function ModBrowser({ title, gameId }: { title: string; gameId: string | null }) {
  const [open, setOpen] = useState(false)
  const [newProfile, setNewProfile] = useState<string | null>(null)
  const hook = useMods(title, gameId)
  const { state: st, installed, msg, busy, armed, updates, pending, has, prefixDir: prefix, find } = hook
  const { sort: mineSort, setSort: setMineSort, category: mineCat, setCategory: setMineCat, categories: mineCats, ordering } = hook.mine
  const { query, setQuery, sort, category, cats, results: mods, more, loading, communities, community } = find

  const toggleOpen = () => {
    if (!open) find.start()
    setOpen(!open)
  }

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
            <select value={st.profile} disabled={busy} onChange={e => hook.profile.switch(e.target.value)}
              className="bg-surface-dark border border-white/10 rounded px-3 py-1.5 text-white">
              {st.profiles.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            {newProfile === null ? (
              <button onClick={() => setNewProfile('')} disabled={busy} className={btn}>New profile</button>
            ) : (
              <>
                <input autoFocus value={newProfile} onChange={e => setNewProfile(e.target.value)} placeholder="Profile name"
                  onKeyDown={e => e.key === 'Enter' && newProfile.trim() && (hook.profile.create(newProfile), setNewProfile(null))}
                  className="bg-surface-dark border border-white/10 rounded px-3 py-1.5 text-white w-40" />
                <button disabled={!newProfile.trim() || busy} className={btn}
                  onClick={() => { hook.profile.create(newProfile); setNewProfile(null) }}>Save copy</button>
                <button onClick={() => setNewProfile(null)} className={btn}>Cancel</button>
              </>
            )}
            {st.profiles.length > 1 && (
              <button disabled={busy} className={`${btn} ${armed === 'profile' ? 'bg-red-600 text-white' : ''}`}
                onClick={hook.profile.delete}>
                {armed === 'profile' ? 'Press again to delete' : 'Delete profile'}
              </button>
            )}
            <span className="flex-1" />
            {pending.length > 0
              ? <button onClick={() => hook.updateAll(pending)} disabled={busy} className={`${btn} bg-go border-go text-white hover:bg-go-hover`}>Update all ({pending.length})</button>
              : <button onClick={hook.check} disabled={busy} className={btn}>{updates ? 'All up to date' : 'Check for updates'}</button>}
            {prefix && <button onClick={() => hook.openFolder(prefix)} className={btn} title="The game's Windows-side folders (AppData, Documents) under Proton">Proton files</button>}
          </div>

          {st.unused.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-sm bg-surface/80 border border-white/10 rounded-lg px-4 py-2.5">
              <span className="flex-1 text-gray-300">Nothing else needs {st.unused.map(m => m.name).join(', ')} now.</span>
              <button disabled={busy} onClick={hook.removeUnused} className={btn}>Remove {st.unused.length > 1 ? 'them' : 'it'}</button>
              <button onClick={hook.keepUnused} className={btn}>Keep</button>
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

          <InstalledModList mods={hook} />
        </div>
      )}

      {msg && <p className="text-sm text-gray-300 mb-3 max-w-3xl">{msg}</p>}

      {open && (
        <div className="space-y-4">
          <div className="flex gap-3 max-w-3xl">
            <input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && find.run()}
              placeholder={`Search mods for ${title}…`}
              className="flex-1 bg-surface/80 border border-white/10 rounded-md px-4 py-3 text-white placeholder-muted" />
            <button onClick={find.run} disabled={loading}
              className="px-6 py-3 bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-lg font-medium transition-colors">
              {loading ? 'Searching…' : 'Search'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm max-w-3xl">
            <span className="text-muted">Sort</span>
            <select value={sort} onChange={e => find.setSort(e.target.value as ModSort)} className={sel}>
              {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            {cats.length > 0 && (
              <select value={category} onChange={e => find.setCategory(e.target.value)} className={sel}>
                <option value="">All categories</option>
                {cats.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            {sort === 'trending' && <span className="text-xs text-muted">Thunderstore has no trending list, so it shows top rated.</span>}
          </div>

          {communities.length > 0 && (
            <label className="flex items-center gap-3 text-sm text-muted max-w-3xl">
              Thunderstore game
              <select value={community || ''} onChange={e => find.pick(e.target.value)}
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
                        <button onClick={() => hook.install(m.id)} disabled={busy}
                          className="px-3 py-1 bg-go hover:bg-go-hover disabled:opacity-50 rounded-md font-medium text-white transition-colors">
                          {busy ? 'Working…' : 'Install'}
                        </button>
                      ) : (
                        <button onClick={() => hook.openPage(m.page_url)} title={m.source === 'nexus' ? 'Press "Mod Manager Download" there' : ''}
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
            <button onClick={() => find.loadMore()} disabled={loading}
              className="px-6 py-2.5 bg-surface hover:bg-surface-light border border-white/10 disabled:opacity-50 rounded-lg text-sm transition-colors">
              {loading ? 'Loading…' : 'Load more'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
