import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Empty, IconButton, Spinner } from '../../ui'
import { useStoreGame } from '../../core/useStoreGame'
import { useFavorites } from '../../hooks/useFavorites'
import { AboutGame, CollectionMenu, DownloadState, GameMods, Screenshots, Sources } from '../../panels/games'
import type { UnifiedGame } from '../../types'
import { BackLink, Doors, Poster, type Door } from './Game'
import { ground } from './common'

export function StoreGame() {
  const { pathname } = useLocation()
  return <View key={pathname} />
}

function View() {
  const navigate = useNavigate()
  const location = useLocation()
  const store = useStoreGame(location.state as UnifiedGame | null, useSearchParams()[0].get('title'))
  const { game, finding, meta, loadingMeta, description, coverUrl, screenshots, genres, owned } = store
  const { isFav, toggle } = useFavorites()

  if (finding) return <div className="ht-screen" aria-busy="true"><BackLink /><p className="ht-wait"><Spinner /> Loading…</p></div>
  if (!game) return (
    <div className="ht-screen"><BackLink />
      <Empty title="Game not found.">
        <Button kind="main" onClick={() => navigate('/')}>Go home</Button>
      </Empty>
    </div>
  )

  const fav = isFav(game.title)
  const ref = { title: game.title, cover_url: coverUrl, unified_id: game.id }
  const sites = game.sources.map(s => s.site)
  const about = () => loadingMeta || meta || description || genres.length
    ? <AboutGame meta={meta} description={description} size={game.size} genres={genres} loading={loadingMeta} />
    : <p>Nothing is known about this game yet.</p>
  const doors: Door[] = [
    { id: 'about', label: 'About', note: genres[0] || 'Details and scores', icon: 'info', body: about },
    ...(screenshots.length ? [{ id: 'pictures', label: 'Pictures', note: `${screenshots.length} pictures`, icon: 'picture' as const, body: () => <Screenshots urls={screenshots} /> }] : []),
    { id: 'files', label: 'Files', note: `${sites.length} ${sites.length === 1 ? 'site' : 'sites'}`, icon: 'folder', body: () => <Sources game={store} /> },
    { id: 'mods', label: 'Mods', note: 'Find mods', icon: 'mods', body: () => <GameMods title={game.title} gameId={owned?.game.install_path ? owned.game.id : null} /> },
  ]

  return (
    <div className="ht-screen ht-game" style={ground(game.title)}>
      <BackLink />
      <Poster title={game.title} cover={coverUrl}
        facts={[meta?.released, genres.slice(0, 2).join(', '), `On ${sites.join(', ')}`]}
        actions={<>
          <DownloadState game={store} />
          <IconButton icon={fav ? 'heartFilled' : 'heart'} label="Favorite" aria-pressed={fav} onClick={() => toggle(ref)} />
          <CollectionMenu game={ref} />
        </>} />
      <Doors doors={doors} />
    </div>
  )
}
