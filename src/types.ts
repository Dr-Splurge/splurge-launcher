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
    }
  }
}
