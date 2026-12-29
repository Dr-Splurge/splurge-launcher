
## Ports

All in `src/panels/ports/`. Popups are opened by their function; no props to pass from a screen.

- `AddApp`: `addApp()`
- `AppCard`: `AppCard{app, entry, selected?, selecting?, onToggle?}`; `gridClass`, `cardClass`, `useOpenApp()`
- `AppState`: `AppState{app, entry, slug, full}`
- `ArtTools`: `CropPicture{entry, slot, use}`, `OtherArt{entry, slot, use}`
- `Artwork`: `artwork(key)`
- `Browser`: `BrowserHost{}`
- `Cards`: `Card{ports, picture, act, selected, selecting, order}`, `ListRow{ports, act, selected, selecting, open, order}`, `showPorts(ports, open)`
- `CatalogTags`: `CatalogTags{app, consoles}`
- `DiscoverFilters`: `DiscoverFilters{d}` (d = `useDiscover()`)
- `Filters`: `FilterFields{value, library, onChange}`, `useConsoleName()`, `filterCount(f)`
- `GameFiles`: `gameFiles(key, only?)`, `addRomFolder(console?)`
- `Manage`: `Manage{entry}`
- `Markdown`: `Markdown{text, rawBase?, htmlBase?, find?, html?}`, `Viewer{images, start, close}`
- `Mods`: `Mods{slug, entry?, launcher?}`
- `MusicControls`: `MusicControls{}`
- `PadCapture`: `captureButton(action, label)`
- `Picture`: `Picture{entry?, app?, kind?, name, className?}`, `Logo{entry?, app?, className}`
- `Playlists`: `PlaylistNav{top, views, lists, at, open}`, `newPlaylist`, `editPlaylist`, `addPlaylist`, `sharePlaylist`, `deletePlaylist`, `playlistMenu`
- `PortDownloadRow`: `PortDownloadRow{entry?, art?, name, note, bar?, under?, children?}` (an `li`)
- `PortSettings`: `PortSettings{appKey, list, running, reload}`
- `PortSettingsRows`: `PortSettingsRows{section?, search}` (section = a section title; search box and Ctrl+F belong to the screen)
- `Releases`: `Releases{slug, entry?, app}`
- `Reports`: `Reports{slug, app}`
- `Saves`: `Saves{entry}`
- `Setup`: `Setup{entry}`, `SetupChips{entry}`
- `Shelves`: `Shelves{done}` (put it in `ask()`)
- `ViewOptions`: `viewOptions()`
- `Welcome`: `welcome()`
- `menus`: `menu`, `appMenu`, `catalogMenu`, `editTags`, `manageTags`, `appPlaylists`, `hideApp`, `hideDeveloper`, `Toggle{on, onClick}`
- `pc`: `NativeOffer{entry}`, `RunnerRows{entry}`, `pcItems(entry)`, `addToSteam`, `removeFromSteam`, `desktopShortcut`

## Games

All in `src/panels/games/` (import from `index.ts`). Root class `p-<name>`; page = `useGamePage`, store = `useStoreGame`, all = `useAllGames`, mods = `useMods`, downloads = `useDownloads`.

- `GameMods`: `GameMods{title, gameId}` (gameId `string | null`; renders `ModSearch` itself)
- `ModSearch`: `ModSearch{mods, title, gameId}`
- `ExePicker`: `ExePicker{page}` (nothing unless picking)
- `LaunchSettings`: `LaunchSettings{page}` (nothing without an exe)
- `DownloadState`: `DownloadState{game: store}`
- `StoreNotice`: `StoreNotice{text}`
- `Sources`: `Sources{game: store}`
- `Screenshots`: `Screenshots{urls}`
- `AboutGame`: `AboutGame{meta, description?, size?, genres?, loading?}`
- `FileBrowser`: `FileBrowser{root, onClose}`
- `CollectionMenu`: `CollectionMenu{game}`
- `NameForm`: `NameForm{initial?, action, onDone(name?)}`
- `AddGames`: `AddGames{collection, onClose}`
- `CollectionOptions`: `CollectionOptions{collection}` (give `key={collection.id}`)
- `BrowseFilters`: `BrowseFilters{all}`
- `SiteStatus`: `SiteStatus{all}`
- `DownloadRow`: `DownloadRow{item, actions: downloads}`
- `SettingsRows`: `SettingsRows{section}` (`downloads | sites | mods | profile | look`)

## Shared

All in `src/panels/shared/` (import from `index.ts`).

- `LookRows`: `LookRows{}` (the Look choice; Ports settings use this too)
- `OnScreenKeyboard`: `OnScreenKeyboard{}` (mount once, LAST, so it opens above other dialogs)
- `UpdateBanner`: `UpdateBanner{}` (mount once, in the frame)
- `ModToast`: `ModToast{}` (mount once)
- `NoticeBanner`: `NoticeBanner{}` (mount once)
- `Dot`: `Dot{color?, on?}`
- `useReturnFocus()`: call inside a popup; focus goes back to the opener on close
