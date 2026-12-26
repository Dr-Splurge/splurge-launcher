// library.json: the recomps library and its settings.
import fs from 'node:fs'
import path from 'node:path'
import type { Entry, RecompsSettings } from '../../src/recomps/types'

export function createStore(dir: string, defaultAppsDir: string) {
  const defaults = (): RecompsSettings => ({ appsDir: defaultAppsDir, updateMode: 'ask', maxDownloads: 3, timing: 'wait', prereleases: false, ui: {}, backups: true, keepBackups: 10, syncDir: null, runner: null, romFolders: [], easySetup: true, extraAppsDirs: [], portableMarkers: false, setupDone: false, keepDownloads: false, keepDownloadsGb: 50, musicDir: null, consoleFolders: 'off', ignoredOrphans: [], consoleDirs: [] })
  const file = path.join(dir, 'library.json')
  const read = (f: string) => {
    try {
      const d = JSON.parse(fs.readFileSync(f, 'utf8'))
      return Array.isArray(d?.entries) ? d as { entries: Entry[]; settings?: Partial<RecompsSettings> } : null
    } catch { return null }
  }
  const main = read(file)
  const data = main ?? read(file + '.bak') ?? { entries: [] }
  let good = !!main // only a readable file may replace the backup
  const entries: Entry[] = data.entries.filter(e => e && typeof e.key === 'string')
  const settings: RecompsSettings = { ...defaults(), ...data.settings }
  // The library file was damaged or gone and the backup copy took its place.
  const recovered = !main && data.entries.length ? 'Your recomps library file was damaged, so the backup copy from the save before it is being used.' : null

  return {
    entries,
    settings,
    recovered,
    // Choices back to how they started; folders, and having answered the first questions, stay.
    reset() {
      const { appsDir, extraAppsDirs, romFolders, syncDir, musicDir, setupDone, keepBackups, consoleDirs } = settings
      // Never fewer backups than before: lowering it would delete some.
      Object.assign(settings, defaults(), { appsDir, extraAppsDirs, romFolders, syncDir, musicDir, setupDone, consoleDirs, keepBackups: Math.max(keepBackups, 10) })
    },
    get: (key: string) => entries.find(e => e.key === key),
    // Another app whose key differs only in case: on Windows the two would share files.
    clash: (key: string) => entries.find(e => e.key !== key && e.key.toLowerCase() === key.toLowerCase()),
    remove(key: string) {
      const i = entries.findIndex(e => e.key === key)
      if (i >= 0) entries.splice(i, 1)
    },
    save() {
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(file + '.tmp', JSON.stringify({ version: 1, entries: entries.map(({ running, missing, ...e }) => e), settings }, null, 1))
      if (good) fs.copyFileSync(file, file + '.bak')
      fs.renameSync(file + '.tmp', file)
      good = true
    },
  }
}
export type Store = ReturnType<typeof createStore>
