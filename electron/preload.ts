import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  // Window
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),

  // Library
  getGames: () => ipcRenderer.invoke('library:getAll'),
  getGame: (id: string) => ipcRenderer.invoke('library:get', id),
  removeGame: (id: string) => ipcRenderer.invoke('library:remove', id),
  setExePath: (id: string, path: string) => ipcRenderer.invoke('library:setExePath', id, path),
  launchGame: (id: string) => ipcRenderer.invoke('library:launch', id),
  uninstallGame: (id: string) => ipcRenderer.invoke('library:uninstall', id),
  exeChoices: (id: string) => ipcRenderer.invoke('library:exeChoices', id),
  autoExe: (id: string) => ipcRenderer.invoke('library:autoExe', id),
  remakeSteamEntry: (id: string) => ipcRenderer.invoke('library:steamEntry', id),
  setGameOptions: (id: string, opts: any) => ipcRenderer.invoke('library:setOptions', id, opts),
  listProtons: () => ipcRenderer.invoke('proton:list'),
  platform: process.platform,
  deck: process.argv.includes('--deck'),

  // Search
  search: (query: string, sites?: string[]) => ipcRenderer.invoke('search:query', query, sites),

  // Homepage & Categories
  getHomepage: () => ipcRenderer.invoke('homepage:get'),
  listSites: () => ipcRenderer.invoke('sites:list'),
  addSite: (url: string, name?: string) => ipcRenderer.invoke('sites:add', url, name),
  removeSite: (key: string) => ipcRenderer.invoke('sites:remove', key),
  getCatalog: () => ipcRenderer.invoke('catalog:get'),
  getCatalogStatus: () => ipcRenderer.invoke('catalog:status'),
  getFeatures: () => ipcRenderer.invoke('catalog:features'),
  getGenres: () => ipcRenderer.invoke('catalog:genres'),
  getTrending: (limit?: number) => ipcRenderer.invoke('catalog:trending', limit),
  collectSite: (site: string) => ipcRenderer.invoke('catalog:collect', site),
  onCatalogProgress: (cb: (data: any) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('catalog:progress', listener)
    return () => ipcRenderer.removeListener('catalog:progress', listener)
  },
  getGamePage: (url: string) => ipcRenderer.invoke('gamepage:get', url),

  // Metadata
  fetchMetadata: (title: string) => ipcRenderer.invoke('metadata:fetch', title),
  batchGetCovers: (titles: string[]) => ipcRenderer.invoke('metadata:batchCovers', titles),

  // Downloads
  startDownload: (gameInfo: any) => ipcRenderer.invoke('download:start', gameInfo),
  autoDownload: (gameInfo: any, sources: any[]) => ipcRenderer.invoke('download:auto', gameInfo, sources),
  openSite: (url: string) => ipcRenderer.invoke('site:open', url),
  openFolder: (path: string) => ipcRenderer.invoke('folder:open', path),
  listFolder: (path: string) => ipcRenderer.invoke('folder:list', path) as Promise<{ name: string; isDir: boolean; size: number | null }[]>,
  onDownloadStatus: (cb: (data: any) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('download:status', listener)
    return () => ipcRenderer.removeListener('download:status', listener)
  },
  installAnyway: (id: string) => ipcRenderer.invoke('download:installAnyway', id),
  installDownload: (id: string) => ipcRenderer.invoke('download:install', id),
  pauseDownload: (id: string) => ipcRenderer.invoke('download:pause', id),
  resumeDownload: (id: string) => ipcRenderer.invoke('download:resume', id),
  cancelDownload: (id: string) => ipcRenderer.invoke('download:cancel', id),
  getDownloads: () => ipcRenderer.invoke('download:getAll'),
  clearDownload: (id: string) => ipcRenderer.invoke('downloads:clear', id),

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSetting: (key: string, value: string) => ipcRenderer.invoke('settings:set', key, value),
  listDrives: () => ipcRenderer.invoke('settings:drives'),

  // Dialogs
  selectFile: () => ipcRenderer.invoke('dialog:selectFile'),
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),

  // Profile export/import
  exportProfile: (localData: Record<string, any>) => ipcRenderer.invoke('profile:export', localData),
  importProfile: () => ipcRenderer.invoke('profile:import'),

  // Mods
  searchMods: (title: string, opts?: any) => ipcRenderer.invoke('mods:search', title, opts),
  modCategories: (title: string) => ipcRenderer.invoke('mods:categories', title),
  modOverview: () => ipcRenderer.invoke('mods:overview'),
  installMod: (gameId: string, modId: string) => ipcRenderer.invoke('mods:install', gameId, modId),
  modCommunities: () => ipcRenderer.invoke('mods:communities'),
  setModCommunity: (title: string, id: string) => ipcRenderer.invoke('mods:setCommunity', title, id),
  getInstalledMods: (gameId: string) => ipcRenderer.invoke('mods:installed', gameId),
  toggleMod: (gameId: string, modId: string) => ipcRenderer.invoke('mods:toggle', gameId, modId),
  deleteMods: (gameId: string, ids: string[]) => ipcRenderer.invoke('mods:delete', gameId, ids),
  moveMod: (gameId: string, modId: string, by: number) => ipcRenderer.invoke('mods:move', gameId, modId, by),
  checkModUpdates: (gameId: string) => ipcRenderer.invoke('mods:checkUpdates', gameId),
  updateMods: (gameId: string, ids: string[]) => ipcRenderer.invoke('mods:update', gameId, ids),
  createModProfile: (gameId: string, name: string) => ipcRenderer.invoke('mods:profileCreate', gameId, name),
  switchModProfile: (gameId: string, name: string) => ipcRenderer.invoke('mods:profileSwitch', gameId, name),
  deleteModProfile: (gameId: string, name: string) => ipcRenderer.invoke('mods:profileDelete', gameId, name),
  modPrefixDir: (gameId: string) => ipcRenderer.invoke('mods:prefix', gameId),
  setModLinks: (on: boolean) => ipcRenderer.invoke('mods:links', on),
  openModPage: (url: string) => ipcRenderer.invoke('mods:openPage', url),
  onModStatus: (cb: (data: { gameId: string; message: string }) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('mods:status', listener)
    return () => ipcRenderer.removeListener('mods:status', listener)
  },

  // Events
  onDownloadProgress: (cb: (data: any) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('download:progress', listener)
    return () => ipcRenderer.removeListener('download:progress', listener)
  },
  onDownloadStarted: (cb: (data: any) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('download:started', listener)
    return () => ipcRenderer.removeListener('download:started', listener)
  },
  onDownloadComplete: (cb: (data: any) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('download:complete', listener)
    return () => ipcRenderer.removeListener('download:complete', listener)
  },
  onDownloadError: (cb: (data: any) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('download:error', listener)
    return () => ipcRenderer.removeListener('download:error', listener)
  },

  // Updater
  checkForUpdate: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: () => ipcRenderer.invoke('updater:download'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdateAvailable: (cb: (data: { version: string; notes: string }) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('updater:available', listener)
    return () => ipcRenderer.removeListener('updater:available', listener)
  },
  onUpdateProgress: (cb: (percent: number) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('updater:progress', listener)
    return () => ipcRenderer.removeListener('updater:progress', listener)
  },
  onUpdateReady: (cb: () => void) => {
    const listener = () => cb()
    ipcRenderer.on('updater:ready', listener)
    return () => ipcRenderer.removeListener('updater:ready', listener)
  },
  onUpdateError: (cb: (msg: string) => void) => {
    const listener = (_: any, data: any) => cb(data)
    ipcRenderer.on('updater:error', listener)
    return () => ipcRenderer.removeListener('updater:error', listener)
  },
})

// Recomps and Ports: one pair of calls; the main process checks every argument.
contextBridge.exposeInMainWorld('recomps', {
  call: (method: string, ...args: unknown[]) => /^[a-zA-Z]{1,40}$/.test(method)
    ? ipcRenderer.invoke(`recomps:${method}`, ...args)
    : Promise.reject(new Error('Unknown call')),
  on: (event: string, cb: (data: any) => void) => {
    if (event !== 'library' && event !== 'jobs' && event !== 'playlists' && event !== 'notice') throw new Error('Unknown event')
    const listener = (_: any, name: string, data: any) => { if (name === event) cb(data) }
    ipcRenderer.on('recomps:event', listener)
    return () => ipcRenderer.removeListener('recomps:event', listener)
  },
})
