// What the user adds: sources, local programs and folders; and apps that move between apps folders.
// Electron's parts are passed in, so tests can load this.
import { createHash, randomUUID } from 'node:crypto'
import path from 'node:path'
import type { CatalogApp, Entry, Provider, RecompsApi, Release, Source } from '../../src/recomps/types'
import type { Api } from './api'
import type { Files } from './files'
import { chooseRelease, pickAsset, safeName, updateAvailable, type Computer } from './logic'
import { checkSource, type Sources } from './sources'
import type { Store } from './store'
import type { Tokens } from './tokens'

export interface OwnDeps {
  fs: typeof import('node:fs') // original-fs in the app
  api: Api; store: Store; files: Files; sources: Sources; tokens: Tokens; computer: Computer
  choose: (kind: 'folder' | 'program') => Promise<string | null> // the system's chooser
  keepOut: string[] // home, Documents and the like: never an app's folder, nor inside one
  installer: {
    busy(key: string): boolean
    lock(key: string): () => void
    choices(e: Entry): { pre: boolean }
    install(key: string, opts: { releaseId: string }): Promise<unknown>
  }
  isRunning: (key: string) => boolean
  need: (key: unknown) => Entry
  changed: () => void
  view: (e: Entry) => Entry
}

export const appsDirs = (s: { appsDir: string; extraAppsDirs: string[] }) => [...new Set([s.appsDir, ...s.extraAppsDirs].map(d => path.resolve(d)))]

// The release asked for, or the newest with a file for this computer.
export async function findSourceRelease(sources: Sources, source: Source, computer: Computer, pre: boolean, releaseId?: string) {
  const all = await sources.releases(source)
  if (releaseId) return { release: all.find(r => r.releaseId === releaseId), why: '' }
  let why = ''
  const fitting = all.filter(r => {
    const pick = pickAsset(r, undefined, computer)
    if ('none' in pick) why ||= pick.none
    return !('none' in pick)
  })
  return { release: chooseRelease<Release>(fitting, undefined, pre), why: why || 'This source has no release with a file for this computer.' }
}

// Is it still the project that was added? A new owner or a re-registered name loses its yes. True: it changed.
export async function checkIdentity(sources: Sources, entry: Entry) {
  const now = await sources.identity(entry.source!)
  const was = entry.source!.identity
  if (!now || now === was) return false
  entry.source = { ...entry.source!, identity: now }
  if (!was) return false
  entry.sourceTrusted = false
  return true
}

export function createOwn(d: OwnDeps) {
  const { fs } = d
  const picked = new Set<string>() // the only programs the window may add
  const same = (p: string) => process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p)
  const exists = (p: string) => { try { fs.statSync(p); return true } catch { return false } }
  const within = (parent: string, child: string) => { const r = path.relative(same(parent), same(child)); return !r.startsWith('..') && !path.isAbsolute(r) }
  const real = (p: string) => { try { return fs.realpathSync(p) } catch { return path.resolve(p) } }
  // Approved save folders inside the app move with it.
  const remap = (entry: Entry, from: string, to: string) => {
    if (entry.savePlaces) entry.savePlaces = entry.savePlaces.map(p => within(from, p) ? path.join(to, path.relative(from, p)) : p)
  }
  const clean = (name: unknown) => {
    const n = typeof name === 'string' ? name.trim().slice(0, 100) : ''
    if (!n) throw new Error('Type a name.')
    return n
  }
  const record = (dir: string, exe: string | null) => ({ version: '', os: d.computer.os, dir, exe, installedAt: Date.now(), checked: false })
  function add(prefix: 'repo' | 'local' | 'dir', fields: Omit<Entry, 'key' | 'addedAt'>) {
    const entry: Entry = { ...fields, key: `${prefix}-${randomUUID().slice(0, 8)}`, addedAt: Date.now() }
    d.store.entries.push(entry)
    d.changed()
    return d.view(entry)
  }
  // Folders that entries already use.
  const used = (except?: string) => d.store.entries.filter(e => e.key !== except).flatMap(e => [e.installed?.dir, e.folder].filter((p): p is string => !!p))
  const taken = (key?: string) => [...used(key), ...d.files.manifests().filter(([k]) => k !== key && d.store.get(k)).map(([, m]) => m.dir)]

  const sourced = (key: unknown) => typeof key === 'string' && d.store.get(key)?.source ? d.store.get(key)! : null

  function orphanList() {
    const mine = new Set(taken().map(same))
    const apps = appsDirs(d.store.settings)
    const filled = (dir: string) => { try { return !!fs.readdirSync(dir).length } catch { return false } }
    const folders = (root: string) => {
      let names: import('node:fs').Dirent[] = []
      try { names = fs.readdirSync(root, { withFileTypes: true }) } catch {}
      return names.filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => ({ dir: path.join(root, e.name), name: e.name }))
    }
    const used = [...mine], ignored = new Set((d.store.settings.ignoredOrphans ?? []).map(same))
    // A console's subfolder, and any folder holding listed apps, is looked into, not offered.
    const consoles = new Set(d.store.settings.consoleDirs.map(same))
    const holds = (dir: string) => consoles.has(same(dir)) || used.some(u => u !== same(dir) && within(dir, u))
    return apps.flatMap(root => folders(root).flatMap(o => holds(o.dir) ? folders(o.dir) : [o]))
      .filter(o => !mine.has(same(o.dir)) && !apps.some(a => within(o.dir, a)) && filled(o.dir))
      .map(o => ignored.has(same(o.dir)) ? { ...o, ignored: true } : o)
  }

  async function fingerprint(file: string) {
    const hash = createHash('sha256')
    if (fs.lstatSync(file).isSymbolicLink()) hash.update(fs.readlinkSync(file))
    else for await (const chunk of fs.createReadStream(file)) hash.update(chunk)
    return hash.digest('hex')
  }

  // Copy, check, point at the copy, and only then remove the old one.
  async function move(entry: Entry, from: string, to: string) {
    try {
      const before = d.files.tree(from, true)
      for (const rel of [...before.files, ...before.outside]) {
        const file = path.join(from, ...rel.split('/'))
        if (fs.lstatSync(file).isSymbolicLink()) {
          const target = fs.readlinkSync(file)
          if (path.isAbsolute(target) && within(from, target)) throw new Error("This app holds links that would break, so it wasn't moved.")
        }
      }
      await fs.promises.cp(from, to, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true })
      for (const rel of before.files) {
        const [a, b] = [path.join(from, ...rel.split('/')), path.join(to, ...rel.split('/'))]
        if (await fingerprint(a) !== await fingerprint(b)) throw new Error("The copy didn't match the original, so nothing was moved.")
      }
      d.files.relocate(entry.key, to)
    } catch (e: any) {
      await fs.promises.rm(to, { recursive: true, force: true })
      throw new Error(e.code === 'ENOSPC' ? 'The drive is full, so nothing was moved.' : e.message)
    }
    if (entry.installed) entry.installed.dir = to
    if (entry.folder) entry.folder = to
    remap(entry, from, to)
    d.changed()
    try { await fs.promises.rm(from, { recursive: true, force: true }) }
    catch { throw new Error(`Moved, but the old folder couldn't be removed completely: ${from}`) }
  }

  const methods = {
    async probeSource(url: string, provider?: Provider) {
      const found = await d.sources.probe(String(url), provider)
      const catalog: CatalogApp[] = []
      try {
        const name = found.source.repository.split('/').pop()!
        const { data } = await d.api.apps({ search: name.replace(/[-_.]+/g, ' '), limit: 8 })
        for (const a of data.items.slice(0, 8)) {
          const project = (await d.api.app(a.slug)).data.project
          if (project?.repository?.toLowerCase().replace(/\.git$/, '').endsWith(found.source.repository.toLowerCase())
            && (!project.provider || project.provider.toLowerCase() === found.source.provider)) catalog.push(a)
        }
      } catch (e) { console.error('recomps catalog match', e) }
      return { ...found, catalog }
    },
    async addSource(source: Source, name: string) {
      const s = checkSource(source)
      const old = d.store.entries.find(e => e.source && e.source.host === s.host && e.source.repository.toLowerCase() === s.repository.toLowerCase())
      return old ? d.view(old) : add('repo', { kind: 'repo', name: clean(name), source: s })
    },
    async setSource(key: string, assetFilter: string | null) {
      const entry = d.need(key)
      if (!entry.source) throw new Error('This app has no source of its own.')
      entry.source = checkSource({ ...entry.source, assetFilter: assetFilter ?? undefined })
      delete entry.update
      d.changed()
    },
    async pickProgram() {
      const file = await d.choose('program')
      if (file) picked.add(file)
      return file
    },
    async addProgram(file: string, name: string) {
      if (!picked.has(file)) throw new Error('Choose the program first.')
      if (d.computer.os === 'windows' && !/\.exe$/i.test(file)) throw new Error('Pick a program (.exe).')
      if (!fs.statSync(file).isFile()) throw new Error('Pick a program, not a folder.')
      return add('local', { kind: 'local', name: clean(name), program: file, installed: record(path.dirname(file), path.basename(file)) })
    },
    async addFolder(name: string) {
      const title = clean(name)
      const dir = d.files.freeFolder(d.store.settings.appsDir, safeName(title), taken())
      fs.mkdirSync(dir, { recursive: true })
      return add('dir', { kind: 'folder', name: title, folder: dir, installed: record(dir, null) })
    },
    async setVersion(key: string, version: string) {
      const entry = d.need(key)
      if (!entry.installed) throw new Error("This app isn't installed.")
      entry.installed.version = typeof version === 'string' ? version.trim().slice(0, 100) : ''
      delete entry.installed.releaseId
      delete entry.installed.releasedAt
      delete entry.update
      d.changed()
    },
    async orphans() { return orphanList() },
    async ignoreOrphan(dir: string, ignored: boolean) {
      const list = d.store.settings.ignoredOrphans.filter(x => same(x) !== same(String(dir)))
      if (ignored === true) {
        if (!orphanList().some(o => o.dir === dir)) throw new Error("That folder isn't one of the unlisted app folders.")
        list.push(dir)
      }
      d.store.settings.ignoredOrphans = list.slice(-500)
      d.changed()
    },
    async adoptOrphan(dir: string, name: string) {
      const found = orphanList().find(o => o.dir === dir)
      if (!found) throw new Error("That folder isn't one of the unlisted app folders.")
      return add('dir', { kind: 'folder', name: clean(name), folder: found.dir, installed: record(found.dir, null) })
    },
    async moveApp(key: string, dir: string) {
      const entry = d.need(key)
      const from = entry.installed?.dir
      if (entry.kind === 'local' || entry.program || !from) throw new Error("This app's files can't be moved by the launcher.")
      if (d.isRunning(entry.key)) throw new Error('Close the app first.')
      if (d.installer.busy(entry.key) || d.files.pending(entry.key)) throw new Error('Wait for its download or update to finish first.')
      const root = appsDirs(d.store.settings).find(r => typeof dir === 'string' && same(r) === same(dir))
      if (!root) throw new Error('Pick one of your apps folders.')
      if (!exists(from)) throw new Error("Its folder can't be found.")
      // Already in that apps folder, directly or in its console's subfolder.
      if (same(path.dirname(from)) === same(root) || same(path.dirname(path.dirname(from))) === same(root)) return
      if (!appsDirs(d.store.settings).some(a => within(a, from) && same(a) !== same(from))) throw new Error("Only apps inside one of your apps folders can be moved.")
      fs.mkdirSync(root, { recursive: true })
      // By where they really are: a linked apps folder must not lead back into the app.
      if (within(from, root) || within(real(from), real(root)) || used(entry.key).some(p => within(from, p) || within(p, from))) throw new Error("Another app or your apps folder shares this folder, so it wasn't moved.")
      const unlock = d.installer.lock(entry.key)
      try {
        await move(entry, from, d.files.freeFolder(root, path.basename(from), taken(entry.key)))
      } finally {
        unlock()
      }
    },
    async relocate(key: string) {
      const entry = d.need(key)
      if (!entry.installed) throw new Error("This app isn't installed.")
      if (d.isRunning(entry.key) || d.installer.busy(entry.key)) throw new Error('Close the app first.')
      const chosen = await d.choose(entry.kind === 'local' || entry.program ? 'program' : 'folder')
      if (!chosen) return false
      const from = entry.installed.dir
      if (entry.kind === 'local' || entry.program) {
        if (d.computer.os === 'windows' && !/\.exe$/i.test(chosen)) throw new Error('Pick a program (.exe).')
        if (!fs.statSync(chosen).isFile()) throw new Error('Pick a program, not a folder.')
        remap(entry, from, path.dirname(chosen))
        entry.program = chosen
        entry.installed.dir = path.dirname(chosen)
        entry.installed.exe = path.basename(chosen)
      } else {
        if (used(entry.key).some(p => same(p) === same(chosen))) throw new Error('Another app already uses that folder.')
        const whole = [...d.keepOut, ...appsDirs(d.store.settings)]
        if ([path.resolve(chosen), real(chosen)].some(c => path.parse(c).root === c || whole.some(p => within(c, p)))) throw new Error("Pick the app's own folder, not one that holds other things.")
        const listed = Object.entries(d.files.manifest(entry.key)?.files ?? {}).slice(0, 100)
        let matching = 0
        for (const [rel, was] of listed) try { if (await fingerprint(path.join(chosen, ...rel.split('/'))) === was.hash) matching++ } catch {}
        if (entry.kind !== 'folder' && !(listed.length && matching * 2 >= listed.length)) throw new Error("That folder doesn't look like this app.")
        remap(entry, from, chosen)
        d.files.relocate(entry.key, chosen)
        entry.installed.dir = chosen
        if (entry.folder) entry.folder = chosen
      }
      d.changed()
      return true
    },
    async tokens() { return d.tokens.hosts() },
    async setToken(host: string, token: string | null) { d.tokens.set(host, token) },
  } satisfies Partial<Record<keyof RecompsApi, unknown>>

  return {
    methods,
    picked: (file: string) => picked.has(file),
    sourced,
    missing: (e: Entry) => !!e.installed && !exists(e.program ?? e.installed.dir),
    async releases(e: Entry) { return { data: { items: await d.sources.releases(e.source!), isDone: true }, stale: false } },
    async readme(e: Entry) {
      const data = await d.sources.readme(e.source!)
      return data && { data, stale: false }
    },
    async checkUpdates() {
      for (const e of d.store.entries.filter(x => x.source && x.installed)) {
        const have = e.installed!
        try {
          const { release } = await findSourceRelease(d.sources, e.source!, d.computer, d.installer.choices(e).pre)
          if (e.installed !== have) continue
          if (release && release.releaseId !== have.releaseId && updateAvailable(have, release)) e.update = { version: release.version, releaseId: release.releaseId }
          else delete e.update
          d.changed()
          // Only when asked for on this app; anything that needs a yes is left for the user.
          if (e.update && !e.program && e.updateMode === 'auto' && e.skipVersion !== e.update.version && !d.isRunning(e.key) && !d.installer.busy(e.key)) await d.installer.install(e.key, { releaseId: e.update.releaseId })
        } catch (err) { console.error('recomps update check', e.key, err) }
      }
    },
  }
}
