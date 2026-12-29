import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { errorText, recomps } from '../api'
import { run } from '../actions'
import { AppCard, useOpenApp } from '../components/AppCard'
import { Setup, SetupChips } from './app/Setup'
import { CatalogTags } from '../components/CatalogTags'
import { appTabs } from '../nav'
import { visible } from '../discover'
import { ago, aiName, bytes, catalogUrl, gameName, osName, playtime, portName, projectUrl as urlOf, thisOs, typeName, words } from '../format'
import { entryFor, getState, setDiscover, setUi, useStore } from '../store'
import { releaseTime } from '../match'
import { appMenu, appPlaylists } from '../components/menus'
import { Logo, Picture, useHero } from '../components/Picture'
import { setBackdrop } from '../../components/Backdrop'
import { AppState } from '../components/AppState'
import { Rating } from '../components/Rating'
import { Markdown } from '../components/Markdown'
import { Art, Button, Chip, Failed, Link, Offline, Spinner } from '../components/ui'
import { BackIcon } from '../components/Icons'
import { Releases } from './app/Releases'
import { Reports } from './app/Reports'
import { Manage } from './app/Manage'
import { Saves } from './app/Saves'
import { Mods } from './app/Mods'
import { PortSettings } from './app/PortSettings'
import { hasMods } from '../mods'
import { NativeOffer } from '../pc'
import type { AppDetail, CatalogApp, Facets, Fetched, Page, PortSetting, Release } from '../types'

type Readme = Awaited<ReturnType<typeof recomps.readme>>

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

// Other ports of the same game.
function WaysToPlay({ game, slug }: { game: string; slug: string }) {
  const library = useStore(s => s.library), discover = useStore(s => s.discover)
  const [apps, setApps] = useState<CatalogApp[]>([])
  useEffect(() => { recomps.game(game).then(r => setApps(r.data.apps), () => {}) }, [game])
  const others = discover ? visible(apps.filter(a => a.slug !== slug), { ...discover, hideOwned: false }, () => false) : []
  if (!others.length) return null
  return (
    <section className="mt-5">
      <h2 className="mb-1 text-lg font-black">Ways to play</h2>
      <div data-list className="-mx-2 flex items-start overflow-x-auto pb-2">
        {others.map(a => <div key={a.slug} className="w-40 shrink-0"><AppCard app={a} entry={entryFor(library, a)} /></div>)}
      </div>
    </section>
  )
}

export const AppPage = () => { const slug = useParams().slug!; return <AppView key={slug} slug={slug} /> }

// `embedded`: beside the library's list, without Back and with the facts under the header.
export function AppView({ slug, embedded }: { slug: string; embedded?: boolean }) {
  const navigate = useNavigate()
  const location = useLocation()
  const fromHistory = location.key !== 'default'
  const list = (location.state as { list?: string[] } | null)?.list ?? []
  const at = list.indexOf(slug)
  const openApp = useOpenApp()
  const hiddenApps = useStore(s => s.discover?.hiddenApps)
  const library = useStore(s => s.library)
  const [detail, setDetail] = useState<Fetched<AppDetail>>()
  const [error, setError] = useState('')
  const [releases, setReleases] = useState<Fetched<Page<Release>>>()
  const [consoles, setConsoles] = useState<Facets['consoles']>([])
  const [allChips, setAllChips] = useState(false)
  const [tab, setTab] = useState(appTabs.get(slug) ?? 'About')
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

  const [port, setPort] = useState<PortSetting[]>([])
  const portKey = installedKey
  const loadPort = useCallback(() => (portKey ? recomps.portSettings(portKey).then(setPort, () => setPort([])) : setPort([])), [portKey])
  useEffect(() => { loadPort() }, [loadPort, entry?.running, entry?.installed?.version])

  const step = (by: number) => navigate(`/recomps/app/${list[(at + by + list.length) % list.length]}`, { replace: true, state: { list } })
  const back = !embedded && (
    <div className="mb-2 flex items-center gap-2">
      <Button kind="quiet" className="!px-2 !py-1" onClick={() => (fromHistory ? navigate(-1) : navigate('/recomps/discover'))}><BackIcon />Back</Button>
      {at >= 0 && list.length > 1 && <>
        <span className="flex-1" />
        <span className="text-xs tabular-nums text-muted">{at + 1} of {list.length}</span>
        <Button className="!px-3 !py-1" data-focus-id="prev" aria-label="Previous app" onClick={() => step(-1)}>‹</Button>
        <Button className="!px-3 !py-1" data-focus-id="next" aria-label="Next app" onClick={() => step(1)}>›</Button>
      </>}
    </div>
  )
  if (!app) return <>{back}{error ? <Failed message={error} retry={load} /> : <Spinner />}</>

  const project = detail?.data.project
  const projectUrl = urlOf(project)
  const hidden = hiddenApps?.some(h => h.slug === slug)
  const game = app.games?.[0]?.slug
  const withdrawn = entry?.withdrawn ?? detail?.data.withdrawn?.find(w => w.version === entry?.installed?.version)?.reason
  const isWithdrawn = entry?.installed && (entry.withdrawn || detail?.data.withdrawn?.some(w => w.version === entry.installed!.version))
  const download = releases?.data.items.find(r => r.state === 'verified')?.assets.find(a => a.os === thisOs() || (thisOs() === 'linux' && a.os === 'windows'))
  const chips = [
    ...(app.consoles ?? []).map(c => consoles.find(x => x.id === c)?.name ?? c.toUpperCase()),
    ...(app.games ?? []).map(g => g.title),
  ]
  const names = ['About', 'Releases', 'Player reports',
    ...(hasMods(app.launcher) || entry?.mods?.length ? ['Mods'] : []), ...(entry ? ['Saves'] : []), ...(port.length ? ['Port settings'] : []), ...(entry ? ['Manage'] : [])]
  const open = names.includes(tab) ? tab : 'About'
  const show = (name: string) => { appTabs.set(slug, name); setTab(name) }
  const facts: [string, ReactNode][] = [
    ['Platforms', app.supportedOS?.filter(o => o !== 'unknown').map(o => osName[o]).join(', ')],
    ['Type', typeName[app.projectType ?? '']],
    ['Genres', app.genres?.map(words).join(', ')],
    ['Download formats', app.releaseFormats?.join(', ')],
    ['Based on', [app.basedOn?.console && (consoles.find(x => x.id === app.basedOn!.console)?.name ?? app.basedOn.console.toUpperCase()), app.basedOn?.edition].filter(Boolean).join(' · ')],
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
              <p className="text-sm text-gray-300">by <button className="rounded text-accent hover:underline" onClick={() => navigate(`/recomps/developer/${app.developer!.key}`)}>{app.developer.name}</button></p>
            )}
            {app.description && <p className="mt-1 line-clamp-2 max-w-3xl text-sm text-gray-200">{app.description}</p>}
            <button aria-label="Player reports" onClick={() => show('Player reports')} className="mt-2 block w-52 rounded text-left"><Rating app={app} /></button>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(allChips ? chips : chips.slice(0, 3)).map((c, i) => <Chip key={i}>{c}</Chip>)}
              {!allChips && chips.length > 3 && <button onClick={() => setAllChips(true)} className="rounded-full bg-white/10 px-2.5 text-xs hover:bg-white/20">+{chips.length - 3}</button>}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <AppState app={app} entry={entry} slug={slug} full />
              {entry && <SetupChips entry={entry} />}
              {!entry && <Button className="py-3" onClick={() => run(recomps.add(slug))}>Add to library</Button>}
              <Button className="py-3" onClick={() => show('Releases')}>Choose a version…</Button>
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

      {hidden && (
        <p className="mt-3 flex items-center gap-3 rounded-lg bg-white/5 px-4 py-2 text-sm">Hidden from Discover.
          <Button className="!py-1 !text-xs" onClick={() => setDiscover({ hiddenApps: hiddenApps!.filter(h => h.slug !== slug) })}>Show it again</Button></p>
      )}
      {entry && <Setup entry={entry} />}
      {entry && <NativeOffer entry={entry} />}

      <div className="mt-4 flex gap-1 border-b border-white/10 pb-2" role="tablist">
        {names.map(n => (
          <button key={n} role="tab" aria-selected={open === n} onClick={() => show(n)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${open === n ? 'bg-accent/25 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}>{n}</button>
        ))}
      </div>

      <div className={`mt-4 flex items-start gap-4 ${embedded ? 'flex-col' : ''}`}>
        <div className="min-h-[20rem] w-full min-w-0 flex-1 rounded-2xl border border-white/10 bg-surface/70 p-5">
          {open === 'About' && <About slug={slug} />}
          {open === 'Releases' && <Releases slug={slug} entry={entry} app={app} />}
          {open === 'Player reports' && <Reports slug={slug} app={app} />}
          {open === 'Mods' && <Mods slug={slug} entry={entry} launcher={app.launcher} />}
          {open === 'Saves' && <Saves entry={entry!} />}
          {open === 'Port settings' && <PortSettings appKey={entry!.key} list={port} running={!!entry!.running} reload={loadPort} />}
          {open === 'Manage' && <Manage entry={entry!} />}
        </div>
        <aside className={`${embedded ? 'grid w-full grid-cols-3 gap-3' : 'w-60 shrink-0 space-y-3'} rounded-2xl border border-white/10 bg-surface/70 p-4 text-sm`}>
          {facts.map(([k, v]) => v && <div key={k}><p className="text-xs text-muted">{k}</p><p className="break-words">{v}</p></div>)}
          <CatalogTags app={app} consoles={consoles} />
          <div className="flex flex-col items-start gap-1 border-t border-white/10 pt-3">
            {projectUrl && <Link url={projectUrl}>Project page</Link>}
            {project?.website && <Link url={project.website}>Website</Link>}
            <Link url={catalogUrl(slug)}>Catalog page</Link>
          </div>
        </aside>
      </div>
      {!embedded && game && <WaysToPlay game={game} slug={slug} />}
    </div>
  )
}
