# New UI (branch new-ui): where things stand
Goal, architecture, packages: `docs/new-ui/PLAN.md`; every feature: `docs/new-ui/CHECKLIST.md`; rules for workers: `docs/new-ui/WORKER.md`; panel props: `docs/new-ui/PANELS.md`.
- Looks: Daylight Dark (default), Daylight Light, Hat Trick. Saved in localStorage `splurge-look`. Old look removed.
- Demos: `E:\Claude Code\splurge-ui-designs` (Top Shelf unused).
- Status: finished, waiting for Brian to try it. Never push, merge or release without his OK.
- Try-out copy: `node tools/tryout.mjs` rebuilds `release-new-ui/` (git-ignored; close the copy first; keeps its `data/`). `--user-data-dir` alone leaves the real Downloads and Recomps folders, so it starts through `tools/tryout-boot.cjs`.
- Tests: `npx tsc --noEmit`, `npm test`, `npx vite build`, then `node tests/ui/features-games.mjs`, `features-ports.mjs`, `features-tv.mjs` (every feature), `check.mjs --look <look>` (every screen; Git Bash needs `MSYS_NO_PATHCONV=1`), `scroll.mjs`.
- Game art behind the app (G7/P10): back on Brian's word, `src/core/backdrop.tsx`, tuned by `--behind*` in each look's tokens.css.
- Open: Hat Trick ports settings: Interface size and Scroll speed steppers are not reached by keyboard arrows (Tab and pad do).
- Never tested: real downloads, installers and launches, a real controller, TV or Steam Deck.
