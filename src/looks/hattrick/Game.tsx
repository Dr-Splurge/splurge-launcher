import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, Empty, Icon, IconButton, Menu, Spinner, type IconName } from '../../ui'
import { gameSize, useGamePage } from '../../core/useGamePage'
import { useFavorites } from '../../hooks/useFavorites'
import { AboutGame, CollectionMenu, ExePicker, FileBrowser, GameMods, LaunchSettings } from '../../panels/games'
import { Art, Popup, ground, useFlag, useShape } from './common'
import { ago } from './Home'

export const BackLink = () => {
  const navigate = useNavigate()
  return <Button kind="quiet" size="small" icon="chevronLeft" className="ht-back" onClick={() => navigate(-1)}>Back</Button>
}

export function Poster({ title, cover, facts, actions, below }: { title: string; cover: string | null; facts: ReactNode[]; actions: ReactNode; below?: ReactNode }) {
  const shape = useShape()
  return (
    <div className="ht-poster">
      <div className="ht-words">
        <h1 title={title} data-len={title.length > 40 ? 'long' : title.length > 18 ? 'mid' : undefined}>{title}</h1>
        <div className="ht-facts">{facts.filter(Boolean).map((f, i) => <span key={i}>{f}</span>)}</div>
        <div className="ht-acts">{actions}</div>
        {below}
      </div>
      <div className="ht-pic" {...shape}><Art title={title} cover={cover} /></div>
    </div>
  )
}

export type Door = { id: string; label: string; note: string; icon: IconName; body: () => ReactNode }
// The doors open in place, under the poster.
export function Doors({ doors }: { doors: Door[] }) {
  const [open, setOpen] = useState<string | null>(null)
  // A door once opened stays mounted, so a mod search survives looking behind another.
  const [seen, setSeen] = useState<string[]>([])
  const shown = useRef<HTMLElement>(null)
  useEffect(() => { shown.current?.scrollIntoView({ block: 'nearest' }) }, [open])
  const toggle = (id: string) => { setOpen(open === id ? null : id); if (!seen.includes(id)) setSeen([...seen, id]) }
  return <>
    <div className="ht-doors">
      {doors.map(d => (
        <button key={d.id} type="button" className="ht-door" aria-expanded={open === d.id} onClick={() => toggle(d.id)}>
          <Icon name={d.icon} /><span><strong>{d.label}</strong><span>{d.note}</span></span>
        </button>
      ))}
    </div>
    {doors.filter(d => seen.includes(d.id)).map(d => <section key={d.id} className="ht-opened" aria-label={d.label} hidden={open !== d.id} ref={open === d.id ? shown : undefined}>{d.body()}</section>)}
  </>
}

export function Game() {
  const { id } = useParams()
  return <View key={id} id={id} />
}

function View({ id }: { id: string | undefined }) {
  const navigate = useNavigate()
  const page = useGamePage(id)
  const { game, missing, error, installing, picking, armed, togglePicker, uninstall, openFiles, closeFiles, browsing, play } = page
  const { isFav, toggle } = useFavorites()
  const [more, openMore, closeMore] = useFlag()
  const [asking, ask, stopAsking] = useFlag()

  if (missing) return (
    <div className="ht-screen"><BackLink />
      <Empty title="Not in your library.">
        <Button kind="main" onClick={() => navigate('/search')}>Search for it</Button>
      </Empty>
    </div>
  )
  if (!game) return <div className="ht-screen" aria-busy="true"><BackLink /><p className="ht-wait"><Spinner /> Loading…</p></div>

  const fav = isFav(game.title)
  const remove = game.install_path ? 'Uninstall' : 'Remove'
  const startUninstall = () => { if (!armed) uninstall(); ask() }
  const size = game.size_bytes ? gameSize(game.size_bytes) : null

  return (
    <div className="ht-screen ht-game" style={ground(game.title)}>
      <BackLink />
      <Poster title={game.title} cover={game.cover_url}
        facts={[ago(game.last_played || undefined), game.genre, size, game.source_site]}
        actions={<>
          {game.exe_path
            ? <button type="button" className="ht-play ht-play-big" data-autofocus onClick={play}><Icon name="play" />Play</button>
            : <Button kind="main" size="big" data-autofocus busy={installing} onClick={togglePicker}>Set Executable</Button>}
          <IconButton icon={fav ? 'heartFilled' : 'heart'} label="Favorite" aria-pressed={fav} onClick={() => toggle({ title: game.title, cover_url: game.cover_url, game_id: game.id })} />
          <CollectionMenu game={{ title: game.title, cover_url: game.cover_url, game_id: game.id }} />
          <IconButton icon="more" label="More actions" onClick={openMore} />
        </>}
        below={<>
          {error && <p role="alert" className="ht-error">{error}</p>}
          {installing && !picking && <p role="status" className="ht-wait"><Spinner /> Finding the file that starts the game…</p>}
        </>} />

      <Doors doors={[
        { id: 'mods', label: 'Mods', note: 'Add and manage', icon: 'mods', body: () => <GameMods title={game.title} gameId={game.install_path ? game.id : null} /> },
        { id: 'about', label: 'About', note: game.genre || 'Details', icon: 'info', body: () => <AboutGame meta={null} description={game.description} size={size} genres={game.genre ? [game.genre] : []} /> },
        { id: 'files', label: 'Files', note: 'Folder and settings', icon: 'folder', body: () => <>
          <h2>Files</h2>
          {game.install_path && <p className="ht-path">Installed in {game.install_path}</p>}
          {game.exe_path && <p className="ht-path">Executable: {game.exe_path}</p>}
          <div className="ht-acts">
            {game.install_path && <Button size="small" icon="folder" onClick={openFiles}>Open folder</Button>}
            {game.exe_path && <Button size="small" icon="file" onClick={togglePicker}>Change program</Button>}
            <Button size="small" icon="trash" onClick={startUninstall}>{remove}</Button>
          </div>
          <LaunchSettings page={page} />
        </> },
      ]} />

      {picking && <Popup label="Which file starts the game?" onClose={togglePicker}><ExePicker page={page} /></Popup>}
      {more && <Menu title={game.title} onClose={closeMore} items={[
        ['Open folder', !!game.install_path && (() => { closeMore(); openFiles() })],
        ['Change program', () => { closeMore(); togglePicker() }],
        [remove, () => { closeMore(); startUninstall() }],
      ]} />}
      {asking && (
        <Popup label={`${remove} ${game.title}`} onClose={stopAsking}>
          <h2>{remove} {game.title}?</h2>
          <p>{game.install_path ? 'This deletes the game’s folder.' : 'This takes the game out of your library.'}</p>
          {error && <p role="alert" className="ht-error">{error}</p>}
          <Button kind="danger" onClick={uninstall}>{armed ? 'Press again to delete' : remove}</Button>
        </Popup>
      )}
      {browsing && game.install_path && <FileBrowser root={game.install_path} onClose={closeFiles} />}
    </div>
  )
}
