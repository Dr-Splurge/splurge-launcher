import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useStoreGame } from '../../core/useStoreGame'
import { useFavorites } from '../../hooks/useFavorites'
import { AboutGame, CollectionMenu, DownloadState, GameMods, Screenshots, Sources } from '../../panels/games'
import type { UnifiedGame } from '../../types'
import { Button, Empty, Skeleton } from '../../ui'
import { FavButton, Thumb } from './common'

export function StoreGame() {
  const state = useLocation().state as UnifiedGame | null
  const title = useSearchParams()[0].get('title')
  return <View key={title || state?.id} state={state} title={title} />
}

function View({ state, title }: { state: UnifiedGame | null; title: string | null }) {
  const navigate = useNavigate()
  const store = useStoreGame(state, title)
  const { isFav, toggle } = useFavorites()
  const { game, meta } = store
  const back = <Button kind="quiet" size="small" icon="back" className="dl-back" onClick={() => navigate(-1)}>Back</Button>

  if (store.finding) return <div className="dl-page dl-store">{back}<Skeleton shape="text" count={5} /></div>
  if (!game) return <div className="dl-page dl-store">{back}<Empty title="Game not found."><Button onClick={() => navigate('/')}>Go home</Button></Empty></div>

  const name = meta?.name || game.title
  return (
    <div className="dl-page dl-store">
      {back}
      <Thumb key={store.heroArt} title={name} url={store.heroArt} shape="wide" className="dl-art" />
      <h2 title={name}>{name}</h2>
      <p>{game.sources.length} {game.sources.length === 1 ? 'download source' : 'download sources'}</p>
      <div className="dl-actions">
        <DownloadState game={store} />
        <FavButton fav={isFav(game.title)} toggle={() => toggle({ title: game.title, cover_url: store.coverUrl, unified_id: game.id })} />
        <CollectionMenu game={{ title: game.title, cover_url: store.coverUrl, unified_id: game.id }} />
      </div>
      <Sources game={store} />
      <Screenshots urls={store.screenshots} />
      <AboutGame meta={meta} description={store.description} size={game.size} genres={store.genres} loading={store.loadingMeta} />
      <GameMods title={game.title} gameId={store.owned?.game.install_path ? store.owned.game.id : null} />
    </div>
  )
}
