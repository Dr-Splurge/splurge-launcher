import { useNavigate } from 'react-router-dom'
import { Button, Cover, Empty, Failed, Field, Spinner } from '../../ui'
import { useModOverview } from '../../core/useModOverview'
import { useRemembered } from '../../hooks/usePageMemory'
import { GameMods } from '../../panels/games'
import { Art } from './common'

const fmt = (n: number) => n.toLocaleString(undefined, { notation: 'compact' })

export function Mods() {
  const navigate = useNavigate()
  const { loading, error, modded, ready, mineCount, hasKey, updates, totalUpdates, checking, checkAll, popular } = useModOverview()
  const [picked, setPicked] = useRemembered<string | null>('ht-mods-game', null)
  const games = [...modded, ...ready]
  const current = picked === 'popular' ? undefined : games.find(g => g.id === picked) ?? games[0]

  const pick = (g: typeof games[number], note: string) => (
    <button key={g.id} type="button" className="ht-pick" aria-current={current?.id === g.id || undefined} title={g.title} onClick={() => setPicked(g.id)}>
      <Art title={g.title} cover={g.cover_url} />
      <span><strong>{g.title}</strong><span>{note}</span></span>
    </button>
  )

  return (
    <div className="ht-screen ht-mods">
      <div className="ht-head">
        <h1>Mods</h1>
        <span>{modded.length} modded, {mineCount} in your library{updates && `. ${totalUpdates ? `${totalUpdates} updates ready` : 'All mods up to date'}`}</span>
        <span className="ht-grow" />
        {modded.length > 0 && <Button busy={checking} onClick={checkAll}>{checking ? 'Checking…' : 'Check all for updates'}</Button>}
        <Button kind="quiet" icon="settings" onClick={() => navigate('/settings')}>Mod settings</Button>
      </div>

      {loading ? <p className="ht-wait" role="status"><Spinner /> Looking up which of your games can be modded…</p>
        : error ? <Failed message={error} />
        : <div className="ht-split">
          <div className="ht-side" role="group" aria-label="Games">
            {modded.length > 0 && <h3>Your modded games</h3>}
            {modded.map(g => pick(g, `${g.on} of ${g.mods} on${updates?.[g.id] ? `, ${updates[g.id]} update${updates[g.id] > 1 ? 's' : ''}` : ''}`))}
            <h3>Ready to mod</h3>
            {!ready.length && <p className="ht-note">{mineCount ? 'None of your other installed games were found on the mod sites.' : 'Install a game first; ones with mods show up here.'} If a game is listed under a different name, open it and pick it under "Thunderstore game".</p>}
            {ready.map(g => pick(g, [g.community && 'Thunderstore', g.nexus && 'Nexus Mods'].filter(Boolean).join(', ')))}
            <Button icon="search" onClick={() => setPicked('popular')}>Find popular games</Button>
          </div>

          <section className="ht-pane">
            {current ? <>
              <div className="ht-head"><h2 className="ht-grow" title={current.title}>{current.title}</h2><Button size="small" onClick={() => navigate(`/game/${current.id}`)}>Open game</Button></div>
              <GameMods key={current.id} title={current.title} gameId={current.id} />
            </> : <>
              <div className="ht-head">
                <h2 className="ht-grow">Popular games for modding</h2>
                <Field icon="search" value={popular.find} onChange={e => popular.setFind(e.target.value)} placeholder={`Find one of ${popular.total} games…`} aria-label="Find a popular game" />
              </div>
              {popular.shown.length ? <div className="ht-grid">
                {popular.shown.map(p => (
                  <div key={p.id} className="ht-popular">
                    <button type="button" className="ui-tile" title={p.name} onClick={() => p.owned ? navigate(`/game/${p.owned}`) : navigate(`/search?q=${encodeURIComponent(p.name)}`)}>
                      <span className="ui-tile-art"><Cover title={p.name} src={p.cover} /></span>
                      <span className="ui-tile-title">{p.name}</span>
                      <span className="ui-tile-sub">{p.owned ? 'In your library' : `${fmt(p.mods)} mods, ${fmt(p.downloads)} downloads`}</span>
                    </button>
                    <span>
                      <Button size="small" onClick={() => window.api.openModPage(p.page)}>Mods site</Button>
                      {p.wiki && <Button size="small" onClick={() => window.api.openModPage(p.wiki!)}>Wiki</Button>}
                      {p.discord && <Button size="small" onClick={() => window.api.openModPage(p.discord!)}>Discord</Button>}
                    </span>
                  </div>
                ))}
              </div> : <Empty title="Nothing matches"><p>{popular.total ? 'No popular game has that name.' : 'The list could not be loaded.'}</p></Empty>}
              {!popular.searching && popular.shown.length < popular.matches.length && <Button onClick={popular.showAll}>Show all {popular.matches.length} games</Button>}
            </>}
            {!hasKey && <p className="ht-note">Add your Nexus Mods API key in Settings to install from Nexus Mods too.</p>}
          </section>
        </div>}
    </div>
  )
}
