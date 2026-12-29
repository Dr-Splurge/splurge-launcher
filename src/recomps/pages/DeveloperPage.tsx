import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { entryFor, setDiscover } from '../store'
import { AppCard, gridClass } from '../../panels/ports/AppCard'
import { hideDeveloper } from '../../panels/ports/menus'
import { Art, Button, Chip, Failed, Link, Spinner } from '../components/ui'
import { BackIcon } from '../components/Icons'
import { useDeveloper } from '../../core/ports/pages'


export function DeveloperPage() {
  const key = useParams().key!
  const navigate = useNavigate()
  const fromHistory = useLocation().key !== 'default'
  const { library, hidden, dev, error, apps, name, isHidden } = useDeveloper(key)

  return (
    <div>
      <Button kind="quiet" className="mb-2 !px-2 !py-1" onClick={() => (fromHistory ? navigate(-1) : navigate('/recomps/discover'))}><BackIcon />Back</Button>
      <header className="flex items-start gap-4 rounded-2xl border border-white/10 bg-surface/70 p-5">
        <Art sources={[dev?.avatar]} name={name.slice(0, 2)} className="h-20 w-20 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-3xl font-black">{name}</h1>
          <div className="mt-1 flex gap-1.5">
            {dev?.verified && <Chip className="!bg-emerald-500/20 !text-emerald-300">Verified</Chip>}
            {dev?.trusted && <Chip className="!bg-accent/30">Trusted by the catalog</Chip>}
          </div>
          {dev?.bio && <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm text-gray-200">{dev.bio}</p>}
          <div className="mt-2 flex flex-wrap gap-3 text-sm">
            {dev?.codeHost?.url && <Link url={dev.codeHost.url}>{dev.codeHost.login ?? 'Code'}</Link>}
            {dev?.links?.map(l => <Link key={l.url} url={l.url}>{l.label}</Link>)}
          </div>
          {error && <p className="mt-2 text-sm text-amber-200">{error}</p>}
        </div>
        {isHidden ? <Button onClick={() => setDiscover({ hiddenDevs: hidden!.filter(d => d.key !== key) })}>Show in Discover again</Button>
          : <Button onClick={() => hideDeveloper({ key, name })}>Hide from Discover</Button>}
      </header>
      <h2 className="mb-2 mt-5 text-lg font-black">Their apps</h2>
      <div className={gridClass} data-list>{apps.items.map(a => <AppCard key={a.slug} app={a} entry={entryFor(library, a)} />)}</div>
      {apps.error ? <Failed message={apps.error} retry={apps.retry} /> : apps.busy ? <Spinner />
        : apps.next ? <Button onClick={apps.more}>Show more</Button>
        : !apps.items.length && <p className="text-sm text-muted">No apps are listed.</p>}
    </div>
  )
}
