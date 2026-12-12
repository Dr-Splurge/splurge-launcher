import { app, type Session } from 'electron'
import { ElectronBlocker } from '@ghostery/adblocker-electron'
import fs from 'fs'
import path from 'path'

// Ad and tracker blocking for the website windows (Ghostery's blocker with EasyList-style lists).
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
  blocker.enableBlockingInSession(ses)
}
