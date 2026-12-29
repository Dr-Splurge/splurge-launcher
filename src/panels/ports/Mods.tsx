// The app page's Mods tab: what is installed, and browsing Thunderstore and GameBanana.
import { useCallback, useEffect, useRef, useState } from 'react'
import { errorText, recomps } from '../../recomps/api'
import { ask, confirm, pick, run, Sheet, showError } from '../../recomps/actions'
import { ago, bytes } from '../../recomps/format'
import { modSites, type ModSites } from '../../recomps/mods'
import { Markdown, Viewer } from './Markdown'
import { Toggle } from './menus'
import { Button, Failed, Link, Spinner, Field, Badge, Cover } from '../../ui'
import type { Entry, InstalledMod, LauncherInfo, ModItem, ModQuery } from '../../recomps/types'

const siteName = { thunderstore: 'Thunderstore', gamebanana: 'GameBanana' }
const sorts = { popular: 'Most downloaded', new: 'Newest', updated: 'Recently updated', rated: 'Best rated' }
type Ref = Pick<ModItem, 'id' | 'provider' | 'name'>

// Kept while the app is open, per app.
const kept = new Map<string, ModQuery>()

function ModPage({ appKey, mod, can, done }: { appKey: string; mod: Ref; can: string; done: (install?: boolean) => void }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof recomps.modInfo>>>()
  const [error, setError] = useState('')
  const [shown, setShown] = useState<{ at: number; from: HTMLElement }>()
  const load = useCallback(() => { setError(''); recomps.modInfo(appKey, mod.provider, mod.id).then(setInfo, e => setError(errorText(e))) }, [appKey, mod.provider, mod.id])
  useEffect(load, [load])
  const item = info?.item
  return (
    <div className="p-mods contents"><Sheet title={mod.name} actions={<>
      {item && <Link url={item.web}>Open on {siteName[mod.provider]}</Link>}
      <span className="flex-1" />
      <Button data-autofocus onClick={() => done()}>Close</Button>
      {!can && <Button kind="main" onClick={() => done(true)}>Install</Button>}
    </>}>
      {error ? <Failed message={error} retry={load} /> : !info || !item ? <Spinner /> : <>
        <p className="ui-row-note">{[item.author && `by ${item.author}`, item.version && `version ${item.version}`, item.downloads != null && `${item.downloads.toLocaleString()} downloads`, item.updatedAt && `updated ${ago(item.updatedAt)}`].filter(Boolean).join(' · ')}</p>
        {info.needs.length > 0 && <p><Badge tone="warn" className="!inline !whitespace-normal">Needs: {info.needs.join(', ')}</Badge></p>}
        {can && <p><Badge tone="warn" className="!inline !whitespace-normal">{can}</Badge></p>}
        {info.images.length > 0 && (
          <div className="flex gap-2 overflow-x-auto p-1">
            {info.images.map((src, i) => (
              <button key={src} aria-label={`Picture ${i + 1}`} className="shrink-0 rounded-lg" onClick={e => setShown({ at: i, from: e.currentTarget })}>
                <img src={src} alt="" loading="lazy" className="h-28 rounded-lg object-cover" />
              </button>
            ))}
          </div>
        )}
        {shown && <Viewer images={info.images} start={shown.at} close={() => { shown.from.focus(); setShown(undefined) }} />}
        <Markdown text={info.body} html={mod.provider === 'gamebanana'} rawBase={item.web} />
      </>}
    </Sheet></div>
  )
}

export function Mods({ slug, entry, launcher }: { slug: string; entry?: Entry; launcher?: LauncherInfo }) {
  const sites = modSites(launcher)
  return (
    <div className="p-mods space-y-5 text-sm">
      {!entry ? <div className="flex items-center gap-3"><p className="flex-1 ui-row-note">Add this app to your library to browse and install its mods.</p><Button kind="main" onClick={() => run(recomps.add(slug))}>Add to library</Button></div>
        : <InApp entry={entry} sites={sites} />}
      {sites.links.length > 0 && (
        <section className="flex flex-col items-start gap-1">
          <h2 className="font-bold">Other mod sites</h2>
          {sites.links.map(l => <Link key={l.url} url={l.url}>{l.name}</Link>)}
        </section>
      )}
    </div>
  )
}

function InApp({ entry, sites }: { entry: Entry; sites: ModSites }) {
  const key = entry.key
  const [query, setQuery] = useState<ModQuery>(() => kept.get(key) ?? { provider: sites.providers.at(-1), sort: 'popular', nsfw: false, text: '' })
  const [text, setText] = useState(query.text ?? '')
  const [list, setList] = useState<{ items: ModItem[]; page: number; more: boolean; busy: boolean; error?: string }>({ items: [], page: 0, more: false, busy: true })
  const [working, setWorking] = useState('') // the mod being installed
  const [checking, setChecking] = useState(false)
  const sentinel = useRef<HTMLDivElement>(null)
  const asked = useRef('')
  const mods = entry.mods ?? []
  const cant = !entry.installed ? 'Install the app first.' : entry.running ? 'Close the app first.' : ''
  const has = (m: Ref) => mods.find(x => x.provider === m.provider && x.id === m.id)
  const q = JSON.stringify(query)

  useEffect(() => { kept.set(key, query) }, [key, query])
  useEffect(() => { const t = setTimeout(() => setQuery(old => (old.text === text.trim() ? old : { ...old, text: text.trim() })), 350); return () => clearTimeout(t) }, [text])
  const load = useCallback(async (page: number) => {
    asked.current = q
    setList(old => ({ ...(page === 1 ? { items: [], page: 0, more: false } : old), busy: true, error: undefined }))
    try {
      const r = await recomps.mods(key, { ...JSON.parse(q), page })
      if (asked.current !== q) return
      setList(old => ({ items: [...new Map([...(page === 1 ? [] : old.items), ...r.items].map(m => [`${m.provider}:${m.id}`, m])).values()], page, more: r.more, busy: false }))
    } catch (e) {
      if (asked.current === q) setList(old => ({ ...old, busy: false, error: errorText(e) }))
    }
  }, [key, q])
  useEffect(() => { if (sites.providers.length) load(1) }, [load]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!list.more || list.busy || list.error || !sentinel.current) return
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) load(list.page + 1) }, { root: document.querySelector('main'), rootMargin: '600px' })
    seen.observe(sentinel.current)
    return () => seen.disconnect()
  }, [list, load])

  const install = async (m: Ref, fileId?: string): Promise<void> => {
    setWorking(`${m.provider}:${m.id}`)
    try {
      const r = await recomps.installMod(key, m.provider, m.id, fileId)
      if (!r.ok && r.reason === 'choose') {
        const id = await pick(`Which file of ${m.name}?`, r.files.map(f => ({ id: f.id, label: f.name, note: [f.size && bytes(f.size), f.note?.slice(0, 80)].filter(Boolean).join(' · ') })))
        if (id) return await install(m, id)
      } else if (!r.ok) await showError(r.message, 'Could not install the mod')
    } catch (e) { await showError(errorText(e), 'Could not install the mod') }
    finally { setWorking('') }
  }
  const open = async (m: Ref) => {
    if (await ask<boolean>(done => <ModPage appKey={key} mod={m} can={cant || (has(m) ? 'Already installed.' : '')} done={done} />, true)) await install(m)
  }
  const remove = async (m: InstalledMod) => {
    if (await confirm(`Remove ${m.name}?`, <p>Its files are removed from the app. Settings files you changed stay.</p>, 'Remove', true)) await run(recomps.removeMod(key, m.provider, m.id))
  }
  const check = async () => { setChecking(true); await run(recomps.checkMods(key)); setChecking(false) }
  const updates = mods.filter(m => m.update)

  return (
    <>
      {mods.length > 0 && (
        <section>
          <div className="mb-1 flex items-center gap-2">
            <h2 className="flex-1 font-bold">Installed mods</h2>
            <Button className="!py-1 !text-xs" disabled={checking} onClick={check}>{checking ? 'Checking…' : 'Check for updates'}</Button>
            {updates.length > 0 && <Button kind="main" className="!py-1 !text-xs" disabled={!!cant || !!working} onClick={async () => { for (const m of updates) await install(m) }}>Update all</Button>}
          </div>
          {mods.map(m => (
            <div key={`${m.provider}:${m.id}`} className="ui-row mt-1 flex flex-wrap items-center gap-3 px-3 py-2">
              <Cover title="" sources={[m.icon]} shape="icon" className="h-10 !w-10 shrink-0 rounded-md" />
              <button className="min-w-[10rem] flex-1 rounded text-left" onClick={() => open(m)}>
                <span className="block truncate font-semibold">{m.name}</span>
                <span className="block truncate text-xs ui-row-note">{[siteName[m.provider], m.version, m.update && `${m.update} is ready`, m.needs?.length && `needs ${m.needs.join(', ')}`].filter(Boolean).join(' · ')}</span>
              </button>
              {m.update && <Button kind="main" className="!py-1 !text-xs" disabled={!!cant || !!working} onClick={() => install(m)}>{working === `${m.provider}:${m.id}` ? 'Updating…' : 'Update'}</Button>}
              <Toggle on={m.enabled} aria-label={`${m.name} on`} disabled={!!cant} onClick={() => run(recomps.toggleMod(key, m.provider, m.id, !m.enabled))}>{m.enabled ? 'On' : 'Off'}</Toggle>
              <Button kind="quiet" className="!py-1 !text-xs" disabled={!!cant} onClick={() => remove(m)}>Remove</Button>
            </div>
          ))}
        </section>
      )}

      {sites.providers.length > 0 && (
        <section>
          <div className="flex flex-wrap items-center gap-2">
            {sites.providers.length > 1 && sites.providers.map(p => <Toggle key={p} on={query.provider === p} onClick={() => setQuery({ ...query, provider: p })}>{siteName[p]}</Toggle>)}
            <Field type="search" value={text} onChange={e => setText(e.target.value)} placeholder={`Search ${siteName[query.provider!]}`} aria-label="Search mods" className="min-w-[10rem] flex-1" />
            <span className="ui-choice"><select value={query.sort} onChange={e => setQuery({ ...query, sort: e.target.value as ModQuery['sort'] })} aria-label="Sort mods">
              {Object.entries(sorts).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></span>
            <Toggle on={!!query.nsfw} onClick={() => setQuery({ ...query, nsfw: !query.nsfw })}>Adult content</Toggle>
          </div>
          {cant && <p className="mt-2"><Badge tone="warn" className="!inline !whitespace-normal">{cant}</Badge></p>}
          <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2">
            {list.items.map(m => (
              <div key={`${m.provider}:${m.id}`} className="ui-row flex flex-col p-2">
                <button className="flex flex-1 gap-2 rounded-lg text-left" onClick={() => open(m)}>
                  <Cover title="" sources={[m.icon]} shape="icon" className="h-14 !w-14 shrink-0 rounded-md" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{m.name}</span>
                    <span className="block truncate text-xs ui-row-note">{[m.author, m.downloads != null && `${m.downloads.toLocaleString()} downloads`].filter(Boolean).join(' · ')}</span>
                    <span className="line-clamp-2 text-xs ui-row-note">{m.summary}</span>
                  </span>
                </button>
                <Button className="mt-2 !py-1 !text-xs" disabled={!!cant || !!working || !!has(m)} onClick={() => install(m)}>
                  {working === `${m.provider}:${m.id}` ? 'Installing…' : has(m) ? 'Installed' : 'Install'}
                </Button>
              </div>
            ))}
          </div>
          {list.error ? <Failed message={list.error} retry={() => load(list.page + 1)} /> : list.busy ? <Spinner /> : !list.items.length && <p className="py-4 ui-row-note">No mods found.</p>}
          <div ref={sentinel} className="h-px" />
        </section>
      )}
    </>
  )
}
