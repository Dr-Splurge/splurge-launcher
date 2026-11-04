import { app, ipcMain, type Session } from 'electron'
import { ElectronBlocker } from '@ghostery/adblocker-electron'
import fs from 'fs'
import path from 'path'

// Ad and tracker blocking for the website windows (Ghostery's blocker with EasyList-style lists).
// Electron 33 lacks session.registerPreloadScript, which enableBlockingInSession needs, so it is wired up by hand.
export async function enableAdblock(ses: Session) {
  const cache = path.join(app.getPath('userData'), 'adblock.bin')
  try {
    if (Date.now() - fs.statSync(cache).mtimeMs > 7 * 24 * 3600 * 1000) fs.unlinkSync(cache)
  } catch {}
  const blocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, {
    path: cache,
    read: fs.promises.readFile,
    write: fs.promises.writeFile,
  })
  ses.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, blocker.onBeforeRequest)
  ses.webRequest.onHeadersReceived({ urls: ['<all_urls>'] }, blocker.onHeadersReceived)
  ses.setPreloads([...ses.getPreloads(), require.resolve('@ghostery/adblocker-electron-preload')])
  ipcMain.handle('@ghostery/adblocker/inject-cosmetic-filters', blocker.onInjectCosmeticFilters)
  ipcMain.handle('@ghostery/adblocker/is-mutation-observer-enabled', blocker.onIsMutationObserverEnabled)
}
