import { autoUpdater, type UpdateInfo } from 'electron-updater'
import { app, BrowserWindow } from 'electron'
import * as deck from './deck-updater'
import { isLinux } from './launch'

let win: BrowserWindow | null = null

const send = (channel: string, data?: unknown) => { if (win && !win.isDestroyed()) win.webContents.send(channel, data) }
const failed = (e: Error) => send('updater:error', e?.message || 'Update failed')

export function initUpdater(mainWindow: BrowserWindow, handle: (channel: string, fn: () => unknown) => void) {
  win = mainWindow
  if (isLinux) {
    handle('updater:check', () => deck.check(send).catch(failed))
    handle('updater:download', () => deck.download(send).catch(failed))
    handle('updater:install', () => { deck.swapAfterExit(true); app.quit() })
    app.on('will-quit', () => deck.swapAfterExit(false))
    return
  }
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    win?.webContents.send('updater:available', { version: info.version, notes: info.releaseNotes })
  })
  autoUpdater.on('update-not-available', () => {
    win?.webContents.send('updater:none')
  })
  autoUpdater.on('download-progress', (p) => {
    win?.webContents.send('updater:progress', Math.round(p.percent))
  })
  autoUpdater.on('update-downloaded', () => {
    win?.webContents.send('updater:ready')
  })
  autoUpdater.on('error', (err) => {
    win?.webContents.send('updater:error', err?.message || 'Update check failed')
  })

  handle('updater:check', () => autoUpdater.checkForUpdates().catch(() => null))
  handle('updater:download', () => autoUpdater.downloadUpdate().catch(() => null))
  handle('updater:install', () => autoUpdater.quitAndInstall(false, true))
}

export function checkForUpdates() {
  if (isLinux) return void deck.check(send).catch(failed)
  autoUpdater.checkForUpdates().catch(() => {})
}
