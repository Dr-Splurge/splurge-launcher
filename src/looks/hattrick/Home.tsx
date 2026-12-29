import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Icon, Progress } from '../../ui'
import { useBackdrop } from '../../core/backdrop'
import { useLibrary, type LibraryItem } from '../../core/useLibrary'
import { useModOverview } from '../../core/useModOverview'
import { useDownloads } from '../../core/useDownloads'
import { useGamePage } from '../../core/useGamePage'
import { Art, ground, useShape } from './common'

const when = (i: LibraryItem) => i.lastPlayed || ''
export const byRecency = (items: LibraryItem[]) =>
  [...items].sort((a, b) => when(b).localeCompare(when(a)) || (b.added || '').localeCompare(a.added || ''))

export function ago(date?: string) {
  if (!date) return 'Not played yet'
  const days = Math.floor((Date.now() - new Date(date.includes('T') ? date : date.replace(' ', 'T') + 'Z').getTime()) / 864e5)
  return !(days > 0) ? 'Played today' : days === 1 ? 'Played yesterday' : days < 60 ? `Played ${days} days ago` : `Played ${Math.floor(days / 30)} months ago`
}

// Only mounted for a game that has been played, so it has its program already and nothing gets set up from Home.
function HeroPlay({ id }: { id: string }) {
  const { play, error } = useGamePage(id)
  return <>
    {error && <span role="alert" className="ht-error">{error}</span>}
    <button type="button" className="ht-play" data-autofocus onClick={play}><Icon name="play" />Play</button>
  </>
}

const BROWSE = [['/all', 'All games'], ['/trending', 'Trending'], ['/categories', 'Categories']]

export function Home() {
  const navigate = useNavigate()
  const { items, loading, open } = useLibrary('all')
  const mods = useModOverview()
  const { items: downloads } = useDownloads()
  const [hero, ...rest] = byRecency(items)
  useBackdrop('games', hero?.cover_url)
  const next = rest.slice(0, 3)
  const [dice, setDice] = useState(0)
  const shape = useShape()
  const surprise = () => { if (items.length) { const i = (dice + 1 + Math.floor(Math.random() * items.length)) % items.length; setDice(i); open(items[i]) } else navigate('/all') }
  const d = downloads.find(x => x.dl.status === 'downloading') || downloads.find(x => x.dl.status !== 'completed')

  return (
    <div className="ht-home">
      {hero ? (
        <section className="ht-hero" style={ground(hero.title)} {...shape}>
          <button type="button" className="ht-hero-art" aria-label={`Open ${hero.title}`} onClick={() => open(hero)}><Art title={hero.title} cover={hero.cover_url} /></button>
          <div className="ht-say">
            <div><h1 title={hero.title}>{hero.title}</h1><p>{ago(hero.lastPlayed)}</p></div>
            {hero.lastPlayed && hero.game_id
              ? <HeroPlay key={hero.game_id} id={hero.game_id} />
              : <button type="button" className="ht-play" data-autofocus onClick={() => open(hero)}><Icon name="chevronRight" />Open</button>}
          </div>
        </section>
      ) : (
        <section className="ht-hero ht-hero-empty">
          {loading ? <h2>Loading your library…</h2> : <>
            <h1>Your library is empty</h1>
            <p>Search for games to start building your collection</p>
            <Button kind="main" size="big" data-autofocus onClick={() => navigate('/browse')}>Browse games</Button>
          </>}
        </section>
      )}

      <section className="ht-next">
        <h2>{next.length ? 'Up next' : 'Find a game'}</h2>
        {next.map(g => (
          <button key={g.game_id} type="button" className="ht-next-game" style={ground(g.title)} title={g.title} onClick={() => open(g)}>
            <Art title={g.title} cover={g.cover_url} />
            <span><strong>{g.title}</strong><span>{ago(g.lastPlayed)}</span></span>
          </button>
        ))}
        {BROWSE.slice(next.length).map(([to, label]) => <Link key={to} to={to} className="ht-next-link">{label}<Icon name="chevronRight" /></Link>)}
      </section>

      <button type="button" className="ht-blk ht-surprise" onClick={surprise}>
        <Icon name="shuffle" /><span><h2>Surprise me</h2><span>{items.length ? 'Picks one of your games' : 'Opens all games'}</span></span>
      </button>

      <Link to="/recomps/library" className="ht-blk ht-portsb">
        <Icon name="controller" /><span><h3>Recomps and Ports</h3><span>The other side</span></span>
      </Link>

      <Link to="/mods" className="ht-blk ht-modsb">
        {mods.totalUpdates > 0
          ? <><span className="ht-num">{mods.totalUpdates}</span><h3>mod updates waiting</h3></>
          : !mods.loading && !mods.modded.length ? <h3>Add mods to your games</h3>
          : <><span className="ht-num">{mods.loading ? '…' : mods.modded.length}</span><h3>{mods.modded.length === 1 ? 'game with mods' : 'games with mods'}</h3></>}
      </Link>

      <Link to="/downloads" className="ht-blk ht-dlb">
        {d ? <>
          <span className="ht-dl-row"><h3 title={d.title}>{d.title}</h3><h3>{d.percent}%</h3></span>
          <Progress value={d.percent / 100} label={`${d.title} progress`} />
          <span>{d.dl.status === 'downloading' ? 'Downloading' : d.dl.status === 'pending' ? 'Queued' : d.dl.status === 'paused' ? 'Paused' : 'Stopped with an error'}</span>
        </> : <><h3>Nothing downloading</h3><span>Open Downloads</span></>}
      </Link>
    </div>
  )
}
