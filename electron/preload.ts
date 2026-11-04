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
  searchUnified: (query: string) => ipcRenderer.invoke('search:unified', query),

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
  getCategories: () => ipcRenderer.invoke('categories:getAll'),
  getCategory: (slug: string) => ipcRenderer.invoke('categories:get', slug),
  getGamePage: (url: string) => ipcRenderer.invoke('gamepage:get', url),

  // Metadata
  fetchMetadata: (title: string) => ipcRenderer.invoke('metadata:fetch', title),
  batchGetCovers: (titles: string[]) => ipcRenderer.invoke('metadata:batchCovers', titles),

  // Downloads
  startDownload: (gameInfo: any) => ipcRenderer.invoke('download:start', gameInfo),
  autoDownload: (gameInfo: any, sources: any[]) => ipcRenderer.invoke('download:auto', gameInfo, sources),
  openSite: (url: string) => ipcRenderer.invoke('site:open', url),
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

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSetting: (key: string, value: string) => ipcRenderer.invoke('settings:set', key, value),
  listDrives: () => ipcRenderer.invoke('settings:drives'),

  // Dialogs
  selectFile: () => ipcRenderer.invoke('dialog:selectFile'),
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),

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
})
