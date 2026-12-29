import { useNavigate } from 'react-router-dom'
import { useModOverview } from '../../core/useModOverview'
import { useRemembered } from '../../hooks/usePageMemory'
import { GameMods } from '../../panels/games'
import { Badge, Button, Empty, Failed, Field, Skeleton } from '../../ui'
import { Head, Thumb } from './common'

const fmt = (n: number) => n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : `${n}`

export function Mods() {
  const navigate = useNavigate()
  const m = useModOverview()
  const { popular: p } = m
  const [picked, setPicked] = useRemembered('mods', '')
  const game = m.modded.find(g => g.id === picked) || m.ready.find(g => g.id === picked) || (picked === 'popular' ? undefined : m.modded[0])
  const mods = m.modded.reduce((n, g) => n + g.mods, 0)

  if (m.error) return <div className="dl-page"><Head title="Mods" /><Failed message={String(m.error)} /></div>
  if (m.loading) return <div className="dl-page"><Head title="Mods" note="Looking up which of your games can be modded…" /><Skeleton shape="row" count={5} /></div>

  const pick = (id: string, title: string, cover: string | null, sub: string, badge?: number) => (
    <button key={id} type="button" className="dl-pick" title={title} aria-current={game?.id === id || undefined} onClick={() => setPicked(id)}>
      <Thumb title={title} url={cover} className="dl-thumb" />
      <span className="dl-what"><b>{title}</b><span>{sub}</span></span>
      {!!badge && <Badge tone="info">{badge === 1 ? '1 update' : `${badge} updates`}</Badge>}
    </button>
  )

  return (
    <div className="dl-cross">
      <nav data-pad-side aria-label="Games with mods">
        <h1>Mods</h1>
        <h2>Your modded games</h2>
        {m.modded.map(g => pick(g.id, g.title, g.cover_url, `${g.mods} ${g.mods === 1 ? 'mod' : 'mods'} · ${g.on} on${g.profiles > 1 ? ` · ${g.profile}` : ''}`, m.updates?.[g.id]))}
        {!m.modded.length && <p>No mods yet. Pick a game below to add some.</p>}
        <h2>Ready to mod</h2>
        {m.ready.map(g => pick(g.id, g.title, g.cover_url, [g.community && 'Thunderstore', g.nexus && 'Nexus Mods'].filter(Boolean).join(' · ')))}
        {!m.ready.length && <p>{m.modded.length ? 'None of your other installed games were found on the mod sites.' : "Install a game first; ones with mods show up here."} If a game is listed under a different name, open it and pick it under "Thunderstore game".</p>}
        <h2>Find more</h2>
        <button type="button" className="dl-pick" aria-current={!game || undefined} onClick={() => setPicked('popular')}><span className="dl-what"><b>Popular games for modding</b></span></button>
      </nav>
      <div className="dl-cross-pane">
        <div className="dl-inner">
          <div className="dl-actions">
            <span className="dl-note">{m.modded.length} games with mods · {mods} mods installed{m.updates && ` · ${m.totalUpdates ? `${m.totalUpdates} updates ready` : 'everything up to date'}`}</span>
            <Button size="small" icon="refresh" busy={m.checking} onClick={m.checkAll}>{m.checking ? 'Checking…' : 'Check all for updates'}</Button>
            <Button size="small" kind="quiet" onClick={() => navigate('/settings')}>Mod settings</Button>
          </div>
          {!m.hasKey && <p className="dl-note">Add your Nexus Mods API key in Settings to include Nexus Mods games too (Skyrim, Fallout, Stardew Valley, Baldur's Gate 3 and thousands more).</p>}
          {game ? <>
            <h2 title={game.title}>{game.title}</h2>
            <p><Button size="small" onClick={() => navigate(`/game/${game.id}`)}>Open game</Button></p>
            <GameMods key={game.id} title={game.title} gameId={game.id} />
          </> : <>
            <h2>Popular games for modding</h2>
            <p>The most-modded games on Thunderstore. Pick one you don't have to find it on the game sites.</p>
            <Field icon="search" value={p.find} onChange={e => p.setFind(e.target.value)} placeholder={`Find one of ${p.total} games…`} aria-label="Find a moddable game" />
            <div className="dl-rows">
              {p.shown.map(g => (
                <div key={g.id} className="dl-line">
                  <Thumb title={g.name} url={g.cover} className="dl-thumb" />
                  <span className="dl-what"><b title={g.name}>{g.name}</b><span>{g.owned ? 'In your library' : `${fmt(g.mods)} mods · ${fmt(g.downloads)} downloads`}</span></span>
                  {([['Mods site', g.page], ['Wiki', g.wiki], ['Discord', g.discord]] as const).map(([label, url]) => url && <Button key={label} size="small" kind="quiet" onClick={() => window.api.openModPage(url)}>{label}</Button>)}
                  <Button size="small" onClick={() => navigate(g.owned ? `/game/${g.owned}` : `/search?q=${encodeURIComponent(g.name)}`)}>{g.owned ? 'Open' : 'Find'}</Button>
                </div>
              ))}
            </div>
            {!p.searching && !p.all && p.matches.length > 24 && <Button onClick={p.showAll}>Show all {p.matches.length} games</Button>}
            {p.searching && !p.matches.length && <Empty title={`No game matches "${p.find}".`} />}
          </>}
        </div>
      </div>
    </div>
  )
}
