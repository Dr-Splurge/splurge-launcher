import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { errorText, recomps } from '../api'
import { run } from '../actions'
import { ago, aiName, artFor, bytes, heroFor, osName, playtime, portName, thisOs, typeName, words } from '../format'
import { entryFor, useStore } from '../store'
import { setBackdrop } from '../../components/Backdrop'
import { AppState } from '../components/AppState'
import { Markdown } from '../components/Markdown'
import { Art, Button, Chip, Failed, Link, Offline, Spinner } from '../components/ui'
import { BackIcon } from '../components/Icons'
import { Releases } from './app/Releases'
import { Reports } from './app/Reports'
import { Manage } from './app/Manage'
import type { AppDetail, Facets, Fetched, Page, Release } from '../types'

type Readme = Awaited<ReturnType<typeof recomps.readme>>
// The open tab per app, so coming back keeps it.
const tabs = new Map<string, string>()

function About({ slug }: { slug: string }) {
  const [readme, setReadme] = useState<Readme | undefined>()
  const [error, setError] = useState('')
  const load = useCallback(() => { setError(''); recomps.readme(slug).then(setReadme, e => setError(errorText(e))) }, [slug])
  useEffect(load, [load])
  if (error) return <Failed message={error} retry={load} />
  if (readme === undefined) return <Spinner />
  if (!readme) return <p className="text-sm text-muted">This project has no description page.</p>
  return (
    <>
      {readme.stale && <Offline />}
      <Markdown text={readme.data.markdown} rawBase={readme.data.rawBase} htmlBase={readme.data.htmlBase} />
    </>
  )
}

export function AppPage() {
  const slug = useParams().slug!
  const navigate = useNavigate()
  const fromHistory = useLocation().key !== 'default'
  const { library } = useStore()
  const [detail, setDetail] = useState<Fetched<AppDetail>>()
  const [error, setError] = useState('')
  const [releases, setReleases] = useState<Fetched<Page<Release>>>()
  const [consoles, setConsoles] = useState<Facets['consoles']>([])
  const [allChips, setAllChips] = useState(false)
  const [tab, setTab] = useState(tabs.get(slug) ?? 'About')
  const [size, setSize] = useState(0)

  const load = useCallback(() => {
    setError('')
    recomps.app(slug).then(setDetail, e => setError(errorText(e)))
    recomps.releases(slug).then(setReleases, () => {})
  }, [slug])
  useEffect(load, [load])
  useEffect(() => { recomps.facets().then(f => setConsoles(f.data.consoles), () => {}) }, [])

  const app = detail?.data.entry ?? library.find(e => e.app?.slug === slug)?.app
  const entry = entryFor(library, app ?? { catalogId: '', slug })
  const hero = heroFor(app)
  const backdrop = hero.find(Boolean)
  useEffect(() => { setBackdrop(backdrop) }, [backdrop])
  const installedKey = entry?.installed ? entry.key : ''
  useEffect(() => {
    setSize(0)
    if (installedKey) recomps.uninstallInfo(installedKey).then(i => setSize(i.bytes), () => {})
  }, [installedKey, entry?.installed?.version])

  const back = <Button kind="quiet" className="mb-2 !px-2 !py-1" onClick={() => (fromHistory ? navigate(-1) : navigate('/recomps/discover'))}><BackIcon />Back</Button>
  if (!app) return <>{back}{error ? <Failed message={error} retry={load} /> : <Spinner />}</>

  const project = detail?.data.project
  const projectUrl = project?.repository
    ? (/^https?:/.test(project.repository) ? project.repository : `https://${(project.host ?? (project.provider === 'gitlab' ? 'gitlab.com' : 'github.com')).replace(/^https?:\/\//, '')}/${project.repository}`)
    : undefined
  const withdrawn = entry?.withdrawn ?? detail?.data.withdrawn?.find(w => w.version === entry?.installed?.version)?.reason
  const isWithdrawn = entry?.installed && (entry.withdrawn || detail?.data.withdrawn?.some(w => w.version === entry.installed!.version))
  const download = releases?.data.items.find(r => r.state === 'verified')?.assets.find(a => a.os === thisOs() || (thisOs() === 'linux' && a.os === 'windows'))
  const chips = [
    ...(app.consoles ?? []).map(c => consoles.find(x => x.id === c)?.name ?? c.toUpperCase()),
    ...(app.games ?? []).map(g => g.title),
  ]
  const names = ['About', 'Releases', 'Player reports', ...(entry ? ['Manage'] : [])]
  const open = names.includes(tab) ? tab : 'About'
  const show = (name: string) => { tabs.set(slug, name); setTab(name) }
  const facts: [string, ReactNode][] = [
    ['Platforms', app.supportedOS?.filter(o => o !== 'unknown').map(o => osName[o]).join(', ')],
    ['Type', typeName[app.projectType ?? '']],
    ['Genres', app.genres?.map(words).join(', ')],
    ['AI use', aiName(app.aiLevel)],
    [size ? 'Size on disk' : 'Download size', size ? bytes(size) : download ? bytes(download.size) : ''],
    ['Last played', entry?.lastPlayed ? ago(entry.lastPlayed) : ''],
    ['Playtime', entry ? playtime(entry.playMs) : ''],
  ]

  return (
    <div>
      {back}
      {detail?.stale && <Offline />}
      {!detail && error && <Offline />}
      <header className="relative overflow-hidden rounded-2xl border border-white/10">
        {backdrop && <>
          <Art sources={hero} name="" className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-surface-dark via-surface-dark/75 to-surface-dark/20" />
        </>}
        <div className="relative flex min-h-[17rem] items-end gap-5 p-6">
          <Art sources={artFor(app)} name={app.projectName} className="h-48 w-32 shrink-0 rounded-xl border border-white/15 shadow-2xl" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-3xl font-black">{entry ? portName(entry) : app.projectName}</h1>
            {app.developer && (
              <p className="text-sm text-gray-300">by <button className="rounded text-accent hover:underline" onClick={() => navigate('/recomps/discover', { state: { developer: app.developer } })}>{app.developer.name}</button></p>
            )}
            {app.description && <p className="mt-1 line-clamp-2 max-w-3xl text-sm text-gray-200">{app.description}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(allChips ? chips : chips.slice(0, 3)).map((c, i) => <Chip key={i}>{c}</Chip>)}
              {!allChips && chips.length > 3 && <button onClick={() => setAllChips(true)} className="rounded-full bg-white/10 px-2.5 text-xs hover:bg-white/20">+{chips.length - 3}</button>}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <AppState app={app} entry={entry} slug={slug} full />
              {!entry && <Button className="py-3" onClick={() => run(recomps.add(slug))}>Add to library</Button>}
              {entry?.installed && <span className="text-sm text-muted">Installed {entry.installed.version}</span>}
            </div>
          </div>
        </div>
      </header>

      {isWithdrawn && (
        <p role="alert" className="mt-3 rounded-lg border border-red-500/50 bg-red-500/15 px-4 py-3 text-sm text-red-200">
          The version you have installed ({entry!.installed!.version}) was withdrawn{withdrawn ? `: ${withdrawn}` : ''}. Check Releases for another one.
        </p>
      )}

      <div className="mt-4 flex gap-1 border-b border-white/10 pb-2" role="tablist">
        {names.map(n => (
          <button key={n} role="tab" aria-selected={open === n} onClick={() => show(n)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${open === n ? 'bg-accent/25 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}>{n}</button>
        ))}
      </div>

      <div className="mt-4 flex items-start gap-4">
        <div className="min-h-[20rem] min-w-0 flex-1 rounded-2xl border border-white/10 bg-surface/70 p-5">
          {open === 'About' && <About slug={slug} />}
          {open === 'Releases' && <Releases slug={slug} entry={entry} />}
          {open === 'Player reports' && <Reports slug={slug} />}
          {open === 'Manage' && <Manage entry={entry!} />}
        </div>
        <aside className="w-60 shrink-0 space-y-3 rounded-2xl border border-white/10 bg-surface/70 p-4 text-sm">
          {facts.map(([k, v]) => v && <div key={k}><p className="text-xs text-muted">{k}</p><p className="break-words">{v}</p></div>)}
          <div className="flex flex-col items-start gap-1 border-t border-white/10 pt-3">
            {projectUrl && <Link url={projectUrl}>Project page</Link>}
            {project?.website && <Link url={project.website}>Website</Link>}
            <Link url={`https://quiverlauncher.com/apps/${encodeURIComponent(slug)}`}>Catalog page</Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
