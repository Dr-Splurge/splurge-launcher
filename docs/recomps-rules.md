# Recomps and Ports: rules for anyone working on it

The app has two modes. Games (as in v0.5.0, must not change) and Recomps and Ports (`/recomps/...` routes), modelled on what Quiver Launcher does.

**Where things go**
- Main process: `electron/recomps/`. Window: `src/recomps/`. Shared types: `src/recomps/types.ts` (the contract; every call is in `RecompsApi`).
- Window calls `recomps.call('method', ...args)` and listens with `recomps.on('event', cb)`. Channels are `recomps:<method>`; the main process whitelists and validates every argument, and only accepts calls from the app's own window.
- Data: `<userData>/recomps/` (`library.json`, `cache/`, `art/`, `backups/`). Never the games database, except reading its settings.
- Pure logic goes in `electron/recomps/logic.ts` (type-only imports), tested by `tests/recomps/*.test.mjs` with `npm test` (node's own test runner).
- Shared files are touched only to hook in. Games screens, search, favorites and downloads never see recomps, and the reverse.

**Licence (firm)**: Quiver Launcher 4 is source-available, not free to reuse. Never open its source to write ours, and never copy or translate its code, CSS, wording, icons or artwork. Work from `recomps-checklist.md` and `recomps-data-notes.md`. Don't use its name or logo as ours. Show the credit "Catalog by Quiver" linking to https://quiverlauncher.com.

**Catalog manners**: GET endpoints without a token only, never POST. Send `User-Agent: SplurgeLauncher/<version>` and `X-Quiver-Client: splurge-launcher/<version>`. Cache on disk, honour Cache-Control and Retry-After, load pages as needed, never crawl everything. If it is down, the library still works.

**Safety**
- Install only files listed by the catalog (or a source the user added). Compare SHA-256 with the recorded checksum; a mismatch is refused and the file deleted. Never install a `blocked` release. `unverified` only after the user picks it and confirms. "Right away" updates may take `checking.release` only when `earlyAccess` is true.
- Everything from the catalog, READMEs, setup files and archives is untrusted: clean README HTML, open only http/https links in the normal browser, never write outside the app's folder (check after resolving, including links inside archives), never run a command from catalog data without the user's click.
- Never download, link to or search the web for ROMs or game files.
- Tokens only in Electron `safeStorage`, never in logs or plain files.
- Never delete saves or the user's ROMs. Uninstall says what it removes and keeps saves.
- Nothing personal in requests, code or logs. No usage tracking.

**Style**: plain short English, the app's own look (Tailwind colours in `tailwind.config.js`), questions shown inside the app, never `alert/confirm/prompt` or system message boxes. Everything reachable by mouse, keyboard and controller (`data-gamepad-trap` on popups, Escape/B closes) and fits 1280x800 as well as big windows. Use `original-fs` for anything touching installed apps' files.

**Testing**: `npx tsc --noEmit`, `npm test`, `npx vite build`, then `npx electron . --user-data-dir=<temp folder> --remote-debugging-port=<port>`. Never the real user data folder; stop only what you started.
