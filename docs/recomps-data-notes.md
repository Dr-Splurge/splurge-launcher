# Recomps and Ports: catalog API notes

## Data notes (OpenAPI 1.3.0)

### Usage rules and limits
- "Public read-only catalog. Drafts, credentials and private profiles are excluded."
- "Cursor values are opaque and must be reused with the same filters."
- Developer (token) API: "each account may make 60 developer API requests a minute"; 429 `RATE_LIMITED` with `Retry-After`.
- `/apps/{slug}/check`: "once per app every 10 minutes". Report POSTs are rate limited with no numbers given.
- No rate limit is stated for public GETs, and the spec states no licence or attribution rule. Response headers: `Cache-Control: public, max-age=15, s-maxage=60`, CORS `*`, allowed headers only `Content-Type, Authorization`. `/release-status` is cached 5 minutes.
- **Possible terms I couldn't read:** a [pull request on a fork](https://github.com/tgeorgiadis/quiver-launcher/pull/134) (closed 2026-10-11, unmerged) says the site's "new API terms" ask clients to send `X-Quiver-Client: <name>/<version>`, referring to website PR #63. `/terms`, `/api-terms` and `/developers` on quiverlauncher.com returned 404, `/privacy` yielded only its title, and the local source has no such header. Sending `X-Quiver-Client: splurge-launcher/<version>` from Electron's main process is cheap (from a browser it would fail CORS).
- Do not call the POST reporting endpoints (`check`, `download-problem`, `save-locations`, `save-warning`, `start-program`) without a deliberate choice; reading is enough.

### Endpoints
- `/apps`, params: `limit` (1-100, default 24), `cursor`, `search`, `sort` (`added|updated|rating|name`), `maker`, `makers`, `console`, `consoles` (with makers max 8), `os` (`windows|linux|macos|android|ios|unknown`), `projectType` (`port|tool|emulator|game`), `genre(s)`, `format(s)`, `setup=easy`, `verdict(s)` (`runs,minor,major,broken,unrated`), `ai` (`no-generated|no-ai`), `developer`, `hideDevelopers`.
- `/apps/{slug}` (+ `/readme`, `/releases?prereleases=include`, `/release-history`, `/unverified-releases`, `/setup-file`, `/reviews`), `/games`, `/games/{slug}`, `/facets`, `/release-status`, `/lists/{slug}`, `/developers/{key}`, `/projects/{slug}`.
- Pages are `{items, nextCursor, isDone}`.

### App
`id, slug, name, description, projectId, projectName, gameId?`; `games[]{id,slug,title}`; `consoles[]` (ids); `makers[]` (`Nintendo|PlayStation|Xbox|Sega|OtherPlatforms`); `basedOn{console,edition}`; `tags[]`; `artwork` (URL), `artworkFromGame`; `libraryArt{capsule,header,hero,logo}`; `launcher`; `projectType`; `supportedOS[]`; `releaseFormats[]`; `genres[]`; `developer{key,name}`; `aiLevel`; report counts `recommended, reviewCount, reportIssues, reportMinor?, reportBroken`; `lastReleaseVersion` (upstream, **may be unapproved; never install from it**), `lastReleaseAt`; `verified`, `verifiedPrerelease`.

`AppDetail`: `entry` (App), `project{provider,host,repository,website}`, `game`, `games`, `checking`, `updateWaiting` (legacy), `withdrawn[]{version,reason,at}` (up to 5), `developerBadges`, `discussionCount`.

### Release status
- `Verified{version, releasedAt (ms), prerelease, pinned, rolling?}`. `pinned:false` means some file has no SHA-256. `rolling` means files change under the same tag. Missing `verified` means every approved release was withdrawn.
- `Checking{version, releasedAt, prerelease, firstSeenAt, checkEndsAt?, needsReview, reasons[], earlyAccess, upstreamUrl, release?}`. "Never count it as an update." `release{releaseId,version,assets,installationOverride}` appears only with `earlyAccess`.
- `ReleaseStatus{id, catalogId?, slug, provider, host?, repository, latestUpstream, verified, verifiedPrerelease, checking, withdrawn}`: use this for bulk update checks.

### Releases
- `Release` (from `/releases`, verified): `id, releaseId, version, releasedAt, notes, prerelease, assets[], installationOverride?` (`recommended`/`reviewCount` are unused).
- `HistoryRelease`: `releaseId, version, releasedAt, notes, prerelease, state` (`verified|unverified|blocked`), `reasons[], checkEndsAt?, scan?, assets[], otherAssets?, installationOverride?, upstreamUrl, rolling?`.
- `UnverifiedRelease`: same without `notes`; state `unverified|blocked`; max 30.
- Blocked means withdrawn, held, stopped, file replaced or VirusTotal-flagged. **Spec conflict:** the schema allows install if the player insists; the `/unverified-releases` summary says never.
- `scan{verdict: clean|warning|flagged|pending|missing, reason?: tooBig|failed, engines, url}`.
- **Release notes** are `notes`. There is no separate install-notes field.

### Asset and checksums
`Asset{id, url, filename, os, architecture, format, size, checksum?, unverifiedChecksum?, checkEndsAt?, scan?}`.
- `url` is the download link. `checksum` is SHA-256 written `sha256:<hex>` (seen in the VirusTotal schemas; confirm on live asset data).
- `unverifiedChecksum` replaces `checksum` when a file changed upstream, and marks `otherAssets`: ask first, refuse mismatches, never auto-install.
- For `rolling`, check against the host's current digest instead.
- `format`: `archive|exe|msi|appimage|flatpak|dmg|apk`.

### Picking the asset
This is Quiver's client behaviour, not an API rule; write our own.
1. Effective config is `installationOverride`, else the app's `launcher`; apply `releaseAssetFilter` (filename contains, case-insensitive).
2. OS: Windows takes `windows` then `unknown`. Linux takes `linux`, then `unknown`, then `windows` (Wine). A user-chosen platform goes first.
3. Architecture: exact, then `universal`/`unknown`, then `x86` on x64; others rejected.
4. Format preference: zip, 7z, tar variants, rar, (dmg), AppImage, flatpak, exe, bat/cmd, msi, no extension. Debug builds only as a last resort.
5. One best file installs; a tie asks. On Linux offer archive, AppImage and Flatpak as a choice.
6. If the verified release has nothing for this OS, use the newest verified release that does.

**Right away:** Quiver's settings describe it as the newest release not blocked, without asking. The spec says never auto-install unverified, and allows only `checking.earlyAccess` before the wait. Follow the spec: `verified`, or `checking.release` when `earlyAccess`.

### launcher (and installationOverride)
- `folderName`, `filesToAdd[]`, `releaseAssetFilter`.
- `preferredExecutables{windows[],linux[],macos[]}`: filename patterns, most preferred first.
- `setupFiles[]`: confirmed fields are a destination root (app folder default, data, config, localData), `flag` (ending `=` joins the path), `positional`, `env`, `contains[]`, `extensions[]`, `accepted[]{algo: sha256|sha1, value (lowercase hex), label?}`, `portInput`, `crc32[]{value (8 hex), size, label}`. The leading fields (name/id, label, destination path, file or folder, optional flag) fell outside what I read: **take them from the live schema**.
- `mods{path, layout: flat|folderPerMod (missing = flat), sources[]{provider: thunderstore|gamebanana, sourceUrl}}`. There are no separate ID fields: parse the Thunderstore community slug from `thunderstore.io/c/<slug>/` and the GameBanana game id from `gamebanana.com/games/<id>` or `/mods/games/<id>`.
- `modSources[]{name,url}`.
- `saves{locations[]{root: app|data|config|localData|documents|home|storage|picked, path (one * allowed in last part), os[]? (missing = all desktop), kind?: "settings"}, crossPlatform?}`.
- `/setup-file` returns `{text, changedAt}`; 404 when there is none.

### Reviews and lists
- `Review`: `id, userId, author, avatar, entryReleaseId, version, tier (runs|minor|major|broken; prefer over result: runs|issues|broken), recommended, body, platform, createdAt, updatedAt, replies[], fixed{version,at}, disputed, specs{osVersion,cpu,gpu,ramGb}, specsPublic`.
- `SharedList`: `slug, name, description, owner{name,avatar}, items[]`, each `{kind:"entry", entry: App}` or `{kind:"custom", custom{provider: github|gitlab, repository, name, assetFilter}, url}`; `unavailable` (count), `createdAt, updatedAt`.
- `Game`: `id, slug, title, alternateTitles, year, releaseDate, description, artwork, libraryArt, originalSystems, genres, themes, developers, publishers, gameModes, igdbRating, igdbRatingCount, igdbUrl`.
- `Facets`: `total, projectTypes, operatingSystems, consoles[]{id,name,brand}`.

### Trademarks and credit
- [TRADEMARKS.md](https://github.com/QuiverLauncher/quiver-launcher/blob/main/TRADEMARKS.md) prescribes no credit line. It allows saying truthfully that a project works with Quiver Launcher. It forbids "Quiver" in our name, the logo or icons, lookalike artwork, and implying endorsement.
- Suggested line in our own words: "App catalog from quiverlauncher.com. Splurge Launcher is not affiliated with or endorsed by Quiver."
- Licence: the source is Business Source License 1.1, each version becoming MIT after a year. Nothing here needs it, since we copy nothing.
