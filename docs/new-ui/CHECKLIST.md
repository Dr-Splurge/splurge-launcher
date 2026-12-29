# Feature checklist (182 from features.md + R1-R4 ratings): tick when it works in that look

| Id | Feature | Core hook/action | Panel or screen | Daylight | Hat Trick |
|---|---|---|---|---|---|
| G1 | Top tabs reach every Games place | core/nav places | Frame | [x] | [x] |
| G2 | LB and RB step through places | core/nav tabIndexFor | Frame hints | [x] | [x] |
| G3 | Switch to Recomps and Ports side | core/nav side | Frame | [ ] | [ ] |
| G4 | Clock, window buttons, Deck Exit, drag | window.api | Frame, ui WindowButtons | [ ] | [ ] |
| G5 | Update banner with download and restart | useUpdate | UpdateBanner | [ ] | [ ] |
| G6 | Mod install toast from website links | useToasts | ModToast | [ ] | [ ] |
| G7 | Selected game art behind the app | core/backdrop | Frame (design may omit) | [ ] | [ ] |
| G8 | Game tiles with cover fallback and heart | core/covers, toggleFav | ui CoverTile | [x] | [x] |
| G9 | Hint bar with Back and Search | core/nav | look Hints | [x] | [x] |
| G10 | Featured game block with View button | useHome hero/open | home | [ ] | [ ] |
| G11 | Trending row with See all | useHome trending | home | [ ] | [ ] |
| G12 | New releases row with See all | useHome newGames | home, browse | [ ] | [ ] |
| G13 | One row per site section | useHome shelves | home, browse | [ ] | [ ] |
| G14 | Sideways shelves with mouse arrows | useHome shelves | ui Shelf | [ ] | [ ] |
| G15 | Browse by category buttons | useHome categories | home, browse | [ ] | [x] |
| G16 | Loading states with cached results first | useHome loading | home | [ ] | [ ] |
| G17 | Load error message with Retry | useHome error/reload | home | [ ] | [ ] |
| G18 | Library grid of installed games | useLibrary items | library | [x] | [x] |
| G19 | Empty library with Browse button | useLibrary | library | [x] | [x] |
| G20 | Game facts, cover, description and Back | useGamePage game | game | [x] | [x] |
| G21 | Collection button shows membership count | useCollections | CollectionMenu | [ ] | [x] |
| G22 | Play, Set and Change executable | useGamePage play/togglePicker | game | [ ] | [ ] |
| G23 | Browse local files of a game | useGamePage openFiles | FileBrowser | [ ] | [ ] |
| G24 | Uninstall or remove with confirmation | useGamePage uninstall | game, Dialog | [ ] | [x] |
| G25 | Launch error and finding-file notice | useGamePage error/installing | game | [ ] | [ ] |
| G26 | Pick the starting file, unpack, browse | useGamePage choices/unpack | ExePicker | [ ] | [ ] |
| G27 | Launch options, Proton, Steam entry | useGamePage saveOptions/remakeSteam | LaunchSettings | [ ] | [ ] |
| G28 | Missing library game with search link | useGamePage missing | game | [x] | [x] |
| G29 | Store game hero with status button | useStoreGame | storeGame | [ ] | [x] |
| G30 | Download button, queue, progress and errors | useStoreGame quickDownload/progress | DownloadState | [ ] | [ ] |
| G31 | Installing, Downloaded and Installed states | useStoreGame owned | DownloadState | [ ] | [ ] |
| G32 | Status notice with Open Downloads link | useStoreGame notice | storeGame | [ ] | [ ] |
| G33 | Badges, ratings and store buttons | useStoreGame meta/openSite | AboutGame | [ ] | [ ] |
| G34 | Genres, description, developer and features | useStoreGame meta | AboutGame | [ ] | [ ] |
| G35 | Download sources with site mirrors | useStoreGame downloadFrom/mirrors | Sources | [ ] | [ ] |
| G36 | Screenshots grid and full viewer | useStoreGame screenshots | Screenshots | [ ] | [ ] |
| G37 | About text and system requirements | useStoreGame meta | AboutGame | [ ] | [ ] |
| G38 | Loading and game not found states | useStoreGame finding | storeGame | [ ] | [ ] |
| G39 | Mods section opens with installed count | useMods state | GameMods | [x] | [x] |
| G40 | Mod profiles: switch, new, delete | useMods profile | GameMods | [ ] | [ ] |
| G41 | Update all, check updates, Proton files | useMods check/updateAll | GameMods | [ ] | [ ] |
| G42 | Unused mods and file clash notices | useMods keepUnused/removeUnused | GameMods | [ ] | [ ] |
| G43 | Installed mods sort, toggle, order, delete | useMods mine/toggle/move/remove | GameMods | [ ] | [ ] |
| G44 | Mod search, sort, category, game picker | useMods find | ModSearch | [ ] | [ ] |
| G45 | Mod result cards with install | useMods find/install | ModSearch | [ ] | [ ] |
| G46 | Search box across every site | useSearch run | browse | [x] | [x] |
| G47 | Controller hint before first search | useSearch searched | browse | [ ] | [ ] |
| G48 | Searching, nothing found and failed messages | useSearch loading/failed | browse | [ ] | [x] |
| G49 | Result count, grid, kept after Back | useSearch games | browse | [ ] | [ ] |
| G50 | All Games title, count, collecting note | useAllGames total/shown | browse | [x] | [x] |
| G51 | Site chips, counts, collect games, errors | useAllGames status/collect | SiteStatus | [ ] | [ ] |
| G52 | Note about sites that block apps | useAllGames status | SiteStatus | [ ] | [ ] |
| G53 | Filter box and site dropdown | useAllGames filter/site | BrowseFilters | [ ] | [ ] |
| G54 | Only show feature chips and Clear | useAllGames features/want | BrowseFilters | [ ] | [ ] |
| G55 | Endless scroll by 60 and empty | useAllGames moreRef/visible | browse | [ ] | [x] |
| G56 | Trending grid with ranks and sites | useTrending | browse | [x] | [x] |
| G57 | Trending spinner and Steam failure | useTrending | browse | [ ] | [ ] |
| G58 | Category buttons with counts, old links | useCategories | browse | [ ] | [x] |
| G59 | New collection button and name box | useCollections create | library, NameForm | [ ] | [x] |
| G60 | Collection cards with covers and count | useLibrary views | library | [x] | [x] |
| G61 | Collection colour and rename | useCollection rename/setColor | CollectionOptions | [ ] | [ ] |
| G62 | Add games popup with search | useCollection searchToAdd | AddGames | [ ] | [x] |
| G63 | Delete collection and remove a game | useCollection remove/removeGame | CollectionOptions | [ ] | [x] |
| G64 | Favorites view, heart removes a game | useLibrary favorites | library | [x] | [x] |
| G65 | Empty favorites with Browse button | useLibrary favorites | library | [ ] | [x] |
| G66 | Mods header counts, check all, settings | useModOverview checkAll | mods | [x] | [ ] |
| G67 | Your modded games with update badge | useModOverview modded | mods | [x] | [ ] |
| G68 | Ready to mod installed games | useModOverview ready | mods | [ ] | [ ] |
| G69 | Popular modding games with site links | useModOverview popular | mods | [ ] | [ ] |
| G70 | Nexus key notice, loading and error | useModOverview hasKey/error | mods | [ ] | [ ] |
| G71 | Download rows with progress and speed | useDownloads items | DownloadRow | [x] | [x] |
| G72 | Pause, Resume, Cancel and Clear buttons | useDownloads actions | DownloadRow | [ ] | [ ] |
| G73 | Approve install, delete, install anyway | useDownloads install/installAnyway | DownloadRow | [ ] | [ ] |
| G74 | Coloured notes and empty downloads state | useDownloads | downloads | [ ] | [x] |
| G75 | Download location, drives and concurrent limit | useSettings set/drives | SettingsRows downloads | [ ] | [ ] |
| G76 | Game sites switches, add and remove | useSettings sites | SettingsRows sites | [ ] | [ ] |
| G77 | Nexus key and mod link options | useSettings nexus/modLinks | SettingsRows mods | [ ] | [ ] |
| G78 | Export and import profile file | useSettings profile | SettingsRows profile | [ ] | [ ] |
| G79 | Settings saved note after changes | useSettings saved | settings, Toast | [ ] | [x] |
| G80 | Collection menu with ticks and new | useCollections | CollectionMenu | [ ] | [ ] |
| G81 | Screenshot viewer with arrows and Escape | none | Screenshots | [ ] | [ ] |
| G82 | In-app file browser popup | window.api.listFolder | FileBrowser | [ ] | [ ] |
| G83 | On-screen keyboard for text boxes | gamepad-keyboard event | OnScreenKeyboard | [x] | [ ] |
| G84 | A selects, B goes back | useGamepad | all screens | [x] | [x] |
| G85 | X favorite, Y search, bumpers tabs | useGamepad, core/nav | all screens | [x] | [x] |
| G86 | Delete actions need a second step | action after confirm | Dialog confirm | [x] | [x] |
| P1 | Ports places with LB and RB | usePortsBar places/step | Frame | [ ] | [x] |
| P2 | Tool buttons with order and More | usePortsBar buttons | Frame | [ ] | [ ] |
| P3 | Downloads badge counts jobs and updates | usePortsBar badge | Frame | [ ] | [ ] |
| P4 | Optional labels beside tool buttons | usePortsBar buttons | Frame | [ ] | [ ] |
| P5 | Music play, pause and next | useMusic | MusicControls | [ ] | [ ] |
| P6 | TV button and F11 key | enterTv | Frame | [ ] | [ ] |
| P7 | Back to Games button or switch | core/nav side | Frame | [ ] | [ ] |
| P8 | Notice banner with details and dismiss | onRecomps notice | NoticeBanner | [ ] | [ ] |
| P9 | Toast with Undo and one popup | actions ask/showToast | ui Dialog, Toast | [ ] | [ ] |
| P10 | Last played art behind the page | core/backdrop | Frame (design may omit) | [ ] | [ ] |
| P11 | Search games and ports, paste links | useDiscover text/games | discover | [ ] | [ ] |
| P12 | Sort by newest, updated, rating, name | useDiscover sort | discover | [ ] | [x] |
| P13 | Filters panel with count and selects | useDiscover filters | DiscoverFilters | [ ] | [ ] |
| P14 | Maker, console, genre and hidden switches | useDiscover toggle | DiscoverFilters | [ ] | [ ] |
| P15 | Removable filter chips and Clear all | useDiscover chips/clear | discover | [ ] | [ ] |
| P16 | Show games cards and Front page | useDiscover browse/games | discover | [ ] | [ ] |
| P17 | Select mode with bulk actions bar | useDiscover selection/addChosen | discover | [ ] | [ ] |
| P18 | Loading, nothing, retry, offline, look further | useDiscover results | discover | [ ] | [ ] |
| P19 | Featured slides of top apps | useFeatured | discover | [ ] | [x] |
| P20 | Shelves with See all and editor | useShelf, setDiscover | discover, Shelves | [ ] | [ ] |
| P21 | Catalog card details and menu | catalogMenu | PortCard | [ ] | [ ] |
| P22 | Card state button through install states | store jobs, install/play | AppState | [ ] | [ ] |
| P23 | Empty library with three ways in | useLib | portLibrary | [ ] | [ ] |
| P24 | Search your library box | useLib search | portLibrary | [ ] | [x] |
| P25 | Views and playlists with counts, reorder | useLib views/lists | Playlists | [ ] | [ ] |
| P26 | Continue playing and updates ready banners | useLib last/fresh | portLibrary | [ ] | [ ] |
| P27 | Sort list and reverse button | useLib sort | portLibrary | [ ] | [x] |
| P28 | Group by with collapse and pin | useLib groups | portLibrary | [ ] | [ ] |
| P29 | Library filters, tags, save smart playlist | useLib filters | FilterFields | [ ] | [ ] |
| P30 | View popup: layout, pictures, sizes, ports | setUi | ViewOptions | [ ] | [ ] |
| P31 | Multi select toolbar with bulk actions | useLib selection/bulk | portLibrary | [ ] | [ ] |
| P32 | Card badges, clicks and port picker | useLib act | PortCard | [ ] | [ ] |
| P33 | List layout with page beside it | useLib open, useAppPage | portLibrary, port | [ ] | [x] |
| P34 | Playlist header and followed list view | useLib lists | portLibrary | [ ] | [ ] |
| P35 | Library loading and nothing here states | useLib | portLibrary | [ ] | [ ] |
| P36 | Port header, facts, chips and links | useAppPage facts/chips | port | [ ] | [ ] |
| P37 | Header buttons for state and menus | useAppPage | AppState, port | [ ] | [ ] |
| P38 | Port tabs and top alerts | useAppPage tabs/withdrawn | port | [ ] | [x] |
| P39 | About tab with project description page | recomps.readme | Markdown | [ ] | [ ] |
| P40 | Releases tab with filters and install | useAppPage, install | Releases | [ ] | [ ] |
| P41 | Player reports with rating bar, filters | recomps.reviews | Reports | [ ] | [ ] |
| P42 | Browse and install mods for a port | recomps.mods | PortMods | [ ] | [ ] |
| P43 | Installed mods manage, update, mod page | recomps.toggleMod/removeMod | PortMods | [ ] | [ ] |
| P44 | Saves places, backups, sync and restore | recomps.saves | Saves | [ ] | [ ] |
| P45 | Port's own settings controls | recomps.setPortSetting | PortSettingsTab | [ ] | [ ] |
| P46 | Manage name, folder, updates, Steam, options | recomps.setEntry/setMeta | Manage | [ ] | [ ] |
| P47 | Uninstall, remove and game file setup | uninstall/remove, setup | Manage, Setup | [ ] | [ ] |
| P48 | Ways to play and previous next | useAppPage prevNext | port | [ ] | [ ] |
| P49 | Game group header and Back | useGameGroup | gameGroup | [ ] | [x] |
| P50 | Game facts and its ports cards | useGameGroup | gameGroup | [ ] | [x] |
| P51 | Developer header, badges, links, hide | useDeveloper | developer | [ ] | [ ] |
| P52 | Developer's apps with Show more | useDeveloper apps | developer | [ ] | [ ] |
| P53 | Active downloads with queue and cancel | usePortDownloads active | PortDownloadRow | [ ] | [ ] |
| P54 | Updates waiting with notes and Update all | usePortDownloads updates | portDownloads | [ ] | [ ] |
| P55 | Failed and finished with Retry, Play | usePortDownloads failed/finished | portDownloads | [ ] | [ ] |
| P56 | Search settings box with Ctrl F | usePortSettings search | portSettings | [ ] | [ ] |
| P57 | Updates, timing, pre-releases, concurrent downloads | usePortSettings save | PortSettingsRows | [ ] | [ ] |
| P58 | Easy setup and game file folders | usePortSettings save | PortSettingsRows | [ ] | [ ] |
| P59 | Apps folders, missing apps, console folders | usePortSettings pickDir | PortSettingsRows | [ ] | [ ] |
| P60 | Discover card click and look options | setDiscover | PortSettingsRows | [ ] | [ ] |
| P61 | Hide owned and hidden from Discover | setDiscover | PortSettingsRows | [ ] | [ ] |
| P62 | Access tokens for other sources | usePortSettings tokens | PortSettingsRows | [ ] | [ ] |
| P63 | Save backups, sync folder, kept downloads | usePortSettings kept | PortSettingsRows | [ ] | [ ] |
| P64 | Interface size, background, top buttons | setWindow, background | PortSettingsRows | [ ] | [ ] |
| P65 | Music folder, playlist, volume, sounds | usePortSettings music | PortSettingsRows | [ ] | [ ] |
| P66 | Controller swap, buttons, scroll, Proton | setWindow, captureButton | PortSettingsRows, PadCapture | [ ] | [ ] |
| P67 | Welcome again and reset settings | welcome, resetSettings | PortSettingsRows | [ ] | [ ] |
| P68 | App menu with all entry actions | appMenu | menus | [ ] | [ ] |
| P69 | Catalog menu for apps outside library | catalogMenu | menus | [ ] | [ ] |
| P70 | Add an app: web, program, folder, found | addApp | AddApp | [ ] | [ ] |
| P71 | Playlist popups: make, share, follow, import | newPlaylist, playlistMenu | Playlists | [ ] | [ ] |
| P72 | App tags, manage tags, catalog tags | editTags, manageTags | menus, CatalogTags | [ ] | [ ] |
| P73 | Install questions: folder, file, installer, program | install, chooseProgram | Dialog | [ ] | [ ] |
| P74 | Update offers and save conflict popups | play flow | Dialog | [ ] | [ ] |
| P75 | Confirmations and Steam, shortcut messages | confirm, pc | Dialog, pc | [ ] | [ ] |
| P76 | Guided game file popup | gameFiles | GameFiles | [ ] | [ ] |
| P77 | Artwork popup with crop and search | artwork | Artwork | [ ] | [ ] |
| P78 | Button capture, file browser, rename popups | captureButton, setChooser | PadCapture, Browser | [ ] | [ ] |
| W1 | Welcome: apps folder and game folders | welcome | Welcome | [ ] | [ ] |
| W2 | Welcome: update timing and library look | welcome, setUi | Welcome | [ ] | [ ] |
| T1 | Full screen in TV mode, restored after | useTvTabs fullscreen | TvApp | [ ] | [ ] |
| T2 | Enter and leave TV mode ways | enterTv/leaveTv/startTv | Frame, TvApp | [ ] | [ ] |
| T3 | TV tab strip with console tabs | useTvTabs tabs | TvApp | [ ] | [ ] |
| T4 | Downloading button, TV downloads, clock | useTvTabs, usePortDownloads | TvApp | [ ] | [ ] |
| T5 | TV Home hero and title rows | useTvHome rows | TV home | [ ] | [ ] |
| T6 | TV library grid with jumps, sorting | useTvLibrary | TV grid | [ ] | [ ] |
| T7 | TV Playlists tab rows | store playlists | TV playlists | [ ] | [ ] |
| T8 | TV Discover search, shelves, results | useTvDiscover | TV discover | [ ] | [ ] |
| T9 | TV app screen with big button | useTvApp | TV app | [ ] | [ ] |
| T10 | TV app options and hold uninstall | useTvApp options | TV app, Hold | [ ] | [ ] |
| T11 | TV tile badges, progress and pinning | useTvHome pin | TV tiles | [ ] | [ ] |
| T12 | TV settings rows | useTvSettings | TV settings | [ ] | [ ] |
| T13 | TV menu and first press offer | useTvTabs menu, useTvOffer | TvApp, Dialog | [ ] | [ ] |
| T14 | Each TV page remembers its focus | places maps | TvApp, tiles | [ ] | [ ] |
| T15 | Controller buttons and footer hints | useTvTabs, tv/actions | TvApp | [ ] | [ ] |
| T16 | Hint names follow controller and settings | tv/logic padStyle/buttonName | TvApp Key | [ ] | [ ] |
| R1 | Rating under port name on cards | reportTiers, verdict | ui Rating, PortCard | [ ] | [x] |
| R2 | Rating in library list layout rows | reportTiers, verdict | ui Rating line, ListRow | [ ] | [x] |
| R3 | Rating under name on TV tiles | reportTiers, verdict | ui Rating tv, TV tiles | [ ] | [ ] |
| R4 | Port page rating click opens reports | useAppPage showReports | ui Rating full, port | [ ] | [x] |
