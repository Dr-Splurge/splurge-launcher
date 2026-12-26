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
  verifiedPrerelease?: CatalogApp['verified'] // newer than verified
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
  checking?: {
    version: string; releasedAt: number; checkEndsAt?: number; reasons?: string[]; earlyAccess: boolean; prerelease?: boolean
    release?: Pick<Release, 'releaseId' | 'version' | 'assets' | 'installationOverride'> // only with earlyAccess
  }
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
export interface Fetched<T> { data: T; stale: boolean; old?: boolean } // old: a saved copy shown at once; ask again for the fresh one

// ---- Our own library ----
export interface Installed {
  version: string; releaseId?: string; assetName?: string; os: 'windows' | 'linux'
  dir: string; exe?: string | null // exe: chosen program, relative to dir; empty means ask
  installedAt: number
  releasedAt?: number // of the installed release, to tell whether another one is newer
  assetOs?: string // which system's build it is
  early?: boolean // installed before the catalog's check had finished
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
  | { ok: false; reason: 'confirm'; message: string; releaseId: string; assetId: string } // ask, then call again with these two and confirmed: true
  | { ok: false; reason: 'installer'; canRun: boolean; file: string } // downloaded, only an installer: ask, then runInstaller or keepInstaller
  | { ok: false; reason: 'error'; message: string }
export type PlayResult = { ok: true } | { ok: false; reason: 'needs-admin'; note?: string } /* ask, then play(key, true) */ | { ok: false; reason: 'saves-differ' } /* see saves(key), then resolveSync */ | { ok: false; reason: 'needs-file' } /* see setup(key) */ | { ok: false; reason: 'choose-program'; programs: string[] } | { ok: false; reason: 'error'; message: string }

export interface RecompsApi {
  // Catalog
  apps(q: AppQuery, old?: boolean): Promise<Fetched<Page<CatalogApp>>> // old: a saved copy at once if there is one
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
  uninstall(key: string, keepFiles?: boolean): Promise<void>
  play(key: string, admin?: boolean): Promise<PlayResult> // admin: only after 'needs-admin', on the user's click
  appFiles(key: string): Promise<string[]> // files of its own folder that setProgram also takes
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

// ================= Phase 2 (these merge into the interfaces above) =================
export type ArtSlot = 'cover' | 'hero' | 'logo' | 'icon'
export interface Entry {
  tags?: string[] // the user's own, up to 20 of 50 characters
  hidden?: boolean // hidden from the library
  art?: Partial<Record<ArtSlot, number>> // the user's own pictures; the number changes when the picture does. Read with artData()
  prereleases?: boolean // unset: follow the setting
  timing?: 'wait' | 'early' // unset: follow the setting
}
export interface RecompsSettings {
  timing: 'wait' | 'early' // wait: only releases past the catalog's 48 hour check. early: also checked early-access ones
  prereleases: boolean
  ui: Record<string, unknown> // window-side choices (layout, sort, shelves, hidden from Discover...). Up to 200 KB, stored as is
}
export interface LibraryFilter {
  text?: string; consoles?: string[]; types?: string[]; genres?: string[]; formats?: string[]; verdicts?: string[]
  platforms?: string[]; tags?: string[]; installed?: boolean; managed?: 'catalog' | 'user'
}
export interface FollowedItem { app?: CatalogApp; custom?: { provider: string; repository: string; name: string; assetFilter?: string }; url?: string }
export interface Playlist {
  id: string; name: string; description?: string
  kind: 'manual' | 'smart' | 'followed'
  keys: string[] // library entries, in order (for smart: extra hand-picked ones)
  filter?: LibraryFilter // smart
  slug?: string; owner?: string; items?: FollowedItem[]; unavailable?: number; checkedAt?: number // followed
}
export interface RecompsApi {
  game(slug: string): Promise<Fetched<{ game: Game; apps: CatalogApp[] }>>
  developer(key: string): Promise<Fetched<Record<string, unknown>>>
  setMeta(key: string, patch: Pick<Partial<Entry>, 'tags' | 'hidden' | 'prereleases' | 'timing'>): Promise<void>
  renameTag(from: string, to: string | null): Promise<void> // null deletes it everywhere
  playlists(): Promise<Playlist[]> // in the user's order
  savePlaylist(p: Pick<Playlist, 'name' | 'kind' | 'keys'> & Partial<Playlist>): Promise<Playlist> // no id: new
  deletePlaylist(id: string): Promise<void>
  orderPlaylists(ids: string[]): Promise<void>
  followList(link: string): Promise<Playlist> // a quiverlauncher.com list link or its short name
  refreshLists(): Promise<void> // followed lists older than an hour
  sharePlaylist(id: string): Promise<string> // a text code the user can paste to a friend
  importPlaylist(code: string): Promise<{ playlist: Playlist; missing: number }> // adds the catalog apps to the library
  setArt(key: string, slot: ArtSlot, from: { file: string } | { url: string } | { data: string } | null): Promise<void> // data: a PNG or JPEG data: URL (a crop). null: back to normal
  pickImage(): Promise<string | null>
  artData(key: string, slot: ArtSlot): Promise<string | null> // data: URL
  artSearch(text: string, slot: ArtSlot): Promise<{ url: string; from: string }[]>
  updateAll(): Promise<number> // how many were started
  moveJob(id: string, by: number): Promise<void> // among queued ones
}
export interface RecompsEvents { playlists: Playlist[] }

// ================= Phase 3 =================
export type Provider = 'github' | 'gitlab' | 'gitea' | 'bitbucket' | 'feed'
export interface Source { provider: Provider; host: string; repository: string; assetFilter?: string; feedUrl?: string; web: string; identity?: string } // repository: owner/name; web: page to open; identity: the host's id and owner
export interface RomFolder { path: string; console?: string } // console id from facets; unset: any
export interface Candidate { path: string; label?: string; match: 'exact' | 'likely' } // exact: a known fingerprint matched
export interface SetupSlot {
  id: string; label: string; prompt?: string; required: boolean; kind: 'file' | 'folder'; extensions: string[]
  state: 'missing' | 'ready' | 'skipped'; using?: string // the user's copy
}
export interface SetupStatus {
  slots: SetupSlot[]; off: boolean // off: the user turned easy setup off for this app
  step?: { label: string; command: string } // the port's own setup program; only runSetupStep runs it
}
export interface Entry {
  source?: Source // kind 'repo'
  program?: string // kind 'local': full path of a program that stays where it is
  folder?: string // kind 'folder': the folder the user fills
  setup?: Record<string, { path?: string; skipped?: boolean }>
  setupOff?: boolean
  markers?: string[] // marker files such as portable.txt the user wants beside the program
  games?: { name: string; exe: string }[] // several games in one download
  sourceTrusted?: boolean // the user said yes to this source once
  missing?: boolean // its folder or program isn't there (a drive not connected?). Filled in when read, never saved
}
export interface RecompsSettings {
  romFolders: RomFolder[]
  easySetup: boolean
  extraAppsDirs: string[] // other folders apps may be installed in; appsDir is the default one
  portableMarkers: boolean // make the catalog's marker files (portable.txt...) on install
  setupDone: boolean // first-run questions answered or skipped
}
export interface InstallOptions { dir?: string } // one of appsDir / extraAppsDirs
export interface RecompsApi {
  probeSource(url: string, provider?: Provider): Promise<{ source: Source; name: string; description?: string; catalog: CatalogApp[]; files: string[] }> // catalog: the same project already listed
  addSource(source: Source, name: string): Promise<Entry>
  addProgram(path: string, name: string): Promise<Entry>
  pickProgram(): Promise<string | null>
  addFolder(name: string): Promise<Entry> // makes an empty folder for the user to fill
  setSource(key: string, assetFilter: string | null): Promise<void>
  tokens(): Promise<string[]> // hosts that have one, never the token itself
  setToken(host: string, token: string | null): Promise<void>
  setup(key: string): Promise<SetupStatus>
  setupFind(key: string, slotId: string): Promise<Candidate[]> // looks in the ROM folders
  setupPick(key: string, slotId: string): Promise<string | null> // file or folder chooser
  setupUse(key: string, slotId: string, path: string): Promise<{ ok: true; label?: string } | { ok: false; message: string }> // path from setupFind or setupPick
  setupSkip(key: string, slotId: string, skipped: boolean): Promise<void>
  setSetupOff(key: string, off: boolean): Promise<void>
  setMarkers(key: string, names: string[]): Promise<void>
  setVersion(key: string, version: string): Promise<void> // a copy the user added by hand
  orphans(): Promise<{ dir: string; name: string; ignored?: boolean }[]> // app folders not in the library
  ignoreOrphan(dir: string, ignored: boolean): Promise<void>
  runInstaller(key: string): Promise<{ declined: boolean; programs: { label: string; path: string }[] }> // on the user's click only; resolves when it closes
  keepInstaller(key: string): Promise<void> // opens its folder
  finishInstaller(key: string, program: string): Promise<void> // one of runInstaller's programs, or one from pickProgram
  adoptOrphan(dir: string, name: string): Promise<Entry>
  moveApp(key: string, dir: string): Promise<void> // to another apps folder
  relocate(key: string): Promise<boolean> // the user points at a folder that was moved
  runSetupStep(key: string): Promise<void> // on the user's click only
}
export interface RecompsEvents { notice: { key: string; message: string; detail?: string } } // detail: the app's last output

// ================= Phase 4 =================
export interface SaveBackup {
  id: string; key: string; at: number; bytes: number; files: number
  why: 'played' | 'update' | 'uninstall' | 'restore' | 'manual' | 'sync'
  version?: string; os: string; from: 'here' | 'sync' // sync: found in the sync folder, made on another computer
  computer?: string // a random label made once per computer, never its real name
}
export interface SaveState {
  known: boolean // whether we know where this app keeps its saves
  places: { path: string; from: 'catalog' | 'found' | 'user'; exists: boolean }[]
  suggestions: string[] // folders the app wrote to while playing that look like saves; the user must approve them
  backups: SaveBackup[] // newest first
  sync: 'off' | 'same' | 'ours-newer' | 'theirs-newer' | 'conflict' | 'folder-missing'
  theirs?: SaveBackup; warning?: string
  asks?: boolean // Play asks before taking the synced saves
  unknown?: { label: string; name: string }[] // places the synced saves name that this computer has none for
}
export interface RecompsSettings {
  backups: boolean; keepBackups: number // default on, 10
  syncDir: string | null // a folder Dropbox, OneDrive or Syncthing copies
  runner: string | null // Linux: Proton or Wine for apps with no choice of their own; null: the best one
}
export interface ModItem {
  id: string; provider: 'thunderstore' | 'gamebanana'; name: string; author?: string; summary?: string; icon?: string
  version?: string; updatedAt?: number; downloads?: number; likes?: number; nsfw?: boolean; web: string; categories?: string[]
}
export interface InstalledMod { id: string; provider: ModItem['provider']; name: string; version: string; icon?: string; web: string; fileId?: string; update?: string; needs?: string[]; enabled: boolean }
export interface ModQuery { provider?: ModItem['provider']; text?: string; sort?: 'popular' | 'new' | 'updated' | 'rated'; page?: number; nsfw?: boolean }
export type ModInstallResult = { ok: true } | { ok: false; reason: 'choose'; files: { id: string; name: string; size?: number; note?: string }[] } | { ok: false; reason: 'error'; message: string }
export interface Entry {
  savePlaces?: string[] // folders or files the user approved, outside the catalog's own list
  savesOff?: boolean
  savePlaceLabels?: Record<string, string> // savePlaces picked for a place another computer named: path -> that name
  mods?: InstalledMod[]
  proton?: string // Linux: which Proton or Wine to use; unset: the best one
  prefix?: string // Linux: the user's own prefix folder
  inSteam?: 'launcher' | 'direct'
}
export interface RecompsApi {
  saves(key: string): Promise<SaveState>
  backupNow(key: string): Promise<SaveBackup | null> // null: nothing changed
  restoreBackup(key: string, id: string): Promise<{ replaced: number }> // backs up the current saves first
  deleteBackup(key: string, id: string): Promise<void>
  pickSavePlace(key: string): Promise<string | null> // asks for a folder and approves it
  approveSavePlace(key: string, path: string): Promise<void> // one of suggestions
  removeSavePlace(key: string, path: string): Promise<void>
  setSavesOff(key: string, off: boolean): Promise<void>
  resolveSync(key: string, take: 'ours' | 'theirs' | 'later'): Promise<string | null> // later: play once without the synced saves. Answers what was left out
  pickSyncPlace(key: string, label: string): Promise<string | null> // asks for the folder of one of saves().unknown
  mods(key: string, q: ModQuery): Promise<{ items: ModItem[]; more: boolean }>
  modInfo(key: string, provider: string, id: string): Promise<{ item: ModItem; body: string; images: string[]; needs: string[] }>
  installMod(key: string, provider: string, id: string, fileId?: string): Promise<ModInstallResult>
  removeMod(key: string, provider: string, id: string): Promise<void>
  toggleMod(key: string, provider: string, id: string, on: boolean): Promise<void>
  checkMods(key: string): Promise<InstalledMod[]>
  steamAdd(keys: string[], how: 'launcher' | 'direct'): Promise<{ added: number; waiting: boolean; message?: string }> // waiting: written once Steam closes
  steamRemove(keys: string[]): Promise<void>
  desktopShortcut(key: string): Promise<string> // where it was put
  runners(): Promise<{ path: string; name: string }[]> // Linux: Proton and Wine
  setRunner(key: string, patch: { proton?: string | null; prefix?: string | null }): Promise<void>
  stopApp(key: string): Promise<void> // ends the running app and what it started: asks, then forces after 5 s
}

// ================= Phase 5 =================
export interface PortSetting { // one switch, choice or slider a port offers in its own setup file
  id: string; label: string; help?: string; group?: string; advanced?: boolean
  kind: 'switch' | 'choice' | 'slider' | 'text'
  options?: { value: string; label: string }[]; min?: number; max?: number; step?: number
  value: string | number | boolean | null; initial?: string | number | boolean | null
  disabled?: boolean // the port only uses it while another setting has a certain value
}
export interface Entry {
  portArgs?: Record<string, string> // command line settings the user changed, by setting id
  assetKind?: 'appimage' | 'archive' | 'other' // of the file installed last
  installer?: { dir: string; file: string; sha256: string; version: string; releaseId: string; releasedAt: number; assetName: string; checked: boolean } // downloaded, waiting for the user
}
export interface RecompsSettings {
  consoleFolders: 'off' | 'short' | 'full' // new installs go in a folder per console
  ignoredOrphans: string[] // set with ignoreOrphan
  consoleDirs: string[] // console folders installs have made: containers, never an app themselves
}
export interface RecompsSettings {
  keepDownloads: boolean; keepDownloadsGb: number // off, 50: keep checked downloads so reinstalling works offline
  musicDir: string | null // the user's own music, played in recomps mode
}
export interface RecompsApi {
  portSettings(key: string): Promise<PortSetting[]> // [] when the port has none
  setPortSetting(key: string, id: string, value: string | number | boolean): Promise<void>
  nativeBuild(key: string): Promise<{ version: string } | null> // Linux: a Linux build now exists for an app installed as its Windows build
  keptDownloads(): Promise<{ bytes: number; files: number }>
  clearKeptDownloads(): Promise<void>
  music(): Promise<{ name: string; url: string; folder?: string }[]> // recomps-media: addresses the window can play; folder: its playlist
  launcherSkip(key: string): Promise<boolean | null> // null: the port offers no way past its own launcher window
  setLauncherSkip(key: string, skip: boolean): Promise<void>
  setBackground(from: { file: string } | { url: string } | null): Promise<void> // picture behind the library
  background(): Promise<string | null> // data: URL
  resetSettings(): Promise<RecompsSettings> // choices only; library, saves and apps stay
  recovered(): Promise<string | null> // a plain message when damaged data was replaced by its backup copy at start
  shell(): Promise<{ gameMode: boolean; tv: boolean; fullscreen: boolean }> // tv: started with --tv-mode
  setFullscreen(on: boolean): Promise<void>
  appFromLink(link: string): Promise<string | null> // the slug of a pasted quiverlauncher.com/apps/... address
  // Folder names for the controller browser. null: drives, home, removable drives. files: only those with these extensions.
  browse(path: string | null, extensions?: string[], hidden?: boolean): Promise<{ path: string; parent: string | null; dirs: string[]; files: string[] }>
  browsePick(path: string): Promise<void> // the next chooser call answers with this instead of opening a system dialog
}
