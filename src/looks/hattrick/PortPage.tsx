// A port's page (poster in its own colour, big Play, big rating, doors), a game's page and a developer's page.
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ago, catalogUrl, gameName, portName } from '../../recomps/format'
import { entryFor, setDiscover } from '../../recomps/store'
import { run } from '../../recomps/actions'
import { recomps } from '../../recomps/api'
import type { Entry, SetupSlot } from '../../recomps/types'
import { useAppPage, useReadme, useWaysToPlay } from '../../core/ports/app'
import { useDeveloper, useGameGroup } from '../../core/ports/pages'
import { AppState } from '../../panels/ports/AppState'
import { artwork } from '../../panels/ports/Artwork'
import { CatalogTags } from '../../panels/ports/CatalogTags'
import { gameFiles } from '../../panels/ports/GameFiles'
import { Manage } from '../../panels/ports/Manage'
import { Markdown } from '../../panels/ports/Markdown'
import { appMenu, appPlaylists, hideDeveloper } from '../../panels/ports/menus'
import { Mods } from '../../panels/ports/Mods'
import { NativeOffer } from '../../panels/ports/pc'
import { Picture } from '../../panels/ports/Picture'
import { PortSettings } from '../../panels/ports/PortSettings'
import { Releases } from '../../panels/ports/Releases'
import { Reports } from '../../panels/ports/Reports'
import { Saves } from '../../panels/ports/Saves'
import { Setup, SetupChips } from '../../panels/ports/Setup'
import { Badge, Button, Failed, Icon, IconButton, Link, Rating, Spinner, type IconName } from '../../ui'
import { ground } from './common'
import { Tile, Tiles } from './portTile'

function Back() {
  const navigate = useNavigate()
  const fromHistory = useLocation().key !== 'default'
  return <Button kind="quiet" size="small" icon="chevronLeft" className="ht-back" onClick={() => (fromHistory ? navigate(-1) : navigate('/recomps/discover'))}>Back</Button>
}

const Old = () => <p className="ht-note">Can't reach the catalog, so this may be out of date.</p>

function About({ slug }: { slug: string }) {
  const { readme, error, load } = useReadme(slug)
  if (error) return <Failed message={error} retry={load} />
  if (readme === undefined) return <Spinner />
  if (!readme) return <p>This project has no description page.</p>
  return <>
    {readme.stale && <Old />}
    <Markdown find text={readme.data.markdown} rawBase={readme.data.rawBase} htmlBase={readme.data.htmlBase} />
  </>
}

// Other ports of the same game.
function WaysToPlay({ game, slug }: { game: string; slug: string }) {
  const { others } = useWaysToPlay(game, slug)
  if (!others.length) return null
  return <><h2>Ways to play</h2><Tiles apps={others} /></>
}

// Which game files the port asks for; no door when it asks for none.
function useSlots(key: string | undefined) {
  const [slots, setSlots] = useState<SetupSlot[]>([])
  useEffect(() => { if (key) recomps.setup(key).then(s => setSlots(s.slots), () => {}) }, [key])
  return slots
}

export function PortView({ slug, embedded }: { slug: string; embedded?: boolean }) {
  const page = useAppPage(slug)
  const { navigate, list, at, detail, error, consoles, allChips, setAllChips, load, app, entry, port, loadPort, step, hiddenApps } = page
  const [opened, setOpened] = useState(() => !!page.info && page.info.open !== 'About')
  const slots = useSlots(entry?.installed ? entry.key : undefined)

  if (!app) return <div className="ht-screen">{!embedded && <Back />}{error ? <Failed message={error} retry={load} /> : <Spinner />}</div>
  const { projectUrl, project, hidden, game, withdrawn, isWithdrawn, chips, names, open, show, facts } = page.info!
  const name = entry ? portName(entry) : app.projectName
  const current = opened && open !== 'About' ? open : null
  const toggle = (tab: string) => { if (current === tab) { setOpened(false); show('About') } else { show(tab); setOpened(true) } }
  const missing = slots.filter(s => s.state === 'missing').length

  type Door = [label: string, icon: IconName, note: string, onClick: () => void, tab?: string]
  const door = (label: string, icon: IconName, note: string, tab: string): Door | false => names.includes(tab) && [label, icon, note, () => toggle(tab), tab]
  const doors = ([
    door('Versions', 'downloads', entry?.installed?.version ?? 'Pick one', 'Releases'),
    door('Mods', 'plus', 'Add and remove', 'Mods'),
    door('Saves', 'folder', 'Back up and restore', 'Saves'),
    !!entry && ['Artwork', 'star', 'Change pictures', () => artwork(entry.key)],
    !!entry && slots.length > 0 && ['Game files', 'folder', missing ? `${missing} missing` : 'All here', () => gameFiles(entry.key, missing ? undefined : slots[0].id)],
    !!entry && door('Settings', 'settings', 'Run and manage', names.includes('Port settings') ? 'Port settings' : 'Manage'),
    door('Reports', 'info', 'What players say', 'Player reports'),
  ] as (Door | false)[]).filter(Boolean) as Door[]

  const facts2: ReactNode[] = [
    page.info?.game ? <button type="button" className="ht-link" onClick={() => navigate(`/recomps/game/${page.info!.game}`)}>{gameName(entry ?? { app } as Entry)}</button> : gameName(entry ?? { app } as Entry),
    app.developer && <>by <button type="button" className="ht-link" onClick={() => navigate(`/recomps/developer/${encodeURIComponent(app.developer!.key)}`)}>{app.developer.name}</button></>,
    entry?.installed && `Installed ${entry.installed.version}`,
    entry?.playMs ? `Played ${entry.playMs >= 36e5 ? `${Math.round(entry.playMs / 36e5)} h` : `${Math.round(entry.playMs / 6e4)} min`}` : '',
    entry?.lastPlayed && `Last played ${ago(entry.lastPlayed)}`,
  ]

  return (
    <div className={`ht-screen ht-ports ht-portpage${embedded ? '' : ' ht-game'}`} data-embedded={embedded || undefined} style={ground(name)}>
      {!embedded && (
        <div className="ht-head">
          <Back />
          <span className="ht-grow" />
          {at >= 0 && list && list.length > 1 && <>
            <span className="ht-sub">{at + 1} of {list.length}</span>
            <IconButton icon="chevronLeft" label="Previous app" data-focus-id="prev" onClick={() => step(-1)} />
            <IconButton icon="chevronRight" label="Next app" data-focus-id="next" onClick={() => step(1)} />
          </>}
        </div>
      )}
      {(detail?.stale || (!detail && error)) && <Old />}

      <div className="ht-poster">
        <div className="ht-words">
          <h1 title={name} data-len={name.length > 30 ? 'long' : name.length > 14 ? 'mid' : undefined}>{name}</h1>
          <div className="ht-facts">{facts2.filter(Boolean).map((f, i) => <span key={i}>{f}</span>)}</div>
          <Rating app={app} variant="full" onOpen={() => { show('Player reports'); setOpened(true) }} className="ht-bigrating" />
          <div className="ht-acts">
            <AppState app={app} entry={entry} slug={slug} full />
            {!entry && <Button onClick={() => run(recomps.add(slug))}>Add to library</Button>}
            {!entry?.installed && <Button onClick={() => { show('Releases'); setOpened(true) }}>Choose a version…</Button>}
            {entry && <Button onClick={() => appPlaylists([entry])}>Playlists…</Button>}
            {entry && <IconButton icon="more" label="More…" onClick={() => appMenu(entry, [], embedded ? () => navigate(`/recomps/app/${slug}`) : undefined)} />}
            {entry && <SetupChips entry={entry} />}
          </div>
        </div>
        <div className="ht-pic"><Picture entry={entry} app={app} kind="box" name={name} className="h-full w-full" /></div>
      </div>

      {isWithdrawn && <p role="alert" className="ht-note" data-tone="bad">The version you have installed ({entry!.installed!.version}) was withdrawn{withdrawn ? `: ${withdrawn}` : ''}. Check Releases for another one.</p>}
      {hidden && (
        <p className="ht-note">Hidden from Discover.
          <Button size="small" onClick={() => setDiscover({ hiddenApps: hiddenApps!.filter(h => h.slug !== slug) })}>Show it again</Button></p>
      )}
      {entry && <Setup entry={entry} />}
      {entry && <NativeOffer entry={entry} />}

      <div className="ht-doors">
        {doors.map(([label, icon, note, onClick, tab]) => (
          <button key={label} type="button" className="ht-door" aria-expanded={tab ? current === tab : undefined} onClick={onClick}>
            <Icon name={icon} /><span><strong>{label}</strong><span>{note}</span></span>
          </button>
        ))}
      </div>
      {current && (
        <section className="ht-opened" aria-label={current} ref={el => el?.scrollIntoView({ block: 'nearest' })}>
          {current === 'Releases' && <Releases slug={slug} entry={entry} app={app} />}
          {current === 'Player reports' && <Reports slug={slug} app={app} />}
          {current === 'Mods' && <Mods slug={slug} entry={entry} launcher={app.launcher} />}
          {current === 'Saves' && <Saves entry={entry!} />}
          {current === 'Port settings' && <PortSettings appKey={entry!.key} list={port} running={!!entry!.running} reload={loadPort} />}
          {(current === 'Port settings' || current === 'Manage') && <Manage entry={entry!} />}
        </section>
      )}

      <section className="ht-about" aria-label="About">
        <h2>About</h2>
        {app.description && <p className="ht-blurb">{app.description}</p>}
        <div className="ht-chips">
          {(allChips ? chips : chips.slice(0, 3)).map((c, i) => <Badge key={i} tone="info">{c}</Badge>)}
          {!allChips && chips.length > 3 && <button type="button" className="ht-pill" onClick={() => setAllChips(true)}>+{chips.length - 3}</button>}
        </div>
        <dl className="ht-factlist">
          {facts.map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <CatalogTags app={app} consoles={consoles} />
        <div className="ht-chips">
          {projectUrl && <Link url={projectUrl}>Project page</Link>}
          {project?.website && <Link url={project.website}>Website</Link>}
          <Link url={catalogUrl(slug)}>Catalog page</Link>
        </div>
        <About slug={slug} />
      </section>
      {!embedded && game && <WaysToPlay game={game} slug={slug} />}
    </div>
  )
}

export function Port() {
  const slug = useParams().slug!
  return <PortView key={slug} slug={slug} />
}

export function PortGame() {
  const { found, error, load, game, hero, info } = useGameGroup(useParams().slug!)
  if (!game) return <div className="ht-screen"><Back />{error ? <Failed message={error} retry={load} /> : <Spinner />}</div>
  return (
    <div className="ht-screen ht-ports ht-portpage ht-game" style={ground(game.title)}>
      <Back />
      {found!.stale && <Old />}
      <div className="ht-poster">
        <div className="ht-words">
          <h1 title={game.title} data-len={game.title.length > 30 ? 'long' : game.title.length > 14 ? 'mid' : undefined}>{game.title}</h1>
          <div className="ht-facts">{game.genres?.map(g => <span key={g}>{g}</span>)}</div>
          {game.description && <p className="ht-blurb">{game.description}</p>}
        </div>
        {(hero ?? game.libraryArt?.capsule ?? game.artwork) && <div className="ht-pic"><img src={hero ?? game.libraryArt?.capsule ?? game.artwork} alt="" /></div>}
      </div>
      <dl className="ht-factlist ht-panel">
        {info!.facts.map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        {game.igdbUrl && <div><dt>More</dt><dd><Link url={game.igdbUrl}>IGDB page</Link></dd></div>}
      </dl>
      <h2>Ports {found!.data.apps.length}</h2>
      <Tiles apps={found!.data.apps} />
    </div>
  )
}

export function Developer() {
  const key = useParams().key!
  const { library, hidden, dev, error, apps, name, isHidden } = useDeveloper(key)
  return (
    <div className="ht-screen ht-ports ht-portpage ht-game" style={ground(name)}>
      <Back />
      <div className="ht-poster ht-dev">
        <div className="ht-words">
          <h1 title={name} data-len={name.length > 30 ? 'long' : name.length > 14 ? 'mid' : undefined}>{name}</h1>
          <div className="ht-facts">
            {dev?.verified && <Badge tone="good">Verified</Badge>}
            {dev?.trusted && <Badge tone="info">Trusted by the catalog</Badge>}
            {dev?.codeHost?.url && <Link url={dev.codeHost.url}>{dev.codeHost.login ?? 'Code'}</Link>}
            {dev?.links?.map(l => <Link key={l.url} url={l.url}>{l.label}</Link>)}
          </div>
          {dev?.bio && <p className="ht-blurb">{dev.bio}</p>}
          {error && <p className="ht-note">{error}</p>}
          <div className="ht-acts">
            {isHidden ? <Button onClick={() => setDiscover({ hiddenDevs: hidden!.filter(d => d.key !== key) })}>Show in Discover again</Button>
              : <Button onClick={() => hideDeveloper({ key, name })}>Hide from Discover</Button>}
          </div>
        </div>
        {dev?.avatar && <div className="ht-pic"><img src={dev.avatar} alt="" /></div>}
      </div>
      <h2>Their apps</h2>
      <div className="ht-tiles" data-list>{apps.items.map(a => <Tile key={a.slug} app={a} entry={entryFor(library, a)} />)}</div>
      {apps.error ? <Failed message={apps.error} retry={apps.retry} /> : apps.busy ? <Spinner />
        : apps.next ? <Button onClick={apps.more}>Show more</Button>
        : !apps.items.length && <p>No apps are listed.</p>}
    </div>
  )
}
