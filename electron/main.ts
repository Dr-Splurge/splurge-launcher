import { app, BrowserWindow, dialog, ipcMain, protocol, session, shell } from 'electron'
import { spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { Database } from './database'
import { DownloadManager, listDrives, type GameInfo } from './download-manager'
import { ScraperRegistry } from './scrapers/registry'
import { getMetadata, batchGetCovers } from './metadata'
import { syncSteam } from './steam'
import { createGenericScraper } from './scrapers/generic'
import { fetchFmhy, FMHY_FALLBACK, type FmhySite } from './scrapers/fmhy'
import { Catalog } from './catalog'
import { Features, FEATURES } from './features'
import { Genres } from './genres'
import { enableAdblock } from './adblock'
import { launch, isLinux, onDeck, listProtons } from './launch'
import { ModManager, type ModQuery } from './mod-manager'
import { initUpdater } from './updater'
import { registerRecomps } from './recomps'
import { registerMediaScheme } from './recomps/media'
import { recompArg } from './recomps/shortcuts'
import { waitForHandover, writeHandover } from './recomps/handover'

registerMediaScheme(protocol) // before the app is ready

let mainWindow: BrowserWindow | null = null
let db: Database
let downloadManager: DownloadManager
let scraperRegistry: ScraperRegistry
let catalog: Catalog
let features: Features
let genres: Genres
let modManager: ModManager

// Every setting the app uses; the page can't store anything else.
const SETTING_KEYS = /^(download_path|max_concurrent_downloads|disabled_sites|custom_sites|fmhy_sites|fmhy_fetched|nexus_api_key|mods_auto_deps|mods_links|mods_ts_[a-z0-9]+)$/

function getDisabledSites(): Set<string> {
  try { return new Set(JSON.parse(db.getSettings().disabled_sites || '[]')) } catch { return new Set() }
}
function filteredCatalog() {
  const disabled = getDisabledSites()
  return disabled.size ? catalog.getAll().filter(g => !disabled.has(g.source_site)) : catalog.getAll()
}

const DIST = path.join(__dirname, '../dist')
const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    fullscreen: onDeck, // the Deck runs it full screen, with an Exit button in place of the window buttons
    backgroundColor: '#171026',
    show: onDeck, // elsewhere it appears once the page has painted in the chosen look
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      additionalArguments: onDeck ? ['--deck'] : [],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  if (!onDeck) {
    const win = mainWindow
    const reveal = () => win.show()
    const fallback = setTimeout(reveal, 3000) // a page that never paints still gets its window
    win.once('ready-to-show', reveal)
    // Shown once by any route: don't bring it back after it is hidden or minimised.
    const done = () => { clearTimeout(fallback); win.removeListener('ready-to-show', reveal) }
    win.once('show', done)
    win.once('closed', done)
  }
  // This window can start programs, so it only ever shows the app's own page.
  mainWindow.webContents.on('will-navigate', e => e.preventDefault())
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  if (VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(VITE_DEV_SERVER_URL)
  } else {
    mainWindow.loadFile(path.join(DIST, 'index.html'))
  }
}

// Steam Deck shortcuts start the app as `--launch <game id>`: just run that game, then quit.
const launchArg = process.argv.indexOf('--launch')
const launchId = launchArg > -1 ? process.argv[launchArg + 1] : null

// A website's "Mod Manager Download" link starts a second copy of the app: it hands the link over and quits.
const linkIn = (argv: string[]) => argv.find(a => /^(nxm|ror2mm):\/\//i.test(a))
const openModLink = (url: string) => {
  const send = (gameId: string | null, message: string) => mainWindow?.webContents.send('mods:status', { gameId, message, link: true })
  // Any website can open these links, so ask before putting a mod (which is a program) into a game.
  const ask = async (mod: string, game: string) => (await dialog.showMessageBox(mainWindow!, {
    type: 'question', buttons: ['Install', 'Cancel'], defaultId: 1, cancelId: 1,
    message: `Install the mod "${mod}" for ${game}?`, detail: 'Only continue if you just pressed a Mod Manager Download button.',
  })).response === 0
  modManager.handleLink(url, send, ask).catch(e => send(null, `Mod install failed: ${e.message}`))
}
// Recomps shortcuts start the app as `--recomp <key>`. The key is passed along separately, as Chromium reorders arguments.
const recompKey = recompArg(process.argv)
const handoverDir = path.join(app.getPath('userData'), 'recomps', 'handover')
const token = `${process.pid}-${Date.now()}`
const solo = !launchId && !process.argv.includes('--steam-sync')
// false: another copy is running and has been told.
const primary = !solo || app.requestSingleInstanceLock({ recomp: recompKey, token })
if (!primary) {
  // Steam counts this process as the running game, so it stays until the other copy says the app closed.
  if (recompKey) waitForHandover(path.join(handoverDir, token)).then(() => app.exit(0))
  else app.exit(0)
} else if (solo) fs.rmSync(handoverDir, { recursive: true, force: true })
let recomps: ReturnType<typeof registerRecomps> | undefined
let startUi: (() => void) | undefined // opens the window, when this copy was started without one
const early: [string, unknown][] = [] // handed over before recomps was ready
function handedOver(key: string, from: unknown) {
  if (!recomps) return void early.push([key, from])
  writeHandover(handoverDir, from, process.pid)
  playRecomp(key).finally(() => writeHandover(handoverDir, from, 0))
}
app.on('second-instance', (_, argv, _cwd, data) => {
  const { recomp, token: from } = (data ?? {}) as { recomp?: string | null; token?: string }
  if (recomp) return handedOver(recomp, from)
  const link = linkIn(argv)
  if (!mainWindow) startUi?.()
  if (link && modManager) openModLink(link)
  const web = mainWindow?.webContents
  if (web && argv.includes('--tv-mode')) {
    const tv = () => web.executeJavaScript(`dispatchEvent(new Event('tv-mode'))`) // heard in src/recomps/tv/entry.ts
    if (web.isLoading()) web.once('did-finish-load', tv)
    else tv()
  }
  mainWindow?.show()
  mainWindow?.focus()
})

// Plays a library app; the window only comes up when a question needs answering.
async function playRecomp(key: string) {
  const result = await recomps!.open(key)
  if (result.ok) return result.closed
  if (!mainWindow) startUi?.()
  const win = mainWindow!
  const go = () => win.webContents.executeJavaScript(`location.hash = ${JSON.stringify(result.route)}`)
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', go)
  else go()
  win.show()
  win.focus()
}

// Electron says yes to every permission unless told otherwise: camera, location, opening other programs...
// Websites only get what their pages need to work (human checks use storage-access).
const ALLOWED = new Set(['fullscreen', 'clipboard-sanitized-write', 'storage-access', 'top-level-storage-access'])
function limitPermissions(ses: Electron.Session) {
  ses.setPermissionRequestHandler((_wc, permission, done) => done(ALLOWED.has(permission)))
  ses.setPermissionCheckHandler((_wc, permission) => ALLOWED.has(permission))
}

app.whenReady().then(async () => {
  if (!primary) return
  db = new Database()
  await db.waitReady()
  // install.sh runs `--steam-sync` once to add the app (and any games) to Steam, then it quits.
  if (process.argv.includes('--steam-sync')) return syncSteam(db.getAllGames()).finally(() => app.quit())
  if (launchId) {
    const game = db.getGame(launchId)
    if (!game?.exe_path) return app.quit()
    // On Windows the game runs on its own once opened, so the app can go straight away.
    return launch(game.exe_path, game.id, () => app.quit(), game.launch_options, game.proton)
      .then(() => { if (!isLinux) app.quit() }, () => app.quit())
  }
  startUi = () => {
  startUi = undefined
  downloadManager = new DownloadManager(db)
  modManager = new ModManager(db, app.getPath('userData'))
  scraperRegistry = new ScraperRegistry()
  for (const s of getCustomSites()) {
    scraperRegistry.add(`custom:${s.url}`, createGenericScraper(s.name, s.url))
  }
  scraperRegistry.setFmhy(getFmhyCache().sites)

  features = new Features()
  genres = new Genres()
  catalog = new Catalog(() => scraperRegistry.entries(), status => mainWindow?.webContents.send('catalog:progress', status))

  limitPermissions(session.defaultSession)
  limitPermissions(session.fromPartition('persist:hosts'))
  registerIpcHandlers()
  registerPadHandlers()
  createWindow()
  const startLink = linkIn(process.argv)
  if (startLink) mainWindow!.webContents.once('did-finish-load', () => openModLink(startLink))
  downloadManager.start(mainWindow!)
  initUpdater(mainWindow!, handle)
  if (recomps) recomps.startChecks()
  else recomps = registerRecomps({ handle, window: () => mainWindow })
  for (const [key, from] of early.splice(0)) handedOver(key, from)
  refreshFmhy()
  catalog.refreshAll()
  features.refresh()
  genres.refresh()
  setInterval(() => {
    refreshFmhy()
    catalog.refreshAll()
    features.refresh()
    genres.refresh()
  }, 60 * 60 * 1000)
  }
  if (!recompKey) return startUi()
  recomps = registerRecomps({ handle, window: () => mainWindow, headless: true })
  const first = playRecomp(recompKey)
  for (const [key, from] of early.splice(0)) handedOver(key, from)
  await first
  await recomps.allClosed() // others handed over meanwhile
  // Still without a window once it has closed: nothing is left to do.
  if (!mainWindow) app.quit()
})

app.on('window-all-closed', () => {
  app.quit()
})

// Controller support in website windows: pad-preload.ts runs in every page of the hosts session and asks for
// real mouse clicks/scrolls at its pointer, which work on anything on the page (including frames).
function registerPadHandlers() {
  const hosts = session.fromPartition('persist:hosts')
  hosts.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'pad-preload.js') })
  enableAdblock(hosts).catch(e => console.error('adblock', e))
  const fromHosts = (e: Electron.IpcMainEvent) => e.sender.session === hosts
  const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : 0)

  ipcMain.on('pad:click', (e, x, y) => {
    if (!fromHosts(e)) return
    const z = e.sender.getZoomFactor()
    const at = { x: Math.round(num(x) * z), y: Math.round(num(y) * z) }
    e.sender.sendInputEvent({ type: 'mouseMove', ...at })
    e.sender.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...at })
    e.sender.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...at })
  })
  ipcMain.on('pad:scroll', (e, x, y, dy) => {
    if (!fromHosts(e)) return
    const z = e.sender.getZoomFactor()
    e.sender.sendInputEvent({ type: 'mouseWheel', x: Math.round(num(x) * z), y: Math.round(num(y) * z), deltaX: 0, deltaY: Math.max(-200, Math.min(200, num(dy))) })
  })
  ipcMain.on('pad:close', e => {
    if (fromHosts(e)) BrowserWindow.fromWebContents(e.sender)?.close()
  })
}

type CustomSite = { name: string; url: string }

function getCustomSites(): CustomSite[] {
  try { return JSON.parse(db.getSettings().custom_sites || '[]') } catch { return [] }
}

// The site list follows FMHY's starred game download sites, fetched at most once a day.
function getFmhyCache(): { sites: FmhySite[]; at: number } {
  const s = db.getSettings()
  try {
    const sites = JSON.parse(s.fmhy_sites || '[]')
    if (sites.length) return { sites, at: Number(s.fmhy_fetched) || 0 }
  } catch {}
  return { sites: FMHY_FALLBACK, at: 0 }
}

async function refreshFmhy() {
  if (Date.now() - getFmhyCache().at < 24 * 60 * 60 * 1000) return
  let sites: FmhySite[]
  try { sites = await fetchFmhy() } catch { return }
  if (!sites.length) return
  db.setSetting('fmhy_sites', JSON.stringify(sites))
  db.setSetting('fmhy_fetched', String(Date.now()))
  const before = scraperRegistry.getSiteNames().map(s => s.name)
  scraperRegistry.setFmhy(sites)
  const now = new Set(scraperRegistry.getSiteNames().map(s => s.name))
  for (const name of before) if (!now.has(name)) catalog.forget(name)
  catalog.refreshAll()
}

// Only the app's own window may use these; website windows run other people's code.
const handle = (channel: string, fn: (e: Electron.IpcMainInvokeEvent, ...args: any[]) => unknown) =>
  ipcMain.handle(channel, (e, ...args) => {
    if (e.sender !== mainWindow?.webContents) throw new Error('Not allowed')
    return fn(e, ...args)
  })

// The folders the app may show: games' own folders and their Proton drives.
const inGameFolder = (p: unknown) => {
  const full = path.resolve(String(p))
  const roots = [path.join(app.getPath('userData'), 'prefixes'), ...db.getAllGames().flatMap(g => g.install_path ? [g.install_path] : [])]
  return roots.some(r => full === path.resolve(r) || full.startsWith(path.resolve(r) + path.sep))
}

function registerIpcHandlers() {
  // Sites
  handle('sites:list', () => scraperRegistry.getSiteNames())
  handle('sites:add', async (_, rawUrl: string, rawName?: string) => {
    let url: URL
    try {
      url = new URL(/^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`)
    } catch {
      return { ok: false, error: "That doesn't look like a web address." }
    }
    const sites = getCustomSites()
    if (scraperRegistry.getSiteNames().some(s => new URL(s.url).hostname === url.hostname)) {
      return { ok: false, error: 'That site is already in the list.' }
    }
    const name = rawName?.trim() || url.hostname.replace(/^www\./, '')
    const scraper = createGenericScraper(name, url.href)
    let count = 0
    try {
      const sections = await scraper.getHomepage!()
      count = sections.reduce((n, s) => n + s.games.length, 0)
    } catch {
      return { ok: false, error: "Couldn't open that site. It may be down or blocking the app." }
    }
    if (!count) return { ok: false, error: "Couldn't find any games on that page." }
    scraperRegistry.add(`custom:${url.href}`, scraper)
    db.setSetting('custom_sites', JSON.stringify([...sites, { name, url: url.href }]))
    catalog.crawl(scraper)
    return { ok: true, count }
  })
  handle('sites:remove', (_, key: string) => {
    if (!key.startsWith('custom:')) return
    const name = scraperRegistry.get(key)?.name
    scraperRegistry.remove(key)
    if (name) catalog.forget(name)
    const url = key.slice('custom:'.length)
    db.setSetting('custom_sites', JSON.stringify(getCustomSites().filter(s => s.url !== url)))
  })

  // Window controls
  ipcMain.on('window:minimize', () => mainWindow?.minimize())
  ipcMain.on('window:maximize', () => {
    if (mainWindow?.isMaximized()) mainWindow.unmaximize()
    else mainWindow?.maximize()
  })
  ipcMain.on('window:close', () => mainWindow?.close())

  // Library
  handle('library:getAll', () => db.getAllGames())
  handle('library:get', (_, id: string) => db.getGame(id))
  handle('library:remove', (_, id: string) => db.removeGame(id))
  // Deck: Steam's entries updated to the games' current .exe files (e.g. after changing one).
  handle('library:steamEntry', () => downloadManager.steam())
  handle('library:autoExe', (_, id: string) => downloadManager.autoExe(id))
  handle('library:exeChoices', (_, id: string) => downloadManager.exeChoices(id))
  handle('library:uninstall', (_, id: string) => downloadManager.uninstall(id))
  handle('library:setOptions', (_, id: string, opts: { launch_options?: string; proton?: string }) => {
    db.updateGame(id, { launch_options: String(opts?.launch_options ?? ''), proton: String(opts?.proton ?? '') })
    return db.getGame(id)
  })
  handle('settings:drives', () => listDrives())
  handle('proton:list', () => listProtons().map(p => ({ path: p, name: path.basename(p) })))
  handle('library:setExePath', (_, id: string, exePath: string) => {
    db.updateGame(id, { exe_path: exePath })
    downloadManager.steam() // Deck: the game's Steam entry follows the new file
    return db.getGame(id)
  })
  handle('library:launch', async (_, id: string) => {
    const game = db.getGame(id)
    if (!game?.exe_path) throw new Error('No executable path set')
    // On the Deck the app steps aside while the game runs and comes back when it closes.
    await launch(game.exe_path, id, () => { mainWindow?.show(); mainWindow?.focus() }, game.launch_options, game.proton)
    if (isLinux) mainWindow?.hide()
    db.updateGame(id, { last_played: new Date().toISOString() })
  })

  // Search
  handle('search:query', async (_, query: string, sites?: string[]) => {
    const disabled = getDisabledSites()
    const live = (await scraperRegistry.search(query, sites)).filter(g => !disabled.has(g.source_site))
    const seen = new Set(live.map(g => g.url))
    const catalogResults = catalog.search(query).filter(g => !seen.has(g.url) && !disabled.has(g.source_site))
    return [...live, ...catalogResults]
  })
  handle('catalog:get', () => filteredCatalog())
  handle('catalog:status', () => catalog.status())
  handle('catalog:trending', (_, limit?: number) => features.trending(filteredCatalog(), Math.min(Number(limit) || 20, 300)))
  handle('catalog:features', () => ({
    features: FEATURES.map(({ key, label }) => ({ key, label })),
    ready: features.ready(),
    byUrl: features.match(filteredCatalog()),
  }))
  handle('catalog:collect', (_, site: string) => {
    const scraper = scraperRegistry.entries().map(([, s]) => s).find(s => s.name === site)
    if (scraper && mainWindow) catalog.collectWhileBrowsing(scraper, mainWindow)
  })

  // Homepage & Categories
  handle('homepage:get', async () => {
    const disabled = getDisabledSites()
    return (await scraperRegistry.getHomepage()).filter(h => !disabled.has(h.site))
  })
  // Categories: Steam genres/tags matched to the whole catalog (see genres.ts).
  handle('catalog:genres', () => genres.match(filteredCatalog()))
  handle('gamepage:get', async (_, url: string) => {
    // Blocked sites (Cloudflare) fail here; the page just shows less info.
    return scraperRegistry.getGamePage(url).catch(() => null)
  })

  // Metadata
  handle('metadata:fetch', async (_, title: string) => {
    return getMetadata(title)
  })

  handle('metadata:batchCovers', async (_, titles: string[]) => {
    return batchGetCovers(titles)
  })

  // Downloads
  const downloadFailed = (title: string) => (e: Error) => mainWindow?.webContents.send('download:status', { title, message: e.message })
  handle('download:start', async (_, gameInfo: GameInfo) => {
    if (!/^https?:\/\//i.test(gameInfo?.url || '')) throw new Error('Invalid download link')
    downloadManager.openHost(gameInfo, mainWindow!).catch(downloadFailed(gameInfo.title))
  })
  // The big Download button: the app finds the links, picks a mirror and gets the file by itself.
  handle('download:auto', (_, gameInfo: GameInfo, sources: { site: string; url: string }[]) => {
    const ok = (sources || []).filter(s => /^https?:\/\//i.test(s?.url || ''))
    if (!ok.length) throw new Error('No sources')
    downloadManager.autoDownload(gameInfo, ok, mainWindow!, url => scraperRegistry.getGamePage(url))
      .catch(downloadFailed(gameInfo.title))
  })
  // The game's page on its site, in the user's own web browser.
  handle('site:open', (_, url: string) => {
    if (!/^https?:\/\//i.test(url || '')) throw new Error('Invalid link')
    // On SteamOS, Steam store links open in Steam itself: signed in, and it shows in Game Mode (a browser may not).
    const appid = process.platform === 'linux' && url.match(/^https:\/\/store\.steampowered\.com\/app\/(\d+)/)?.[1]
    if (appid) {
      const p = spawn('steam', [`steam://store/${appid}`], { detached: true, stdio: 'ignore' })
      p.on('error', () => shell.openExternal(url))
      return p.unref()
    }
    return shell.openExternal(url)
  })
  handle('download:installAnyway', (_, id: string) => downloadManager.confirm(id, true))
  handle('download:install', (_, id: string) => downloadManager.confirm(id))
  handle('download:pause', (_, id: string) => downloadManager.pause(id))
  handle('download:resume', (_, id: string) => downloadManager.resume(id, mainWindow!))
  handle('download:cancel', (_, id: string) => downloadManager.cancel(id))
  handle('download:getAll', () => downloadManager.getAll())
  handle('downloads:clear', (_, id: string) => downloadManager.clear(id))

  handle('folder:open', (_, folderPath: string) => {
    // A folder only: opening a file would run it.
    if (inGameFolder(folderPath) && fs.existsSync(folderPath) && fs.statSync(folderPath).isDirectory()) shell.openPath(folderPath)
  })

  handle('folder:list', (_, dirPath: string) => {
    if (!inGameFolder(dirPath)) return []
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true })
      return entries.map(e => ({
        name: e.name,
        isDir: e.isDirectory(),
        size: e.isFile() ? ((): number | null => { try { return fs.statSync(path.join(dirPath, e.name)).size } catch { return null } })() : null,
      })).sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1))
    } catch { return [] }
  })

  // Settings
  handle('settings:get', () => db.getSettings())
  handle('settings:set', (_, key: string, value: string) => {
    if (typeof key !== 'string' || !SETTING_KEYS.test(key) || typeof value !== 'string') throw new Error('Invalid setting')
    db.setSetting(key, value)
  })

  // File dialog
  handle('dialog:selectFile', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openFile'],
      filters: isLinux ? [] : [{ name: 'Executables', extensions: ['exe', 'bat', 'cmd', 'lnk'] }],
    })
    return result.canceled ? null : result.filePaths[0]
  })

  handle('dialog:selectFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openDirectory'],
    })
    return result.canceled ? null : result.filePaths[0]
  })

  handle('profile:export', async (_, localData: Record<string, any>) => {
    const result = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: `splurge-profile-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    if (result.canceled || !result.filePath) return { ok: false }
    // The file may be shared, so the Nexus key stays out of it.
    const { nexus_api_key, ...settings } = db.getSettings()
    const profile = {
      version: 1,
      exported_at: new Date().toISOString(),
      settings,
      library: db.getAllGames(),
      ...localData,
    }
    fs.writeFileSync(result.filePath, JSON.stringify(profile, null, 2))
    return { ok: true, path: result.filePath }
  })

  handle('profile:import', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    })
    if (result.canceled || !result.filePaths[0]) return { ok: false }
    try {
      const data = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'))
      if (!data?.version) return { ok: false, error: 'Not a valid profile file.' }
      if (data.settings) {
        // Only known settings, and no folder this PC doesn't have: a profile can come from someone else.
        for (const [k, v] of Object.entries(data.settings)) {
          if (typeof v !== 'string' || !/^(max_concurrent_downloads|custom_sites|disabled_sites|mods_auto_deps|mods_ts_[a-z0-9]+|download_path)$/.test(k)) continue
          if (k === 'download_path' && !fs.existsSync(v)) continue
          db.setSetting(k, v)
        }
      }
      return { ok: true, data }
    } catch {
      return { ok: false, error: 'Could not read the file.' }
    }
  })

  // Mods
  handle('mods:search', (_, title: string, opts?: ModQuery) => modManager.search(String(title), opts ?? {}))
  handle('mods:categories', (_, title: string) => modManager.categories(String(title)))
  handle('mods:overview', () => modManager.overview())
  const modStatus = (gameId: string) => (message: string) => mainWindow?.webContents.send('mods:status', { gameId, message })
  handle('mods:install', (_, gameId: string, modId: string) => modManager.install(gameId, modId, modStatus(gameId)))
  handle('mods:communities', () => modManager.communities())
  handle('mods:setCommunity', (_, title: string, id: string) => modManager.setCommunity(String(title), String(id)))
  handle('mods:installed', (_, gameId: string) => modManager.state(gameId))
  handle('mods:toggle', (_, gameId: string, modId: string) => modManager.toggle(gameId, modId))
  handle('mods:move', (_, gameId: string, modId: string, by: number) => modManager.move(gameId, modId, Math.sign(by)))
  handle('mods:delete', (_, gameId: string, ids: string[]) => modManager.remove(gameId, ids))
  handle('mods:checkUpdates', (_, gameId: string) => modManager.checkUpdates(gameId))
  handle('mods:update', (_, gameId: string, ids: string[]) => modManager.update(gameId, ids, modStatus(gameId)))
  handle('mods:profileCreate', (_, gameId: string, name: string) => modManager.createProfile(gameId, String(name)))
  handle('mods:profileSwitch', (_, gameId: string, name: string) => modManager.switchProfile(gameId, String(name)))
  handle('mods:profileDelete', (_, gameId: string, name: string) => modManager.deleteProfile(gameId, String(name)))
  handle('mods:prefix', (_, gameId: string) => modManager.prefixDir(gameId))
  handle('mods:links', (_, on: boolean) => { db.setSetting('mods_links', on ? '1' : '0'); modManager.setLinks(!!on) })
  handle('mods:openPage', (_, url: string) => {
    // Mod pages, wikis and Discords: web pages only, never files or other programs.
    if (/^https:\/\/[^/\s]+/.test(String(url))) shell.openExternal(url)
  })
}
