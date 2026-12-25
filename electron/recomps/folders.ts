// Where an entry's program finds the system folders. Saves, setup and the port file all go by this.
// The caller passes the machine's own folders, so tests can load this.
import path from 'node:path'
import type { Entry } from '../../src/recomps/types'

export interface Machine { linux: boolean; home: string; documents: string; appData: string; userData: string; env: Record<string, string | undefined> }
export const thisMachine = (app: { getPath(name: 'home' | 'documents' | 'appData' | 'userData'): string }, linux: boolean): Machine =>
  ({ linux, home: app.getPath('home'), documents: app.getPath('documents'), appData: app.getPath('appData'), userData: app.getPath('userData'), env: process.env })

// Folders as a Windows program sees them, for a home folder laid out like a Windows one.
const windows = (home: string, roaming: string, local: string, documents: string) => ({
  roots: { data: roaming, config: roaming, localData: local, documents, home },
  likely: [documents, path.join(documents, 'My Games'), path.join(home, 'Saved Games'), roaming, local, path.join(path.dirname(local), 'LocalLow')],
})

export function systemFolders(m: Machine, entry: Pick<Entry, 'key' | 'prefix' | 'program' | 'installed'>) {
  const windowsBuild = !m.linux || entry.installed?.assetOs === 'windows' || /\.exe$/i.test(entry.program ?? entry.installed?.exe ?? '')
  const os = windowsBuild ? 'windows' as const : 'linux' as const
  if (!m.linux) return { ...windows(m.home, m.appData, m.env.LOCALAPPDATA || path.join(m.home, 'AppData/Local'), m.documents), os }
  if (windowsBuild) {
    // Inside the prefix it runs in (see runWindows): a STEAM_COMPAT_DATA_PATH folder with pfx/ inside, for Wine too.
    const user = path.join(entry.prefix || path.join(m.userData, 'prefixes', `recomps-${entry.key}`), 'pfx/drive_c/users/steamuser')
    return { ...windows(user, path.join(user, 'AppData/Roaming'), path.join(user, 'AppData/Local'), path.join(user, 'Documents')), os }
  }
  const config = m.env.XDG_CONFIG_HOME || path.join(m.home, '.config')
  const data = m.env.XDG_DATA_HOME || path.join(m.home, '.local/share')
  return { roots: { data, config, localData: data, documents: m.documents, home: m.home }, likely: [m.documents, config, data], os }
}
