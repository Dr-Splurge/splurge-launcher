import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { errorText, recomps } from '../api'
import { run } from '../actions'
import { ago, aiName, bytes, gameName, osName, playtime, portName, thisOs, typeName, words } from '../format'
import { entryFor, getState, setUi, useStore } from '../store'
import { releaseTime } from '../match'
import { appMenu, appPlaylists } from '../components/menus'
import { Logo, Picture, useHero } from '../components/Picture'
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
      <Markdown find text={readme.data.markdown} rawBase={readme.data.rawBase} htmlBase={readme.data.htmlBase} />
    </>
  )
}

export const AppPage = () => { const slug = useParams().slug!; return <AppView key={slug} slug={slug} /> }

// `embedded`: beside the library's list, without Back and with the facts under the header.
export function AppView({ slug, embedded }: { slug: string; embedded?: boolean }) {
  const navigate = useNavigate()
  const fromHistory = useLocation().key !== 'default'
  const library = useStore(s => s.library)
  const [detail, setDetail] = useState<Fetched<AppDetail>>()
  const [error, setError] = useState('')
  const [releases, setReleases] = useState<Fetched<Page<Release>>>()
  const [consoles, setConsoles] = useState<Facets['consoles']>([])
  const [allChips, setAllChips] = useState(false)
  const [tab, setTab] = useState(tabs.get(slug) ?? 'About')
  const [size, setSize] = useState(0)

  const load = useCallback(() => {
    setError('')
    recomps.app(slug).then(d => {
      setDetail(d)
      // Remembered for sorting the library by game release date.
      const ui = getState().ui
      if (ui && d.data.games?.[0] && getState().library.some(e => e.app?.slug === slug)) setUi({ released: { ...ui.released, [slug]: releaseTime(d.data.games[0]) } })
    }, e => setError(errorText(e)))
    recomps.releases(slug).then(setReleases, () => {})
  }, [slug])
  useEffect(load, [load])
  useEffect(() => { recomps.facets().then(f => setConsoles(f.data.consoles), () => {}) }, [])

  const app = detail?.data.entry ?? library.find(e => e.app?.slug === slug)?.app
  const entry = entryFor(library, app ?? { catalogId: '', slug })
  const backdrop = useHero(entry, app)
  useEffect(() => { setBackdrop(backdrop) }, [backdrop])
  const installedKey = entry?.installed ? entry.key : ''
  useEffect(() => {
    setSize(0)
    if (installedKey) recomps.uninstallInfo(installedKey).then(i => setSize(i.bytes), () => {})
  }, [installedKey, entry?.installed?.version])

  const back = !embedded && <Button kind="quiet" className="mb-2 !px-2 !py-1" onClick={() => (fromHistory ? navigate(-1) : navigate('/recomps/discover'))}><BackIcon />Back</Button>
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
          <img src={backdrop} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-surface-dark via-surface-dark/75 to-surface-dark/20" />
        </>}
        <Logo entry={entry} app={app} className="absolute right-6 top-4 max-h-20 max-w-[14rem]" />
        <div className={`relative flex items-end gap-5 ${embedded ? 'min-h-[13rem] p-4 pt-16' : 'min-h-[17rem] p-6'}`}>
          <Picture entry={entry} app={app} name={app.projectName} className={`shrink-0 rounded-xl border border-white/15 shadow-2xl ${embedded ? 'h-36 w-24' : 'h-48 w-32'}`} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-3xl font-black">{entry ? portName(entry) : app.projectName}</h1>
            <p className="truncate text-sm font-semibold text-gray-200">{entry ? gameName(entry) : app.games?.[0]?.title ?? (app.name !== app.projectName ? app.name : '')}</p>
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
              {entry && <Button className="py-3" onClick={() => appPlaylists([entry])}>Playlists…</Button>}
              {entry && <Button className="py-3" onClick={() => appMenu(entry, [], embedded ? () => navigate(`/recomps/app/${slug}`) : undefined)}>More…</Button>}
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

      <div className={`mt-4 flex items-start gap-4 ${embedded ? 'flex-col' : ''}`}>
        <div className="min-h-[20rem] w-full min-w-0 flex-1 rounded-2xl border border-white/10 bg-surface/70 p-5">
          {open === 'About' && <About slug={slug} />}
          {open === 'Releases' && <Releases slug={slug} entry={entry} />}
          {open === 'Player reports' && <Reports slug={slug} />}
          {open === 'Manage' && <Manage entry={entry!} />}
        </div>
        <aside className={`${embedded ? 'grid w-full grid-cols-3 gap-3' : 'w-60 shrink-0 space-y-3'} rounded-2xl border border-white/10 bg-surface/70 p-4 text-sm`}>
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
