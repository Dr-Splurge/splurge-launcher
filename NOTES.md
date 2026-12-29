# New UI (branch new-ui): where things stand
Goal, architecture, packages: `docs/new-ui/PLAN.md`; every feature: `docs/new-ui/CHECKLIST.md`; rules for workers: `docs/new-ui/WORKER.md`; panel props: `docs/new-ui/PANELS.md`.
- Looks: Daylight Dark (default), Daylight Light, Hat Trick. Saved in localStorage `splurge-look`.
- Demos: `E:\Claude Code\splurge-ui-designs` (Top Shelf unused).
- Done: 1 core Games, 2 core Ports+TV, parts kit (3a). In progress: 3b wiring and frames, 4 Games panels, 5 Ports panels. Then 6 Daylight, 7 Hat Trick, 8 TV, 9 remove old look.
- At the end: Windows try-out copy in `release-new-ui/` (git-ignored) with a starter that keeps ALL its own data. `--user-data-dir` alone leaves the real Downloads and Recomps folders: see `tests/ui/boot.cjs`. Never push, merge or release.
