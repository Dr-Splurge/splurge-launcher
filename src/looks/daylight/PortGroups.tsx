import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useDeveloper, useGameGroup } from '../../core/ports/pages'
import { AppCard, gridClass } from '../../panels/ports/AppCard'
import { hideDeveloper } from '../../panels/ports/menus'
import { Art } from '../../recomps/components/ui'
import { entryFor, setDiscover } from '../../recomps/store'
import { Button, Chip, Failed, Link, Spinner } from '../../ui'
import { Sect } from './common'

function Back() {
  const navigate = useNavigate()
  const fromHistory = useLocation().key !== 'default'
  return <div className="dp-back"><Button kind="quiet" icon="chevronLeft" onClick={() => (fromHistory ? navigate(-1) : navigate('/recomps/discover'))}>Back</Button></div>
}

export function GameGroup() {
  const slug = useParams().slug!
  const { library, found, error, load, game, hero, info } = useGameGroup(slug)
  if (!game) return <div className="dl-page"><Back />{error ? <Failed message={error} retry={load} /> : <Spinner />}</div>
  return (
    <div className="dl-page">
      <Back />
      {found!.stale && <p className="dl-note">The catalog could not be reached. Showing saved copies.</p>}
      {hero && <div className="dp-hero"><img src={hero} alt="" /></div>}
      <header className="dp-head">
        <Art sources={[game.libraryArt?.capsule, game.artwork]} name={game.title} className="dp-box" />
        <div><h1>{game.title}</h1><div className="dp-chips">{game.genres?.map(g => <Chip key={g}>{g}</Chip>)}</div></div>
      </header>
      {game.description && <p className="dp-desc">{game.description}</p>}
      <dl className="dp-facts">
        {info!.facts.map(([k, v]) => v && <div key={String(k)}><dt>{k}</dt><dd>{v}</dd></div>)}
        {game.igdbUrl && <div><dt>More</dt><dd><Link url={game.igdbUrl}>IGDB page</Link></dd></div>}
      </dl>
      <Sect title={`Ports ${found!.data.apps.length}`} />
      <div className={gridClass} data-list>{found!.data.apps.map(a => <AppCard key={a.slug} app={a} entry={entryFor(library, a)} />)}</div>
    </div>
  )
}

export function Developer() {
  const key = useParams().key!
  const { library, hidden, dev, error, apps, name, isHidden } = useDeveloper(key)
  return (
    <div className="dl-page">
      <Back />
      <header className="dp-head dp-dev">
        <Art sources={[dev?.avatar]} name={name.slice(0, 2)} className="dp-avatar" />
        <div>
          <h1>{name}</h1>
          <div className="dp-chips">{dev?.verified && <Chip>Verified</Chip>}{dev?.trusted && <Chip>Trusted by the catalog</Chip>}</div>
          {dev?.bio && <p className="dp-desc">{dev.bio}</p>}
          <div className="dp-inline">
            {dev?.codeHost?.url && <Link url={dev.codeHost.url}>{dev.codeHost.login ?? 'Code'}</Link>}
            {dev?.links?.map(l => <Link key={l.url} url={l.url}>{l.label}</Link>)}
          </div>
          {error && <p className="dl-warn">{error}</p>}
        </div>
        {isHidden ? <Button onClick={() => setDiscover({ hiddenDevs: hidden!.filter(d => d.key !== key) })}>Show in Discover again</Button>
          : <Button onClick={() => hideDeveloper({ key, name })}>Hide from Discover</Button>}
      </header>
      <Sect title="Their apps" />
      <div className={gridClass} data-list>{apps.items.map(a => <AppCard key={a.slug} app={a} entry={entryFor(library, a)} />)}</div>
      {apps.error ? <Failed message={apps.error} retry={apps.retry} /> : apps.busy ? <Spinner />
        : apps.next ? <Button onClick={apps.more}>Show more</Button>
        : !apps.items.length && <p className="dl-note">No apps are listed.</p>}
    </div>
  )
}
