import { autoUpdater, type UpdateInfo } from 'electron-updater'
import { BrowserWindow, ipcMain } from 'electron'

let win: BrowserWindow | null = null

process.env.GH_TOKEN = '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'

export function initUpdater(mainWindow: BrowserWindow) {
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

  ipcMain.handle('updater:check', () => autoUpdater.checkForUpdates().catch(() => null))
  ipcMain.handle('updater:download', () => autoUpdater.downloadUpdate().catch(() => null))
  ipcMain.handle('updater:install', () => autoUpdater.quitAndInstall(false, true))
}

export function checkForUpdates() {
  autoUpdater.checkForUpdates().catch(() => {})
}
