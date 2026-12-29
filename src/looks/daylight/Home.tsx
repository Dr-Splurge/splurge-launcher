import { Link, useNavigate } from 'react-router-dom'
import { useBackdrop } from '../../core/backdrop'
import { useDownloads } from '../../core/useDownloads'
import { useGamePage } from '../../core/useGamePage'
import { useHome } from '../../core/useHome'
import { useLibrary } from '../../core/useLibrary'
import type { Game } from '../../types'
import { Button, Empty, Failed, Icon, Skeleton } from '../../ui'
import { ago, Head, Sect, Thumb, useWindowSize } from './common'

function Carry({ game }: { game: Game }) {
  const page = useGamePage(game.id)
  return (
    <section className="dl-carry">
      <div className="dl-carry-what">
        <p className="dl-small">Carry on</p>
        <h2><Link to={`/game/${game.id}`}>{game.title}</Link></h2>
        <p>Last played {ago(game.last_played).toLowerCase()}{game.source_site && `, from ${game.source_site}`}</p>
        <Button kind="main" icon="play" onClick={page.play}>Play</Button>
        {page.error && <p role="alert" className="dl-bad">{page.error}</p>}
      </div>
      <Thumb title={game.title} url={game.cover_url} shape="wide" className="dl-carry-art" />
    </section>
  )
}

export function Home() {
  const navigate = useNavigate()
  const home = useHome()
  const lib = useLibrary('all')
  const { items } = useDownloads()
  const [width, height] = useWindowSize()

  const last = lib.games.filter(g => g.exe_path && g.last_played).sort((a, b) => b.last_played!.localeCompare(a.last_played!))[0]
  useBackdrop('games', last?.cover_url ?? (home.hero && home.cover(home.hero)))
  const wide = width >= 1600, coverW = wide ? 160 : 120
  const fit = Math.max(3, Math.floor((Math.min(width - 232, wide ? 1680 : 1120) - (wide ? 96 : 64) + 16) / (coverW + 16)))
  const recent = lib.games.filter(g => g !== last)
    .sort((a, b) => (b.last_played || b.added_at || '').localeCompare(a.last_played || a.added_at || '')).slice(0, fit)

  const waiting = items.flatMap(i => {
    const { status, ask, note, game_id } = i.dl
    const w = /Windows Defender/.test(note || '') ? ['Windows Defender flagged a file', 'Review', 'bad']
      : ask ? ['Waiting for your OK', 'Review', 'warn']
        : status === 'error' ? ['Download failed', 'Try again', 'bad']
          : status === 'completed' && !note ? ['Finished, ready to play', 'Open', 'good'] : null
    return w ? [{ ...i, text: w[0], action: w[1], tone: w[2], to: w[2] === 'good' ? `/game/${game_id}` : '/downloads' }] : []
  })

  return (
    <div className="dl-page">
      <Head title={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        note={waiting.length ? `${waiting.length} ${waiting.length === 1 ? 'game' : 'games'} waiting` : 'Nothing waiting for you'} />
      {lib.loading ? <Skeleton shape="row" count={3} /> : last ? <Carry key={last.id} game={last} />
        : <Empty title="Nothing to carry on with">The last game you play shows up here.<br /><Button onClick={() => navigate('/library')}>Open library</Button></Empty>}
      {recent.length > 0 && (
        <section className="dl-recent">
          <Sect title="From your library"><Link to="/library">Library</Link></Sect>
          <div className="dl-covers" style={{ gridTemplateColumns: `repeat(${fit}, minmax(0, 1fr))` }}>
            {recent.map(g => <Link key={g.id} to={`/game/${g.id}`} title={g.title}><Thumb title={g.title} url={g.cover_url} /><span>{g.title}</span></Link>)}
          </div>
        </section>
      )}
      <div className="dl-two">
        <section>
          <Sect title="Waiting for you"><Link to="/downloads">Downloads</Link></Sect>
          <div className="dl-rows">
            {waiting.map(w => (
              <div key={w.dl.id} className="dl-line">
                <Thumb title={w.title || 'Download'} url={lib.games.find(g => g.id === w.dl.game_id)?.cover_url ?? null} className="dl-thumb" />
                <span className="dl-what"><b title={w.title}>{w.title}</b><span className={`dl-${w.tone}`}>{w.text}</span></span>
                <Link to={w.to}>{w.action}</Link>
              </div>
            ))}
            {!waiting.length && <p className="dl-line">Nothing needs you right now.</p>}
          </div>
        </section>
        <section>
          <Sect title="New for you"><Link to="/all">See all</Link></Sect>
          <div className="dl-rows">
            {home.empty && !home.loading ? <Failed message="Couldn't load any games. Check your internet connection and try again." retry={home.reload} />
              : home.empty ? <Skeleton shape="row" count={5} />
              : !home.newGames.length ? <p className="dl-line">No new games to suggest yet.</p>
                : home.newGames.slice(0, height > 900 ? 6 : 5).map(g => (
                  <button key={g.id} type="button" className="dl-line" onClick={() => home.open(g)}>
                    <Thumb title={g.title} url={home.cover(g)} className="dl-thumb" />
                    <span className="dl-what"><b title={g.title}>{g.title}</b>
                      <span>{[g.genres?.slice(0, 2).join(', '), `on ${g.sources.map(s => s.site)[0]}`].filter(Boolean).join(', ')}{g.sources.length > 1 && ` +${g.sources.length - 1}`}</span></span>
                    <Icon name="chevronRight" />
                  </button>
                ))}
          </div>
        </section>
      </div>
    </div>
  )
}
