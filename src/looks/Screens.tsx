// Which screen a path shows. A look provides screens by id.
import type { ComponentType } from 'react'
import { loaded, useLook } from './look'

export type ScreenId =
  | 'home' | 'library' | 'game' | 'storeGame' | 'browse' | 'mods' | 'downloads' | 'settings'
  | 'portLibrary' | 'discover' | 'port' | 'gameGroup' | 'developer' | 'portMods' | 'portDownloads' | 'portSettings'

export type LookModule = {
  // Drawn twice, around the app's one <main>: nav and top bars before it, hints and bottom band after.
  Frame: ComponentType<{ at: 'before' | 'after' }>
  screens: Partial<Record<ScreenId, ComponentType>>
}

// Not React.lazy: look.ts switches only once the module is here, so nothing remounts to a blank.
export const useLookModule = () => loaded[useLook().look]

type Table = [path: string, id: ScreenId][]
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

export function Screen({ id }: { id: ScreenId }) {
  const S = useLookModule()?.screens[id]
  return S ? <S /> : null
}
