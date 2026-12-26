// Recomps and Ports, main process: `recomps:<method>` calls and the `recomps:event` messages.
import { app, dialog, protocol, safeStorage, shell, type BrowserWindow } from 'electron'
import path from 'path'
import originalFs from 'original-fs'
import type { CatalogApp, Entry, RecompsApi, RecompsEvents, RecompsSettings } from '../../src/recomps/types'
import { createApi } from './api'
import { createArt } from './art'
import { createBrowse } from './browse'
import { createExtra } from './extra'
import { createFiles } from './files'
import { systemFolders, thisMachine } from './folders'
import { runWindows } from './runners'
import { createMods } from './mods'
import { createTracker } from './handover'
import { runners } from './runners'
import { createSystem } from './system'
import { createInstallerRun, type InstallerRun } from './installer-run'
import { computer, createInstaller } from './install'
import { createKept } from './kept'
import { createMusic, SCHEME } from './media'
import { createPortSettings } from './portsettings'
import { appFromLink, inSaveLocation, isHttpUrl, looksLikeUserData, offered, pickAsset, safeName, updateAvailable, type Offers } from './logic'
import { createMeta } from './meta'
import { createPlayer } from './play'
import { createPlaylists } from './playlists'
import { createSavesWire } from './saves-wire'
import { createStore } from './store'
import { extract } from '../installer'
import { inGameMode, isLinux } from '../launch'
import { createOwn } from './own'
import { createSetupWire, type SetupWire } from './setup-wire'
import { createSources } from './sources'
import { createTokens } from './tokens'

interface Options {
  handle: (channel: string, fn: (event: any, ...args: any[]) => any) => void
  window: () => BrowserWindow | null
  headless?: boolean // started just to play one app: no update checks until startChecks()
}

export function registerRecomps({ handle, window, headless }: Options) {
  const dir = path.join(app.getPath('userData'), 'recomps')
  const headers = { 'User-Agent': `SplurgeLauncher/${app.getVersion()}`, 'X-Quiver-Client': `splurge-launcher/${app.getVersion()}` }
  const api = createApi(path.join(dir, 'cache'), headers)
  const store = createStore(dir, path.join(app.getPath('home'), 'Splurge Recomps'))
  const files = createFiles(originalFs, path.join(dir, 'manifests'), (rel, launcher) => looksLikeUserData(rel) || inSaveLocation(rel, launcher))

  const send = <E extends keyof RecompsEvents>(name: E, data: RecompsEvents[E]) => {
    const w = window()
    if (w && !w.isDestroyed()) w.webContents.send('recomps:event', name, data)
  }
  const browser = createBrowse(originalFs, { win: !isLinux, home: app.getPath('home') })
  const view = (e: Entry): Entry => ({ ...e, running: player.isRunning(e.key), missing: own.missing(e) })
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

  const saves = createSavesWire({ dir, store, files, window, taken: browser.taken, changed, need: key => need(key), idle: entry => idle(entry), isRunning: key => player.isRunning(key) })
  const tokens = createTokens(path.join(dir, 'tokens.json'), safeStorage)
  const sources = createSources({ cacheDir: path.join(dir, 'cache', 'sources'), token: tokens.get })
  let setup: SetupWire
  // The port file's own values go in after the saves were synced, which may have brought an older settings file.
  const playing = {
    ...saves,
    beforePlay: async (key: string) => {
      const ok = await saves.beforePlay(key)
      const entry = store.get(key)
      if (ok && entry) await ports.prepare(entry).catch(e => console.error('recomps port settings', key, e))
      return ok
    },
  }
  const player = createPlayer(files, store.get, changed, key => installer.changing(key), playing, // Starting also passes the port's command line settings the user changed.
    () => ({ ...setup, launch: async e => { const x = await setup.launch(e); return x && { ...x, args: [...x.args, ...await ports.args(e)] } } }), path.join(dir, 'logs'), n => send('notice', n))
  const kept = createKept(store.settings)
  let setups: InstallerRun
  const consoleName = async (id: string) => {
    try { return (await api.facets()).data.consoles.find(c => c.id === id)?.name ?? id.toUpperCase() } catch { return id.toUpperCase() }
  }
  const installer = createInstaller({ api, store, files, sources, kept, headers, consoleName,
    setups: { hold: (...a) => setups.hold(...a), drop: e => setups.drop(e) }, isRunning: player.isRunning, programs: player.findPrograms, changed, jobsChanged, beforeUpdate: key => saves.before(key, 'update'), installed: (e, previous) => setup.installed(e, previous) })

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

  // The system's chooser.
  async function choose(kind: 'file' | 'folder' | 'program') {
    const r = browser.taken(kind === 'folder' ? 'folder' : 'file') ?? await dialog.showOpenDialog(window()!, {
      properties: kind === 'folder' ? ['openDirectory', 'createDirectory'] : ['openFile'],
      filters: kind === 'program' && !isLinux ? [{ name: 'Programs', extensions: ['exe'] }] : undefined,
    })
    return r.canceled ? null : r.filePaths[0] ?? null
  }
  setup = createSetupWire({
    fs: originalFs, dir, api, store, files, choose, need, changed, isRunning: player.isRunning, programs: player.findPrograms,
    lock: installer.lock, changing: installer.changing, usual: [app.getPath('downloads')], unpack: (a, to) => extract(a, to, ''),
    roots: e => systemFolders(thisMachine(app, isLinux), e).roots,
    runWindows: isLinux ? runWindows : undefined,
  })
  const own = createOwn({ fs: originalFs, api, store, files, sources, tokens, computer, choose, installer, isRunning: player.isRunning, need, changed, view,
    keepOut: (['home', 'documents', 'desktop', 'downloads', 'userData'] as const).map(n => app.getPath(n)) })

  setups = createInstallerRun({ fs: originalFs, need, idle, changed, picked: own.picked, openPath: p => shell.openPath(p) })

  const extra = createExtra(path.join(dir, 'cache'), headers)
  const playlists = createPlaylists({
    dir, store, extra, libraryChanged: changed, send: list => send('playlists', list),
    add: async slug => installer.newEntry((await api.app(slug)).data.entry).key,
  })
  const art = createArt({ dir, api, extra, headers, window, taken: browser.taken, need, changed })

  const mods = createMods({ dir, fs: originalFs, files, headers, need, idle, changed, lock: installer.lock, extract: (a, to) => extract(a, to, '') })
  const system = createSystem({ dir, defaultRunner: () => store.settings.runner, headers, need, changed, isRunning: player.isRunning, programs: player.programs, portArgs: e => ports.args(e), convert: art.convert })

  const ports = createPortSettings({
    need, idle, changed,
    setupText: async slug => (await api.setupFile(slug)).data,
    dirs: e => { const roots = systemFolders(thisMachine(app, isLinux), e).roots; return { install: e.installed!.dir, data: path.join(dir, 'portdata', e.key), config: roots.config, local: roots.localData } },
    names: e => [e.app?.name, e.app?.projectName, e.app?.launcher?.folderName].filter(Boolean) as string[],
  })
  const music = createMusic(() => store.settings.musicDir)
  protocol.handle(SCHEME, music.serve)

  async function checkUpdates() {
    await own.checkUpdates()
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
      if (store.get(e.key) !== e || !e.installed || e.program || !e.update || (e.updateMode ?? store.settings.updateMode) !== 'auto' || e.skipVersion === e.update.version || player.isRunning(e.key) || installer.busy(e.key)) continue
      // Not confirmed: anything that would need a yes is left for the user.
      await installer.install(e.app!.slug, { releaseId: e.update.releaseId })
    }
  }

  const methods: { [K in keyof RecompsApi]: (...args: any[]) => ReturnType<RecompsApi[K]> | Awaited<ReturnType<RecompsApi[K]>> } = {
    apps: (q, old) => api.apps(q && typeof q === 'object' ? q : {}, old === true),
    games: search => api.games(search),
    facets: () => api.facets(),
    app: slug => api.app(slug),
    readme: slug => { const e = own.sourced(slug); return e ? own.readme(e) : api.readme(slug) },
    releases: (slug, cursor) => { const e = own.sourced(slug); return e ? own.releases(e) : api.releases(slug, cursor) },
    reviews: (slug, cursor) => api.reviews(slug, cursor),

    game: extra.game,
    developer: extra.developer,
    ...playlists.methods,
    ...saves.methods,
    ...art.methods,
    ...mods.methods,
    ...system.methods,
    stopApp: key => player.stop(need(key).key),
    ...createMeta({ store, installer, isRunning: player.isRunning, need, changed, tagRenamed: playlists.renameTag }),

    ...own.methods,
    ...setup.methods,
    ...ports.methods,
    ...setups.methods,

    async nativeBuild(key) {
      const entry = need(key)
      if (!isLinux || entry.kind !== 'catalog' || !entry.app || entry.installed?.assetOs !== 'windows') return null
      const { release } = await installer.findRelease(entry.app.slug, entry.app.launcher, installer.choices(entry))
      if (!release) return null
      const pick = pickAsset(release, entry.app.launcher, computer)
      const assets = 'asset' in pick ? [pick.asset] : 'choose' in pick ? pick.choose : []
      return assets.some(a => a.os === 'linux') ? { version: release.version } : null
    },
    async keptDownloads() { return kept.info() },
    async clearKeptDownloads() { kept.clear() },
    music: () => music.list(),
    async resetSettings() {
      store.reset()
      store.save()
      return { ...store.settings }
    },
    async recovered() { return store.recovered },
    async shell() { return { gameMode: inGameMode, tv: process.argv.includes('--tv-mode'), fullscreen: !!window()?.isFullScreen() } },
    async setFullscreen(on) { window()?.setFullScreen(on === true) },
    async appFromLink(link) { return appFromLink(link) },

    library,
    async add(slug) {
      const entry = installer.newEntry((await api.app(slug)).data.entry)
      changed()
      return view(entry)
    },
    async remove(key) {
      const entry = need(key)
      idle(entry)
      // A program or folder of the user's own only leaves the list; its files stay.
      const theirs = entry.kind === 'local' || entry.kind === 'folder' || !!entry.program
      if (entry.installed && !theirs) throw new Error('Uninstall it first.')
      setups.drop(entry)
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
      dir: typeof opts?.dir === 'string' ? opts.dir : undefined,
    }),
    async uninstallInfo(key) {
      const entry = need(key)
      if (!entry.installed) throw new Error("This app isn't installed.")
      const { bytes, keep } = await files.plan(entry.key)
      return { dir: entry.installed.dir, bytes, saves: keep }
    },
    async uninstall(key, keepFiles) {
      const entry = need(key)
      idle(entry)
      if (!entry.installed) return
      if (entry.kind === 'local' || entry.kind === 'folder') throw new Error('Remove it from the list instead; its files stay where they are.')
      if (entry.program) throw new Error('Its own installer set it up: uninstall it in Windows Settings (Apps), then remove it from your library.')
      // Keeping every file only forgets the install: the folder then shows under "Found on this PC".
      if (keepFiles !== true) setup.removeMarkers(entry)
      const unlock = installer.lock(entry.key)
      try {
        if (keepFiles === true) files.forget(entry.key)
        else {
          await saves.before(entry.key, 'uninstall')
          await files.uninstall(entry.key)
        }
        delete entry.installed
        delete entry.update
        delete entry.withdrawn
        changed()
      } finally {
        unlock()
      }
    },
    play: (key, admin) => player.play(need(key).key, admin === true),
    async appFiles(key) { return player.appFiles(need(key).key) },
    async programs(key) { return player.programs(need(key).key) },
    async setProgram(key, exe) {
      const entry = need(key)
      if (!entry.installed) throw new Error("This app isn't installed.")
      if (exe !== null && !player.programs(entry.key).includes(exe) && !player.appFiles(entry.key).includes(exe)) throw new Error("That program isn't in the app's folder.")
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
      for (const k of ['easySetup', 'portableMarkers', 'setupDone'] as const) if (typeof patch?.[k] === 'boolean') s[k] = patch[k]!
      if (patch?.extraAppsDirs !== undefined) {
        const list = patch.extraAppsDirs
        if (!Array.isArray(list) || list.length > 20 || !list.every(d => typeof d === 'string' && path.isAbsolute(d) && path.parse(d).root !== path.resolve(d))) throw new Error('Pick folders (not whole drives).')
        s.extraAppsDirs = list.map(d => path.resolve(d))
      }
      if (patch?.romFolders !== undefined) {
        const list = patch.romFolders
        if (!Array.isArray(list) || list.length > 100 || !list.every(f => typeof f?.path === 'string' && path.isAbsolute(f.path))) throw new Error('Those game file folders are not valid.')
        s.romFolders = list.map(f => ({ path: path.resolve(f.path), ...(typeof f.console === 'string' && f.console ? { console: f.console.slice(0, 60) } : {}) }))
      }
      if (patch?.ui !== undefined) {
        const json = JSON.stringify(patch.ui)
        if (!json?.startsWith('{') || Buffer.byteLength(json) > 200 * 1024) throw new Error("Those window settings can't be saved (200 KB at most).")
        s.ui = JSON.parse(json)
      }
      if (patch?.runner !== undefined) {
        if (patch.runner !== null && !runners().some(r => r.path === patch.runner)) throw new Error("That Proton or Wine isn't installed.")
        s.runner = patch.runner
      }
      if (typeof patch?.backups === 'boolean') s.backups = patch.backups
      if (Number.isInteger(patch?.keepBackups)) s.keepBackups = Math.min(Math.max(patch.keepBackups!, 1), 100)
      if (patch?.syncDir !== undefined) {
        const to = patch.syncDir
        if (to !== null && (typeof to !== 'string' || !path.isAbsolute(to) || path.parse(to).root === path.resolve(to))) throw new Error('Pick a folder (not a whole drive).')
        s.syncDir = to && path.resolve(to)
      }
      if (patch?.consoleFolders === 'off' || patch?.consoleFolders === 'short' || patch?.consoleFolders === 'full') s.consoleFolders = patch.consoleFolders
      if (typeof patch?.keepDownloads === 'boolean') s.keepDownloads = patch.keepDownloads
      if (Number.isInteger(patch?.keepDownloadsGb)) { s.keepDownloadsGb = Math.min(Math.max(patch.keepDownloadsGb!, 1), 2000); kept.prune() }
      if (patch?.musicDir !== undefined) {
        const to = patch.musicDir
        if (to !== null && (typeof to !== 'string' || !path.isAbsolute(to) || path.parse(to).root === path.resolve(to))) throw new Error('Pick a folder (not a whole drive).')
        s.musicDir = to && path.resolve(to)
        music.forget()
      }
      store.save()
      return { ...s }
    },
    async pickFolder() {
      const r = browser.taken('folder') ?? await dialog.showOpenDialog(window()!, { properties: ['openDirectory', 'createDirectory'] })
      return r.canceled ? null : r.filePaths[0] ?? null
    },
    async browse(at, extensions, hidden) { return browser.browse(at, extensions, hidden) },
    async browsePick(chosen) { browser.pick(chosen) },
    async openLink(url) {
      if (!isHttpUrl(url)) throw new Error('Only web links can be opened.')
      await shell.openExternal(url)
    },
  }
  for (const [name, fn] of Object.entries(methods)) handle(`recomps:${name}`, (_, ...args) => (fn as (...a: any[]) => any)(...args))

  const check = () => checkUpdates().catch(e => console.error('recomps update check', e))
  let checking = false
  function startChecks() {
    if (checking) return
    checking = true
    system.flush()
    setTimeout(check, 5000)
    setInterval(check, 6 * 60 * 60 * 1000)
  }
  if (!headless) startChecks()
  // Saves being written or put back get a few seconds; a restore cut off after that is undone on the next start.
  let waited = false
  app.on('before-quit', event => {
    player.flush()
    try { store.save() } catch {}
    if (waited || !saves.busy()) return
    event.preventDefault()
    waited = true
    Promise.race([saves.drain(), new Promise(done => setTimeout(done, 5000))]).then(() => app.quit())
  })

  const opens = createTracker()
  async function openOne(key: string) {
    const entry = store.get(key)
    const result = entry ? await player.play(key) : null
    if (result?.ok) return { ok: true as const, closed: player.closed(key).then(() => saves.settled(key)) }
    if (result?.reason === 'error') setTimeout(() => send('notice', { key, message: result.message }), 2000)
    return { ok: false as const, route: entry?.app ? `/recomps/app/${entry.app.slug}` : '/recomps/library' }
  }

  return {
    startChecks,
    // Resolves when every app opened this way has closed and had its saves dealt with.
    allClosed: opens.idle,
    // For `--recomp <key>`. `route`: the page to show when it couldn't just start.
    open(key: string) {
      const result = openOne(key)
      opens.add(result.then(r => r.ok ? r.closed : undefined))
      return result
    },
  }
}
