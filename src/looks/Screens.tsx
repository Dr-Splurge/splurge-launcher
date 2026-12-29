// Which screen a path shows. A look provides screens by id; a Ports screen it lacks shows the old page inside its Frame.
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { matchPath } from 'react-router-dom'
import { useLook, type Look } from './look'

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
type Table = [path: string, id: ScreenId, old?: ComponentType][]
export const gameRoutes: Table = [
  ['/', 'home'], ['/library', 'library'], ['/favorites', 'library'], ['/collections', 'library'],
  ['/game/:id', 'game'], ['/unified/:id', 'storeGame'],
  ['/browse', 'browse'], ['/search', 'browse'], ['/all', 'browse'], ['/trending', 'browse'],
  ['/categories', 'browse'], ['/category/:slug', 'browse'],
  ['/mods', 'mods'], ['/downloads', 'downloads'], ['/settings', 'settings'],
]
export const portRoutes: Table = [
  ['/recomps/library', 'portLibrary'], ['/recomps/discover', 'discover'], ['/recomps/app/:slug', 'port'],
  ['/recomps/game/:slug', 'gameGroup'], ['/recomps/developer/:key', 'developer'], ['/recomps/mods', 'portMods'],
  ['/recomps/downloads', 'portDownloads'], ['/recomps/settings', 'portSettings'],
]

export function Screen({ id, old }: { id: ScreenId; old?: ComponentType }) {
  const S = useLookModule()?.screens[id] ?? old
  return S ? <S /> : null
}

// Old pages are drawn for a dark ground: the shell gives them theirs.
export function useIsOld(path: string) {
  const module = useLookModule()
  const route = [...gameRoutes, ...portRoutes].find(r => matchPath(r[0], path))
  return !!route?.[2] && !module?.screens[route[1]]
}
