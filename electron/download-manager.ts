import { app, BrowserWindow, DownloadItem, session, shell } from 'electron'
import axios from 'axios'
import fs from 'original-fs' // plain fs treats a game's .asar files as folders and can't delete them
import path from 'path'
import { v4 as uuid } from 'uuid'
import * as cheerio from 'cheerio'
import { Database } from './database'
import { fetchPage } from './scrapers/http'
import { HUMAN_CHECK, PAGE_STEPS, hostLabel, linksFromBrowser, tierOf } from './auto-download'
import { findExe, installGame, rankExes } from './installer'
import { syncSteam } from './steam'

interface ActiveDownload {
  id: string
  controller: AbortController
  gameId: string
}

export interface GameInfo {
  title: string
  url: string
  source_site: string
  source_url: string
  cover_url?: string
  description?: string
  genre?: string
}

const FILE_HOSTS = ['mega.nz', 'mediafire.com', 'gofile.io', '1fichier.com', 'pixeldrain.com',
  'buzzheavier.com', 'datanodes.to', 'qiwi.gg', 'krakenfiles.com', 'drive.google.com', 'usercontent.google.com', 'vikingfile.com', 'mocha.my', 'kryo.to']

const onHost = (host: string, list: string[]) => list.some(h => host === h || host.endsWith(`.${h}`))
const PROGRAM = /\.(exe|msi|bat|cmd|com|scr|lnk|ps1|vbs|js|hta)$/i

// A folder name from a title a website chose: never "..", a hidden file or a name Windows reserves.
const folderName = (title: string) => title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120)
  .replace(/^(con|prn|aux|nul|com\d|lpt\d)$/i, '$1_') || 'Game'

// Turns a file-host page link into the file's own download link, for hosts that offer one without a captcha.
async function resolveDirect(url: string): Promise<string | null> {
  const u = new URL(url)
  const host = u.hostname.replace(/^www\./, '')
  if (host === 'pixeldrain.com') {
    const [, kind, id] = u.pathname.split('/')
    if (kind === 'u' && id) return `https://pixeldrain.com/api/file/${id}?download`
    if (kind === 'l' && id) return `https://pixeldrain.com/api/list/${id}/zip`
  }
  if (host === 'mediafire.com' && u.pathname.startsWith('/file')) {
    const $ = cheerio.load(await fetchPage(url))
    const $btn = $('#downloadButton, a[aria-label="Download file"]').first()
    const scrambled = $btn.attr('data-scrambled-url')
    const href = scrambled ? Buffer.from(scrambled, 'base64').toString() : $btn.attr('href')
    if (href?.startsWith('http')) return href
  }
  return null
}

export function freeSpace(dir: string): number | null {
  try {
    const s = fs.statfsSync(dir)
    return s.bavail * s.bsize
  } catch {
    return null
  }
}

const gb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`

// Drives games can go on, with free space: drive letters on Windows; on SteamOS the internal drive plus SD cards
// and USB drives (mounted under /run/media).
export function listDrives() {
  const roots: { path: string; label: string }[] = []
  if (process.platform === 'win32') {
    for (const l of 'CDEFGHIJKLMNOPQRSTUVWXYZ') if (fs.existsSync(`${l}:\\`)) roots.push({ path: `${l}:\\`, label: `${l}: drive` })
  } else {
    roots.push({ path: app.getPath('home'), label: 'Internal storage' })
    const media = '/run/media'
    const walk = (dir: string, depth: number) => {
      let names: string[] = []
      try { names = fs.readdirSync(dir) } catch {}
      for (const n of names) {
        const p = path.join(dir, n)
        if (depth === 0 && n === process.env.USER) walk(p, 1)
        else try { if (fs.statSync(p).isDirectory()) roots.push({ path: p, label: /mmcblk/.test(n) ? 'SD card' : n }) } catch {}
      }
    }
    walk(media, 0)
  }
  return roots.flatMap(r => {
    try {
      const s = fs.statfsSync(r.path)
      return [{ ...r, free: s.bavail * s.bsize, total: s.blocks * s.bsize, games: path.join(r.path, 'Games') }]
    } catch {
      return []
    }
  })
}

export class DownloadManager {
  private active = new Map<string, ActiveDownload>()
  private items = new Map<string, DownloadItem>()
  private gameFor = new Map<number, GameInfo>()
  private popups = new Set<number>()
  private onStarted = new Map<number, () => void>()
  private retries = new Map<string, number>()
  private timers = new Map<string, NodeJS.Timeout>()
  private restoring = new Map<string, string>() // save path -> download id, for createInterruptedDownload
  private installing = new Map<string, Promise<void>>()
  private db: Database
  private mainWin: BrowserWindow | null = null

  constructor(db: Database) {
    this.db = db
  }

  // Called once the main window exists: downloads that were running when the app closed carry on.
  start(mainWin: BrowserWindow) {
    this.listen(mainWin)
    for (const d of this.db.getAllDownloads()) {
      if (d.status === 'downloading') this.continue(d.id)
      if (d.status === 'completed' && /^(Unpacking|Scanning)/.test(d.note || '')) this.install(d.id)
    }
    this.next()
    // Library games still missing their .exe get one, one at a time in the background.
    ;(async () => {
      for (const g of this.db.getAllGames()) if (!g.exe_path) await this.autoExe(g.id).catch(() => {})
      // Deck: Steam's list of non-Steam games matches the library (and old broken entries are cleared).
      await this.steam()
    })()
  }

  // Unpacks the finished download and finds the game's .exe so Play works straight away.
  // `skipScan` is the user's "Install anyway" after a virus warning.
  // Asking again while it's already running waits for that one: two unpacking into the same folder ruin the game.
  install(id: string, skipScan = false) {
    const running = this.installing.get(id) ?? this.doInstall(id, skipScan).finally(() => this.installing.delete(id))
    this.installing.set(id, running)
    return running
  }

  private async doInstall(id: string, skipScan: boolean) {
    const dl = this.db.getAllDownloads().find(d => d.id === id)
    const game = dl && this.db.getGame(dl.game_id)
    if (!dl || !game) return
    if (dl.ask) {
      this.db.updateDownload(id, { note: `Check this one first: "${path.basename(dl.file_path)}" came from ${hostLabel(dl.url)}. Ad pages sometimes hand out fake downloads, so nothing has been opened yet.` })
      return this.changed(id)
    }
    const note = (msg: string) => {
      this.db.updateDownload(id, { note: msg })
      this.changed(id)
    }
    const exe = await installGame(dl.file_path, game.title, game.source_url || '', dl.game_id, note, skipScan)
      .catch(() => { note("Couldn't install the game. Pick its .exe in the Library."); return null })
    if (!exe) return
    this.db.updateGame(dl.game_id, { exe_path: exe })
    if (await this.steam()) note('Installed. Ready to play. It shows up in Steam after Steam restarts.')
  }

  // The user pressed Install themselves.
  confirm(id: string, skipScan = false) {
    this.db.updateDownload(id, { ask: false, cleared: false }) // back on the list, so its notes are seen
    return this.install(id, skipScan)
  }

  // Deck: brings Steam's list of non-Steam games in line with the library. True if Steam needs a restart to show it.
  steam() {
    return syncSteam(this.db.getAllGames()).catch(() => false)
  }

  private listen(mainWin: BrowserWindow) {
    this.mainWin = mainWin
    const ses = session.fromPartition('persist:hosts')
    if (ses.listenerCount('will-download')) return
    ses.on('will-download', (_e, item, wc) => {
      const restored = this.restoring.get(item.getSavePath())
      if (restored) {
        this.restoring.delete(item.getSavePath())
        this.attach(item, restored)
        item.resume()
        return
      }
      const info = wc && this.gameFor.get(wc.id)
      if (!info || !this.mainWin) return
      this.track(item, info, BrowserWindow.fromWebContents(wc))
      this.onStarted.get(wc.id)?.()
    })
  }

  // Tells the Downloads page to reload its list (it refetches on any download:error event).
  private changed(downloadId: string) {
    this.mainWin?.webContents.send('download:error', { downloadId })
    this.next()
  }

  private maxActive() {
    return Math.max(1, parseInt(this.db.getSettings().max_concurrent_downloads, 10) || 2)
  }

  // Queue: when a download slot is free, start the oldest waiting download.
  private next() {
    const all = this.db.getAllDownloads()
    if (all.filter(d => d.status === 'downloading').length >= this.maxActive()) return
    const waiting = all.filter(d => d.status === 'pending').sort((a, b) => a.started_at.localeCompare(b.started_at))[0]
    if (!waiting) return
    this.db.updateDownload(waiting.id, { status: 'downloading' })
    this.continue(waiting.id)
    this.changed(waiting.id)
  }

  // A download dropped: wait a little longer each time (5s, 10s, 20s ... up to a minute), then carry on.
  private retry(id: string) {
    const dl = this.db.getAllDownloads().find(d => d.id === id)
    if (!dl || dl.status !== 'downloading' || this.timers.has(id)) return
    const n = (this.retries.get(id) || 0) + 1
    this.retries.set(id, n)
    if (n > 30) {
      this.retries.delete(id)
      this.db.updateDownload(id, { status: 'error', error: 'Download keeps failing. Press Resume to try again.' })
      return this.changed(id)
    }
    const wait = Math.min(60, 5 * 2 ** (n - 1))
    this.db.updateDownload(id, { error: `Connection lost. Picking up where it left off in ${wait}s (try ${n})...` })
    this.changed(id)
    this.timers.set(id, setTimeout(() => {
      this.timers.delete(id)
      this.continue(id)
    }, wait * 1000))
  }

  // Carries on a download from the bytes already saved.
  private continue(id: string) {
    const dl = this.db.getAllDownloads().find(d => d.id === id)
    if (!dl || dl.status !== 'downloading' || this.active.has(id)) return
    const item = this.items.get(id)
    if (item && (item.isPaused() || item.canResume())) return item.resume()
    if (item) this.items.delete(id)
    if (dl.url_chain?.length) {
      // Chromium resumes with a Range request and checks the file hasn't changed on the server.
      const offset = fs.existsSync(dl.file_path) ? fs.statSync(dl.file_path).size : 0
      this.restoring.set(dl.file_path, id)
      session.fromPartition('persist:hosts').createInterruptedDownload({
        path: dl.file_path,
        urlChain: dl.url_chain,
        mimeType: dl.mime,
        offset,
        length: dl.total_bytes,
        lastModified: dl.last_modified,
        eTag: dl.etag,
        startTime: Date.parse(dl.started_at) / 1000,
      })
      return
    }
    if (this.mainWin) this.executeDownload(id, dl.game_id, dl.url, dl.file_path, this.mainWin)
  }

  private status(title: string, message: string) {
    this.mainWin?.webContents.send('download:status', { title, message })
  }

  // A download window. On every page it lands on it does that page's download step by itself (PAGE_STEPS,
  // or turning pixeldrain/mediafire pages into the file's own address), so the user only has to step in for
  // human checks. Hidden unless `visible`.
  private hostWindow(gameInfo: GameInfo, visible: boolean) {
    const win = new BrowserWindow({
      width: 1100,
      height: 760,
      show: visible,
      parent: this.mainWin ?? undefined,
      title: `Download — ${gameInfo.title}`,
      backgroundColor: '#0f0f23',
      autoHideMenuBar: true,
      webPreferences: { partition: 'persist:hosts', contextIsolation: true, nodeIntegration: false, sandbox: true },
    })
    win.on('page-title-updated', e => e.preventDefault())
    this.watchWindow(win, gameInfo, visible)

    const done = new Set<string>()
    win.webContents.on('did-finish-load', async () => {
      const url = win.webContents.getURL()
      if (done.has(url)) return
      done.add(url)
      let next: string | null = await resolveDirect(url).catch(() => null)
      const host = (() => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } })()
      const step = PAGE_STEPS.find(s => s.match.test(host))
      if (!next && step && !win.isDestroyed()) {
        await new Promise(r => setTimeout(r, 800))
        next = await win.webContents.executeJavaScript(step.script).catch(() => null)
      }
      if (next && /^https?:/.test(next) && !win.isDestroyed()) win.loadURL(next, { httpReferrer: url })
    })
    return win
  }

  // Tries one link in a hidden window: 'started' if the file starts downloading within `ms`, 'check' if it
  // stops at a human check (Cloudflare "Verify you are human" etc.), 'failed' otherwise.
  private attempt(gameInfo: GameInfo, url: string, referrer: string, ms = 30000): Promise<'started' | 'check' | 'failed'> {
    const win = this.hostWindow(gameInfo, false)
    const id = win.webContents.id
    return new Promise(resolve => {
      const finish = (result: 'started' | 'check' | 'failed') => {
        clearTimeout(timer)
        this.onStarted.delete(id)
        if (result !== 'started' && !win.isDestroyed()) win.destroy()
        resolve(result)
      }
      const timer = setTimeout(() => finish('failed'), ms)
      this.onStarted.set(id, () => finish('started'))
      win.on('closed', () => finish('failed'))
      // Some checks pass on their own after a moment; give them 6 seconds before moving on.
      win.webContents.on('did-finish-load', () => setTimeout(() => {
        if (!win.isDestroyed() && this.onStarted.has(id) && HUMAN_CHECK.test(win.webContents.getTitle())) finish('check')
      }, 6000))
      win.loadURL(url, { httpReferrer: referrer }).catch(() => {})
    })
  }

  // Press Download: gather every mirror from every site, try the ones the app can finish by itself (best first,
  // in hidden windows), and only show a window when every mirror needs a human check.
  async autoDownload(gameInfo: GameInfo, sources: { site: string; url: string }[], mainWin: BrowserWindow,
    getPage: (url: string) => Promise<{ download_links: { label: string; url: string }[] } | null>) {
    this.listen(mainWin)
    const title = gameInfo.title
    this.status(title, 'Finding download links…')

    const found = await Promise.all(sources.map(async s => {
      const page = await getPage(s.url).catch(() => null)
      let links = (page?.download_links || []).filter(l => /^https?:/.test(l.url))
      if (!links.length) links = await linksFromBrowser(s.url, 'persist:hosts')
      return links.map(l => ({ ...l, source: s, tier: tierOf(l.url) }))
    }))
    const seen = new Set<string>()
    // Ad-page links only name their host in the text; prefer ones whose host the app can finish by itself.
    const easy = (l: { label: string }) => /pixeldrain|buzzheavier|mediafire/i.test(l.label) ? 0 : 1
    const links = found.flat().filter(l => !seen.has(l.url) && seen.add(l.url))
      .sort((a, b) => a.tier - b.tier || easy(a) - easy(b))

    let oneClick: typeof links[number] | undefined
    for (const l of links.filter(l => l.tier <= 1)) {
      this.status(title, `Getting the file from ${hostLabel(l.url)}…`)
      const info = { ...gameInfo, url: l.url, source_site: l.source.site, source_url: l.source.url }
      const result = await this.attempt(info, l.url, l.source.url, l.tier === 0 ? 30000 : 15000)
      if (result === 'started') return
      if (result === 'check') oneClick ??= l
    }

    // Every mirror left needs a person (captcha, link shortener, or a site that blocks apps). Show the one with the
    // least to do (a single "I'm human" box beats a link shortener); once it's done the window carries on by itself.
    const best = oneClick || links[0]
    const url = best?.url || sources[0]?.url
    if (!url) return this.status(title, "Couldn't find any download links for this game.")
    const source = best?.source || sources[0]
    this.status(title, best
      ? best.tier === 3
        ? `${source.site} only shares this game through ad pages (${hostLabel(url)}). Get through its steps in the window that opened; the download starts by itself once it reaches the file.`
        : `${hostLabel(url)} needs you to tick its "I'm human" box in the window that opened. The download starts by itself after that.`
      : `Couldn't read the download links. The game's page is open; press its download button.`)
    const win = this.hostWindow({ ...gameInfo, url, source_site: source.site, source_url: source.url }, true)
    win.loadURL(url, { httpReferrer: source.url })
  }

  // Opens one chosen mirror: hidden first, shown if it hasn't started downloading after a few seconds.
  async openHost(gameInfo: GameInfo, mainWin: BrowserWindow) {
    this.listen(mainWin)
    if (await this.attempt(gameInfo, gameInfo.url, gameInfo.source_url, 8000) === 'started') return
    this.status(gameInfo.title, 'This mirror needs you to finish a step in the window that opened.')
    this.hostWindow(gameInfo, true).loadURL(gameInfo.url, { httpReferrer: gameInfo.source_url })
  }

  private watchWindow(win: BrowserWindow, gameInfo: GameInfo, visible = false) {
    const wcId = win.webContents.id
    this.gameFor.set(wcId, gameInfo)
    win.on('closed', () => { this.gameFor.delete(wcId); this.popups.delete(wcId) })

    win.webContents.on('will-navigate', (e, url) => {
      if (url.startsWith('magnet:')) {
        e.preventDefault()
        if (visible) shell.openExternal(url)
      }
    })
    // Block ad pop-ups; only allow new windows that go to a file host or stay on the same site.
    // Visible (user-interactive) windows are more permissive — the user clicked something, so allow
    // the popup unless it's clearly an ad (the adblocker handles network-level ad blocking already).
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('magnet:')) {
        if (visible) shell.openExternal(url)
        return { action: 'deny' }
      }
      if (!/^https?:/i.test(url)) return { action: 'deny' }
      let host = ''
      try { host = new URL(url).hostname } catch {}
      const current = (() => { try { return new URL(win.webContents.getURL()).hostname } catch { return '' } })()
      const isFileHost = onHost(host, FILE_HOSTS)
      const isSameHost = host === current
      // Visible windows: allow same-site and file hosts, plus any other domain (the user is driving).
      // Hidden windows: strict — only same-site and known file hosts.
      const ok = isSameHost || isFileHost || visible
      const opts: Electron.BrowserWindowConstructorOptions = {
        parent: this.mainWin ?? undefined,
        width: 1100,
        height: 760,
        show: true,
        autoHideMenuBar: true,
        backgroundColor: '#0f0f23',
        webPreferences: { partition: 'persist:hosts', contextIsolation: true, nodeIntegration: false, sandbox: true },
      }
      return ok ? { action: 'allow', overrideBrowserWindowOptions: opts } : { action: 'deny' }
    })
    win.webContents.on('did-create-window', child => {
      this.watchWindow(child, gameInfo, true)
      this.popups.add(child.webContents.id)
    })
  }

  private track(item: DownloadItem, gameInfo: GameInfo, hostWin: BrowserWindow | null) {
    let prepared
    try {
      prepared = this.prepare(gameInfo, item.getFilename(), item.getURL())
    } catch (e: any) {
      item.cancel()
      hostWin?.close()
      return this.status(gameInfo.title, e.message)
    }
    const { gameId, downloadId, filePath } = prepared
    item.setSavePath(filePath)
    if (PROGRAM.test(filePath) || (hostWin && this.popups.has(hostWin.webContents.id))) this.db.updateDownload(downloadId, { ask: true })
    hostWin?.close()
    this.mainWin?.webContents.send('download:started', { downloadId, gameId, title: gameInfo.title })

    // Room for the download itself, plus about as much again to unpack it (the archive is deleted afterwards).
    const size = item.getTotalBytes()
    const free = freeSpace(path.dirname(filePath))
    if (size > 0 && free !== null && free < size + 512 * 1024 ** 2) {
      item.cancel()
      this.db.updateDownload(downloadId, {
        status: 'error', error: `Not enough space: this needs ${gb(size)} but the drive has ${gb(free)} free. Free some up or pick another drive in Settings.`,
      })
      return this.changed(downloadId)
    }
    if (size > 0 && free !== null && free < size * 2.2) {
      this.db.updateDownload(downloadId, { note: `Space is tight: unpacking needs about ${gb(size)} more after this finishes.` })
    }
    this.attach(item, downloadId)
    // Over the download limit: wait in the queue (paused) until a slot frees up.
    if (this.db.getAllDownloads().filter(d => d.status === 'downloading').length > this.maxActive()) {
      item.pause()
      this.db.updateDownload(downloadId, { status: 'pending' })
      this.changed(downloadId)
    }
  }

  private attach(item: DownloadItem, downloadId: string) {
    const dl = this.db.getAllDownloads().find(d => d.id === downloadId)
    if (!dl) return item.cancel()
    const { game_id: gameId, file_path: filePath } = dl
    this.items.set(downloadId, item)
    this.db.updateDownload(downloadId, {
      url_chain: item.getURLChain(), etag: item.getETag(), last_modified: item.getLastModifiedTime(), mime: item.getMimeType(),
    })

    item.on('updated', (_e, state) => {
      if (state === 'interrupted') return this.retry(downloadId)
      const downloaded = item.getReceivedBytes()
      const total = item.getTotalBytes()
      this.db.updateDownload(downloadId, { downloaded_bytes: downloaded, total_bytes: total })
      if (this.retries.delete(downloadId)) {
        this.db.updateDownload(downloadId, { error: null })
        this.changed(downloadId)
      }
      this.mainWin?.webContents.send('download:progress', {
        downloadId, gameId, downloaded, total,
        percent: total > 0 ? Math.round((downloaded / total) * 100) : 0,
      })
    })
    item.once('done', (_e, state) => {
      if (this.items.get(downloadId) === item) this.items.delete(downloadId)
      if (state === 'completed') {
        const total = item.getReceivedBytes()
        this.retries.delete(downloadId)
        this.db.updateDownload(downloadId, { status: 'completed', error: null, downloaded_bytes: total, total_bytes: total })
        this.next()
        this.db.updateGame(gameId, { size_bytes: total })
        this.mainWin?.webContents.send('download:complete', { downloadId, gameId, filePath })
        this.install(downloadId)
      } else if (state === 'interrupted') {
        this.retry(downloadId)
      }
    })
  }

  private prepare(gameInfo: GameInfo, fileName: string, url: string) {
    const settings = this.db.getSettings()
    const downloadPath = settings.download_path || path.join(app.getPath('home'), 'Games')
    const downloadId = uuid()

    const sanitized = folderName(gameInfo.title)
    const gamePath = path.join(downloadPath, sanitized)
    try {
      fs.mkdirSync(gamePath, { recursive: true })
    } catch {
      throw new Error(`Download folder not available: ${downloadPath}`)
    }

    const filePath = path.join(gamePath, path.basename(fileName) || `${sanitized}.zip`)

    // A second try at a game reuses its library entry: two entries for one folder stop uninstall deleting it.
    const key = (p: string) => process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p)
    const existing = this.db.getAllGames().find(g => g.install_path && key(g.install_path) === key(gamePath))
    const gameId = existing?.id ?? uuid()

    // The newest source matters: unpacking takes the archive password from it.
    if (existing) this.db.updateGame(gameId, { source_site: gameInfo.source_site, source_url: gameInfo.source_url })
    else this.db.addGame({
      id: gameId,
      title: gameInfo.title,
      cover_url: gameInfo.cover_url || null,
      description: gameInfo.description || null,
      genre: gameInfo.genre || null,
      exe_path: null,
      install_path: gamePath,
      source_site: gameInfo.source_site,
      source_url: gameInfo.source_url,
      size_bytes: null,
    })

    this.db.addDownload({
      id: downloadId,
      game_id: gameId,
      url,
      file_path: filePath,
      total_bytes: 0,
      downloaded_bytes: 0,
      status: 'downloading' as const,
      error: null,
      started_at: new Date().toISOString(),
    })
    return { downloadId, gameId, filePath }
  }

  private async executeDownload(downloadId: string, gameId: string, url: string, filePath: string, win: BrowserWindow) {
    const controller = new AbortController()
    this.active.set(downloadId, { id: downloadId, controller, gameId })

    try {
      let startByte = 0
      if (fs.existsSync(filePath)) {
        startByte = fs.statSync(filePath).size
      }

      const headers: Record<string, string> = {}
      if (startByte > 0) headers['Range'] = `bytes=${startByte}-`

      const response = await axios.get(url, {
        responseType: 'stream',
        signal: controller.signal,
        headers,
        maxRedirects: 10,
      })

      // A server that ignores Range sends the whole file again, so start over instead of appending.
      if (response.status !== 206) startByte = 0
      const totalBytes = parseInt(String(response.headers['content-length'] || '0'), 10) + startByte
      this.db.updateDownload(downloadId, { total_bytes: totalBytes })
      this.db.updateGame(gameId, { size_bytes: totalBytes })

      const writer = fs.createWriteStream(filePath, { flags: startByte > 0 ? 'a' : 'w' })
      let downloaded = startByte

      response.data.on('data', (chunk: Buffer) => {
        downloaded += chunk.length
        this.db.updateDownload(downloadId, { downloaded_bytes: downloaded })
        win.webContents.send('download:progress', {
          downloadId,
          gameId,
          downloaded,
          total: totalBytes,
          percent: totalBytes > 0 ? Math.round((downloaded / totalBytes) * 100) : 0,
        })
      })

      response.data.pipe(writer)

      await new Promise<void>((resolve, reject) => {
        writer.on('finish', resolve)
        writer.on('error', reject)
        response.data.on('error', reject)
      })

      this.retries.delete(downloadId)
      this.db.updateDownload(downloadId, { status: 'completed', error: null, downloaded_bytes: downloaded })
      this.next()
      win.webContents.send('download:complete', { downloadId, gameId, filePath })
      this.install(downloadId)
    } catch (err: any) {
      if (axios.isCancel(err)) return
      this.active.delete(downloadId)
      this.retry(downloadId)
    } finally {
      this.active.delete(downloadId)
    }
  }

  pause(id: string) {
    clearTimeout(this.timers.get(id))
    this.timers.delete(id)
    this.retries.delete(id)
    this.db.updateDownload(id, { status: 'paused', error: null })
    this.items.get(id)?.pause()
    this.active.get(id)?.controller.abort()
    this.active.delete(id)
    this.changed(id)
  }

  resume(id: string, win: BrowserWindow) {
    const dl = this.db.getAllDownloads().find(d => d.id === id)
    if (!dl || (dl.status !== 'paused' && dl.status !== 'error')) return
    this.listen(win)
    this.db.updateDownload(id, { status: 'downloading', error: null })
    this.continue(id)
    this.changed(id)
  }

  cancel(id: string) {
    clearTimeout(this.timers.get(id))
    this.timers.delete(id)
    this.retries.delete(id)
    const item = this.items.get(id)
    if (item) {
      this.items.delete(id)
      item.cancel()
    }
    const dl = this.active.get(id)
    if (dl) {
      dl.controller.abort()
      this.active.delete(id)
    }
    const dlData = this.db.getAllDownloads().find(d => d.id === id)
    if (dlData) {
      try { fs.unlinkSync(dlData.file_path) } catch {}
      this.db.removeDownload(id)
      // Nothing was installed, so don't leave an empty game in the library.
      const game = this.db.getGame(dlData.game_id)
      if (game && !game.exe_path && !this.db.getAllDownloads().some(d => d.game_id === game.id)) {
        this.db.removeGame(game.id)
        try { fs.rmdirSync(path.dirname(dlData.file_path)) } catch {} // only if empty
      }
    }
    this.changed(id)
  }

  // Deletes a game's files and removes it from the library. Only the folder the app made for that download is
  // deleted (the one holding its downloaded file), never anything else.
  uninstall(gameId: string) {
    const game = this.db.getGame(gameId)
    if (!game) return
    const dls = this.db.getAllDownloads().filter(d => d.game_id === gameId)
    const dir = game.install_path ? path.resolve(game.install_path) : ''
    const holdsMore = (p?: string | null) => !!p && (path.resolve(p) === dir || path.resolve(p).startsWith(dir + path.sep))
    // Never a folder that also holds another game or every download.
    const shared = holdsMore(this.db.getSettings().download_path) || this.db.getAllGames().some(g => g.id !== gameId && holdsMore(g.install_path))
    const ours = !!dir && path.dirname(dir) !== dir && !shared && dls.some(d => path.resolve(d.file_path).startsWith(dir + path.sep))
    for (const d of dls) this.cancel(d.id)
    if (ours) fs.rmSync(dir, { recursive: true, force: true })
    fs.rmSync(path.join(app.getPath('userData'), 'prefixes', gameId), { recursive: true, force: true })
    this.db.removeGame(gameId)
    this.steam()
  }

  // Fills in a game's .exe by itself: unpacks it first if it's still packed, otherwise picks the likeliest file.
  async autoExe(gameId: string) {
    const game = this.db.getGame(gameId)
    if (!game || game.exe_path || !game.install_path || !fs.existsSync(game.install_path)) return game
    if (this.db.getAllDownloads().some(d => d.game_id === gameId && d.ask)) return game
    const packed = this.db.getAllDownloads().find(d => d.game_id === gameId && d.status === 'completed' && fs.existsSync(d.file_path)
      && /\.(zip|7z|rar|iso)$/i.test(d.file_path) && !/^(Windows Defender|Couldn't)/.test(d.note || ''))
    if (packed) await this.install(packed.id)
    else {
      const exe = findExe(game.install_path, game.title)
      if (exe) this.db.updateGame(gameId, { exe_path: exe })
    }
    return this.db.getGame(gameId)
  }

  // For picking a game's .exe with the controller: the .exe files in its folder (best guess first), and the
  // download to install again if the folder still only holds the packed archive.
  exeChoices(gameId: string) {
    const game = this.db.getGame(gameId)
    const dir = game?.install_path
    if (!game || !dir || !fs.existsSync(dir)) return { files: [], reinstall: null }
    const files = rankExes(dir, game.title).slice(0, 20)
      .map(f => ({ path: f.file, name: path.relative(dir, f.file), size: f.size, unlikely: f.unlikely }))
    const dl = this.db.getAllDownloads().find(d => d.game_id === gameId && d.status === 'completed' && fs.existsSync(d.file_path))
    return { files, reinstall: dl && /\.(zip|7z|rar|iso)$/i.test(dl.file_path) ? dl.id : null }
  }

  getAll() {
    return this.db.getAllDownloads().filter(d => !d.cleared)
  }

  // Takes a finished download off the list. Files stay.
  clear(id: string) {
    const dl = this.db.getAllDownloads().find(d => d.id === id)
    const busy = /^(Scanning|Unpacking|Running|Windows Defender)/.test(dl?.note || '') // installing, or waiting on "Install anyway"
    if (dl?.status === 'completed' && !dl.ask && !busy) this.db.updateDownload(id, { cleared: true })
  }
}
