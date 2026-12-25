import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { errorText, recomps } from '../api'
import { locate, run, showError } from '../actions'
import { portName } from '../format'
import { setDiscover, useStore } from '../store'
import { addRomFolder } from '../components/GameFiles'
import { welcome, timings } from '../components/Welcome'
import { field, Toggle } from '../components/menus'
import { Button, Credit, Failed, Spinner } from '../components/ui'
import type { RecompsSettings } from '../types'

const Search = createContext('')

// A setting; hidden when the search doesn't match its title or note.
function Row({ title, note, children, below }: { title: string; note?: string; children?: ReactNode; below?: ReactNode }) {
  const q = useContext(Search)
  if (q && !`${title} ${note ?? ''}`.toLowerCase().includes(q)) return null
  return (
    <div data-row className="rounded-xl bg-surface/80 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[12rem] flex-1">
          <p className="font-semibold">{title}</p>
          {note && <p className="break-words text-xs text-muted">{note}</p>}
        </div>
        {children}
      </div>
      {below}
    </div>
  )
}
const Section = ({ title, children }: { title: string; children: ReactNode }) =>
  <section className="space-y-2 [&:not(:has([data-row]))]:hidden"><h2 className="pt-3 text-sm font-bold text-accent">{title}</h2>{children}</section>

const Switch = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) =>
  <Toggle on={on} aria-label={label} onClick={() => set(!on)}>{on ? 'On' : 'Off'}</Toggle>

const Item = ({ label, children }: { label: string; children: ReactNode }) =>
  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-black/25 px-3 py-2"><span className="min-w-0 flex-1 break-all text-sm">{label}</span>{children}</div>

function Tokens() {
  const [hosts, setHosts] = useState<string[]>([])
  const [host, setHost] = useState('github.com')
  const [token, setToken] = useState('')
  const load = () => recomps.tokens().then(setHosts, e => showError(errorText(e)))
  useEffect(() => { load() }, [])
  const save = async (h: string, t: string | null) => { if (await run(recomps.setToken(h, t))) { setToken(''); load() } }
  const add = () => { if (host.trim() && token.trim()) save(host.trim(), token.trim()) }
  return (
    <Row title="Access tokens" note="For private projects or higher limits on GitHub, GitLab and similar. Stored encrypted, only sent to that host, and never shown again."
      below={<>
        {hosts.map(h => <Item key={h} label={`${h} · saved`}><Button className="!py-1 !text-xs" onClick={() => save(h, null)}>Remove</Button></Item>)}
        <div className="mt-2 flex flex-wrap gap-2">
          <input value={host} onChange={e => setHost(e.target.value)} aria-label="Host" placeholder="Host" className={`${field} w-44`} />
          <input type="password" value={token} onChange={e => setToken(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add() }} aria-label="Token" placeholder="Token" autoComplete="off" className={`${field} min-w-0 flex-1`} />
          <Button onClick={add}>Save</Button>
        </div>
      </>} />
  )
}

export function Settings() {
  const [settings, setSettings] = useState<RecompsSettings>()
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [search, setSearch] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const library = useStore(s => s.library), discover = useStore(s => s.discover)
  const [consoles, setConsoles] = useState<{ id: string; name: string }[]>([])
  const load = () => { setError(''); recomps.settings().then(setSettings, e => setError(errorText(e))) }
  useEffect(() => {
    load()
    recomps.facets().then(f => setConsoles(f.data.consoles), () => {})
    const find = (e: KeyboardEvent) => { if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); input.current?.focus() } }
    window.addEventListener('keydown', find)
    return () => window.removeEventListener('keydown', find)
  }, [])

  const save = (patch: Partial<RecompsSettings>) => recomps.setSettings(patch).then(setSettings, e => showError(errorText(e)))
  const pickDir = async (use: (dir: string) => Partial<RecompsSettings>) => { const dir = await recomps.pickFolder(); if (dir) await save(use(dir)) }

  if (error) return <Failed message={error} retry={load} />
  if (!settings || !discover) return <Spinner />
  const s = settings
  const missing = library.filter(e => e.missing)
  const select = (label: string, value: string, options: [string, string][], onChange: (v: string) => void) => (
    <select value={value} onChange={e => onChange(e.target.value)} aria-label={label} className={field}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )

  return (
    <Search.Provider value={search.trim().toLowerCase()}>
      <div className="mx-auto max-w-3xl space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="flex-1 text-2xl font-black">Settings</h1>
          <input ref={input} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search settings (Ctrl+F)" aria-label="Search settings" className={`${field} w-64`} />
        </div>

        <Section title="Updates and downloads">
          <Row title="Updates" note="Ask me shows what's ready. Automatically installs it by itself. Each app can differ, under Manage.">
            {select('Updates', s.updateMode, [['ask', 'Ask me'], ['auto', 'Automatically']], v => save({ updateMode: v as RecompsSettings['updateMode'] }))}
          </Row>
          <Row title="Update timing" note={timings[s.timing][1]}>
            {select('Update timing', s.timing, [['wait', timings.wait[0]], ['early', timings.early[0]]], v => save({ timing: v as RecompsSettings['timing'] }))}
          </Row>
          <Row title="Pre-releases" note="Also offer test versions, which may be less stable."><Switch label="Pre-releases" on={s.prereleases} set={v => save({ prereleases: v })} /></Row>
          <Row title="Downloads at once">
            {select('Downloads at once', String(s.maxDownloads), [1, 2, 3, 4, 5, 10].map(n => [String(n), String(n)]), v => save({ maxDownloads: Number(v) }))}
          </Row>
          <Row title="Check for updates">
            <Button disabled={checking} onClick={async () => { setChecking(true); await run(recomps.checkUpdates()); setChecking(false) }}>{checking ? 'Checking...' : 'Check now'}</Button>
          </Row>
        </Section>

        <Section title="Game files">
          <Row title="Easy setup" note="Ask for your own game files when an app needs them, and put them in place."><Switch label="Easy setup" on={s.easySetup} set={v => save({ easySetup: v })} /></Row>
          <Row title="Game file folders (ROM folders)" note="Searched when an app needs a file from your own copy. Pick a console to search a folder only for it."
            below={s.romFolders.map(f => (
              <Item key={f.path} label={f.path}>
                {select(`Console for ${f.path}`, f.console ?? '', [['', 'Any console'], ...consoles.map(c => [c.id, c.name] as [string, string])], v => save({ romFolders: s.romFolders.map(x => (x.path === f.path ? { path: x.path, console: v || undefined } : x)) }))}
                <Button className="!py-1 !text-xs" onClick={() => save({ romFolders: s.romFolders.filter(x => x.path !== f.path) })}>Remove</Button>
              </Item>
            ))}>
            <Button onClick={async () => { try { if (await addRomFolder()) load() } catch (e) { await showError(errorText(e)) } }}>Add folder…</Button>
          </Row>
        </Section>

        <Section title="Folders">
          <Row title="Apps folder" note={s.appsDir}><Button onClick={() => pickDir(dir => ({ appsDir: dir }))}>Change…</Button></Row>
          <Row title="More apps folders" note="For example on another drive. You are asked where to install; move an app under Manage."
            below={s.extraAppsDirs.map(d => (
              <Item key={d} label={d}>
                <Button className="!py-1 !text-xs" onClick={() => save({ appsDir: d, extraAppsDirs: [...s.extraAppsDirs.filter(x => x !== d), s.appsDir] })}>Make default</Button>
                <Button className="!py-1 !text-xs" onClick={() => save({ extraAppsDirs: s.extraAppsDirs.filter(x => x !== d) })}>Remove from list</Button>
              </Item>
            ))}>
            <Button onClick={() => pickDir(dir => ({ extraAppsDirs: [...s.extraAppsDirs, dir] }))}>Add folder…</Button>
          </Row>
          {missing.length > 0 && <Row title="Missing apps" note="Their folder isn't there. Is a drive not connected?"
            below={missing.map(e => <Item key={e.key} label={`${portName(e)} · ${e.installed!.dir}`}><Button className="!py-1 !text-xs" onClick={() => locate(e)}>Locate…</Button></Item>)} />}
          <Row title="Portable markers" note="Make files such as portable.txt on install, so an app keeps its data in its own folder."><Switch label="Portable markers" on={s.portableMarkers} set={v => save({ portableMarkers: v })} /></Row>
        </Section>

        <Section title="Discover">
          <Row title="Clicking a card">
            {select('Clicking a card', discover.click, [['page', 'Opens its page'], ['get', 'Gets or plays it']], v => setDiscover({ click: v as 'page' | 'get' }))}
          </Row>
          <Row title="Hide apps in my library" note="Leave them out of Discover."><Switch label="Hide apps in my library" on={discover.hideOwned} set={v => setDiscover({ hideOwned: v })} /></Row>
          <Row title="Hidden from Discover" note={discover.hiddenApps.length + discover.hiddenDevs.length ? 'Apps and developers you have hidden.' : 'Nothing is hidden.'}
            below={<>
              {discover.hiddenApps.map(a => <Item key={a.slug} label={a.name}><Button className="!py-1 !text-xs" onClick={() => setDiscover({ hiddenApps: discover.hiddenApps.filter(x => x.slug !== a.slug) })}>Bring back</Button></Item>)}
              {discover.hiddenDevs.map(d => <Item key={d.key} label={`Developer: ${d.name}`}><Button className="!py-1 !text-xs" onClick={() => setDiscover({ hiddenDevs: discover.hiddenDevs.filter(x => x.key !== d.key) })}>Bring back</Button></Item>)}
            </>} />
        </Section>

        <Section title="Other sources">
          <Tokens />
        </Section>

        <Section title="Setup">
          <Row title="Welcome questions" note="Apps folder, game file folders and update timing, one after another."><Button onClick={async () => { await welcome(); load() }}>Run again</Button></Row>
        </Section>
        <Credit />
      </div>
    </Search.Provider>
  )
}
