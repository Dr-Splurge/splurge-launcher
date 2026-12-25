import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { errorText, recomps } from '../api'
import { entryFor, setDiscover, useStore } from '../store'
import { AppCard, gridClass } from '../components/AppCard'
import { hideDeveloper } from '../components/menus'
import { usePaged } from './app/usePaged'
import { Art, Button, Chip, Failed, Link, Spinner } from '../components/ui'
import { BackIcon } from '../components/Icons'

interface Developer { name: string; bio?: string; avatar?: string; verified?: boolean; trusted?: object; links?: { label: string; url: string }[]; codeHost?: { url?: string; login?: string } }

export function DeveloperPage() {
  const key = useParams().key!
  const navigate = useNavigate()
  const fromHistory = useLocation().key !== 'default'
  const library = useStore(s => s.library)
  const hidden = useStore(s => s.discover?.hiddenDevs)
  const [dev, setDev] = useState<Developer>()
  const [error, setError] = useState('')
  const load = useCallback(() => { setError(''); recomps.developer(key).then(r => setDev(r.data as unknown as Developer), e => setError(errorText(e))) }, [key])
  useEffect(load, [load])
  const apps = usePaged(useCallback((cursor?: string) => recomps.apps({ developer: key, sort: 'rating', limit: 24, cursor }), [key]))
  const name = dev?.name ?? apps.items[0]?.developer?.name ?? key
  const isHidden = hidden?.some(d => d.key === key)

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
