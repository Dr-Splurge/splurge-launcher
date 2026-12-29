# For every worker
Repo: `E:\Claude Code\splurge-new-ui` (git worktree, branch `new-ui`). Never touch `E:\Claude Code\game-launcher`, `%APPDATA%\game-launcher`, Brian's running launcher, or other sessions' folders. Demos to follow: `E:\Claude Code\splurge-ui-designs` (read-only; `clean/`, `playful/`, their `RULES.md`, `WHERE.md`).
- Read `docs/new-ui/PLAN.md` sections 0 to 5 and your package in section 6, then only the files you need. Own only your files; someone else may be editing the others right now. Don't commit, stash, reset or switch branches.
- Behaviour, words that carry meaning, data files, downloads, updater and electron/ stay as they are. Nothing is dropped: if something can't fit, keep it working and report it.
- Move code with care: the traps in section 1 are real. No business logic in `src/looks`, no colours in TSX, short comments that say why, code in the style of the repo (no semicolons, terse).
- Checks: `npx tsc --noEmit`, `npm test`, `npx vite build` (only one build at a time in this folder: `mkdir .build-lock` first, remove it after; wait if it exists), then `node tests/ui/check.mjs` (see its header; `--routes`, `--look`, `--shots`) and look at a few screenshots. It runs offline with made-up data in a throwaway folder. Never start the app without that tool.
- Scratch folder for shots and temp files: `C:\Users\brian\AppData\Local\Temp\claude\s\438306571611\scratchpad\<your name>`.
- Keep output small, don't reread what you edited. Update CHECKLIST.md only for boxes your package finishes and you have tried.
- Report under 120 words: done, not done, check results with honest numbers, traps for the next person, `Decisions:`.

## How to add a screen (look builders)

1. Write the component in `src/looks/<look>/`. ScreenIds and their routes are listed in `src/looks/Screens.tsx`.
2. Register it in that look's `index.ts`: `screens = { library: Library }`. Until then the old page shows inside your Frame (dark ground, `.shell-old`).
3. Never add a `<main>` or a page scroller; App's `<main>` is the only one.
4. Keep state in `src/core` hooks: switching looks remounts the screen.
5. Scope CSS under `html[data-look='<look>']` (ports side: `[data-side='ports']`) and import it from that `index.ts`.
