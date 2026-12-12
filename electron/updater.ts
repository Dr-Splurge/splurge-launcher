import { autoUpdater, type UpdateInfo } from 'electron-updater'
import { BrowserWindow } from 'electron'

let win: BrowserWindow | null = null

export function initUpdater(mainWindow: BrowserWindow, handle: (channel: string, fn: () => unknown) => void) {
  win = mainWindow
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
  autoUpdater.checkForUpdates().catch(() => {})
}
