// What the Mods place shows for ports: library entries with mods, or with places to get them.
import { hasMods, modSites } from '../../recomps/mods'
import { useStore } from '../../recomps/store'

export function usePortModsOverview() {
  const library = useStore(s => s.library)
  return library.filter(e => !e.hidden && (e.mods?.length || hasMods(e.app?.launcher)))
    .map(entry => ({ entry, installed: entry.mods?.length ?? 0, sites: modSites(entry.app?.launcher) }))
}
