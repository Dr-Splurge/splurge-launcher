import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { errorText, recomps } from '../api'
import { date } from '../format'
import { releaseTime } from '../match'
import { entryFor, useStore } from '../store'
import { AppCard, gridClass } from '../components/AppCard'
import { Art, Button, Chip, Failed, Link, Offline, Spinner } from '../components/ui'
import { BackIcon } from '../components/Icons'
import { setBackdrop } from '../../components/Backdrop'

export function GamePage() {
  const slug = useParams().slug!
  const navigate = useNavigate()
  const fromHistory = useLocation().key !== 'default'
  const library = useStore(s => s.library)
  const [found, setFound] = useState<Awaited<ReturnType<typeof recomps.game>>>()
  const [error, setError] = useState('')
  const load = useCallback(() => { setError(''); setFound(undefined); recomps.game(slug).then(setFound, e => setError(errorText(e))) }, [slug])
  useEffect(load, [load])
  const game = found?.data.game
  const hero = game?.libraryArt?.hero
  useEffect(() => { setBackdrop(hero ?? game?.artwork) }, [hero, game?.artwork])

  const back = <Button kind="quiet" className="mb-2 !px-2 !py-1" onClick={() => (fromHistory ? navigate(-1) : navigate('/recomps/discover'))}><BackIcon />Back</Button>
  if (!game) return <>{back}{error ? <Failed message={error} retry={load} /> : <Spinner />}</>
  const released = releaseTime(game)
  const facts = [
    ['Released', released ? (game.releaseDate ? date(released) : String(game.year)) : ''],
    ['Rating', game.igdbRating ? `${Math.round(game.igdbRating)} / 100${game.igdbRatingCount ? ` · ${game.igdbRatingCount} ratings` : ''}` : ''],
    ['Developer', game.developers?.join(', ')],
    ['Publisher', game.publishers?.join(', ')],
    ['Modes', game.gameModes?.join(', ')],
  ]
  return (
    <div>
      {back}
      {found!.stale && <Offline />}
      <header className="relative overflow-hidden rounded-2xl border border-white/10">
        {hero && <>
          <img src={hero} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-surface-dark via-surface-dark/80 to-surface-dark/30" />
        </>}
        <div className="relative flex min-h-[15rem] items-end gap-5 p-6">
          <Art sources={[game.libraryArt?.capsule, game.artwork]} name={game.title} className="h-48 w-32 shrink-0 rounded-xl border border-white/15 shadow-2xl" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-3xl font-black">{game.title}</h1>
            {game.description && <p className="mt-1 line-clamp-4 max-w-3xl text-sm text-gray-200">{game.description}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">{game.genres?.map(g => <Chip key={g}>{g}</Chip>)}</div>
          </div>
        </div>
      </header>
      <dl className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-3 rounded-2xl border border-white/10 bg-surface/70 p-4 text-sm">
        {facts.map(([k, v]) => v && <div key={k}><dt className="text-xs text-muted">{k}</dt><dd>{v}</dd></div>)}
        {game.igdbUrl && <div><dt className="text-xs text-muted">More</dt><dd><Link url={game.igdbUrl}>IGDB page</Link></dd></div>}
      </dl>
      <h2 className="mb-2 mt-5 text-lg font-black">Ports <span className="text-sm font-normal text-muted">{found!.data.apps.length}</span></h2>
      <div className={gridClass} data-list>{found!.data.apps.map(a => <AppCard key={a.slug} app={a} entry={entryFor(library, a)} />)}</div>
    </div>
  )
}
