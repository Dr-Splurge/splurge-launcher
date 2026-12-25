// Saves and sync: the window's calls, and the backups made around playing, updating and uninstalling.
import { app, dialog, type BrowserWindow } from 'electron'
import fs from 'original-fs'
import path from 'path'
import { isLinux } from '../launch'
import type { Entry, RecompsApi, SaveState } from '../../src/recomps/types'
import type { Files } from './files'
import { allowed, createSaves, places, suggest, within, type Ctx } from './saves'
import type { Store } from './store'

interface Deps {
  dir: string // <userData>/recomps
  store: Store; files: Files
  need: (key: unknown) => Entry
  idle: (entry: Entry) => void // throws while the app is running or downloading
  isRunning: (key: string) => boolean
  window: () => BrowserWindow | null
  changed: () => void
}

export function createSavesWire(d: Deps) {
  const backupDir = path.join(d.dir, 'backups')
  const saves = createSaves(backupDir)
  const notes = new Map<string, string>() // the last thing worth telling about an app's saves

  // One thing at a time per app.
  const queues = new Map<string, Promise<unknown>>()
  function locked<T>(key: string, job: () => Promise<T>): Promise<T> {
    const next = (queues.get(key) ?? Promise.resolve()).then(job, job)
    queues.set(key, next.catch(() => {}))
    return next
  }

  // Folders as a Windows program sees them, for a home folder laid out like a Windows one.
  const windowsFolders = (home: string, roaming: string, local: string, documents: string) => ({
    roots: { data: roaming, config: roaming, localData: local, documents, home },
    likely: [documents, path.join(documents, 'My Games'), path.join(home, 'Saved Games'), roaming, local, path.join(path.dirname(local), 'LocalLow')],
  })

  function folders(entry: Entry) {
    const home = app.getPath('home')
    const documents = app.getPath('documents')
    const windowsBuild = !isLinux || entry.installed?.assetOs === 'windows'
    let mine
    if (!isLinux) mine = windowsFolders(home, app.getPath('appData'), process.env.LOCALAPPDATA || path.join(home, 'AppData/Local'), documents)
    else if (windowsBuild) {
      // Inside the Proton prefix the app runs in (see runWithProton).
      const user = path.join(entry.prefix || path.join(app.getPath('userData'), 'prefixes', `recomps-${entry.key}`), 'pfx/drive_c/users/steamuser')
      mine = windowsFolders(user, path.join(user, 'AppData/Roaming'), path.join(user, 'AppData/Local'), path.join(user, 'Documents'))
    } else {
      const config = process.env.XDG_CONFIG_HOME || path.join(home, '.config')
      const data = process.env.XDG_DATA_HOME || path.join(home, '.local/share')
      mine = { roots: { data, config, localData: data, documents, home }, likely: [documents, config, data] }
    }
    const shared = [
      ...Object.values(mine.roots), ...mine.likely, path.dirname(mine.roots.data), home, documents, app.getPath('desktop'), app.getPath('downloads'),
      ...isLinux ? ['.config', '.local', '.local/share', '.var', '.var/app'].map(p => path.join(home, p)) : [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramData].filter(Boolean) as string[],
    ]
    return { ...mine, shared, os: windowsBuild ? 'windows' as const : 'linux' as const }
  }

  function context(entry: Entry): Ctx & { likely: string[] } {
    const manifest = d.files.manifest(entry.key)
    const info = manifest?.launcher?.saves ?? entry.app?.launcher?.saves
    const { roots, likely, shared, os } = folders(entry)
    const dir = entry.installed?.dir ?? manifest?.dir
    const userData = app.getPath('userData')
    // The launcher's own data is off limits, except the Proton prefixes.
    let banned: string[] = []
    try { banned = fs.readdirSync(userData).filter(n => n !== 'prefixes').map(n => path.join(userData, n)) } catch {}
    return {
      key: entry.key, version: entry.installed?.version, os, crossPlatform: info?.crossPlatform, likely,
      roots: dir ? { ...roots, app: dir } : roots,
      shared: [...shared, userData, d.store.settings.appsDir],
      banned: [d.dir, ...banned, ...(isLinux ? ['/etc', '/usr'] : [process.env.SystemRoot || 'C:\\Windows'])],
      locations: Array.isArray(info?.locations) ? info.locations : [],
      user: entry.savePlaces ?? [],
      release: manifest?.files ?? {},
      keep: d.store.settings.keepBackups,
      syncDir: entry.savesOff ? null : d.store.settings.syncDir,
    }
  }

  // Suggestions, and which approved places came from them.
  const foundFile = (key: string) => path.join(backupDir, key, 'found.json')
  function readFound(key: string): { suggestions: string[]; approved: string[] } {
    try {
      const f = JSON.parse(fs.readFileSync(foundFile(key), 'utf8'))
      return { suggestions: [...f.suggestions], approved: [...f.approved] }
    } catch { return { suggestions: [], approved: [] } }
  }
  function writeFound(key: string, data: ReturnType<typeof readFound>) {
    fs.mkdirSync(path.dirname(foundFile(key)), { recursive: true })
    fs.writeFileSync(foundFile(key), JSON.stringify(data))
  }

  function addPlace(entry: Entry, place: string) {
    if (!allowed(context(entry), place)) throw new Error("That folder can't be used: many programs share it, or it holds private files. Pick the app's own save folder.")
    if (!entry.savePlaces?.includes(place)) entry.savePlaces = [...entry.savePlaces ?? [], place]
    d.changed()
  }

  const note = (key: string, text?: string) => { if (text) notes.set(key, text); else notes.delete(key) }
  const problem = (key: string, what: string, e: any) => {
    console.error('recomps saves', key, e)
    note(key, `${what} ${e.message}`)
  }

  async function state(entry: Entry): Promise<SaveState> {
    const ctx = context(entry)
    const found = readFound(entry.key)
    const list = places(ctx)
    let sync: Awaited<ReturnType<typeof saves.sync>> = { sync: 'off' }
    try { if (entry.installed) sync = await saves.sync(ctx) } catch (e) { problem(entry.key, "The sync folder couldn't be read.", e) }
    const warning = [sync.warning, notes.get(entry.key)].filter(Boolean).join(' ')
    return {
      known: list.length > 0,
      places: list.map(p => ({ path: p.path, exists: p.exists, from: p.from === 'user' && found.approved.includes(p.path) ? 'found' as const : p.from })),
      suggestions: found.suggestions.filter(s => fs.existsSync(s) && allowed(ctx, s) && !list.some(p => within(p.path, s))),
      backups: saves.backups(ctx),
      sync: sync.sync,
      theirs: sync.theirs && sync.theirs.computer !== saves.computer() ? saves.view(sync.theirs, 'sync') : undefined,
      warning: warning || undefined,
    }
  }

  const methods: { [K in 'saves' | 'backupNow' | 'restoreBackup' | 'deleteBackup' | 'pickSavePlace' | 'approveSavePlace' | 'removeSavePlace' | 'setSavesOff' | 'resolveSync']: (...args: any[]) => ReturnType<RecompsApi[K]> } = {
    saves: key => { const e = d.need(key); return locked(e.key, () => state(e)) },
    backupNow: key => {
      const e = d.need(key)
      return locked(e.key, async () => {
        const r = await saves.backup(context(e), 'manual')
        note(e.key, r.warning)
        return r.made
      })
    },
    restoreBackup: (key, id) => {
      const e = d.need(key)
      return locked(e.key, async () => {
        d.idle(e)
        const r = await saves.restore(context(e), String(id))
        note(e.key, r.warning)
        return { replaced: r.replaced }
      })
    },
    deleteBackup: (key, id) => { const e = d.need(key); return locked(e.key, async () => saves.remove(context(e), String(id))) },
    async pickSavePlace(key) {
      const e = d.need(key)
      const r = await dialog.showOpenDialog(d.window()!, { properties: ['openDirectory'], defaultPath: e.installed?.dir })
      if (r.canceled || !r.filePaths[0]) return null
      addPlace(e, path.resolve(r.filePaths[0]))
      return r.filePaths[0]
    },
    async approveSavePlace(key, place) {
      const e = d.need(key)
      const found = readFound(e.key)
      if (!found.suggestions.includes(place)) throw new Error("That folder wasn't suggested.")
      addPlace(e, place)
      writeFound(e.key, { suggestions: found.suggestions.filter(s => s !== place), approved: [...found.approved, place] })
    },
    async removeSavePlace(key, place) {
      const e = d.need(key)
      e.savePlaces = e.savePlaces?.filter(p => p !== place)
      d.changed()
    },
    async setSavesOff(key, off) {
      d.need(key).savesOff = off === true || undefined
      d.changed()
    },
    resolveSync: (key, take) => {
      const e = d.need(key)
      if (take !== 'ours' && take !== 'theirs') throw new Error('Pick which saves to keep.')
      return locked(e.key, async () => {
        d.idle(e)
        note(e.key, await saves.resolve(context(e), take) || undefined)
      })
    },
  }

  return {
    methods,
    // false: the user has to choose between two sets of saves. Trouble with the sync folder never stops play.
    beforePlay(key: string): Promise<boolean> {
      const e = d.store.get(key)
      // Queued even without a sync folder, so the app never starts in the middle of a restore.
      return locked(key, async () => {
        if (!e || e.savesOff || !d.store.settings.syncDir) return true
        try {
          const r = await saves.beforePlay(context(e))
          note(key, r.warning)
          return !r.differ
        } catch (err) {
          problem(key, "Your saves couldn't be synced.", err)
          return true
        }
      })
    },
    // `since`: when it was started. Never throws: closing an app must not depend on this.
    afterPlay(key: string, since: number) {
      const e = d.store.get(key)
      if (!e || e.savesOff) return
      locked(key, async () => {
        try {
          const ctx = context(e)
          if (d.store.settings.backups) note(key, (await saves.backup(ctx, 'played')).warning)
          if ((await saves.sync(ctx)).sync === 'ours-newer') await saves.push(ctx)
          if (!places(ctx).some(p => p.exists)) {
            const found = readFound(key)
            const more = suggest(ctx, since, e.app?.name ?? e.name, ctx.likely).filter(s => !found.suggestions.includes(s))
            if (more.length) writeFound(key, { ...found, suggestions: [...more, ...found.suggestions].slice(0, 20) })
          }
        } catch (err) { problem(key, "Your saves couldn't be backed up.", err) }
        if (!d.isRunning(key)) d.changed() // the window reads the saves again
      })
    },
    // Before an update or uninstall changes the app's folder. A failure stops it.
    before(key: string, why: 'update' | 'uninstall') {
      const e = d.store.get(key)
      if (!e || e.savesOff || !d.store.settings.backups) return Promise.resolve()
      return locked(key, async () => {
        try {
          note(key, (await saves.backup(context(e), why)).warning)
        } catch (err: any) {
          console.error('recomps saves', key, err)
          throw new Error(`Your saves couldn't be backed up first, so nothing was changed. ${err.message}`)
        }
      })
    },
  }
}
