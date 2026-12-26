# Recomps and Ports: feature checklist

What Quiver Launcher does, described in our own words, and what Splurge does about it.
Verdicts: BUILD, HAVE (reuse what Splurge has), CANT (with the reason). P = phase. Tick a line only when it is built and checked.

### Mode and top bar
- [x] Apps/Games mode switch (P1, BUILD): our own addition, not a Quiver feature.
- [x] Top navigation (P1, BUILD): Library, Discover, Downloads, Settings; the Downloads button shows activity and pending-update count. Shoulder buttons move between Library and Discover.
- [ ] Customizable top bar (P5, BUILD): reorder and hide buttons (Settings can't be hidden), labels on/off, overflow menu when narrow. - Missing: labels on/off; narrow bar scrolls, no overflow menu; Library and Discover can't be moved or hidden.
- [-] Announcements (P5, CANT): the feed is the Quiver owner's messages to Quiver Launcher users, not ours. - Not built: Quiver's own messages.

### Discover
- [x] Catalog grid (P1, BUILD): cursor paging, 24 per page, next page fetched before the end is reached, duplicates across pages shown once. A filter change restarts the list and discards an in-flight next page.
- [x] Search (P1, BUILD): debounced server search; up to 4 matching games can be shown above app results (`/games?search=`, 2+ characters).
- [ ] Filters (P1, BUILD): console and maker (multi), genre (multi), platform, project type, download format, player verdict, Easy setup only, AI use, developer. "In library / not installed" is applied locally. - Missing: maker filter; "in library only / not installed" choice (only "hide apps in my library").
- [ ] Sort (P1, BUILD): newest (default), updated, rating, name; search ignores sort. TV mode also sorts by game release date once a console is picked (not a REST sort, so sort locally). - Missing: TV mode sort by game release date.
- [x] Shelves and featured slides (P2, BUILD): built from `/apps` queries (e.g. per console, "see all" applies the filter). Rows can be reordered, hidden and reset.
- [x] Apps/Games view (P2, BUILD): group ports under their original game; a multi-port game opens a game page, a single-port one opens the app directly. "Show as games" swaps in the game's art and name.
- [x] Game page (P2, BUILD): IGDB rating, date, credits, genres, modes, and up to 100 ports.
- [ ] Card actions (P1, BUILD): Add (to library, no download), Get/Install, menu, open README, open feedback. Other-platform apps can be added but not installed. - Missing: menu entries to open the README and player reports.
- [ ] Card click behaviour (P2, BUILD): setting: open page (default), play/install, or nothing. - Missing: "nothing" choice.
- [ ] Card appearance (P5, BUILD): art style, which details show, wrap long names. - Missing: all of it for Discover cards (art style, which details, wrap long names).
- [x] Hide from Discover (P2, BUILD): separate from library hiding; "only hidden" view; undo from the app page; option to hide or show apps already in the library. Hiding developers is also supported (API takes up to 50).
- [x] Multi-select in Discover (P2, BUILD): bulk add.
- [ ] Offline and caching (P2, BUILD): shelves persist to disk and show on next start while refreshing; requests give up after 20 s; clear "can't reach catalog" state with retry. - Missing: saved shelves don't show at once on next start while refreshing (waits for the network).
- [x] Back keeps search, scroll position and focus (P1, BUILD).

### App page
- [x] Header (P1, BUILD): art, banner, developer, console/game chips (3 inline, then "+N"), primary button that becomes Get/Install/Play/Update; a broken banner is removed cleanly.
- [ ] README (P1, BUILD): Markdown with relative links and images resolved via `rawBase`/`htmlBase`; collapsible sections and in-page search; cached copy when offline. - Missing: headings can't be folded; only the README's own folding blocks work.
- [ ] Details panel (P1, BUILD): platforms, formats, genres, based-on version, AI level, size, playtime. - Missing: download formats and based-on version.
- [ ] Manage tab (P1, BUILD): install folder (clickable), version, update method, saves, playlists and tags, releases list. - Missing: playlists and tags are not shown in Manage (header button and More menu only).
- [ ] Releases list (P2, BUILD): each marked verified/unverified/blocked with reasons and scan result; collapsible filters (platform only, latest of each, always show installed, make global); expandable notes. - Missing: filters don't collapse (always global); installed version can be hidden by the unverified/blocked switches.
- [x] Ways to play (P2, BUILD): other ports of the same game.
- [ ] Feedback reading (P2, BUILD): verdicts runs / minor / major / broken, notes, PC specs, developer replies, "fixed in version" collapsed, "still broken" flag. - Missing: "still broken" reads "disputed" and sits inside the folded fixed report.
- [-] Posting feedback, discussions, correction or problem reports, sharing a setup, following developers (P5, CANT): needs a Quiver account and its private service. A link to the app's website page is the substitute. - Not built: needs a Quiver account; our share codes and a catalog page link instead.
- [x] Developer profile page (P5, BUILD): bio, links, badges, their apps.
- [x] Previous/next app arrows and Back (P5, BUILD).
- [x] Open app links (P5, BUILD): a pasted quiverlauncher.com app link opens that app; an unknown app says so.

### Install, update, versions
- [x] Get (P1, BUILD): install only the verified release; verify SHA-256 and refuse a mismatch; delete the partial file on failure; add to library.
- [x] Unpinned files (P1, BUILD): GitLab and rolling releases can't be verified; say so rather than claim safety.
- [x] Asset auto-pick (P1, BUILD): by OS, architecture and format; see Part 2. Ignore checksum, signature, symbol and source files.
- [ ] "Which download?" (P2, BUILD): ask when several files tie; a "show all files" list offers others with consent. Remember the chosen format for updates; a Linux update asks instead of silently changing AppImage to tar.gz (auto-update waits). - Missing: "show all files" list; chosen format only kept on ties, so Linux can silently go from AppImage to tar.gz.
- [ ] Unpacking (P1): 7z HAVE; zip, tar.gz/xz/zst/bz2, tar, rar, AppImage, bare exe BUILD. Flatten a single wrapper folder, unpack an archive that only holds an archive, block paths escaping the folder, name extensionless files from their contents, make Linux programs executable. - Missing: naming extensionless downloads from their contents.
- [ ] Windows installers (MSI/setup exe) (P3, BUILD): run the installer suggesting the apps folder, find where it went via the Windows installed list, install nothing if the user closes it, never run an uninstaller outside the apps folder. Setting can keep it as a file instead. - Missing: installers are never run (files are unpacked instead, on purpose); one that can't be unpacked only links the project page; no "keep as file" setting.
- [ ] Play (P1, BUILD): pick the program from catalog patterns, else skip helpers/uninstallers; if several, ask once and remember ("change program" forgets it); if none, let the user choose. - Missing: no file chooser when no program is found (just an error).
- [ ] Launch options (P2, BUILD): extra args and environment in Steam-style syntax; per-app program; for apps with their own launcher window, open it (default) or skip straight to the game. - Missing: skip a port's own launcher window straight to the game.
- [ ] Crash notice (P3, BUILD): quick error exit or crash shows the output's tail; setup files can give exit codes a friendly message. - Missing: no notice for a crash after 10 s (or a Linux signal) unless the port file names the code.
- [x] Update detection (P1, BUILD): against the newest verified release that has a file for this computer (may be older than the catalog's `verified`). Keep Windows-under-Wine and native Linux builds distinct.
- [x] Update policy (P1, BUILD): global auto/offer, per app auto/ask/pinned; skip this version; installers and unknown-version copies never auto-update; going back to an older release asks to pin or switch to offer.
- [ ] Play with update pending (P2, BUILD): update and play, update only, play now, skip; on failure offer the installed version. - Missing: "update only" button.
- [x] Update in place (P1, BUILD): replace read-only files, remove only files the previous release added, keep saves and user files.
- [x] Wait 48 h vs right away (P2, BUILD): default takes only verified releases (about 48 h old). Right away also takes a newer one early; see Part 2 for the rule and a conflict. Asked once; per-app override.
- [x] Pre-releases (P2, BUILD): global and per app; projects with only pre-releases use them anyway.
- [ ] Choose any version (P2, BUILD): unverified needs confirmation; blocked needs a warning with the reason; VirusTotal-flagged needs consent. - Missing: blocked releases are refused outright (our safety rule), not offered with a warning.
- [x] Withdrawn warning (P1, BUILD): warn anyone who has a withdrawn version installed.
- [x] Ask where to install / "Install to" (P2, BUILD).
- [ ] Uninstall (P1, BUILD): back up saves first, keep the library entry, option to keep files, warn when portable saves live in the folder, never delete a folder shared with another entry or a user's own folder; survive files in use. - Missing: option to keep the files.
- [x] Extra files and portable mode (P3, BUILD): create empty marker files such as `portable.txt` (catalog `filesToAdd`, user choice, global default); remove only if still empty.
- [x] Set version by hand (P3, BUILD): for an adopted copy of unknown version, the user says which it is; nothing downloads.
- [x] Linux build appeared later (P5, BUILD): offer to switch from the Windows build; "not now" silences it.
- [ ] Multi-game packs (P3, BUILD): one install with several games; play or pin one; editions ask which; uninstall warns they're shared. - Missing: choosing by game name (Play asks by program file), pinning, editions, shared warning on uninstall.

### Library
- [x] Library of added and installed apps (P1, BUILD): persisted locally, with playtime, last played, installed date.
- [x] Search and Installed/Not installed filters (P1, BUILD).
- [x] Card menu (P1, BUILD): play, open folder, open repository, rename, tags, playlists, hide, Steam, uninstall, remove.
- [x] Layouts (P2, BUILD): grid, list with the app open beside it, single row; box art, cover or icon; card size and spacing.
- [x] Sorting (P2, BUILD): recent (default: latest of played/added/installed/updated/new release), recently played, added, updated, installed, most played, app name, game name, game release date (both ways, unknown last), top rated, installed first. Ignore leading The/A/An.
- [ ] Filters and grouping (P2, BUILD): console, genre, format, verdict, platform, tags, managed by app or by user; group by console, maker or genre, with pinned and coloured sections. - Missing: coloured sections.
- [x] One card per game (P2, BUILD): stacked ports; Play starts the last played, else installed, else best rated.
- [x] Hidden apps (P2, BUILD): Hidden tab with accurate count.
- [x] Multi-select (P2, BUILD): Ctrl/Shift-click or controller; bulk playlist, tag, hide (with undo), Steam, uninstall with one confirmation.
- [ ] Tags (P2, BUILD): own tags (20 per app, 50 characters), rename/delete everywhere; hide catalog tags globally, per app, or new ones automatically (console tags never hidden). - Missing: catalog tags are not shown, so no hiding of them.
- [x] Rename (P2, BUILD).
- [ ] Installed but not in library (P3, BUILD): listed with add or forget, without deleting files. - Missing: "forget".
- [ ] Custom artwork (P2, HAVE): extend to apps: cover, banner, logo, icon; file or https URL with crop; SteamGridDB (own key) and LaunchBox sources; reuse another game's art. - Missing: crop; reuse another app's art (SteamGridDB and LaunchBox: decided not built).
- [ ] Library background picture or animation (P5, BUILD). - Missing: animation (still picture only).

### Playlists
- [x] Create, edit, reorder (P2, BUILD): tabs on top or side panel; drag or move commands; "in / not in a playlist" filter.
- [x] Smart playlists (P2, BUILD): saved filters (words, consoles, type, format, verdict, platform, managed by) plus hand-picked apps.
- [x] Follow by link (P2, BUILD): `GET /lists/{slug}` gives ordered items including custom repository apps; re-read to follow changes; count unavailable ones.
- [-] Share to a Quiver link (P2, CANT): the public API can't create lists (account needed). Alternative: our own export file or code. - Not built: needs a Quiver account; our own share codes instead.

### Easy setup
- [ ] User's own game copy (P3, BUILD): from `setupFiles`; never host or link game files; ask at Play, with "play without it" and "I've already set it up". - Missing: "I've already set it up" button.
- [x] ROM folders (P3, BUILD): per console plus "any"; search them first and deeper, then usual locations; rank filenames by title (retail over beta, no sequel confusion).
- [x] Validation (P3, BUILD): any accepted hash passes; normalize N64 byte order to big-endian; CRC32 lists confirm but never refuse; with no hashes check extension or folder contents; say why it failed.
- [x] Delivery (P3, BUILD): copy or link into the app (keep what was there), or pass by flag, positional argument or environment variable; unpack zipped copies; refuse destinations outside allowed roots.
- [x] Port setup file (P3, BUILD): `/apps/{slug}/setup-file` (format 1) for start args, its own setup step (can be put aside and continue in background) and exit messages; catalog fields win.
- [x] Port settings tab (P5, BUILD): grouped toggles/sliders from the port's file, advanced hidden.
- [ ] Easy setup off (P3, BUILD): global or per app; dismissible chips beside Play; multi-file chain with skip. - Missing: dismissible chips beside Play.

### Other sources
- [ ] GitHub and Enterprise, GitLab and self-hosted, Gitea/Forgejo/Codeberg, Bitbucket, JSON feed (P3, BUILD): auto-detect (unknown Gitea via `/api/v1/version`), or pick manually; choose the asset filter. Only GitHub gives digests; others are unchecked. Bitbucket has downloads only, grouped by version in filenames. - Missing: picking the source type by hand in the Add screen.
- [x] Feed format (P3, BUILD): `releases[]` with `version`, `releasedAt` (ISO or Unix), `prerelease`, `notes`, `assets[]` of `name`, `url`, `size`, optional `sha256`.
- [x] Tokens (P3, BUILD): per host, in the OS keychain, sent only there and dropped on redirect; private GitHub assets go through the API.
- [x] Network guard (P3, BUILD): refuse http and private/loopback addresses for custom hosts.
- [x] Local program (P3, BUILD): run from where it is; never moved, updated or deleted.
- [x] Manual folder (P3, BUILD): folder named from the app, unique, filled by the user.
- [x] Match to catalog (P3, BUILD): a custom repository already listed offers the catalog entry (ask if several); follows renames.

### Saves and sync
- [x] Save backups (P4, BUILD): after play, before update/uninstall, and on demand; zip with manifest and per-file checksums; keep 10; skip unchanged.
- [x] Find save folders (P4, BUILD): catalog `saves.locations`, else detect by watching the app, or user picks.
- [x] Safety limits (P4, BUILD): 64 MB per file, 256 MB per location, 5,000 files; never back up programs or scripts, key/credential folders or shared system folders.
- [x] Restore (P4, BUILD): confirm, back up current first, only write to folders already known or explicitly approved.
- [x] Sync folder (P4, BUILD): user-chosen (Dropbox etc.), folder per app, newest 5 across computers, write temp then rename, ignore partial and conflicted files; compare before launch: take theirs if only it changed, push ours if only ours did, ask if both; warn on saves from a newer app version or another OS; never block play if the folder is missing.
- [-] Quiver cloud saves and account sync, GitHub/Discord sign-in (CANT): private service. - Not built: Quiver's private service.

### Mods
- [x] Browse (P4, HAVE): point the existing browser at each app's Thunderstore community or GameBanana game; search, sort, NSFW off by default.
- [x] Install, update, uninstall, update all (P4, BUILD for apps): dependencies, `flat` or `folderPerMod` layout under `mods.path`, record and remove only own files, pick among GameBanana files and reuse the choice on update, never outside the app folder.
- [x] `modSources` links (P4, BUILD): other mod sites as links.

### Steam, desktop, Wine
- [x] Steam shortcuts (P4, HAVE): extend to apps with artwork, bulk add, "through launcher" (backs saves up) or "direct" (`--launch <app>` style); update in place, back up `shortcuts.vdf`, leave an unreadable file alone, queue the write until Steam closes, use the signed-in account.
- [x] Desktop shortcut (P4, BUILD).
- [ ] Wine/Proton (P4, BUILD): run Windows builds on Linux when there's no native one; automatic (newest Proton, else Wine), global and per app; custom prefix; `.bat/.cmd` only where Windows can run them. - Missing: .bat/.cmd programs on Windows (only .exe is found).
- [ ] Close game by holding buttons (P4, BUILD): default Start+Select, configurable, can be off. - Missing: off by default, buttons not configurable, only works while our window is in front (not in-game).
- [-] Select-as-mouse pointer in games, Linux (P5, BUILD): off by default. - Not built: Steam Input already does it.
- [ ] Run-as-administrator refusal (P3, BUILD): declining the prompt is not an error. - Missing: no administrator prompt; a program that needs it just shows an error.
- [-] Flatpak bundle installs (P5, BUILD). - Not built: needs a system-wide Flatpak set-up; AppImage and archives are used.

### TV mode
- [x] Full-screen couch UI (P5, BUILD): automatic in Game Mode, manual toggle, `--tv-mode` flag, offer when a controller connects.
- [x] Home, All, per-console tabs, Playlists, Discover, Downloads (P5, BUILD): Home has played, new and updates shelves and pinned apps; console tab order configurable.
- [x] Details and options (P5, BUILD): get, play, update, version, saves, mods, hold-to-confirm uninstall.
- [ ] On-screen keyboard, TV file browser, jump-to-console, sort panel, hint bar with per-pad glyphs (P5, BUILD). - Missing: jump-to-console list.
- [ ] TV settings (P5, BUILD): size (auto-scales to 4K), monitor, sounds, reduce motion, after-Get behaviour, unassigned-console apps. - Missing: setting for apps with no console (monitor choice: decided not built).
- [ ] Controller navigation and rebinding (P1, HAVE): extend; rebinding and A/B swap are P5 if missing. - Missing: button rebinding (A/B swap is there).

### Downloads
- [x] Downloads page (P2, BUILD): progress, sizes, queue order, cancel, retry, finished (play/open), update all, changelog per row.
- [x] Queue (P1, BUILD): 3 at once by default (choices 1, 2, 3, 4, 5, 10); installs serialized where they share state.
- [x] Updates banner (P2, BUILD): "not now" holds until a new update appears.
- [x] Download cache (P5, BUILD): off by default, 50 GB limit; modes installed-only, selected titles, every latest, every release; reinstall works offline; optional source archives. - Note: pre-download modes and source archives decided not built (unfriendly to the catalog); keeping used downloads is built.

### Settings and misc
- [x] Settings with search (P2, BUILD): Ctrl+F, controller friendly.
- [ ] Theme (dark/light/system), interface scale 50%+, full screen, close to tray, scroll speed (P5, BUILD). - Missing: scale below 80% (50% asked); light theme and close to tray decided not built (Games side must stay the same).
- [ ] Apps folders (P3, BUILD): several folders, change default, move apps, locate moved folders, reconnect missing apps, optional per-console subfolders (abbreviated or full names, any drive). - Missing: per-console subfolders.
- [ ] First-run setup (P3, BUILD): skippable: update timing, ROM folders, library look; rerunnable. - Missing: library look question.
- [x] Recovery and reset (P5, BUILD): damaged data still opens to restore-from-backup; reset settings; write only good data.
- [ ] UI sounds and background music playlists (P5, BUILD): pause for games and other audio. - Missing: music playlists (one folder only); no pause for other audio.
- [-] Discord presence (P5, BUILD): with our own app ID, can be off. - Not built: needs a Discord app id registered by the owner.
- [ ] Launcher self-update and preview channel (P5, BUILD): only if Splurge lacks it. - Missing: preview channel (self-update is already in Splurge).
- [-] Import from Quiver Launcher 3, and adopting its installs (P5, BUILD): optional; low value. - Not built: Found on this PC and adding a folder cover it.
- [-] Android, iOS, macOS (CANT: out of scope). Usage tracking (CANT: excluded). Translations (CANT: excluded).
