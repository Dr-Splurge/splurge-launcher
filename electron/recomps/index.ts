// Recomps and Ports, main process: `recomps:<method>` calls and the `recomps:event` messages.
import { app, dialog, shell, type BrowserWindow } from 'electron'
import path from 'path'
import originalFs from 'original-fs'
import type { CatalogApp, Entry, RecompsApi, RecompsEvents, RecompsSettings } from '../../src/recomps/types'
import { createApi } from './api'
import { createArt } from './art'
import { createExtra } from './extra'
import { createFiles } from './files'
import { createInstaller } from './install'
import { inSaveLocation, isHttpUrl, looksLikeUserData, offered, safeName, updateAvailable, type Offers } from './logic'
import { createMeta } from './meta'
import { createPlayer } from './play'
import { createPlaylists } from './playlists'
import { createStore } from './store'

interface Options {
  handle: (channel: string, fn: (event: any, ...args: any[]) => any) => void
  window: () => BrowserWindow | null
}

export function registerRecomps({ handle, window }: Options) {
  const dir = path.join(app.getPath('userData'), 'recomps')
  const headers = { 'User-Agent': `SplurgeLauncher/${app.getVersion()}`, 'X-Quiver-Client': `splurge-launcher/${app.getVersion()}` }
  const api = createApi(path.join(dir, 'cache'), headers)
  const store = createStore(dir, path.join(app.getPath('home'), 'Splurge Recomps'))
  const files = createFiles(originalFs, path.join(dir, 'manifests'), (rel, launcher) => looksLikeUserData(rel) || inSaveLocation(rel, launcher))

  const send = <E extends keyof RecompsEvents>(name: E, data: RecompsEvents[E]) => {
    const w = window()
    if (w && !w.isDestroyed()) w.webContents.send('recomps:event', name, data)
  }
  const view = (e: Entry): Entry => ({ ...e, running: player.isRunning(e.key) })
  const library = () => store.entries.map(view)
  function changed() {
    try { store.save() } catch (e) { console.error('recomps save', e) }
    send('library', library())
  }

  // At most about 4 job messages a second, and always the last one.
  let jobsTimer: ReturnType<typeof setTimeout> | null = null
  function jobsChanged() {
    jobsTimer ??= setTimeout(() => { jobsTimer = null; send('jobs', installer.jobs()) }, 250)
  }

  const player = createPlayer(files, store.get, changed, key => installer.changing(key))
  const installer = createInstaller({ api, store, files, headers, isRunning: player.isRunning, programs: player.findPrograms, changed, jobsChanged })

  // Tidying up after a cut-off run must never stop the app from starting.
  try {
    files.recover()
    installer.cleanUp()
  } catch (e) { console.error('recomps cleanup', e) }

  const need = (key: unknown) => {
    const entry = typeof key === 'string' ? store.get(key) : undefined
    if (!entry) throw new Error("That isn't in your library.")
    return entry
  }
  const idle = (entry: Entry) => {
    if (player.isRunning(entry.key)) throw new Error('Close the app first.')
    if (installer.busy(entry.key)) throw new Error('Wait for its download to finish, or cancel it.')
  }

  const extra = createExtra(path.join(dir, 'cache'), headers)
  const playlists = createPlaylists({
    dir, store, extra, libraryChanged: changed, send: list => send('playlists', list),
    add: async slug => installer.newEntry((await api.app(slug)).data.entry).key,
  })
  const art = createArt({ dir, api, extra, headers, window, need, changed })

  async function checkUpdates() {
    const installed = store.entries.filter(e => e.kind === 'catalog' && e.installed && e.app)
    if (!installed.length) return
    type Status = Offers & { withdrawn?: { version?: string; reason?: string }[] }
    const found = new Map<string, Status>()
    // A few apps are asked for one by one; more than that and the status list is politer.
    // An early-access install is always asked for by itself: that is where its withdrawal shows.
    const single = installed.length <= 5 ? installed : installed.filter(e => e.installed!.early)
    {
      for (const e of single) {
        try {
          const { data } = await api.app(e.app!.slug)
          e.app = data.entry
          found.set(e.key, { verified: data.entry.verified, verifiedPrerelease: data.entry.verifiedPrerelease, checking: data.checking, withdrawn: data.withdrawn })
        } catch (err) { console.error('recomps update check', e.app!.slug, err) }
      }
    }
    if (single.length < installed.length) {
      let cursor: string | undefined
      for (let i = 0; i < 100 && found.size < installed.length; i++) {
        const { data } = await api.releaseStatus(cursor)
        for (const s of data.items) {
          const key = safeName(s.catalogId || s.id)
          if (!found.has(key) && installed.some(e => e.key === key)) found.set(key, s)
        }
        if (data.isDone || !data.nextCursor) break
        cursor = data.nextCursor
      }
    }

    for (const e of installed) {
      const status = found.get(e.key)
      const have = e.installed
      if (!status || !have) continue
      const pulled = status.withdrawn?.find(w => w.version === have.version)
      if (pulled) e.withdrawn = pulled.reason || 'This version was withdrawn.'
      else delete e.withdrawn
      if (have.early && status.verified?.version === have.version) delete have.early
      const { timing, pre } = installer.choices(e)
      if (!offered(status, timing, pre).some(o => updateAvailable(have, o))) { delete e.update; continue }
      try {
        const { release } = await installer.findRelease(e.app!.slug, e.app!.launcher, { timing, pre })
        // It may have been uninstalled, removed or updated meanwhile.
        if (store.get(e.key) !== e || e.installed !== have) continue
        if (release && release.releaseId !== have.releaseId && updateAvailable(have, release)) e.update = { version: release.version, releaseId: release.releaseId }
        else delete e.update
      } catch (err) { console.error('recomps update check', e.app!.slug, err) }
    }
    changed()

    for (const e of installed) {
      if (store.get(e.key) !== e || !e.installed || !e.update || (e.updateMode ?? store.settings.updateMode) !== 'auto' || e.skipVersion === e.update.version || player.isRunning(e.key) || installer.busy(e.key)) continue
      // Not confirmed: anything that would need a yes is left for the user.
      await installer.install(e.app!.slug, { releaseId: e.update.releaseId })
    }
  }

  const methods: { [K in keyof RecompsApi]: (...args: any[]) => ReturnType<RecompsApi[K]> | Awaited<ReturnType<RecompsApi[K]>> } = {
    apps: q => api.apps(q && typeof q === 'object' ? q : {}),
    games: search => api.games(search),
    facets: () => api.facets(),
    app: slug => api.app(slug),
    readme: slug => api.readme(slug),
    releases: (slug, cursor) => api.releases(slug, cursor),
    reviews: (slug, cursor) => api.reviews(slug, cursor),

    game: extra.game,
    developer: extra.developer,
    ...playlists.methods,
    ...art.methods,
    ...createMeta({ store, installer, isRunning: player.isRunning, need, changed, tagRenamed: playlists.renameTag }),

    library,
    async add(slug) {
      const entry = installer.newEntry((await api.app(slug)).data.entry)
      changed()
      return view(entry)
    },
    async remove(key) {
      const entry = need(key)
      idle(entry)
      if (entry.installed) throw new Error('Uninstall it first.')
      store.remove(entry.key)
      playlists.drop(entry.key)
      art.drop(entry.key)
      changed()
    },
    async rename(key, name) {
      const clean = typeof name === 'string' ? name.trim().slice(0, 100) : ''
      if (!clean) throw new Error('Type a name.')
      need(key).name = clean
      changed()
    },
    async setEntry(key, patch) {
      const entry = need(key)
      if (!patch || typeof patch !== 'object') return
      if ('updateMode' in patch) entry.updateMode = ['auto', 'ask', 'pinned'].includes(patch.updateMode) ? patch.updateMode : undefined
      if ('skipVersion' in patch) entry.skipVersion = typeof patch.skipVersion === 'string' ? patch.skipVersion.slice(0, 200) : undefined
      if ('launchOptions' in patch) entry.launchOptions = typeof patch.launchOptions === 'string' ? patch.launchOptions.slice(0, 2000) : undefined
      changed()
    },
    install: (slug, opts) => installer.install(slug, {
      releaseId: typeof opts?.releaseId === 'string' ? opts.releaseId : undefined,
      assetId: typeof opts?.assetId === 'string' ? opts.assetId : undefined,
      confirmed: opts?.confirmed === true,
    }),
    async uninstallInfo(key) {
      const entry = need(key)
      if (!entry.installed) throw new Error("This app isn't installed.")
      const { bytes, keep } = await files.plan(entry.key)
      return { dir: entry.installed.dir, bytes, saves: keep }
    },
    async uninstall(key) {
      const entry = need(key)
      idle(entry)
      if (!entry.installed) return
      const unlock = installer.lock(entry.key)
      try {
        await files.uninstall(entry.key)
        delete entry.installed
        delete entry.update
        delete entry.withdrawn
        changed()
      } finally {
        unlock()
      }
    },
    play: key => player.play(need(key).key),
    async programs(key) { return player.programs(need(key).key) },
    async setProgram(key, exe) {
      const entry = need(key)
      if (!entry.installed) throw new Error("This app isn't installed.")
      if (exe !== null && !player.programs(entry.key).includes(exe)) throw new Error("That program isn't in the app's folder.")
      entry.installed.exe = exe
      changed()
    },
    async openFolder(key) {
      const folder = need(key).installed?.dir
      if (!folder || !originalFs.existsSync(folder) || !originalFs.statSync(folder).isDirectory()) throw new Error("Its folder can't be found.")
      const problem = await shell.openPath(folder)
      if (problem) throw new Error(problem)
    },
    checkUpdates,

    async jobs() { return installer.jobs() },
    async cancelJob(id) { installer.cancel(id) },
    retryJob: id => installer.retry(id),
    async clearJobs() { installer.clear() },

    async settings() { return { ...store.settings } },
    async setSettings(patch: Partial<RecompsSettings>) {
      const s = store.settings
      if (patch?.appsDir !== undefined) {
        const to = patch.appsDir
        if (typeof to !== 'string' || !path.isAbsolute(to) || path.parse(to).root === path.resolve(to)) throw new Error('Pick a folder (not a whole drive).')
        s.appsDir = path.resolve(to)
      }
      if (patch?.updateMode === 'auto' || patch?.updateMode === 'ask') s.updateMode = patch.updateMode
      if (Number.isInteger(patch?.maxDownloads)) s.maxDownloads = Math.min(Math.max(patch.maxDownloads!, 1), 10)
      if (patch?.timing === 'wait' || patch?.timing === 'early') s.timing = patch.timing
      if (typeof patch?.prereleases === 'boolean') s.prereleases = patch.prereleases
      if (patch?.ui !== undefined) {
        const json = JSON.stringify(patch.ui)
        if (!json?.startsWith('{') || Buffer.byteLength(json) > 200 * 1024) throw new Error("Those window settings can't be saved (200 KB at most).")
        s.ui = JSON.parse(json)
      }
      store.save()
      return { ...s }
    },
    async pickFolder() {
      const r = await dialog.showOpenDialog(window()!, { properties: ['openDirectory', 'createDirectory'] })
      return r.canceled ? null : r.filePaths[0] ?? null
    },
    async openLink(url) {
      if (!isHttpUrl(url)) throw new Error('Only web links can be opened.')
      await shell.openExternal(url)
    },
  }
  for (const [name, fn] of Object.entries(methods)) handle(`recomps:${name}`, (_, ...args) => (fn as (...a: any[]) => any)(...args))

  const check = () => checkUpdates().catch(e => console.error('recomps update check', e))
  setTimeout(check, 5000)
  setInterval(check, 6 * 60 * 60 * 1000)
  app.on('before-quit', () => {
    player.flush()
    try { store.save() } catch {}
  })
}
