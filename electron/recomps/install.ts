// The download queue: resolve a catalog release, download, check, unpack, put in place.
import path from 'path'
import { randomUUID } from 'crypto'
import fs from 'original-fs' // plain fs treats .asar files as folders
import { spawn } from 'child_process'
import { InstallerOnly, MSI_WARNING, MsiUnconfirmed, openInstaller, soleInstaller } from './installers'
import type { InstallerRun } from './installer-run'
import { appsDirs, checkIdentity, findSourceRelease } from './own'
import type { Sources } from './sources'
import { extract } from '../installer'
import { isLinux } from '../launch'
import type { Asset, Entry, InstallOptions, InstallResult, Job, LauncherInfo, Release } from '../../src/recomps/types'
import type { Api } from './api'
import type { Files } from './files'
import { assetKind, assetRank, soleProgram, chooseRelease, confirmReasons, formatRank, osRank, pickAsset, platformChange, rankPrograms, safeName, sha256Of, sniff, sourceReasons, updateAvailable, type Computer } from './logic'
import type { Kept } from './kept'
import { download } from './net'
import type { Store } from './store'

const ARCHIVE = /\.(zip|7z|rar|tar(\.(gz|xz|bz2|zst))?|tgz|txz|tbz2?|tar)$/i
export const computer: Computer = { os: isLinux ? 'linux' : 'windows', arch: process.arch }

interface Deps {
  api: Api; store: Store; files: Files; sources: Sources; kept: Kept
  installed: (entry: Entry, previous?: string | null) => Promise<void> // previous: unset on a first install
  headers: Record<string, string>
  isRunning: (key: string) => boolean
  programs: (dir: string) => string[]
  changed: () => void // library changed: save and tell the window
  jobsChanged: () => void
  beforeUpdate: (key: string) => Promise<void> // backs up saves; throwing stops the update
  setups: Pick<InstallerRun, 'hold' | 'drop'> // downloads that are only an installer
  consoleName: (id: string) => Promise<string> // its full name
}
interface Work { job: Job; slug: string; release: Release; asset: Asset; launcher?: LauncherInfo; early: boolean; abort: AbortController; opts: InstallOptions; page?: string; msiOk: boolean }

// An administrative install only copies the files out.
const msi = (file: string, dir: string) => new Promise<boolean>(done => {
  spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'msiexec.exe'), ['/a', `"${file}"`, '/qn', `TARGETDIR="${dir}"`], { windowsVerbatimArguments: true, windowsHide: true })
    .on('error', () => done(false)).on('exit', code => done(code === 0))
})

const ACTIVE = ['queued', 'downloading', 'checking', 'unpacking']
const fail = (message: string): InstallResult => ({ ok: false, reason: 'error', message })

export function createInstaller(d: Deps) {
  const work = new Map<string, Work>()
  const starting = new Set<string>()
  const msiAsked = new Set<string>() // downloads that turned out to hold a Windows installer package
  const msiId = (key: string, release: Release, asset: Asset) => `${key}/${release.releaseId}/${asset.id}`
  const locked = new Set<string>() // being uninstalled
  const reserved = new Set<string>() // folders that running jobs are filling
  const busy = (key: string) => starting.has(key) || locked.has(key) || [...work.values()].some(w => w.job.key === key && ACTIVE.includes(w.job.state))
  // Its files are being swapped or removed right now.
  const changing = (key: string) => locked.has(key) || [...work.values()].some(w => w.job.key === key && w.job.state === 'unpacking')
  function lock(key: string) {
    locked.add(key)
    return () => { locked.delete(key) }
  }
  const choices = (entry?: Entry) => ({ timing: entry?.timing ?? d.store.settings.timing, pre: entry?.prereleases ?? d.store.settings.prereleases })

  function newEntry(app: Entry['app'] & {}): Entry {
    const key = safeName(app.catalogId)
    if (d.store.clash(key)) throw new Error('Another app in your library has nearly the same identifier, so this one was not added.')
    let entry = d.store.get(key)
    if (!entry) d.store.entries.push(entry = { key, kind: 'catalog', name: app.projectName || app.name, addedAt: Date.now() })
    entry.app = app
    return entry
  }

  // The release asked for, or the best one for this computer and these choices (see chooseRelease).
  async function findRelease(slug: string, launcher: LauncherInfo | undefined, o: { releaseId?: string; timing: 'wait' | 'early'; pre: boolean }) {
    let why = '', stale = false, early: Release | undefined
    if (o.timing === 'early') {
      const r = await d.api.app(slug)
      const c = r.data.checking
      stale = r.stale
      if (c?.earlyAccess && c.release && (!o.releaseId || c.release.releaseId === o.releaseId)) {
        const found: Release = { ...c.release, releasedAt: c.releasedAt, prerelease: !!c.prerelease, state: 'verified' }
        if (o.releaseId) return { release: found, why, stale, early: true }
        if (!('none' in pickAsset(found, launcher, computer))) early = found
      }
    }
    const fitting: Release[] = []
    let cursor: string | undefined
    for (let i = 0; i < 6; i++) {
      const page = await d.api.releases(slug, cursor)
      stale ||= page.stale
      for (const r of page.data.items) {
        if (o.releaseId) { if (r.releaseId === o.releaseId) return { release: r, why, stale, early: false }; continue }
        if (r.state !== 'verified') continue
        const pick = pickAsset(r, launcher, computer)
        if ('none' in pick) why ||= pick.none
        else fitting.push(r)
      }
      if (fitting.some(r => o.pre || !r.prerelease) || page.data.isDone || !page.data.nextCursor) break
      cursor = page.data.nextCursor
    }
    const release = chooseRelease(fitting, early, o.pre)
    return { release, why, stale, early: !!early && release === early }
  }

  async function install(slug: string, opts: InstallOptions = {}): Promise<InstallResult> {
    let key = ''
    try {
      const own = d.store.get(slug)?.source ? d.store.get(slug) : undefined
      const detail = own ? null : await d.api.app(slug)
      const app = detail?.data.entry
      key = own ? own.key : safeName(app!.catalogId)
      if (busy(key)) { key = ''; return fail('This app is busy: it is already being installed or removed.') }
      starting.add(key)
      if (d.isRunning(key)) return fail('Close the app before installing or updating it.')

      if (opts.dir && !appsDirs(d.store.settings).includes(path.resolve(opts.dir))) return fail('Pick one of your apps folders.')
      const { release, why, stale, early } = own
        ? { ...await findSourceRelease(d.sources, own.source!, computer, choices(own).pre, opts.releaseId), stale: false, early: false }
        : await findRelease(slug, app!.launcher, { releaseId: opts.releaseId, ...choices(d.store.get(key)) })
      if (!release) return fail(opts.releaseId ? "The catalog doesn't list that release any more." : why || 'No verified release of this app is available yet.')
      if (release.state === 'blocked') return fail(`This release is blocked and can't be installed. ${release.reasons?.join(' ') ?? ''}`.trim())

      // Already downloaded and only an installer: the window asks what to do with it. Nothing runs by itself.
      const ready = d.store.get(key)?.installer
      if (!opts.assetId && ready && ready.releaseId === release.releaseId && fs.existsSync(path.join(ready.dir, ready.file)))
        return { ok: false, reason: 'installer', canRun: !d.store.get(key)!.installed, file: path.basename(ready.file) }

      let asset: Asset
      if (opts.assetId) {
        const picked = [...release.assets, ...release.otherAssets ?? []].find(a => a.id === opts.assetId)
        if (!picked) return fail("The catalog doesn't list that file.")
        if (assetRank(picked, computer) === null || osRank(picked.os, computer) === null) return fail("That kind of file can't be installed here.")
        asset = picked
      } else {
        const have = d.store.get(key)
        const kind = isLinux && have?.installed ? have.assetKind ?? assetKind(have.installed.assetName ?? '') : undefined
        const pick = pickAsset(release, app?.launcher, computer, have?.installed?.assetName, kind)
        if ('none' in pick) return fail(pick.none)
        if ('choose' in pick) return { ok: false, reason: 'choose', assets: pick.choose }
        asset = pick.asset
        // Nor is an AppImage silently swapped for an archive, or back.
        if (kind && kind !== 'other' && assetKind(asset.filename) !== kind) return { ok: false, reason: 'choose', assets: [asset] }
        // A native build is only swapped for a Windows one (or back) when the user picks the file.
        if (platformChange(d.store.get(key)?.installed?.assetOs, asset.os)) return { ok: false, reason: 'choose', assets: [asset] }
      }
      if (!asset.url.startsWith('https://')) return fail('The catalog lists this file without a secure (https) link.')

      const moved = own ? await checkIdentity(d.sources, own) : false
      const msiNeeded = !isLinux && (/\.msi$/i.test(asset.filename) || msiAsked.has(msiId(key, release, asset)))
      if (moved || !opts.confirmed) {
        const reasons = own ? sourceReasons(own.sourceTrusted, asset) : confirmReasons(release, asset, stale || detail!.stale)
        if (moved) reasons.unshift('This project has a new owner or was made again since you added it.')
        if (msiNeeded) reasons.push(MSI_WARNING)
        if (moved) d.changed()
        if (reasons.length) return { ok: false, reason: 'confirm', message: reasons.join(' '), releaseId: release.releaseId, assetId: asset.id }
      }

      if (app) newEntry(app)
      else if (opts.confirmed) own!.sourceTrusted = true
      d.changed()
      const entry = d.store.get(key)!
      // One job per app in the list: an older finished one makes way.
      for (const [id, w] of work) if (w.job.key === key) work.delete(id)
      const job: Job = {
        id: randomUUID(), key, name: entry.name, art: app?.libraryArt?.capsule ?? app?.artwork, version: release.version,
        kind: entry.installed ? 'update' : 'install', state: 'queued', received: 0, total: asset.size, startedAt: Date.now(),
      }
      const base = release.installationOverride ?? app?.launcher
      const launcher = base && { ...base, saves: base.saves ?? app?.launcher?.saves }
      const project = detail?.data.project
      const page = own?.source!.web ?? project?.website ?? (project?.repository?.startsWith('https://') ? project.repository : undefined)
      work.set(job.id, { job, slug, release, asset, launcher, early, abort: new AbortController(), opts, page, msiOk: !!opts.confirmed && msiNeeded })
      pump()
      return { ok: true, jobId: job.id }
    } catch (e: any) {
      return fail(e.message)
    } finally {
      starting.delete(key)
    }
  }

  function set(job: Job, state: Job['state']) {
    job.state = state
    if (!ACTIVE.includes(state)) job.finishedAt = Date.now()
    d.jobsChanged()
  }

  function pump() {
    d.jobsChanged()
    const running = () => [...work.values()].filter(w => ACTIVE.includes(w.job.state) && w.job.state !== 'queued').length
    for (const w of work.values()) {
      if (running() >= d.store.settings.maxDownloads) return
      if (w.job.state !== 'queued') continue
      set(w.job, 'downloading')
      run(w).then(() => set(w.job, 'done'), e => {
        if (w.abort.signal.aborted) return set(w.job, 'cancelled')
        console.error('recomps install', w.slug, e)
        if (e instanceof MsiUnconfirmed) msiAsked.add(msiId(w.job.key, w.release, w.asset))
        w.job.error = e.code === 'ENOSPC' ? 'The drive is full. Free up some space, then try again.' : e.message
        set(w.job, 'error')
      }).finally(pump)
    }
  }

  // The folder for an app: the one it already had, or a new one no other app uses.
  function folderFor(entry: Entry, launcher?: LauncherInfo, into?: string) {
    const manifests = d.files.manifests()
    // Never into the folder an installer set the app up in.
    const mine = entry.program ? undefined : entry.installed?.dir ?? manifests.find(([k]) => k === entry.key)?.[1].dir
    if (mine && fs.existsSync(path.dirname(mine))) return mine
    const base = safeName(launcher?.folderName || entry.app?.name || entry.name)
    const taken = [...manifests.filter(([k]) => k !== entry.key).map(([, m]) => m.dir), ...d.store.entries.flatMap(e => e.key !== entry.key && e.installed ? [e.installed.dir] : [])]
    return d.files.freeFolder(into ?? d.store.settings.appsDir, base, [...taken, ...reserved])
  }

  // The folder for a new install when each console has its own.
  async function appsDirFor(entry: Entry, into?: string) {
    const root = into ?? d.store.settings.appsDir, id = entry.app?.consoles?.[0]
    const how = d.store.settings.consoleFolders
    if (how === 'off' || !id) return root
    const dir = path.join(root, safeName(how === 'full' ? await d.consoleName(id) : id.toUpperCase(), 'other'))
    if (!d.store.settings.consoleDirs.includes(dir)) { d.store.settings.consoleDirs.push(dir); d.changed() }
    return dir
  }

  async function unpack(file: string, out: string) {
    const problem = await extract(file, out, '')
    if (!problem) return
    console.error('recomps unpack', problem)
    throw new Error(/not enough space|no space left/i.test(problem) ? "Couldn't unpack: the drive is full." : "Couldn't unpack the download. It's damaged, password protected or packed in a way the launcher can't read.")
  }

  function kindOf(file: string) {
    const head = Buffer.alloc(512)
    const fd = fs.openSync(file, 'r')
    try { fs.readSync(fd, head, 0, 512, 0) } finally { fs.closeSync(fd) }
    return sniff(head)
  }

  async function run({ job, release, asset, launcher, early, abort, opts, page, msiOk }: Work) {
    const entry = d.store.get(job.key)!
    const appsDir = await appsDirFor(entry, opts.dir)
    const dir = folderFor(entry, launcher, appsDir)
    reserved.add(dir) // before anything is awaited, so no other job can pick it
    const downloads = path.join(path.dirname(dir), '.downloads') // same drive as the staging folder
    const stage = path.join(path.dirname(dir), '.staging', job.id) // same drive as the app, so moves are instant
    const part = path.join(downloads, `${job.id}.part`)
    const stop = () => abort.signal.throwIfAborted()
    try {
      fs.mkdirSync(downloads, { recursive: true })
      // A rolling release's listed size and digest may be of an older build.
      const expected = release.rolling ? undefined : sha256Of(asset.checksum) ?? sha256Of(asset.unverifiedChecksum)
      // A kept copy with the listed checksum saves the download (and works offline).
      const have = expected ? await d.kept.take(expected, part) : null
      if (have !== null) {
        job.received = job.total = have
      } else {
        await download(asset.url, part, {
          headers: { 'User-Agent': d.headers['User-Agent'] }, fetcher: entry.source && d.sources.fetcher(entry.source), size: release.rolling ? 0 : asset.size, sha256: expected, signal: abort.signal,
          onProgress: (received, total) => {
            job.received = received
            job.total = total
            if (total && received >= total) job.state = 'checking'
            d.jobsChanged()
          },
        })
        if (expected) await d.kept.keep(part, expected)
      }
      set(job, 'unpacking')
      stop()
      let out = path.join(stage, 'files')
      fs.mkdirSync(out, { recursive: true })
      // A name that doesn't say what the file is: its first bytes do.
      let added = ''
      if (formatRank(asset.filename, computer) === null) {
        added = kindOf(part)
        if (!added || (!isLinux && (added === '.AppImage' || added === '.x86_64'))) throw new Error("The download isn't a kind of file that can be installed here.")
      }
      const name = safeName((asset.filename || 'download') + added, 'download')
      const packed = /^\.(gz|xz|bz2|zst)$/.test(added)
      if (ARCHIVE.test(name) || packed) {
        const archive = path.join(stage, name)
        fs.renameSync(part, archive)
        await unpack(archive, out)
        // tar.gz and friends, and releases that zip up one archive.
        for (let i = 0; i < 2; i++) {
          const inside = d.files.tree(out)
          if (inside.files.length !== 1 || !(ARCHIVE.test(inside.files[0]) || (packed && kindOf(path.join(out, inside.files[0])) === '.tar'))) break
          const next = path.join(stage, `files${i}`)
          await unpack(path.join(out, ...inside.files[0].split('/')), next)
          out = next
        }
        d.files.tree(out) // refuses links that lead outside
        const top = fs.readdirSync(out)
        if (top.length === 1 && fs.lstatSync(path.join(out, top[0])).isDirectory()) out = path.join(out, top[0])
      } else {
        fs.renameSync(part, path.join(out, name))
      }
      // Only an installer: it is put aside, and the user decides on their next click.
      const hold = async (installer: string) => {
        await d.setups.hold(entry, out, installer, opts.dir ?? d.store.settings.appsDir, { version: release.version, releaseId: release.releaseId, releasedAt: release.releasedAt, assetName: asset.filename, checked: !!expected })
        throw new InstallerOnly(`This app only comes as an installer. Press ${entry.installed ? 'Update' : 'Install'} again to choose what to do with it.`)
      }
      // One set up by its installer before isn't quietly turned into an unpacked copy.
      const again = entry.program && !isLinux ? soleInstaller(d.files.tree(out).files) : null
      if (again) await hold(again)
      try {
        out = await openInstaller({ fs, tree: d.files.tree, unpack: (a, to) => extract(a, to, ''), msi, msiOk }, out, path.join(stage, 'installed'), !isLinux, page)
      } catch (e) {
        const installer = !isLinux && e instanceof InstallerOnly && !(e instanceof MsiUnconfirmed) ? soleInstaller(d.files.tree(out).files) : null
        if (!installer) throw e
        await hold(installer)
      }
      if (!d.files.tree(out).files.length) throw new Error('The download is empty.')
      if (isLinux) for (const f of d.files.tree(out).files) if (/\.(appimage|x86_64|sh)$/i.test(f)) fs.chmodSync(path.join(out, f), 0o755)
      stop()
      if (d.isRunning(job.key) || d.files.inUse(dir, Object.keys(d.files.manifest(job.key)?.files ?? {}))) throw new Error('Close the app before updating it.')
      if (entry.installed) await d.beforeUpdate(job.key)
      await d.files.place(job.key, out, dir, path.join(stage, 'old'), launcher)

      const programs = d.programs(dir)
      const best = rankPrograms(programs, launcher?.preferredExecutables?.[computer.os], entry.app?.name)
      const before = entry.installed?.exe
      const previous = entry.installed ? before ?? null : undefined
      d.setups.drop(entry)
      delete entry.program
      entry.assetKind = assetKind(asset.filename)
      entry.installed = {
        version: release.version, releaseId: release.releaseId, releasedAt: release.releasedAt, assetName: asset.filename, assetOs: asset.os, early: early || undefined, os: computer.os, dir,
        exe: before && programs.includes(before) ? before : best.preferred ? best.programs[0] : soleProgram(best.programs),
        installedAt: Date.now(), checked: !!expected,
      }
      if (entry.update?.releaseId === release.releaseId || (entry.update && !updateAvailable(entry.installed, { version: entry.update.version, releasedAt: release.releasedAt }))) delete entry.update
      delete entry.withdrawn
      await d.installed(entry, previous)
      d.changed()
    } finally {
      reserved.delete(dir)
      // A pending journal means the backup is still needed.
      fs.rmSync(part, { force: true })
      if (!d.files.backups().some(b => b.startsWith(stage))) fs.rmSync(stage, { recursive: true, force: true })
      try { fs.rmdirSync(path.dirname(stage)) } catch {}
      try { fs.rmdirSync(downloads) } catch {}
    }
  }

  return {
    install,
    busy,
    changing,
    lock,
    choices,
    newEntry,
    findRelease,
    jobs: () => [...work.values()].map(w => w.job),
    cancel(id: string) {
      const w = work.get(id)
      if (!w || !ACTIVE.includes(w.job.state)) return
      w.abort.abort()
      if (w.job.state === 'queued') { set(w.job, 'cancelled'); pump() }
    },
    async retry(id: string) {
      const w = work.get(id)
      if (!w || (w.job.state !== 'error' && w.job.state !== 'cancelled')) return
      // Never carry the old yes over: the release may have changed since.
      const r = await install(w.slug, { releaseId: w.release.releaseId, assetId: w.asset.id })
      if (!r.ok) { w.job.error = `${'message' in r ? r.message : ''} Start the install again from the app page.`.trim(); set(w.job, 'error') }
    },
    clear() {
      for (const [id, w] of work) if (!ACTIVE.includes(w.job.state)) work.delete(id)
      d.jobsChanged()
    },
    // Jobs start in the order of the map; only waiting ones move.
    move(id: string, by: number) {
      const queued = [...work].filter(([, w]) => w.job.state === 'queued')
      const i = queued.findIndex(([k]) => k === id)
      if (i < 0 || !Number.isInteger(by)) return
      const [moved] = queued.splice(i, 1)
      queued.splice(Math.max(0, i + by), 0, moved)
      for (const [k, w] of queued) { work.delete(k); work.set(k, w) }
      d.jobsChanged()
    },
    // Removes what a closed or crashed run left behind (after files.recover()).
    cleanUp() {
      const roots = new Set([...appsDirs(d.store.settings), ...d.store.entries.flatMap(e => e.installed ? [path.dirname(e.installed.dir)] : []), ...d.files.manifests().map(([, m]) => path.dirname(m.dir))])
      for (const root of roots) {
        const downloads = path.join(root, '.downloads')
        try {
          for (const f of fs.readdirSync(downloads)) if (/^[0-9a-f-]{36}\.part$/.test(f)) fs.rmSync(path.join(downloads, f), { force: true })
          fs.rmdirSync(downloads)
        } catch {}
        const staging = path.join(root, '.staging')
        try {
          for (const f of fs.readdirSync(staging)) if (/^[0-9a-f-]{36}$/.test(f) && !d.files.backups().some(b => b.startsWith(path.join(staging, f)))) fs.rmSync(path.join(staging, f), { recursive: true, force: true })
          fs.rmdirSync(staging)
        } catch {}
      }
    },
  }
}
