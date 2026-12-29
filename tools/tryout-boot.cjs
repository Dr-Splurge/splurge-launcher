// Start file of the try-out copy only (tools/tryout.mjs packs it): keeps everything inside release-new-ui/, then starts the app.
const { app, dialog, ipcMain, shell } = require('electron')
const cp = require('child_process')
const fs = require('fs')
const path = require('path')

const FOLDER = path.resolve(path.dirname(process.execPath), '..')
const DATA = path.join(FOLDER, 'data')
const NO = 'Not available in the try-out copy.'
const inside = p => {
  if (typeof p !== 'string' || !path.isAbsolute(p)) return false
  const rel = path.relative(FOLDER, p)
  return !rel.startsWith('..') && !path.isAbsolute(rel)
}
const need = p => { if (!inside(p)) throw new Error('The try-out copy only uses its own folder.') }

const home = path.join(DATA, 'home')
const local = path.join(home, 'AppData', 'Local')
const roaming = path.join(home, 'AppData', 'Roaming')
const dirs = {
  appData: roaming, userData: path.join(DATA, 'userData'), sessionData: path.join(DATA, 'userData'), home,
  documents: path.join(home, 'Documents'), desktop: path.join(home, 'Desktop'), downloads: path.join(home, 'Downloads'),
  crashDumps: path.join(DATA, 'crashes'),
}
for (const d of [...Object.values(dirs), local]) fs.mkdirSync(d, { recursive: true })
for (const [name, dir] of Object.entries(dirs)) app.setPath(name, dir)
app.setAppLogsPath(path.join(DATA, 'logs'))
// The app and everything it starts see these instead of the real folders.
Object.assign(process.env, {
  USERPROFILE: home, APPDATA: roaming, LOCALAPPDATA: local,
  SPLURGE_STEAM_DIR: path.join(DATA, 'steam'), SPLURGE_DESKTOP_DIR: dirs.desktop,
})
delete process.env.VITE_DEV_SERVER_URL

// Nothing gets registered with Windows.
app.setAsDefaultProtocolClient = () => false
app.removeAsDefaultProtocolClient = () => false
app.setLoginItemSettings = () => {}
shell.writeShortcutLink = () => false

// Never updates: an update would install over the real launcher.
const { autoUpdater } = require('electron-updater')
autoUpdater.checkForUpdates = async () => { autoUpdater.emit('update-not-available', { version: app.getVersion() }); return null }
autoUpdater.downloadUpdate = async () => []
autoUpdater.quitAndInstall = () => {}

// No installers or admin prompts: they write wherever they like.
const spawn = cp.spawn
cp.spawn = function (cmd, args, opts) {
  const name = path.basename(String(cmd)).toLowerCase()
  if ((name === 'cmd.exe' && args?.join(' ').includes('start "" /wait')) || (name === 'msiexec.exe' && !args?.includes('/a')) || opts?.env?.SPLURGE_FILE) throw new Error(NO)
  return spawn.apply(this, arguments)
}

// File and folder choosers only accept things inside this folder.
for (const name of ['showOpenDialog', 'showSaveDialog']) {
  const real = dialog[name].bind(dialog)
  dialog[name] = async (...args) => {
    const i = args.length - 1
    args[i] = { ...args[i], defaultPath: path.join(home, path.basename(args[i].defaultPath || '')) }
    const result = await real(...args)
    const chosen = result.filePaths ?? (result.filePath ? [result.filePath] : [])
    if (chosen.every(inside)) return result
    dialog.showErrorBox('Try-out copy', 'This try-out copy only uses files inside its own folder.')
    return { canceled: true, filePaths: [], filePath: '' }
  }
}

const guards = {
  'settings:drives': () => [],
  'settings:set': (real, e, key, value) => { if (key === 'download_path') need(value); return real(e, key, value) },
  'profile:import': () => ({ ok: false, error: NO }),
  'recomps:browse': (real, e, at, ...rest) => {
    if (at === null) return { path: '', parent: null, dirs: [home], files: [] }
    need(at)
    return real(e, at, ...rest)
  },
  'recomps:browsePick': (real, e, chosen) => { need(chosen); return real(e, chosen) },
  'recomps:setSettings': (real, e, patch) => {
    for (const k of ['appsDir', 'extraAppsDirs', 'romFolders', 'syncDir', 'musicDir']) [patch?.[k] ?? []].flat().filter(Boolean).forEach(need)
    return real(e, patch)
  },
  'recomps:runInstaller': () => { throw new Error(NO) },
  'recomps:keepInstaller': () => { throw new Error(NO) },
  'recomps:finishInstaller': () => { throw new Error(NO) },
}
const handle = ipcMain.handle.bind(ipcMain)
ipcMain.handle = (channel, fn) => handle(channel, guards[channel] ? (...args) => guards[channel](fn, ...args) : fn)

app.on('browser-window-created', (_, win) => {
  win.on('page-title-updated', e => e.preventDefault())
  // Later: the window gets its own title just after this event.
  setImmediate(() => { if (!win.isDestroyed()) win.setTitle('TRY-OUT - new look') })
})

require('./main.js')
