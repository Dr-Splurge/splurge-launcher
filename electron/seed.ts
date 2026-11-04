import { app } from 'electron'
import fs from 'fs'
import path from 'path'

// A fresh install starts from the game catalog and Steam feature lists shipped with the app (seed/, filled by
// scripts/make-seed.js at build time) instead of collecting everything from scratch. Background refreshes then
// only fetch what's new.
export function readOrSeed(file: string) {
  if (fs.existsSync(file)) return file
  const seed = path.join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'seed', path.basename(file))
  if (!fs.existsSync(seed)) return file
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.copyFileSync(seed, file)
    return file
  } catch {
    return seed
  }
}
