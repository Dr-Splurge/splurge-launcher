// Pure rules for Recomps and Ports (no runtime imports, so `npm test` can load this file as it is).
import type { Asset, LauncherInfo, Release } from '../../src/recomps/types'

export type Computer = { os: 'windows' | 'linux'; arch: string } // arch as process.arch

const NOT_A_BUILD = /\.(sha\d+(sum)?|md5|sig|asc|pem|pdb|sym|txt|md|json|ya?ml|blockmap|zsync|torrent)$|checksums?|sha\d+sums?|(^|[-_. ])(symbols?|source|sources|src|debug|dbg|debuginfo|pdb)([-_. ]|$)/i
const FORMATS: RegExp[] = [/\.zip$/i, /\.7z$/i, /\.(tar(\.(gz|xz|bz2|zst))?|tgz|txz|tbz2?)$/i, /\.rar$/i, /\.appimage$/i, /\.exe$/i]
const INSTALLER = /\.(msi|flatpak|flatpakref)$|\.msi\.(zip|7z)$|(setup|install)[^\\/]*\.exe$/i

// A name without a known extension goes by the catalog's format field.
const BY_FORMAT: Record<string, number> = { zip: 0, '7z': 1, tar: 2, gz: 2, xz: 2, bz2: 2, zst: 2, tgz: 2, rar: 3, appimage: 4, exe: 5 }
const NOT_AN_APP = /\.(apk|aab|ipa|dmg|pkg|app|msi|deb|rpm|snap|sh|bat|cmd|ps1|jar|dll|pdf|png|jpe?g|gif|html?|xml|nro|nsp|vpk|cia)$|flatpak/i
export const UNKNOWN_FORMAT = 7

// formatRank, then the format field. A Windows or Linux file of an unknown kind is last choice: its contents decide.
export function assetRank(a: { filename: string; format?: string; os: string }, computer: Computer): number | null {
  const byName = formatRank(a.filename, computer)
  if (byName !== null) return byName
  if ([NOT_A_BUILD, INSTALLER, NOT_AN_APP, ...FORMATS].some(r => r.test(a.filename))) return null
  const format = (a.format ?? '').toLowerCase()
  if (Object.hasOwn(BY_FORMAT, format)) return format === 'appimage' && computer.os !== 'linux' ? null : BY_FORMAT[format]
  return !NOT_AN_APP.test(`.${format}`) && (a.os === 'windows' || a.os === 'linux') ? UNKNOWN_FORMAT : null
}

// The extension a file's first bytes (512 or more) call for; '' when they say nothing.
export function sniff(head: Uint8Array) {
  const at = (i: number, ...bytes: number[]) => bytes.every((b, n) => head[i + n] === b)
  const text = (i: number, s: string) => at(i, ...[...s].map(c => c.charCodeAt(0)))
  if (text(0, 'PK\x03\x04')) return '.zip'
  if (text(0, '7z') && at(2, 0xbc, 0xaf, 0x27, 0x1c)) return '.7z'
  if (text(0, 'Rar!')) return '.rar'
  if (at(0, 0x1f, 0x8b)) return '.gz'
  if (at(0, 0xfd) && text(1, '7zXZ')) return '.xz'
  if (text(0, 'BZh')) return '.bz2'
  if (at(0, 0x28, 0xb5, 0x2f, 0xfd)) return '.zst'
  if (text(257, 'ustar')) return '.tar'
  if (text(0, 'MZ')) return '.exe'
  if (text(0, '\x7fELF')) return text(8, 'AI\x02') ? '.AppImage' : '.x86_64'
  return ''
}

// Lower is better; null when this version of the app can't install it.
export function formatRank(filename: string, computer: Computer): number | null {
  if (NOT_A_BUILD.test(filename)) return null
  // Installers come last: their files are taken out without running them (Windows only).
  if (INSTALLER.test(filename)) return computer.os === 'windows' && /\.(msi(\.(zip|7z))?|exe)$/i.test(filename) ? 6 : null
  const i = FORMATS.findIndex(r => r.test(filename))
  return i < 0 || (i === 4 && computer.os !== 'linux') ? null : i
}

export function osRank(os: string, computer: Computer): number | null {
  const i = (computer.os === 'windows' ? ['windows', 'unknown'] : ['linux', 'unknown', 'windows']).indexOf(os || 'unknown')
  return i < 0 ? null : i
}

function archRank(arch: string, computer: Computer): number | null {
  const mine = computer.arch === 'ia32' ? 'x86' : computer.arch
  if (arch === mine) return 0
  if (!arch || arch === 'universal' || arch === 'unknown') return 1
  return arch === 'x86' && mine === 'x64' ? 2 : null
}

export type Pick = { asset: Asset } | { choose: Asset[] } | { none: string }

// What a chosen file is, so an update doesn't silently change it.
export const assetKind = (name: string): 'appimage' | 'archive' | 'other' => /\.appimage$/i.test(name) ? 'appimage' : FORMATS.slice(0, 4).some(r => r.test(name)) ? 'archive' : 'other'

// The one file of a release to install here. `previous` (the file name installed before) settles a tie between versions.
export function pickAsset(release: Release, launcher: LauncherInfo | undefined, computer: Computer, previous?: string, kind?: string): Pick {
  const filter = (release.installationOverride ?? launcher)?.releaseAssetFilter?.toLowerCase()
  const here = release.assets
    .filter(a => !filter || a.filename.toLowerCase().includes(filter))
    .map(a => ({ a, os: osRank(a.os, computer), arch: archRank(a.architecture, computer) }))
    .filter(x => x.os !== null && x.arch !== null)
  const ranked = here
    .map(x => ({ a: x.a, score: [x.os!, x.arch!, assetRank(x.a, computer)] }))
    .filter(x => x.score[2] !== null)
    .map(x => ({ a: x.a, score: (x.score[2] === UNKNOWN_FORMAT ? 1e6 : 0) + x.score[0]! * 10000 + x.score[1]! * 100 + x.score[2]! }))
    .sort((a, b) => a.score - b.score)
  if (!ranked.length) {
    return {
      none: here.some(x => INSTALLER.test(x.a.filename))
        ? "This release only comes as an installer (setup program, MSI or Flatpak), which can't be installed yet."
        : 'This release has no file for this computer.',
    }
  }
  // The kind chosen before comes first, among files for the same system and processor.
  const near = ranked.filter(x => Math.floor(x.score / 100) === Math.floor(ranked[0].score / 100))
  const wanted = kind ? near.filter(x => assetKind(x.a.filename) === kind) : []
  const from = wanted.length ? wanted : ranked
  const best = from.filter(x => x.score === from[0].score).map(x => x.a)
  if (best.length === 1) return { asset: best[0] }
  const stem = (n: string) => n.toLowerCase().replace(/v?\d+([._-]\d+)*/g, '#')
  const same = previous ? best.filter(a => stem(a.filename) === stem(previous)) : []
  return same.length === 1 ? { asset: same[0] } : { choose: best }
}

export function matchPattern(pattern: string, name: string) {
  pattern = pattern.replace(/\*+/g, '*')
  if (pattern.length > 100 || pattern.split('*').length > 6) return false // catalog text must not be able to stall the regex
  const re = pattern.split('*').map(p => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')
  return new RegExp(`^${re}$`, 'i').test(name)
}

const NOT_THE_APP = /unins|^setup|crash(pad|handler|report|sender)|helper|updater|vc_?redist|redist|dxsetup|dxwebsetup|dotnet|notification_helper/i

const isScript = (name: string) => /\.(bat|cmd)$/i.test(name)
// The program that needs no question: the only one, not counting .bat and .cmd helpers beside it.
export function soleProgram(programs: string[]) {
  const real = programs.filter(p => !isScript(p))
  return real.length === 1 ? real[0] : programs.length === 1 ? programs[0] : null
}

// Orders the programs of an install ('/' separated, relative). `preferred`: the first one matches a catalog pattern.
export function rankPrograms(files: string[], patterns: string[] = [], title = '') {
  const words = title.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(the|and|edition)$/.test(w))
  const ranked = files.map(file => {
    const name = file.slice(file.lastIndexOf('/') + 1)
    const i = patterns.findIndex(p => matchPattern(p, name))
    const plain = name.toLowerCase().replace(/[^a-z0-9]/g, '')
    return { file, script: isScript(name) ? 1 : 0, pref: i < 0 ? patterns.length : i, depth: file.split('/').length, hits: words.filter(w => plain.includes(w)).length }
  })
    .filter(x => x.pref < patterns.length || !NOT_THE_APP.test(x.file.slice(x.file.lastIndexOf('/') + 1)))
    .sort((a, b) => a.pref - b.pref || a.script - b.script || a.depth - b.depth || b.hits - a.hits || a.file.localeCompare(b.file))
  return { programs: ranked.map(x => x.file), preferred: !!ranked.length && ranked[0].pref < patterns.length }
}

const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)( *\..*)?$/i

// root + rel, or null when rel could end up anywhere but under root.
export function safeJoin(root: string, rel: string): string | null {
  if (!rel || /^[\\/]/.test(rel)) return null
  const parts = rel.split(/[\\/]/).filter(p => p !== '')
  if (!parts.length || parts.some(p => p === '.' || p === '..' || /[<>:"|?*\x00-\x1f]/.test(p) || /[. ]$/.test(p) || RESERVED.test(p))) return null
  const sep = root.includes('\\') ? '\\' : '/'
  return root.replace(/[\\/]+$/, '') + sep + parts.join(sep)
}

// A catalog name made usable as one folder or file name.
export function safeName(name: string, fallback = 'app') {
  let clean = String(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().replace(/^\.+/, '')
  if (clean.length > 80) { // shorten the name, never the extension
    const ext = /(\.tar)?\.[a-z0-9]{1,10}$/i.exec(clean)?.[0] ?? ''
    clean = clean.slice(0, 80 - ext.length) + ext
  }
  clean = clean.replace(/[. ]+$/, '')
  return !clean ? fallback : RESERVED.test(clean) ? `_${clean}` : clean
}

// Why a file from the user's own source needs a yes. A checksum from the host is enough once the source was confirmed.
export function sourceReasons(trusted: boolean | undefined, asset: Asset) {
  const checked = !!sha256Of(asset.checksum)
  if (trusted && checked) return []
  return ["You added this source yourself; the catalog hasn't checked it.", ...(checked ? [] : ["There is no checksum for this file, so the download can't be checked."])]
}

// Is `latest` (the catalog's verified release) worth offering over what's installed?
export function updateAvailable(installed: { version: string; releasedAt?: number }, latest: { version: string; releasedAt: number; rolling?: boolean }) {
  const newer = installed.releasedAt === undefined || latest.releasedAt > installed.releasedAt
  return latest.version === installed.version ? !!latest.rolling && installed.releasedAt !== undefined && newer : newer
}

export function isHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length > 4000) return false
  try { return /^https?:$/.test(new URL(url).protocol) } catch { return false }
}

// Files a person (or the app while being used) changes: kept when changed, on update and uninstall.
export const looksLikeUserData = (rel: string) =>
  /(^|\/)(saves?|savedata|config|configs|settings|user|userdata|profiles?|mods|memcards?|screenshots)\//i.test(rel)
  || /\.(ini|cfg|conf|toml|json|ya?ml|xml|sav|save|srm|eep|eeprom|fla|sra|mpk|state|mcr|mcd|db|dat|txt|bak)$/i.test(rel)

// Names the catalog and port files may not set: they change which code runs.
export const BLOCKED_ENV = /^(path|pathext|comspec|ld_.*|dyld_.*|node_.*|electron_.*|proton.*|wine.*|steam_.*|home|userprofile|appdata|localappdata|temp|tmp|systemroot|windir|bash_env|env|shell)$/i

export const sha256Of = (checksum?: string) => /^sha256:([0-9a-f]{64})$/i.exec(checksum ?? '')?.[1].toLowerCase()

// Is `rel` one of the app's own save places inside its folder, as the catalog lists them?
export function inSaveLocation(rel: string, launcher?: LauncherInfo) {
  const parts = rel.split('/')
  return !!launcher?.saves?.locations?.some(l => {
    const want = l.root === 'app' ? (l.path ?? '').split(/[\\/]/).filter(p => p && p !== '.') : []
    return want.length > 0 && want.length <= parts.length && want.every((w, i) => matchPattern(w, parts[i]))
  })
}

// An update must not quietly swap a native Linux build for a Windows one, or the other way round.
export const platformChange = (from: string | undefined, to: string) => (from === 'linux' && to === 'windows') || (from === 'windows' && to === 'linux')

// Why the user has to say yes before this file is installed (empty: no need).
export function confirmReasons(release: Release, asset: Asset, stale = false) {
  const why: string[] = []
  if (stale) why.push("The catalog can't be reached, so this comes from an old copy of its list. The release may have been blocked since.")
  if (release.state === 'unverified') why.push(`This release has not been verified. ${release.reasons?.join(' ') ?? ''}`.trim())
  if (release.rolling) why.push("This project rebuilds its files under the same version, so the download can't be checked.")
  else if (!sha256Of(asset.checksum)) why.push(sha256Of(asset.unverifiedChecksum) ? 'This file has changed or was not offered, and has not been verified yet.' : "There is no checksum for this file, so the download can't be checked.")
  if ([asset.scan, release.scan].some(s => s?.verdict === 'flagged')) why.push('A virus scan flagged this file. Your antivirus may block or remove it.')
  return why
}

type Offer = { version: string; releasedAt: number; rolling?: boolean }
export interface Offers { verified?: Offer; verifiedPrerelease?: Offer; checking?: { version: string; releasedAt: number; earlyAccess?: boolean; prerelease?: boolean } }

// The releases this player's choices allow. 'early' also takes one still being checked, when the catalog says it may be.
// Without pre-releases they still count when the project has nothing else.
export function offered(o: Offers, timing: 'wait' | 'early', prereleases: boolean): Offer[] {
  const c = timing === 'early' && o.checking?.earlyAccess && (prereleases || !o.checking.prerelease || !o.verified) ? o.checking : undefined
  return [o.verified, prereleases ? o.verifiedPrerelease : undefined, c].filter((x): x is Offer => !!x)
}

// Which verified or early release to install: `list` newest first.
export function chooseRelease<T extends { prerelease: boolean; releasedAt: number }>(list: T[], early: T | undefined, prereleases: boolean): T | undefined {
  const best = list.find(r => prereleases || !r.prerelease) ?? list[0]
  if (!early || (best && early.releasedAt <= best.releasedAt)) return best
  return prereleases || !early.prerelease || !best || best.prerelease ? early : best
}

// The app's slug in a pasted https://quiverlauncher.com/apps/<slug> address; null for anything else.
export function appFromLink(link: unknown): string | null {
  if (typeof link !== 'string' || link.length > 500) return null
  return /^\s*(?:https?:\/\/)?(?:www\.)?quiverlauncher\.com\/apps\/([a-z0-9][a-z0-9._-]{0,200})\/?(?:[?#]\S*)?\s*$/i.exec(link)?.[1] ?? null
}

// Which Proton or Wine: the app's own choice, else the default, else the first (best) one. Gone ones are passed over.
export const pickRunner = (all: { path: string }[], own?: string, fallback?: string | null) => (all.find(r => r.path === own) ?? all.find(r => r.path === fallback) ?? all[0])?.path
