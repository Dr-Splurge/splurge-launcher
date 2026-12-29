# New UI (branch new-ui): where things stand
Goal, architecture, packages: `docs/new-ui/PLAN.md`; every feature: `docs/new-ui/CHECKLIST.md`; rules for workers: `docs/new-ui/WORKER.md`; panel props: `docs/new-ui/PANELS.md`.
- Looks: Daylight Dark (default), Daylight Light, Hat Trick. Saved in localStorage `splurge-look`.
- Demos: `E:\Claude Code\splurge-ui-designs` (Top Shelf unused).
- Done: packages 1 to 5 and the Games screens of 6 (Daylight) and 7 (Hat Trick). In progress: Ports screens of 6 and 7, 8 TV. Then: use every feature for real in both looks (CHECKLIST), 9 remove old look, review, try-out copy.
- At the end: Windows try-out copy in `release-new-ui/` (git-ignored) with a starter that keeps ALL its own data. `--user-data-dir` alone leaves the real Downloads and Recomps folders: see `tests/ui/boot.cjs`. Never push, merge or release.
