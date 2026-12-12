export interface Game {
  id: string
  title: string
  cover_url: string | null
  description: string | null
  genre: string | null
  exe_path: string | null
  install_path: string | null
  source_site: string | null
  source_url: string | null
  added_at: string
  last_played: string | null
  size_bytes: number | null
  launch_options?: string
  proton?: string
}

export interface SearchResult {
  title: string
  url: string
  image_url: string | null
  source_site: string
  size: string | null
  genre: string | null
}

export interface Download {
  id: string
  game_id: string
  url: string
  file_path: string
  total_bytes: number
  downloaded_bytes: number
  status: 'pending' | 'downloading' | 'paused' | 'completed' | 'error'
  error: string | null
  started_at: string
  note?: string
}

export interface DownloadProgress {
  downloadId: string
  gameId: string
  downloaded: number
  total: number
  percent: number
}

export interface HomepageSection {
  label: string
  games: SearchResult[]
}

export interface CategoryInfo {
  name: string
  slug: string
}

export interface UnifiedGame {
  id: string
  title: string
  normalized_title: string
  cover_url: string | null
  description: string | null
  genres: string[]
  size: string | null
  sources: GameSource[]
}

export interface CatalogStatus {
  site: string
  count: number
  crawling: boolean
  complete: boolean
  error: string | null
  collectable: boolean
}

export interface GameFeatures {
  features: { key: string; label: string }[]
  ready: string[]
  byUrl: Record<string, string[]>
}

export interface SiteInfo {
  key: string
  name: string
  url: string
  custom: boolean
}

export interface GameSource {
  site: string
  url: string
  image_url: string | null
  size: string | null
}

export interface ModInfo {
  id: string
  name: string
  author: string
  description: string
  version: string
  page_url: string
  thumbnail: string | null
  downloads: number
  rating: number
  created: string
  updated: string
  categories: string[]
  source: 'thunderstore' | 'nexus'
  installable: boolean
}

export type ModSort = 'downloads' | 'rated' | 'trending' | 'newest' | 'updated'

export interface InstalledMod {
  id: string
  name: string
  author: string
  version: string
  source: 'thunderstore' | 'nexus'
  enabled: boolean
  framework: boolean
  auto: boolean
  deps: string[]
  categories?: string[]
  page_url?: string
  description?: string
  installed_at: string
  updated_at?: string
}

export interface ModOverview {
  mine: { id: string; title: string; cover_url: string | null; community: string | null; nexus: string | null; mods: number; on: number; profile: string; profiles: number }[]
  popular: { id: string; name: string; cover: string | null; mods: number; downloads: number; wiki: string | null; discord: string | null; page: string; owned: string | null }[]
}

export interface ModState {
  mods: InstalledMod[]
  profile: string
  profiles: string[]
  clashes: string[]
  unused: InstalledMod[]
}

declare global {
  interface Window {
    api: {
      minimize: () => void
      maximize: () => void
      close: () => void
      getGames: () => Promise<Game[]>
      getGame: (id: string) => Promise<Game>
      removeGame: (id: string) => Promise<void>
      setExePath: (id: string, path: string) => Promise<Game>
      launchGame: (id: string) => Promise<void>
      uninstallGame: (id: string) => Promise<void>
      autoExe: (id: string) => Promise<Game>
      remakeSteamEntry: (id: string) => Promise<boolean>
      exeChoices: (id: string) => Promise<{ files: { path: string; name: string; size: number; unlikely: boolean }[]; reinstall: string | null }>
      setGameOptions: (id: string, opts: { launch_options: string; proton: string }) => Promise<Game>
      listProtons: () => Promise<{ path: string; name: string }[]>
      platform: string
      deck: boolean
      search: (query: string, sites?: string[]) => Promise<SearchResult[]>
      searchUnified: (query: string) => Promise<UnifiedGame[]>
      getHomepage: () => Promise<{ site: string; sections: HomepageSection[] }[]>
      listSites: () => Promise<SiteInfo[]>
      addSite: (url: string, name?: string) => Promise<{ ok: boolean; count?: number; error?: string }>
      removeSite: (key: string) => Promise<void>
      getCatalog: () => Promise<SearchResult[]>
      getCatalogStatus: () => Promise<CatalogStatus[]>
      getFeatures: () => Promise<GameFeatures>
      getGenres: () => Promise<{ genres: { key: string; label: string; count: number }[]; byUrl: Record<string, string[]> }>
      getTrending: (limit?: number) => Promise<SearchResult[]>
      collectSite: (site: string) => Promise<void>
      onCatalogProgress: (cb: (data: CatalogStatus[]) => void) => () => void
      getCategories: () => Promise<CategoryInfo[]>
      getCategory: (slug: string) => Promise<UnifiedGame[]>
      getGamePage: (url: string) => Promise<any>
      fetchMetadata: (title: string) => Promise<any>
      batchGetCovers: (titles: string[]) => Promise<Record<string, string>>
      startDownload: (gameInfo: { title: string; url: string; source_site: string; source_url: string; cover_url?: string | null }) => Promise<void>
      autoDownload: (gameInfo: { title: string; url: string; source_site: string; source_url: string; cover_url?: string | null }, sources: { site: string; url: string }[]) => Promise<void>
      openSite: (url: string) => Promise<void>
      openFolder: (path: string) => Promise<void>
      listFolder: (path: string) => Promise<{ name: string; isDir: boolean; size: number | null }[]>
      exportProfile: (localData: Record<string, any>) => Promise<{ ok: boolean; path?: string }>
      importProfile: () => Promise<any>
      onDownloadStatus:(cb: (data: { title: string; message: string }) => void) => () => void
      installAnyway: (id: string) => Promise<void>
      installDownload: (id: string) => Promise<void>
      pauseDownload: (id: string) => Promise<void>
      resumeDownload: (id: string) => Promise<void>
      cancelDownload: (id: string) => Promise<void>
      getDownloads: () => Promise<Download[]>
      getSettings: () => Promise<Record<string, string>>
      setSetting: (key: string, value: string) => Promise<void>
      listDrives: () => Promise<{ path: string; label: string; free: number; total: number; games: string }[]>
      selectFile: () => Promise<string | null>
      selectFolder: () => Promise<string | null>
      onDownloadProgress: (cb: (data: DownloadProgress) => void) => () => void
      onDownloadStarted: (cb: (data: { downloadId: string; gameId: string; title: string }) => void) => () => void
      onDownloadComplete: (cb: (data: any) => void) => () => void
      onDownloadError: (cb: (data: any) => void) => () => void
      searchMods: (title: string, opts?: { query?: string; sort?: ModSort; category?: string; page?: number }) =>
        Promise<{ mods: ModInfo[]; more: boolean; note: string | null; community: string | null }>
      modCategories: (title: string) => Promise<string[]>
      modOverview: () => Promise<ModOverview>
      modCommunities: () => Promise<{ identifier: string; name: string }[]>
      setModCommunity: (title: string, id: string) => Promise<void>
      installMod: (gameId: string, modId: string) => Promise<ModState>
      getInstalledMods: (gameId: string) => Promise<ModState>
      toggleMod: (gameId: string, modId: string) => Promise<ModState>
      deleteMods: (gameId: string, ids: string[]) => Promise<ModState>
      moveMod: (gameId: string, modId: string, by: number) => Promise<ModState>
      checkModUpdates: (gameId: string) => Promise<Record<string, string>>
      updateMods: (gameId: string, ids: string[]) => Promise<ModState>
      createModProfile: (gameId: string, name: string) => Promise<ModState>
      switchModProfile: (gameId: string, name: string) => Promise<ModState>
      deleteModProfile: (gameId: string, name: string) => Promise<ModState>
      modPrefixDir: (gameId: string) => Promise<string | null>
      setModLinks: (on: boolean) => Promise<void>
      openModPage: (url: string) => Promise<void>
      onModStatus: (cb: (data: { gameId: string | null; message: string; link?: boolean }) => void) => () => void
      checkForUpdate: () => Promise<void>
      downloadUpdate: () => Promise<void>
      installUpdate: () => Promise<void>
      onUpdateAvailable: (cb: (data: { version: string; notes: string }) => void) => () => void
      onUpdateProgress: (cb: (percent: number) => void) => () => void
      onUpdateReady: (cb: () => void) => () => void
      onUpdateError: (cb: (msg: string) => void) => () => void
    }
  }
}
