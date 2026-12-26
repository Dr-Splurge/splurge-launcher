// "Add an app": from the web, a program on this PC, an empty folder, or app folders already here.
import { useEffect, useState } from 'react'
import { errorText, recomps } from '../api'
import { ask, Sheet, showError } from '../actions'
import { field, menu } from './menus'
import { Button, Spinner } from './ui'
import type { Provider } from '../types'

const providers: [Provider | '', string][] = [['', 'Find out by itself'], ['github', 'GitHub'], ['gitlab', 'GitLab'], ['gitea', 'Gitea, Forgejo, Codeberg'], ['bitbucket', 'Bitbucket'], ['feed', 'JSON feed']]
const stem = (path: string) => path.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, '')
type Found = Awaited<ReturnType<typeof recomps.probeSource>>

function Web({ done }: { done: () => void }) {
  const [url, setUrl] = useState('')
  const [provider, setProvider] = useState<Provider | ''>('')
  const [found, setFound] = useState<Found>()
  const [name, setName] = useState('')
  const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const work = async (job: () => Promise<void>) => {
    if (busy) return
    setBusy(true); setError('')
    try { await job() } catch (e) { setError(errorText(e)) }
    setBusy(false)
  }
  const look = () => url.trim() && work(async () => { setFound(undefined); const f = await recomps.probeSource(url.trim(), provider || undefined); setFound(f); setName(f.name); setFilter('') })
  const files = found?.files.filter(f => f.toLowerCase().includes(filter.trim().toLowerCase())) ?? []
  return (
    <Sheet title="Add from the web" actions={<>
      <Button onClick={done}>Cancel</Button>
      {found && <Button kind="primary" disabled={busy || !name.trim()} onClick={() => work(async () => { await recomps.addSource({ ...found.source, assetFilter: filter.trim() || undefined }, name); done() })}>Add</Button>}
    </>}>
      <p className="text-amber-200">Files added this way aren't checked by the catalog. Only add projects you trust.</p>
      <div className="flex gap-2">
        <input data-autofocus value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); look() } }}
          placeholder="Paste a project address (https://…)" aria-label="Project address" className={`${field} min-w-0 flex-1`} />
        <Button onClick={look}>Look</Button>
      </div>
      <label className="flex items-center gap-2">Source type
        <select value={provider} onChange={e => { setProvider(e.target.value as Provider | ''); setFound(undefined) }} className={field}>
          {providers.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      {busy && <Spinner />}
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {found && <>
        {found.catalog.map(a => (
          <div key={a.slug} className="flex items-center gap-3 rounded-lg border border-accent/50 bg-accent/10 p-3">
            <p className="flex-1">This one is already in the catalog: <b className="text-white">{a.projectName}</b></p>
            <Button kind="primary" onClick={() => work(async () => { await recomps.add(a.slug); done() })}>Add that one</Button>
          </div>
        ))}
        {found.description && <p>{found.description}</p>}
        <input value={name} onChange={e => setName(e.target.value)} aria-label="Name" placeholder="Name" className={`${field} w-full`} />
        <input value={filter} onChange={e => setFilter(e.target.value)} aria-label="Only files whose name contains" placeholder="Only files whose name contains (optional)" className={`${field} w-full`} />
        <p className="text-xs text-muted">{files.length} of {found.files.length} files in the releases</p>
        <ul tabIndex={0} aria-label="Files" className="max-h-32 overflow-y-auto rounded-lg bg-black/30 px-3 py-2 text-xs">{files.map(f => <li key={f} className="break-all">{f}</li>)}</ul>
      </>}
    </Sheet>
  )
}

function Named({ title, note, initial, work, done }: { title: string; note: string; initial: string; work: (name: string) => Promise<unknown>; done: () => void }) {
  const [name, setName] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const add = async () => {
    if (!name.trim() || busy) return
    setBusy(true)
    try { await work(name.trim()); done() } catch (e) { setError(errorText(e)); setBusy(false) }
  }
  return (
    <Sheet title={title} actions={<><Button onClick={done}>Cancel</Button><Button kind="primary" onClick={add}>Add</Button></>}>
      <p className="break-all">{note}</p>
      <input data-autofocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} aria-label="Name" placeholder="Name" className={`${field} w-full`} />
      {error && <p role="alert" className="text-red-300">{error}</p>}
    </Sheet>
  )
}
const named = (title: string, note: string, initial: string, work: (name: string) => Promise<unknown>) =>
  ask(done => <Named title={title} note={note} initial={initial} work={work} done={() => done()} />)

function Orphans({ done }: { done: () => void }) {
  const [list, setList] = useState<{ dir: string; name: string; ignored?: boolean }[]>()
  const [all, setAll] = useState(false)
  const ignored = list?.filter(o => o.ignored).length ?? 0
  const [error, setError] = useState('')
  const load = () => recomps.orphans().then(setList, e => setError(errorText(e)))
  useEffect(() => { load() }, [])
  return (
    <Sheet title="Found on this PC" actions={<Button onClick={done}>Done</Button>}>
      <p>Folders in your apps folders that aren't in the library. Adding one doesn't change its files.</p>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {!list ? <Spinner /> : list.length === (all ? 0 : ignored) && <p className="text-muted">Nothing found.</p>}
      {list?.filter(o => all || !o.ignored).map(o => (
        <div key={o.dir} className="flex items-center gap-3 rounded-lg bg-white/5 p-2">
          <div className="min-w-0 flex-1"><p className="truncate text-white">{o.name}</p><p className="break-all text-xs text-muted">{o.dir}</p></div>
          <Button onClick={() => recomps.adoptOrphan(o.dir, o.name).then(load, e => setError(errorText(e)))}>Add</Button>
          <Button onClick={() => recomps.ignoreOrphan(o.dir, !o.ignored).then(load, e => setError(errorText(e)))}>{o.ignored ? 'Stop ignoring' : 'Ignore'}</Button>
        </div>
      ))}
      {ignored > 0 && <Button kind="quiet" onClick={() => setAll(!all)}>{all ? 'Hide ignored' : `Show ignored (${ignored})`}</Button>}
    </Sheet>
  )
}

export const addApp = () => menu('Add an app', [
  ['From the web…', () => ask(done => <Web done={() => done()} />)],
  ['Program on this PC…', async () => {
    try {
      const path = await recomps.pickProgram()
      if (path) await named('Add a program', `${path} stays where it is. It is never updated or deleted.`, stem(path), name => recomps.addProgram(path, name))
    } catch (e) { await showError(errorText(e)) }
  }],
  ['Empty folder I fill myself…', () => named('Add an empty folder', 'A folder is made in your apps folder. Copy the app into it, then press Play.', '', async name => {
    const entry = await recomps.addFolder(name)
    await recomps.openFolder(entry.key)
  })],
  ['Found on this PC…', () => ask(done => <Orphans done={() => done()} />)],
])
