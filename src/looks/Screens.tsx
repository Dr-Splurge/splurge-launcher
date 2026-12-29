// Which screen a path shows. A look provides screens by id; until it has one, the old page shows inside its Frame.
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { Link, matchPath } from 'react-router-dom'
import { useLook, type Look } from './look'
import { Library } from '../pages/Library'
import { Search } from '../pages/Search'
import { Downloads } from '../pages/Downloads'
import { Settings } from '../pages/Settings'
import { GameDetail } from '../pages/GameDetail'
import Home from '../pages/Home'
import Categories from '../pages/Categories'
import UnifiedGameDetail from '../pages/UnifiedGameDetail'
import AllGames from '../pages/AllGames'
import Trending from '../pages/Trending'
import Mods from '../pages/Mods'
import Favorites from '../pages/Favorites'
import Collections from '../pages/Collections'
import { Library as PortLibrary } from '../recomps/pages/Library'
import { Discover } from '../recomps/pages/Discover'
import { AppPage } from '../recomps/pages/AppPage'
import { GamePage } from '../recomps/pages/GamePage'
import { DeveloperPage } from '../recomps/pages/DeveloperPage'
import { Downloads as PortDownloads } from '../recomps/pages/Downloads'
import { Settings as PortSettings } from '../recomps/pages/Settings'
import { usePortModsOverview } from '../core/ports/mods'

export type ScreenId =
  | 'home' | 'library' | 'game' | 'storeGame' | 'browse' | 'mods' | 'downloads' | 'settings'
  | 'portLibrary' | 'discover' | 'port' | 'gameGroup' | 'developer' | 'portMods' | 'portDownloads' | 'portSettings'

export type LookModule = {
  // Drawn twice, around the app's one <main>: nav and top bars before it, hints and bottom band after.
  Frame: ComponentType<{ at: 'before' | 'after' }>
  screens: Partial<Record<ScreenId, ComponentType>>
}

// Not React.lazy: the module in hand stays on screen until the next one is here, so nothing remounts to a blank.
const loaders: Record<Look['look'], () => Promise<LookModule>> = { daylight: () => import('./daylight'), hattrick: () => import('./hattrick') }
const loaded: Partial<Record<Look['look'], LookModule>> = {}
export const loadLook = async (look: Look['look']) => (loaded[look] ??= await loaders[look]())

export function useLookModule() {
  const { look } = useLook()
  const [, again] = useState(0)
  const last = useRef(loaded[look])
  useEffect(() => { if (!loaded[look]) loadLook(look).then(() => again(n => n + 1), e => console.error(e)) }, [look])
  return (last.current = loaded[look] ?? last.current)
}

// Ports' Mods place has no old page.
function PortModsList() {
  const rows = usePortModsOverview()
  return (
    <>
      <h1 className="text-2xl font-bold mb-3">Mods</h1>
      {rows.length === 0 && <p>No app in your library has mods.</p>}
      {rows.map(({ entry, installed }) => (
        <Link key={entry.key} to={`/recomps/app/${entry.app?.slug ?? entry.key}`} className="flex items-center gap-3 rounded-lg bg-white/5 hover:bg-white/10 px-4 py-3 mb-2">
          <span className="flex-1 min-w-0 truncate">{entry.name}</span>
          <span className="text-sm text-muted">{installed} installed</span>
        </Link>
      ))}
    </>
  )
}

type Table = [path: string, id: ScreenId, old: ComponentType][]
export const gameRoutes: Table = [
  ['/', 'home', Home], ['/library', 'library', Library], ['/favorites', 'library', Favorites], ['/collections', 'library', Collections],
  ['/game/:id', 'game', GameDetail], ['/unified/:id', 'storeGame', UnifiedGameDetail],
  ['/browse', 'browse', AllGames], ['/search', 'browse', Search], ['/all', 'browse', AllGames], ['/trending', 'browse', Trending],
  ['/categories', 'browse', Categories], ['/category/:slug', 'browse', Categories],
  ['/mods', 'mods', Mods], ['/downloads', 'downloads', Downloads], ['/settings', 'settings', Settings],
]
export const portRoutes: Table = [
  ['/recomps/library', 'portLibrary', PortLibrary], ['/recomps/discover', 'discover', Discover], ['/recomps/app/:slug', 'port', AppPage],
  ['/recomps/game/:slug', 'gameGroup', GamePage], ['/recomps/developer/:key', 'developer', DeveloperPage], ['/recomps/mods', 'portMods', PortModsList],
  ['/recomps/downloads', 'portDownloads', PortDownloads], ['/recomps/settings', 'portSettings', PortSettings],
]

export function Screen({ id, old: Old }: { id: ScreenId; old: ComponentType }) {
  const S = useLookModule()?.screens[id] ?? Old
  return <S />
}

// Old pages are drawn for a dark ground: the shell gives them theirs.
export function useIsOld(path: string) {
  const module = useLookModule()
  const route = [...gameRoutes, ...portRoutes].find(r => matchPath(r[0], path))
  return !!route && !module?.screens[route[1]]
}
