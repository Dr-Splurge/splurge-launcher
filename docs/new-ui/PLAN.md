# New UI plan: Daylight (dark default, light) and Hat Trick

Designs: `E:\Claude Code\splurge-ui-designs` (PLAN.md A/B; clean/, playful/ RULES + WHERE; features.md). Tick `CHECKLIST.md` per feature and look.
Layers: `src/core` (hooks, no JSX) <- `src/panels` (long tail) and `src/looks/*` (frame, main screens) -> `src/ui` (parts). Look files hold layout only.

## As built
Sections 1 to 6 are the plan as written before the work; where they differ from this, this wins.
- `src/pages`, `src/components`, `src/recomps/pages`, the old bars, `useIsOld` and the old-page fallback in `looks/Screens.tsx` are gone. A look without a screen id shows nothing.
- Games screens: `src/looks/<look>/*.tsx` on `src/core/use*.ts` and `src/panels/{games,shared}`. Ports screens: the same looks on `src/core/ports/*` and `src/panels/ports/*`.
- TV: `src/recomps/tv/*` (markup) on `src/core/tv/*`, styled by `looks/<look>/tv.css`; no `TvFrame.tsx`. TV has its own `Downloads.tsx`.
- `src/recomps/components/ui.tsx` keeps only `Art`, `StopButton`, `Offline`, `Credit`; `Rating` is in `src/ui`.
- The parts gallery (`#/gallery`) loads only in dev or when a test sets `splurge-gallery`.
- The game art behind the app is `core/backdrop.tsx`, drawn by `App.tsx` for every look; its strength and tint are each look's `--behind*` tokens. The Ports "Library background" picture is drawn by each look's Ports library.

## 0. Rules every worker follows
- Exactly ONE scrolling `<main>` per screen: `usePageMemory`, `useKeptPlace`, every IntersectionObserver and `useGamepad` use `document.querySelector('main')`. Navigation is a `<nav>`, popups carry `data-gamepad-trap`.
- Only the active look is mounted (never hide both with CSS). All look CSS is scoped `html[data-look=x]` (lazy CSS stays loaded after a switch).
- No colour (class, hex, inline style) in TSX. Exception: user data (collection colour, game ground colour) passed as a CSS variable. Layout-only Tailwind is fine.
- Keep `data-fav`, `data-focus-id`, `data-app`, `data-list`, `data-row`, `data-i`, `data-autofocus`, `data-gamepad-keys`, `data-tv-main`, `data-tv-options`, `data-tab` when moving markup.
- Do not move or add runtime imports to `src/recomps/{match,rules,pure,discover,mods,tv/logic}.ts`: node tests import them directly (`rules.ts`, `types.ts` are also used by electron).
- Check for every package: `npx tsc --noEmit`, `npx vite build`, `npm test`. (`npm run build` also packages an installer; not needed.) No commit unless asked.

## 1. Today's code (-> where it goes; trap)
Shell
- `main.tsx` restores mode, `startTv()`. Stays; apply look here before `createRoot` (CSP forbids inline script in index.html).
- `App.tsx` backdrop, bar, `<main>`, routes, ModToast, GamepadLayer, `useScrollReset`. -> look Frame + `looks/Screens.tsx`. `mode` in localStorage.
- `index.css` focus ring, `.tile`, `.readme`, `html.tv`, `reduce-motion`. -> `ui/base.css` + look css; keep focus rules for `:focus-visible` and `html[data-gamepad]`.
- `types.ts` `window.api` contract; unchanged. `utils/dedup.ts` pure; unchanged (ids `local-N` are positional, so saved links carry `?title=`).
Hooks / components
- `useGamepad.ts` rAF loop, 400/110 ms repeat, `gamepad-button` cancelable event, readonly text boxes, Deck: synthetic keydown suppressed and A blurs/refocuses for Steam keyboard, focus memory per hash by INDEX. Imports `links/tabIndexFor` from TopBar and `recompsLinks` from recomps/nav -> `core/nav.ts`.
  Left/right never leave their `nav|main` region, so a sidebar is unreachable: add only "if left/right finds nothing and a `nav[data-pad-side]` exists, look there (and back)".
- `useFavorites`, `useCollections` external stores on localStorage (`splurge-favorites`, `splurge-collections`); unchanged, COLORS stays in the hook (data).
- `usePageMemory.ts` per history-entry state + scroll; unchanged. Layout-effect order matters (stop listening before next page scrolls).
- `TopBar` links, clock (15 s), window buttons, Deck Exit, drag region. -> look Frame (+`ui` WindowButtons, Clock).
- `Gamepad.tsx` hint bar + on-screen keyboard -> `panels/OnScreenKeyboard`, look `Hints`. Hint bar is also mouse Back/Search.
- `Backdrop` `backdrop` event, 180 ms delay. Kept in core/backdrop; new looks may ignore it (flat grounds), `setBackdrop` calls stay harmless.
- `GameTile`: `fixCover` + `useCover` fallback chain (Steam tall -> header -> site -> title), F key, wide art. -> `core/covers.ts` + `ui/Cover`. Shelf -> `ui/Shelf`.
- `ModBrowser` -> `core/useMods` + `panels/GameMods`. Trap: move up/down only in load order without category; 5 s arm; search merges pages; `onModStatus` filtered by gameId.
- `CollectionPicker` (+NameInput), `FileBrowser`, `ModToast`, `UpdateBanner` -> panels. UpdateBanner calls `checkForUpdate` AFTER subscribing; error only shown if downloading. Mount once, in Frame. NameInput: `null/false` state returns focus to opener.
Games pages
- `Home` module cache (`cachedSites/Trending`), empty answers never replace, covers for first 60 -> `useHome`.
- `Library` -> `useLibrary`. `Favorites`, `Collections` (+AddGameModal; `aria-disabled` keeps focus in popup) -> `useLibrary` views + `panels/AddGames`, `CollectionOptions`.
- `GameDetail` -> `useGamePage`. autoExe then picker; exports `cleanError` (-> core/errors). Proton/Steam entry Linux only; Deck uses FileBrowser.
- `UnifiedGameDetail` -> `useStoreGame`. Traps: rebuild by title (catalog, then search); PRIORITY mirror order; page promise cache ref; 60 s busy safety; status regex decides busy; `noticeAt`; subscriptions keyed on `game.id`; screenshot viewer owns arrows. About HTML is injected as today (keep source, do not widen).
- `AllGames` (13,500 rows) -> `useAllGames`. Keep: interleave, `useMemo` chain, limit +60 by observer (rootMargin 600px), `asked` set for covers, 5 s catalog reload throttle, 15 s feature retry, `useRemembered` filter/site/limit/want, `firstSite` ref. Never render all.
- `Search` -> `useSearch` (`latest` ref drops stale answers; `?q=` auto search then cleared). `Trending`, `Categories` (`/category/:slug` replaces to `/all?genre=`) -> `useBrowse*`.
- `Mods` -> `useModOverview`. `Downloads` speed smoothing (0.7/0.3, 1 s samples) -> `useDownloads`. `Settings` -> `useSettings` (Nexus key saves on blur; password field; export/import).
Ports (`src/recomps`)
- `store.ts`, `api.ts` (Proxy + chooser hook), `format/match/nav.ts`, `music.ts`, `useShell.ts`: already headless. Stay. `useShell` sets root font size and patches `navigator.getGamepads` (restore on leave).
- `actions.tsx` = one-question queue (`ask`, focus return, MutationObserver refocus), toast, plus flows (install/play/uninstall). Split: queue+flows stay logic, `Dialogs/Sheet` markup -> `ui/Dialog`. Games popups may use the same `ask`: mount `Dialogs` once in App, not in RecompsApp (keep close-on-path-change).
- `RecompsApp` Notice (module var survives), F11, welcome-once, backdrop layout effect (queries `img.blur-2xl`: replace with `core/backdrop.current()`), `useTvOffer`. Must stay mounted across a look switch.
- `RecompsBar` overflow "More" measured with ResizeObserver + configurable buttons (P2,P4,P64) -> look Frame using `core/usePortsBar`.
- `pages/Library.tsx` -> `useLib`. Traps: module `kept`; memoised cards need a stable `act` reading a `now` ref; shift-range anchor; `content-visibility`; pointer drag sort; list layout embeds `AppView`; X button = hidden `data-fav` span.
- `pages/Discover.tsx` -> `useDiscover`. Traps: module `kept`, `latest/loading` refs, `front` rule, mine filter applied client-side ("Look further"), pasted link, 300 ms debounce, scroll reset on new query, observer root main, rootMargin 1500px. `Front.tsx`: saved-then-fresh shelf, lazy near-screen rows, 7 s slides pause on hover/focus, off with reduced motion (existing behaviour; see section 7).
- `AppPage`/`AppView` -> `useAppPage`; `appTabs` map; `key={slug}` remount; prev/next uses `location.state.list` with replace.
- `components/Rating.tsx` (`Rating`, `RatingBar`, `tierBars`, `tierNames`), used by `AppCard` (card choice `verdict`), `library/Cards` (card, ports popup), `tv/tiles`, `AppPage` (button -> `show('Player reports')`), `app/Reports` (bar). `ListRow` shows only the verdict word. -> `ui/Rating`. Trap: `format.verdict` returns tailwind classes (make it a tone); counts come from `discover.reportTiers`; `tv/tiles` ROW=18 and row `h-[18rem]` include the rating, so change both together.
- `pages/app/*`, `GamePage`, `DeveloperPage`, `Downloads` (speed ref computed in render), `Settings*`, `components/*` -> panels/core. `settingsParts.Search` context hides rows.
- `tv/*`: own tabs, places map, `tv-jump` event, X/Y via `tv/actions` store, virtualised `tiles` use fixed rem sizes: a look may restyle but not resize without changing the constants. `Hold` 1.5 s. `entry.ts` pushes history with idx. `AppScreen` uses data attributes for arrow moves.
Electron: only the preload API is used; no change needed (optional: window `backgroundColor`).

## 2. Core hooks (`src/core/`)
- `nav.ts`: `places(side)` -> {id,label,to,match[]}[]; `tabIndexFor`; `links`. Games: Home, Library(/library,/favorites,/collections,/game), Browse(/browse,/search,/all,/trending,/categories,/category,/unified), Mods, Downloads, Settings. Ports: Library, Discover, Mods, Downloads, Settings.
- `useHome`: trending, newGames, shelves[{title,site,games}], categories, hero, cover(g), isFav, toggleFav, select(g), loading, error, reload, open(g)
- `useLibrary(view)`: games, loading, views[all,installed,favorites,collection ids], items, sort{by:name|added|lastPlayed,dir,set}, search, open(item), toggleFav
- `useCollection(id)`: collection, covers, rename, setColor, remove, addGame, removeGame, searchToAdd{query,set,run,results,searching}
- `useGamePage(id)`: game, missing, play, error, choices, picking, togglePicker, pickExe, browseExe, unpack, installing, uninstall, openFiles, saveOptions, protons, remakeSteam, steamMsg
- `useStoreGame(state,title)`: game, finding, meta, loadingMeta, description, screenshots, genres, owned, progress, busy, quickDownload, downloadFrom(i), mirrors, openMirror, openSite, notice, noticeAt, play
- `useAllGames`: visible, total, shown, filter/site/want (+set), genreLabel, status[], collect(site), features, cover(g), moreRef, hasMore, crawling
- `useSearch`: query, setQuery, run, games, searched, loading, failed, cover
- `useTrending`: games|null, cover. `useCategories`: cats|null
- `useMods(title,gameId)`: state, mine{shown,sort,category,categories,ordering}, pending, check, updateAll, toggle, move, remove, profile{switch,create,delete}, keepUnused, removeUnused, find{query,sort,category,cats,results,more,loadMore,loading,communities,community,pick}, install, openPage, prefixDir, msg, busy
- `useModOverview`: modded, ready, popular{find,all,showAll}, hasKey, updates, checking, checkAll, error
- `useDownloads`: items[{dl,title,percent,done,total,speed,eta,clearable}], pause, resume, cancel, clear, install, installAnyway
- `useSettings`: values, set, saved, drives, pickFolder, sites{list,disabled,toggle,add,adding,msg,remove}, nexus, modLinks, profile{export,import,msg} (export/import also carry `look`)
- `useUpdate`: state, version, percent, error, download, restart, dismiss. `useToasts`: modToast
- `usePortsBar`: places, counts, badge, buttons(ids from prefs), step, tv, leave
- `useLib`: views, lists, viewId/set, groups, search, sort, filters, selection, act, open/openEntry, fresh, dismissFresh, last, background, bulk{uninstall,remove,hide,unhide,playlists,tags,steam}
- `useDiscover`: text, term, sort, filters, set, toggle, chips, clear, front, browse, shown, games, results{loading,error,stale,done,loadMore,sentinel}, selection, addChosen, seeAll; `useShelf(query,near)`, `useFeatured`
- `useAppPage(slug)`: app, entry, detail, error, reload, tabs, tab, setTab, showReports, facts, chips, hero, withdrawn, hidden, prevNext, back
- `useGameGroup(slug)`, `useDeveloper(key)`, `usePortDownloads` (active, updates, failed, finished, speed, updateAll, moveJob, cancel, retry, clear)
- `usePortSettings`: settings, save, pickDir, consoles, tokens, kept, background, music, bar order, reset
- `usePortModsOverview`: library entries with installed mods or mod sites (new Mods place, from store only)
- TV: `useTvTabs` (tabs, step, jumpToConsole, menu, back, search, padStyle, time), `useTvHome` (rows, pin), `useTvLibrary(console)`, `useTvDiscover`, `useTvApp(slug)` (options[], view, afterGet, pin), `useTvSettings` (rows[{label,value,next}])

## 3. UI parts (`src/ui/`, one API, styled by `html[data-look][data-theme]` variables; class `ui-<part>`)
- Button{kind:'main'|'quiet'|'danger'|'plain', size?, icon?, ...button} (existing primary/go -> main); IconButton{icon,label,...}
- Switch{on,set,label}; Choice{label,value,options[[v,l]],set} (native select, so controller A still cycles); Slider{label,value,min,max,step,unit?,set}
- Field{...input, icon?}; Tabs{items[{id,label}],at,set}; Segmented{same}; Chip{on?,onClick?}
- Dialog{children,wide?,onClose} + Sheet{title,actions}; Menu{title,items[[label,fn|false]]} via `ask`; Toast{children,action?}
- Badge{tone:'good'|'warn'|'bad'|'info'}; Progress{value 0..1} (Hat Trick: stripes); Row{title,note?,lead?,children,below?}; Section{title,action?}
- Empty{title,children}; Failed{message,retry}; Spinner; Skeleton{shape:'row'|'cover'|'text',count}
- Cover{title,src?,sources?,shape:'box'|'wide'|'icon',...}; CoverTile{title,cover,sub?,fav?,onFav?,onOpen,onSelect?,size?} (keeps data-fav, F key)
- Rating{app, variant:'card'|'line'|'tv'|'full', onOpen?, className?} and RatingBar{app}: one part, styled per look. Meaning unchanged: verdict words Runs well / Has problems / Not working / No reports yet, player count, four-segment bar (running well, minor, major, not working). The word is always shown (never colour alone); exact split in `title` and `aria-label`; `full` (port page) also prints the numbers as text. `line` = word, player count, short bar in one row (library list). `onOpen` renders a button (port page -> Player reports tab, pad focusable). Colours are tone variables; `format.verdict` returns `tone:'good'|'warn'|'bad'|'none'`.
- Icon{name} (per-look set chosen by `useLook()`); Glyph{k}; WindowButtons; Clock; Link{url}; Shelf{title,onSeeAll,children}; Facts{items[[k,v]]}
- Per-look version allowed (Menu, Dialog shape), but try CSS first.

## 4. Panels (`src/panels/`, used by both looks)
Games: GameMods{title,gameId}; ModSearch{mods}; ExePicker{page}; LaunchSettings{page}; DownloadState{game}; Sources{game}; Screenshots{urls}; AboutGame{meta,description}; FileBrowser{root,onClose}; CollectionMenu{game}; NameForm{initial,action,onDone}; AddGames{collection,onClose}; CollectionOptions{collection}; BrowseFilters{all}; SiteStatus{all}; DownloadRow{item}; SettingsRows{section:'downloads'|'sites'|'mods'|'profile'|'look'} (look = Daylight/Hat Trick + Dark/Light)
Shared: OnScreenKeyboard; UpdateBanner; ModToast; NoticeBanner
Ports (move, keep exports): PortMods{slug,entry,launcher}; Releases{slug,entry,app}; Reports{slug,app}; Saves{entry}; Manage{entry}; PortSettingsTab{appKey,list,running,reload}; Setup{entry}; AppState{app,entry,slug,full}; PortCard (AppCard, library Card; name then `ui/Rating`); ListRow (name, `Rating line`); DiscoverFilters{d}; Shelves editor; FilterFields; ViewOptions; Playlists (forms, menus, nav); menus (app, catalog, tags); AddApp; Artwork/ArtTools; GameFiles; Welcome; PadCapture; Browser (file chooser); CatalogTags; Markdown; MusicControls; PortDownloadRow; PortSettingsRows{section, search}; pc (Steam, shortcut, runners); TvUninstall/Hold

## 5. Routes (all existing paths and `?` params stay; a screen may serve several)
| Path | ScreenId (view) |
|---|---|
| `/` | home |
| `/library`, `/favorites`, `/collections?id=` | library (all / favorites / collection; no id = collections list) |
| `/game/:id` | game (Daylight: library split with that row, Expand = full) |
| `/unified/:id` | storeGame |
| `/browse` (new), `/search?q=`, `/all?site=&genre=`, `/trending`, `/categories`, `/category/:slug` | browse (view from path, no new redirects) |
| `/mods`, `/downloads`, `/settings` | mods, downloads, settings |
| `/recomps` -> `/recomps/library` | portLibrary |
| `/recomps/discover`, `/recomps/app/:slug`, `/recomps/game/:slug`, `/recomps/developer/:key` | discover, port, gameGroup, developer |
| `/recomps/mods` (new) | portMods |
| `/recomps/downloads`, `/recomps/settings` | portDownloads, portSettings |
| `/recomps/tv/*` | TvApp (no frame) |

`src/looks/look.ts`: `useLook()`, `setLook({look:'daylight'|'hattrick', theme:'dark'|'light'})`; localStorage `splurge-look` (synchronous, survives updates like favorites; added to profile export/import). Default daylight+dark, set as `html[data-look][data-theme]` before render; `data-side=games|ports` set by Frame. Each look is `React.lazy` (`looks/<x>/index.ts` exports `{Frame, screens}`); switch inside `startTransition`. Gamepad layer, Dialogs, BrowserHost, ports shell effects stay outside the lazy boundary. Screens remount on switch: page state must live in core (useRemembered / module cache).

## 6. Work packages (app builds after each)
Order: 1+2 (side by side) -> 3 -> 4+5 (side by side) -> 6+7 (side by side) -> 8 -> 9.

**1. Core: Games.** Owns `src/core/{nav,covers,errors,use*}.ts` (Games hooks of section 2), `src/pages/*`, `components/{ModBrowser,GameTile,TopBar,UpdateBanner,ModToast}`, `hooks/useGamepad` (import change + data-pad-side rule). Old pages keep their JSX and call the hooks. Check: old app behaves the same (filter All Games, open game, Back keeps scroll; download; controller LB/RB).
**2. Core: Ports and TV.** Owns `src/core/ports/*`, `core/tv/*`, `src/recomps/**` except the node-tested pure files and `components/ui.tsx`. Same rule: old JSX, new hooks. Check: tests, Discover search/filter/scroll, Library select + drag, TV tabs.
**3. UI kit and switch.** Owns `src/ui/**`, `src/looks/{look.ts,Screens.tsx,daylight/{index.ts,tokens.css,fonts,icons},hattrick/{same}}`, `src/panels/Dialogs.tsx`, `App.tsx`, `main.tsx`, `index.css`, `recomps/components/{ui,Rating}.tsx` (become re-exports), `recomps/format.ts` (verdict tone), `actions.tsx` markup only. Bundle InstrumentSans.ttf + OFL.txt, Gabarito.ttf + OFL.txt, the used Lucide/Phosphor paths from demo `icons.js` + `icons-LICENSE.txt`. `Screens.tsx`: route table mapping ScreenId to look screen, falling back to the old page; fallback Frame = old bars. Check: `setLook` from dev tools changes tokens live; popups trap focus; rating looks and reads as before.
**4. Panels: Games + shared.** Owns `src/panels/games/**`, `panels/shared/**`, `src/components/*`, `src/pages/*` (import them). Check: each popup opens with mouse and pad, Esc/B closes, focus returns.
**5. Panels: Ports.** Owns `src/panels/ports/**`, `src/recomps/{components,pages,tv}/**` (git mv + swap markup to ui parts; no logic edits). Use `ui/Rating` everywhere (list gets `line`). Check: tests; grep shows no colour classes in `src/panels`.
**6. Daylight.** Owns `src/looks/daylight/**` only. Frame (232px `nav[data-pad-side]`, lists, downloads line, theme, window bar, hints) then screens in order: home, library+game split (main scrolls the list, pane sticky), storeGame, browse (filter sentence), mods, downloads, settings, portLibrary, port, discover, gameGroup, developer, portMods, portDownloads, portSettings. Style `.ui-rating`. A game with a colour ground, wall and spines: see section 7. Check: 1280x800 and 1920x1080, dark and light, per WHERE.md; tick Daylight column.
**7. Hat Trick.** Owns `src/looks/hattrick/**` only. Same screen list: top bar (logo, side flip, TV on Ports, Settings, window buttons), bottom band `<nav>` as a flex row after `<main>` (never fixed over content), board Home, wall Library (grid with `content-visibility`), poster pages with doors (Rating under the port name opens Reports), category blocks + filter sheet, stripe wipe (none with reduced motion). Style `.ui-rating` (bar solid segments, not decorative stripes). Check as 6; tick Hat Trick column.
**8. TV mode, both looks.** Owns `src/looks/*/tv.css`, `looks/*/TvFrame.tsx`, `src/recomps/tv/**`, `panels/ports/tv*`. Same parts at couch size: 28px+ text at 1080p (including `Rating tv`), 96/54px safe area, keep virtualised constants in step. Check: `tv.test`, controller-only walk of T1-T16 and R3.
**9. Remove old look and verify.** Owns everything: delete `src/pages`, `src/components`, old bars, fallbacks, old Tailwind colours, `.tile` css; check CHECKLIST fully ticked, profile export/import of look, live switch on every screen, All Games smoothness with full catalog, Deck/Linux branches by grep (`deck`, `linux`).
6 and 7 are the large ones: stop at the Games/Ports boundary if one sitting is not enough.

## 7. What does not fit the designs as described
- Games have no playtime (`Game` has no field, no electron change): Daylight "Time" column only in Ports; Hat Trick wall sizes Games by last played/added order.
- Games have no "update" state: no Updates view or badge for Games library.
- Hat Trick "game's own colour": art cannot be sampled safely (cross-origin canvas). Use a fixed checked palette picked by hash of the title.
- TV mode exists only for Ports. The demos' Games TV board would be a new feature: not built.
- TV has Home/All/console/Playlists/Discover tabs, more than the six-place rule: kept as today, styled per look.
- Ports "Mods" place has no page today: new `/recomps/mods` list made from existing data and PortMods.
- Ports top bar choices (order, labels, More: P2, P4, P64): applied to the tool buttons (Daylight sidebar foot, Hat Trick top right).
- Discover slides (P19): keep today's 7 s advance, pause on hover and focus, off with reduced motion, and add a visible pause button.
- Ratings are not in the demos: placed under the name as above. In Daylight list rows and TV tiles the short forms carry the split only in `aria-label`/`title`; the full numbers are one press away on the port page.
- Accent picker and Games interface size do not exist today: not built.

Decided by the manager: Games wall in Hat Trick is sized by how recently a game was played (biggest = last played), Ports wall by real playtime. Every state of today's app (Deck/Linux branches too) stays.
