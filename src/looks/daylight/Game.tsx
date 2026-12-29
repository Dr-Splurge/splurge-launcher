import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { gameSize, useGamePage } from '../../core/useGamePage'
import { useFavorites } from '../../hooks/useFavorites'
import { CollectionMenu, ExePicker, FileBrowser, GameMods, LaunchSettings } from '../../panels/games'
import type { Game as GameData } from '../../types'
import { Button, Facts, Skeleton, Tabs } from '../../ui'
import { ago, FavButton, Thumb } from './common'

type Tab = 'about' | 'mods' | 'files' | 'settings'

const facts = (g: GameData): [string, string][] => [
  ['Last played', ago(g.last_played)],
  ['Added', ago(g.added_at)],
  ...(g.source_site ? [['Source', g.source_site]] as [string, string][] : []),
  ...(g.size_bytes ? [['Size', gameSize(g.size_bytes)]] as [string, string][] : []),
  ...(g.genre ? [['Genre', g.genre]] as [string, string][] : []),
]

// The library's right pane and the full game page are the same thing; `full` adds Back and drops Expand.
export function GameDetail({ id, full }: { id: string; full?: boolean }) {
  const navigate = useNavigate()
  const page = useGamePage(id)
  const { isFav, toggle } = useFavorites()
  const [tab, setTab] = useState<Tab>('about')
  const g = page.game

  const back = full && <Button kind="quiet" size="small" icon="back" className="dl-back" onClick={() => navigate(-1)}>Back</Button>
  if (page.missing) return (
    <div className="dl-detail dl-missing">{back}<p>Not in your library.</p>
      <Button onClick={() => navigate('/search')}>Search for it</Button></div>
  )
  if (!g) return <div className="dl-detail">{back}<Skeleton shape="text" count={4} /></div>

  return (
    <div className="dl-detail" data-full={full || undefined}>
      {back}
      <Thumb key={g.id} title={g.title} url={g.cover_url} shape="wide" className="dl-art" />
      <div className="dl-detail-main">
        <h2 title={g.title}>{g.title}</h2>
        <p>{g.source_site || 'Added by you'}</p>
        <div className="dl-actions">
          {g.exe_path ? <Button kind="main" icon="play" onClick={page.play}>Play</Button>
            : <Button kind="main" onClick={page.togglePicker}>Set Executable</Button>}
          <FavButton fav={isFav(g.title)} toggle={() => toggle({ title: g.title, cover_url: g.cover_url, game_id: g.id })} />
          <CollectionMenu game={{ title: g.title, cover_url: g.cover_url, game_id: g.id }} />
          {!full && <Button kind="quiet" className="dl-expand" onClick={() => navigate(`/game/${g.id}`)}>Expand</Button>}
        </div>
        {page.error && <p role="alert" className="dl-bad">{page.error}</p>}
        {page.installing && !page.picking && <p role="status">Finding the file that starts the game…</p>}
        {page.picking && <ExePicker page={page} />}
      </div>
      <Facts items={facts(g)} />
      <div className="dl-detail-tabs">
        <Tabs items={[{ id: 'about', label: 'About' }, { id: 'mods', label: 'Mods' }, { id: 'files', label: 'Files' }, { id: 'settings', label: 'Settings' }]} at={tab} set={t => setTab(t as Tab)} />
        <div className="dl-tabbody">
          {tab === 'about' && <p className="dl-prose">{g.description || 'No description yet.'}</p>}
          <div hidden={tab !== 'mods'}><GameMods key={g.id} title={g.title} gameId={g.install_path ? g.id : null} /></div>
          {tab === 'files' && <>
            {g.exe_path && <p className="dl-path">Executable: {g.exe_path}</p>}
            {g.install_path && <p className="dl-path">Path: {g.install_path}</p>}
            <div className="dl-actions">
              {g.exe_path && <Button onClick={page.togglePicker}>Change Exe</Button>}
              {g.install_path && <Button icon="folder" onClick={page.openFiles}>Browse Local Files</Button>}
              <Button kind="danger" icon="trash" onClick={page.uninstall}>{page.armed ? 'Press again to delete' : g.install_path ? 'Uninstall' : 'Remove'}</Button>
            </div>
          </>}
          {tab === 'settings' && (g.exe_path ? <LaunchSettings page={page} /> : <p>Set the executable first.</p>)}
        </div>
      </div>
      {page.browsing && g.install_path && <FileBrowser root={g.install_path} onClose={page.closeFiles} />}
    </div>
  )
}

export function Game() {
  const { id } = useParams()
  return <div className="dl-page dl-full"><GameDetail key={id} id={id!} full /></div>
}
