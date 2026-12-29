import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import type { Entry } from '../types'
import { recomps } from '../api'
import { run } from '../actions'
import { AppCard } from '../../panels/ports/AppCard'
import { Setup, SetupChips } from '../../panels/ports/Setup'
import { CatalogTags } from '../../panels/ports/CatalogTags'
import { catalogUrl, gameName, portName } from '../format'
import { entryFor, setDiscover } from '../store'
import { appMenu, appPlaylists } from '../../panels/ports/menus'
import { Logo, Picture } from '../../panels/ports/Picture'
import { AppState } from '../../panels/ports/AppState'
import { Rating } from '../../ui'
import { Markdown } from '../../panels/ports/Markdown'
import { Button, Chip, Failed, Link, Offline, Spinner } from '../components/ui'
import { BackIcon } from '../components/Icons'
import { Releases } from '../../panels/ports/Releases'
import { Reports } from '../../panels/ports/Reports'
import { Manage } from '../../panels/ports/Manage'
import { Saves } from '../../panels/ports/Saves'
import { Mods } from '../../panels/ports/Mods'
import { PortSettings } from '../../panels/ports/PortSettings'
import { NativeOffer } from '../../panels/ports/pc'
import { useReadme } from '../../core/ports/app'
import { useWaysToPlay } from '../../core/ports/app'
import { useAppPage } from '../../core/ports/app'


function About({ slug }: { slug: string }) {
  const { readme, error, setError, load } = useReadme(slug)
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
  const { library, others } = useWaysToPlay(game, slug)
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
export function AppView({ slug, embedded, doors }: { slug: string; embedded?: boolean; doors?: (entry?: Entry) => ReactNode }) {
  const { navigate, fromHistory, list, at, hiddenApps, library, detail, error, consoles, allChips, setAllChips, tab, load, app, entry, backdrop, port, loadPort, step, info } = useAppPage(slug)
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
  const { project, projectUrl, hidden, game, withdrawn, isWithdrawn, chips, names, open, show, facts } = info!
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
            <Rating app={app} variant="full" onOpen={() => show('Player reports')} className="mt-2" />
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

      <div className="p-doors mt-4 flex gap-1 border-b border-white/10 pb-2" role="tablist">
        {names.map(n => (
          <button key={n} role="tab" aria-selected={open === n} onClick={() => show(n)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${open === n ? 'bg-accent/25 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}>{n}</button>
        ))}
        {doors?.(entry)}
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
