import { app, BrowserWindow, ipcMain, session, shell } from 'electron'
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
import { initUpdater, checkForUpdates } from './updater'

let mainWindow: BrowserWindow | null = null
let db: Database
let downloadManager: DownloadManager
let scraperRegistry: ScraperRegistry
let catalog: Catalog
let features: Features
let genres: Genres
let modManager: ModManager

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
    backgroundColor: '#0d0816',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      additionalArguments: onDeck ? ['--deck'] : [],
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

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
  modManager.handleLink(url, send).catch(e => send(null, `Mod install failed: ${e.message}`))
}
if (!launchId && !process.argv.includes('--steam-sync') && !app.requestSingleInstanceLock()) app.exit(0)
app.on('second-instance', (_, argv) => {
  const link = linkIn(argv)
  if (link && modManager) openModLink(link)
  mainWindow?.show()
  mainWindow?.focus()
})

app.whenReady().then(async () => {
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

  registerIpcHandlers()
  registerPadHandlers()
  createWindow()
  const startLink = linkIn(process.argv)
  if (startLink) mainWindow!.webContents.once('did-finish-load', () => openModLink(startLink))
  downloadManager.start(mainWindow!)
  initUpdater(mainWindow!)
  checkForUpdates()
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
})

app.on('window-all-closed', () => {
  app.quit()
})

// Controller support in website windows: pad-preload.ts runs in every page of the hosts session and asks for
// real mouse clicks/scrolls at its pointer, which work on anything on the page (including frames).
function registerPadHandlers() {
  const hosts = session.fromPartition('persist:hosts')
  hosts.setPreloads([path.join(__dirname, 'pad-preload.js')])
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

function registerIpcHandlers() {
  // Sites
  ipcMain.handle('sites:list', () => scraperRegistry.getSiteNames())
  ipcMain.handle('sites:add', async (_, rawUrl: string, rawName?: string) => {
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
  ipcMain.handle('sites:remove', (_, key: string) => {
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
  ipcMain.handle('library:getAll', () => db.getAllGames())
  ipcMain.handle('library:get', (_, id: string) => db.getGame(id))
  ipcMain.handle('library:remove', (_, id: string) => db.removeGame(id))
  // Deck: Steam's entries updated to the games' current .exe files (e.g. after changing one).
  ipcMain.handle('library:steamEntry', () => downloadManager.steam())
  ipcMain.handle('library:autoExe', (_, id: string) => downloadManager.autoExe(id))
  ipcMain.handle('library:exeChoices', (_, id: string) => downloadManager.exeChoices(id))
  ipcMain.handle('library:uninstall', (_, id: string) => downloadManager.uninstall(id))
  ipcMain.handle('library:setOptions', (_, id: string, opts: { launch_options?: string; proton?: string }) => {
    db.updateGame(id, { launch_options: String(opts?.launch_options ?? ''), proton: String(opts?.proton ?? '') })
    return db.getGame(id)
  })
  ipcMain.handle('settings:drives', () => listDrives())
  ipcMain.handle('proton:list', () => listProtons().map(p => ({ path: p, name: path.basename(p) })))
  ipcMain.handle('library:setExePath', (_, id: string, exePath: string) => {
    db.updateGame(id, { exe_path: exePath })
    downloadManager.steam() // Deck: the game's Steam entry follows the new file
    return db.getGame(id)
  })
  ipcMain.handle('library:launch', async (_, id: string) => {
    const game = db.getGame(id)
    if (!game?.exe_path) throw new Error('No executable path set')
    // On the Deck the app steps aside while the game runs and comes back when it closes.
    await launch(game.exe_path, id, () => { mainWindow?.show(); mainWindow?.focus() }, game.launch_options, game.proton)
    if (isLinux) mainWindow?.hide()
    db.updateGame(id, { last_played: new Date().toISOString() })
  })

  // Search
  ipcMain.handle('search:query', async (_, query: string, sites?: string[]) => {
    const live = await scraperRegistry.search(query, sites)
    const seen = new Set(live.map(g => g.url))
    const disabled = getDisabledSites()
    const catalogResults = catalog.search(query).filter(g => !seen.has(g.url) && !disabled.has(g.source_site))
    return [...live, ...catalogResults]
  })
  ipcMain.handle('catalog:get', () => filteredCatalog())
  ipcMain.handle('catalog:status', () => catalog.status())
  ipcMain.handle('catalog:trending', (_, limit?: number) => features.trending(filteredCatalog(), Math.min(Number(limit) || 20, 300)))
  ipcMain.handle('catalog:features', () => ({
    features: FEATURES.map(({ key, label }) => ({ key, label })),
    ready: features.ready(),
    byUrl: features.match(filteredCatalog()),
  }))
  ipcMain.handle('catalog:collect', (_, site: string) => {
    const scraper = scraperRegistry.entries().map(([, s]) => s).find(s => s.name === site)
    if (scraper && mainWindow) catalog.collectWhileBrowsing(scraper, mainWindow)
  })
  ipcMain.handle('search:unified', async (_, query: string) => {
    return scraperRegistry.searchUnified(query)
  })

  // Homepage & Categories
  ipcMain.handle('homepage:get', async () => {
    return scraperRegistry.getHomepage()
  })
  // Categories: Steam genres/tags matched to the whole catalog (see genres.ts).
  ipcMain.handle('catalog:genres', () => genres.match(filteredCatalog()))
  ipcMain.handle('categories:getAll', async () => {
    return scraperRegistry.getCategories()
  })
  ipcMain.handle('categories:get', async (_, slug: string) => {
    return scraperRegistry.getCategory(slug)
  })
  ipcMain.handle('gamepage:get', async (_, url: string) => {
    // Blocked sites (Cloudflare) fail here; the page just shows less info.
    return scraperRegistry.getGamePage(url).catch(() => null)
  })

  // Metadata
  ipcMain.handle('metadata:fetch', async (_, title: string) => {
    return getMetadata(title)
  })

  ipcMain.handle('metadata:batchCovers', async (_, titles: string[]) => {
    return batchGetCovers(titles)
  })

  // Downloads
  ipcMain.handle('download:start', async (_, gameInfo: GameInfo) => {
    if (!/^https?:\/\//i.test(gameInfo?.url || '')) throw new Error('Invalid download link')
    downloadManager.openHost(gameInfo, mainWindow!)
  })
  // The big Download button: the app finds the links, picks a mirror and gets the file by itself.
  ipcMain.handle('download:auto', (_, gameInfo: GameInfo, sources: { site: string; url: string }[]) => {
    const ok = (sources || []).filter(s => /^https?:\/\//i.test(s?.url || ''))
    if (!ok.length) throw new Error('No sources')
    downloadManager.autoDownload(gameInfo, ok, mainWindow!, url => scraperRegistry.getGamePage(url))
  })
  // The game's page on its site, in the user's own web browser.
  ipcMain.handle('site:open', (_, url: string) => {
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
  ipcMain.handle('download:installAnyway', (_, id: string) => downloadManager.install(id, true))
  ipcMain.handle('download:install', (_, id: string) => downloadManager.install(id))
  ipcMain.handle('download:pause', (_, id: string) => downloadManager.pause(id))
  ipcMain.handle('download:resume', (_, id: string) => downloadManager.resume(id, mainWindow!))
  ipcMain.handle('download:cancel', (_, id: string) => downloadManager.cancel(id))
  ipcMain.handle('download:getAll', () => downloadManager.getAll())

  ipcMain.handle('folder:open', (_, folderPath: string) => {
    if (!fs.existsSync(folderPath)) return
    shell.openPath(folderPath)
  })

  ipcMain.handle('folder:list', (_, dirPath: string) => {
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
  ipcMain.handle('settings:get', () => db.getSettings())
  ipcMain.handle('settings:set', (_, key: string, value: string) => db.setSetting(key, value))

  // File dialog
  ipcMain.handle('dialog:selectFile', async () => {
    const { dialog } = await import('electron')
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openFile'],
      filters: isLinux ? [] : [{ name: 'Executables', extensions: ['exe', 'bat', 'cmd', 'lnk'] }],
    })
    return result.canceled ? null : result.filePaths[0]
  })

  ipcMain.handle('dialog:selectFolder', async () => {
    const { dialog } = await import('electron')
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openDirectory'],
    })
    return result.canceled ? null : result.filePaths[0]
  })

  ipcMain.handle('profile:export', async (_, localData: Record<string, any>) => {
    const { dialog } = await import('electron')
    const result = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: `splurge-profile-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    if (result.canceled || !result.filePath) return { ok: false }
    const profile = {
      version: 1,
      exported_at: new Date().toISOString(),
      settings: db.getSettings(),
      library: db.getAllGames(),
      ...localData,
    }
    fs.writeFileSync(result.filePath, JSON.stringify(profile, null, 2))
    return { ok: true, path: result.filePath }
  })

  ipcMain.handle('profile:import', async () => {
    const { dialog } = await import('electron')
    const result = await dialog.showOpenDialog(mainWindow!, {
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    })
    if (result.canceled || !result.filePaths[0]) return { ok: false }
    try {
      const data = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'))
      if (!data.version) return { ok: false, error: 'Not a valid profile file.' }
      if (data.settings) {
        for (const [k, v] of Object.entries(data.settings)) db.setSetting(k, String(v))
      }
      return { ok: true, data }
    } catch {
      return { ok: false, error: 'Could not read the file.' }
    }
  })

  // Mods
  ipcMain.handle('mods:search', (_, title: string, opts?: ModQuery) => modManager.search(String(title), opts ?? {}))
  ipcMain.handle('mods:categories', (_, title: string) => modManager.categories(String(title)))
  ipcMain.handle('mods:overview', () => modManager.overview())
  const modStatus = (gameId: string) => (message: string) => mainWindow?.webContents.send('mods:status', { gameId, message })
  ipcMain.handle('mods:install', (_, gameId: string, modId: string) => modManager.install(gameId, modId, modStatus(gameId)))
  ipcMain.handle('mods:communities', () => modManager.communities())
  ipcMain.handle('mods:setCommunity', (_, title: string, id: string) => modManager.setCommunity(String(title), String(id)))
  ipcMain.handle('mods:installed', (_, gameId: string) => modManager.state(gameId))
  ipcMain.handle('mods:toggle', (_, gameId: string, modId: string) => modManager.toggle(gameId, modId))
  ipcMain.handle('mods:move', (_, gameId: string, modId: string, by: number) => modManager.move(gameId, modId, Math.sign(by)))
  ipcMain.handle('mods:delete', (_, gameId: string, ids: string[]) => modManager.remove(gameId, ids))
  ipcMain.handle('mods:checkUpdates', (_, gameId: string) => modManager.checkUpdates(gameId))
  ipcMain.handle('mods:update', (_, gameId: string, ids: string[]) => modManager.update(gameId, ids, modStatus(gameId)))
  ipcMain.handle('mods:profileCreate', (_, gameId: string, name: string) => modManager.createProfile(gameId, String(name)))
  ipcMain.handle('mods:profileSwitch', (_, gameId: string, name: string) => modManager.switchProfile(gameId, String(name)))
  ipcMain.handle('mods:profileDelete', (_, gameId: string, name: string) => modManager.deleteProfile(gameId, String(name)))
  ipcMain.handle('mods:prefix', (_, gameId: string) => modManager.prefixDir(gameId))
  ipcMain.handle('mods:links', (_, on: boolean) => { db.setSetting('mods_links', on ? '1' : '0'); modManager.setLinks(!!on) })
  ipcMain.handle('mods:openPage', (_, url: string) => {
    // Mod pages, wikis and Discords: web pages only, never files or other programs.
    if (/^https:\/\/[^/\s]+/.test(String(url))) shell.openExternal(url)
  })
}
