import { useParams } from 'react-router-dom'
import { useAppPage, useReadme, useWaysToPlay } from '../../core/ports/app'
import { AppCard } from '../../panels/ports/AppCard'
import { AppState } from '../../panels/ports/AppState'
import { CatalogTags } from '../../panels/ports/CatalogTags'
import { Manage } from '../../panels/ports/Manage'
import { Markdown } from '../../panels/ports/Markdown'
import { appMenu, appPlaylists } from '../../panels/ports/menus'
import { Mods } from '../../panels/ports/Mods'
import { NativeOffer } from '../../panels/ports/pc'
import { Logo, Picture } from '../../panels/ports/Picture'
import { PortSettings } from '../../panels/ports/PortSettings'
import { Releases } from '../../panels/ports/Releases'
import { Reports } from '../../panels/ports/Reports'
import { Saves } from '../../panels/ports/Saves'
import { Setup, SetupChips } from '../../panels/ports/Setup'
import { run } from '../../recomps/actions'
import { recomps } from '../../recomps/api'
import { catalogUrl, gameName, portName } from '../../recomps/format'
import { entryFor, setDiscover } from '../../recomps/store'
import { Button, Chip, Empty, Failed, IconButton, Link, Rating, Spinner, Tabs } from '../../ui'
import { Sect } from './common'

function About({ slug }: { slug: string }) {
  const { readme, error, load } = useReadme(slug)
  if (error) return <Failed message={error} retry={load} />
  if (readme === undefined) return <Spinner />
  if (!readme) return <p className="dl-note">This project has no description page.</p>
  return <>
    {readme.stale && <p className="dl-note">The catalog could not be reached. Showing a saved copy.</p>}
    <Markdown find text={readme.data.markdown} rawBase={readme.data.rawBase} htmlBase={readme.data.htmlBase} />
  </>
}

function WaysToPlay({ game, slug }: { game: string; slug: string }) {
  const { library, others } = useWaysToPlay(game, slug)
  if (!others.length) return null
  return (
    <section>
      <Sect title="Ways to play" />
      <div data-list className="dp-row">{others.map(a => <AppCard key={a.slug} app={a} entry={entryFor(library, a)} />)}</div>
    </section>
  )
}

export function PortPage() {
  const slug = useParams().slug!
  return <div className="dl-page"><PortView key={slug} slug={slug} /></div>
}

// `embedded`: the pane beside the library's list, so no Back and one column.
export function PortView({ slug, embedded }: { slug: string; embedded?: boolean }) {
  const { navigate, fromHistory, list, at, hiddenApps, library, detail, error, consoles, allChips, setAllChips, load, app, entry, backdrop, port, loadPort, step, info } = useAppPage(slug)
  const back = !embedded && (
    <div className="dp-back">
      <Button kind="quiet" icon="chevronLeft" onClick={() => (fromHistory ? navigate(-1) : navigate('/recomps/discover'))}>Back</Button>
      {at >= 0 && list.length > 1 && <>
        <span>{at + 1} of {list.length}</span>
        <IconButton icon="chevronLeft" data-focus-id="prev" label="Previous app" onClick={() => step(-1)} />
        <IconButton icon="chevronRight" data-focus-id="next" label="Next app" onClick={() => step(1)} />
      </>}
    </div>
  )
  if (!app) return <>{back}{error ? <Failed message={error} retry={load} /> : <Spinner />}</>
  const i = info!
  const { projectUrl, project, open } = i
  return (
    <div className="dp-port" data-embedded={embedded || undefined}>
      {back}
      {(detail?.stale || (!detail && error)) && <p className="dl-note">The catalog could not be reached. Showing saved copies.</p>}
      <div className="dp-hero">
        {backdrop && <img src={backdrop} alt="" />}
        <Logo entry={entry} app={app} className="dp-logo" />
      </div>
      <header className="dp-head">
        <Picture entry={entry} app={app} name={app.projectName} className="dp-box" />
        <div>
          <h1>{entry ? portName(entry) : app.projectName}</h1>
          <p>
            {i.game ? <button type="button" className="dp-link" onClick={() => navigate(`/recomps/game/${i.game}`)}>{entry ? gameName(entry) : app.games?.[0]?.title ?? app.name}</button> : (entry ? gameName(entry) : app.name !== app.projectName && app.name)}
            {app.developer && <> by <button type="button" className="dp-link" onClick={() => navigate(`/recomps/developer/${app.developer!.key}`)}>{app.developer.name}</button></>}
          </p>
          <Rating app={app} variant="full" onOpen={() => i.show('Player reports')} />
        </div>
      </header>
      {app.description && <p className="dp-desc">{app.description}</p>}
      <div className="dp-chips">
        {(allChips ? i.chips : i.chips.slice(0, 3)).map((c, n) => <Chip key={n}>{c}</Chip>)}
        {!allChips && i.chips.length > 3 && <Chip onClick={() => setAllChips(true)}>+{i.chips.length - 3}</Chip>}
      </div>
      <div className="dl-actions">
        <AppState app={app} entry={entry} slug={slug} full />
        {entry && <SetupChips entry={entry} />}
        {!entry && <Button onClick={() => run(recomps.add(slug))}>Add to library</Button>}
        <Button onClick={() => i.show('Releases')}>Choose a version…</Button>
        {entry && <Button onClick={() => appPlaylists([entry])}>Playlists…</Button>}
        {entry && <Button icon="more" onClick={() => appMenu(entry, [], embedded ? () => navigate(`/recomps/app/${slug}`) : undefined)}>More…</Button>}
        {entry?.installed && <span className="dl-note">Installed {entry.installed.version}</span>}
      </div>
      {i.isWithdrawn && <p role="alert" className="dl-bad">The version you have installed ({entry!.installed!.version}) was withdrawn{i.withdrawn ? `: ${i.withdrawn}` : ''}. Check Releases for another one.</p>}
      {i.hidden && <p className="dp-inline">Hidden from Discover. <Button size="small" onClick={() => setDiscover({ hiddenApps: hiddenApps!.filter(h => h.slug !== slug) })}>Show it again</Button></p>}
      {entry && <Setup entry={entry} />}
      {entry && <NativeOffer entry={entry} />}
      <div className="dp-body">
        <div>
          <Tabs items={i.names.map(n => ({ id: n, label: n }))} at={open} set={i.show} />
          <div className="dl-tabbody">
            {open === 'About' && <About slug={slug} />}
            {open === 'Releases' && <Releases slug={slug} entry={entry} app={app} />}
            {open === 'Player reports' && <Reports slug={slug} app={app} />}
            {open === 'Mods' && <Mods slug={slug} entry={entry} launcher={app.launcher} />}
            {open === 'Saves' && <Saves entry={entry!} />}
            {open === 'Port settings' && <PortSettings appKey={entry!.key} list={port} running={!!entry!.running} reload={loadPort} />}
            {open === 'Manage' && <Manage entry={entry!} />}
            {!i.names.length && <Empty title="Nothing to show" />}
          </div>
        </div>
        <aside>
          {i.facts.map(([k, v]) => v && <div key={String(k)}><span>{k}</span><b>{v}</b></div>)}
          <CatalogTags app={app} consoles={consoles} />
          {projectUrl && <Link url={projectUrl}>Project page</Link>}
          {project?.website && <Link url={project.website}>Website</Link>}
          <Link url={catalogUrl(slug)}>Catalog page</Link>
        </aside>
      </div>
      {!embedded && i.game && <WaysToPlay game={i.game} slug={slug} />}
    </div>
  )
}
