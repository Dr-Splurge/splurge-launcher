// Shared by the main process (electron/recomps) and the window (src/recomps). Types only: no code here.
// Every method the window may call is in RecompsApi; the main process must implement exactly these.

// ---- Catalog (api.quiverlauncher.com, read only). Only the fields we use. ----
export type Os = 'windows' | 'linux' | 'macos' | 'android' | 'ios' | 'unknown'
export interface SetupFile {
  id: string; label: string; prompt?: string; required?: boolean; kind?: 'file' | 'folder'
  destination?: string; root?: 'app' | 'data' | 'config' | 'localData'
  flag?: string; positional?: boolean; env?: string; contains?: string[]; extensions?: string[]
  accepted: { algo: 'sha256' | 'sha1'; value: string; label?: string }[]
  portInput?: string; crc32?: { value: string; size?: number; label?: string }[]
}
export interface SaveLocation {
  root: 'app' | 'data' | 'config' | 'localData' | 'documents' | 'home' | 'storage' | 'picked'
  path: string; os?: string[]; kind?: 'settings'
}
export interface LauncherInfo {
  folderName?: string; filesToAdd?: string[]; releaseAssetFilter?: string
  setupFiles?: SetupFile[]
  preferredExecutables?: { windows?: string[]; linux?: string[]; macos?: string[] }
  modSources?: { name: string; url: string }[]
  mods?: { path?: string; layout?: 'flat' | 'folderPerMod'; sources?: { provider: string; sourceUrl: string }[] }
  saves?: { locations: SaveLocation[]; crossPlatform?: boolean }
}
export interface CatalogApp {
  id: string; catalogId: string; slug: string; name: string; projectName: string; description?: string
  projectType?: string; aiLevel?: string; tags?: string[]; genres?: string[]; consoles?: string[]; makers?: string[]
  basedOn?: { console?: string; edition?: string }
  games?: { id: string; slug: string; title: string; art?: string }[]
  artwork?: string; libraryArt?: { capsule?: string; header?: string; hero?: string; logo?: string }
  launcher?: LauncherInfo; developer?: { key: string; name: string }
  supportedOS?: Os[]; releaseFormats?: string[]
  recommended?: number; reviewCount?: number; reportIssues?: number; reportMinor?: number; reportBroken?: number
  addedAt?: number; changedAt?: number; lastReleaseAt?: number; lastReleaseVersion?: string
  verified?: { version: string; releasedAt: number; prerelease: boolean; pinned: boolean; rolling?: boolean }
}
export interface Scan { verdict: 'clean' | 'warning' | 'flagged' | 'pending' | 'missing'; reason?: string; url?: string }
export interface Asset {
  id: string; url: string; filename: string; os: string; architecture: string; format: string; size: number
  checksum?: string // "sha256:<hex>"
  unverifiedChecksum?: string; checkEndsAt?: number; scan?: Scan
}
export type ReleaseState = 'verified' | 'unverified' | 'blocked'
export interface Release {
  releaseId: string; version: string; releasedAt: number; notes?: string; prerelease: boolean
  state: ReleaseState; reasons?: string[]; checkEndsAt?: number; scan?: Scan; rolling?: boolean
  assets: Asset[]; otherAssets?: Asset[]; installationOverride?: LauncherInfo; upstreamUrl?: string
}
export interface AppDetail {
  entry: CatalogApp
  project?: { provider?: string; host?: string; repository?: string; website?: string }
  games?: Game[]
  checking?: { version: string; releasedAt: number; checkEndsAt?: number; reasons?: string[]; earlyAccess: boolean }
  withdrawn?: { version: string; reason?: string; at?: number }[]
  developerBadges?: { trusted: boolean; verified: boolean }
}
export interface Game {
  id: string; slug: string; title: string; year?: number; releaseDate?: number | string; description?: string; artwork?: string
  libraryArt?: CatalogApp['libraryArt']; originalSystems?: string[]; genres?: string[]; developers?: string[]
  publishers?: string[]; gameModes?: string[]; igdbRating?: number; igdbRatingCount?: number; igdbUrl?: string
}
export interface Review {
  id: string; author: string; avatar?: string; version?: string; result: 'runs' | 'issues' | 'broken'
  tier?: 'runs' | 'minor' | 'major' | 'broken'; body?: string; platform?: string; createdAt: number
  replies?: { id?: string; author?: string; body: string; createdAt?: number }[]
  fixed?: { version: string; at: number }; disputed?: boolean
  specs?: { osVersion?: string; cpu?: string; gpu?: string; ramGb?: number }
}
export interface Page<T> { items: T[]; nextCursor?: string | null; isDone: boolean }
export interface Facets {
  total?: number; projectTypes?: unknown[]; operatingSystems?: unknown[]
  consoles: { id: string; name: string; brand: string }[]
}
// Names match the API's own query parameters. Lists are comma separated.
export interface AppQuery {
  search?: string; sort?: 'added' | 'updated' | 'rating' | 'name'; cursor?: string; limit?: number
  consoles?: string; makers?: string; platforms?: string; projectTypes?: string; genres?: string; formats?: string
  verdicts?: string; setup?: 'easy'; ai?: 'no-generated' | 'no-ai'; developer?: string; hideDevelopers?: string
}
// Everything read from the catalog says whether it is an old copy shown because the site couldn't be reached.
export interface Fetched<T> { data: T; stale: boolean }

// ---- Our own library ----
export interface Installed {
  version: string; releaseId?: string; assetName?: string; os: 'windows' | 'linux'
  dir: string; exe?: string | null // exe: chosen program, relative to dir; empty means ask
  installedAt: number
  checked: boolean // the download matched a recorded checksum
}
export interface Entry {
  key: string // catalogId for catalog apps, otherwise "repo-", "local-" or "dir-" + id. Safe as a folder name.
  kind: 'catalog' | 'repo' | 'local' | 'folder'
  name: string
  app?: CatalogApp // last copy seen, so the library works offline
  addedAt: number
  installed?: Installed
  lastPlayed?: number
  playMs?: number
  updateMode?: 'auto' | 'ask' | 'pinned' // unset: follow the setting
  skipVersion?: string
  update?: { version: string; releaseId: string } // a newer release that can be installed
  withdrawn?: string // why the installed version was pulled
  launchOptions?: string // same style as games: VAR=1 -flag
  running?: boolean // filled in when read, never saved
}
export type JobState = 'queued' | 'downloading' | 'checking' | 'unpacking' | 'done' | 'error' | 'cancelled'
export interface Job {
  id: string; key: string; name: string; art?: string; version: string; kind: 'install' | 'update'
  state: JobState; received: number; total: number; error?: string; startedAt: number; finishedAt?: number
}
export interface RecompsSettings {
  appsDir: string
  updateMode: 'auto' | 'ask'
  maxDownloads: number
}
export interface InstallOptions {
  releaseId?: string // unset: newest verified release with a file for this computer
  assetId?: string
  confirmed?: boolean // the user said yes to an unverified release or a file without a checksum
}
export type InstallResult =
  | { ok: true; jobId: string }
  | { ok: false; reason: 'choose'; assets: Asset[] } // several files fit: ask, then call again with assetId
  | { ok: false; reason: 'confirm'; message: string } // ask, then call again with confirmed: true
  | { ok: false; reason: 'error'; message: string }
export type PlayResult = { ok: true } | { ok: false; reason: 'choose-program'; programs: string[] } | { ok: false; reason: 'error'; message: string }

export interface RecompsApi {
  // Catalog
  apps(q: AppQuery): Promise<Fetched<Page<CatalogApp>>>
  games(search: string): Promise<Fetched<Page<Game & { appCount?: number }>>>
  facets(): Promise<Fetched<Facets>>
  app(slug: string): Promise<Fetched<AppDetail>>
  readme(slug: string): Promise<Fetched<{ markdown: string; rawBase?: string; htmlBase?: string }> | null>
  releases(slug: string, cursor?: string): Promise<Fetched<Page<Release>>>
  reviews(slug: string, cursor?: string): Promise<Fetched<Page<Review>>>
  // Library
  library(): Promise<Entry[]>
  add(slug: string): Promise<Entry>
  remove(key: string): Promise<void> // takes it off the list; refused while installed
  rename(key: string, name: string): Promise<void>
  setEntry(key: string, patch: Pick<Partial<Entry>, 'updateMode' | 'skipVersion' | 'launchOptions'>): Promise<void>
  install(slug: string, opts?: InstallOptions): Promise<InstallResult> // also updates; adds to the library
  uninstallInfo(key: string): Promise<{ dir: string; bytes: number; saves: string[] }> // saves: files that will be kept
  uninstall(key: string): Promise<void>
  play(key: string): Promise<PlayResult>
  programs(key: string): Promise<string[]>
  setProgram(key: string, exe: string | null): Promise<void>
  openFolder(key: string): Promise<void>
  checkUpdates(): Promise<void>
  // Downloads
  jobs(): Promise<Job[]>
  cancelJob(id: string): Promise<void>
  retryJob(id: string): Promise<void>
  clearJobs(): Promise<void> // finished ones only
  // Settings and misc
  settings(): Promise<RecompsSettings>
  setSettings(patch: Partial<RecompsSettings>): Promise<RecompsSettings>
  pickFolder(): Promise<string | null>
  openLink(url: string): Promise<void> // http and https only
}

export interface RecompsEvents {
  library: Entry[] // the whole library, after any change
  jobs: Job[] // all jobs, at most about 4 times a second
}
