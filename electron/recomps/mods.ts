// Mods for library apps, from Thunderstore and GameBanana (their public JSON APIs). Only files recorded here are
// ever removed; switched-off mods are moved out of the app's folder into <userData>/recomps/mods-off/.
import { createHash, randomUUID } from 'node:crypto'
import nodeFs from 'node:fs'
import path from 'node:path'
import type { Entry, InstalledMod, LauncherInfo, ModInstallResult, ModItem, ModQuery, RecompsApi } from '../../src/recomps/types'
import type { FileInfo, Files } from './files'
import { safeJoin, safeName } from './logic'
import { download } from './net'

type Provider = ModItem['provider']
export interface Sources { thunderstore?: string; gamebanana?: number }
// File keys: relative to the app, '/'. `removed`: only files the user changed are left, kept for a later reinstall.
interface Record_ { dir: string; files: Record<string, FileInfo>; off?: boolean; removed?: boolean; file?: string; note?: string }
interface Picked { version: string; url: string; size?: number; md5?: string; name: string; fileId?: string; note?: string }

const TS = 'https://thunderstore.io'
const GB = 'https://gamebanana.com/apiv11'
const TS_SORT = { popular: 'most-downloaded', new: 'newest', updated: 'last-updated', rated: 'top-rated' }
const GB_SORT = { popular: 'Generic_MostDownloaded', new: 'Generic_Newest', updated: 'Generic_LatestModified', rated: 'Generic_MostLiked' }
// Mod loaders and managers for other games: nothing a ported game can use.
const LOADER = /BepInEx|MelonLoader|r2modman|ModManager$/i
const SETTINGS = /\.(ini|cfg|conf|toml|json|ya?ml|xml|txt)$/i
const ARCHIVE = /\.(zip|7z|rar|tar(\.(gz|xz|bz2|zst))?|tgz|txz|tbz2?)$/i
const ID: Record<Provider, RegExp> = { thunderstore: /^[A-Za-z0-9_]+-[A-Za-z0-9_]+$/, gamebanana: /^\d{1,12}$/ }

export function parseSources(launcher?: LauncherInfo): Sources {
  const out: Sources = {}
  for (const link of [...(launcher?.mods?.sources ?? []).map(s => s?.sourceUrl), ...(launcher?.modSources ?? []).map(s => s?.url)]) {
    let u: URL
    try { u = new URL(link!) } catch { continue }
    if (u.protocol !== 'https:') continue
    const host = u.hostname.replace(/^www\./, '')
    const ts = host === 'thunderstore.io' && /^\/c\/([a-z0-9-]+)(\/|$)/i.exec(u.pathname)
    const gb = host === 'gamebanana.com' && /^\/(?:mods\/)?games\/(\d+)\/?$/.exec(u.pathname)
    if (ts) out.thunderstore ??= ts[1]
    if (gb) out.gamebanana ??= Number(gb[1])
  }
  return out
}

// Where each unpacked file goes, relative to the app's folder.
export function layoutFiles(files: string[], layout: 'flat' | 'folderPerMod', modsPath: string, mod: string, provider: Provider): [string, string][] {
  const meta = provider === 'thunderstore' ? /^(manifest\.json|icon\.png|(readme|changelog|license)(\.(md|txt))?)$/i : /^(readme|changelog|license)(\.(md|txt))?$/i
  let list = files.filter(f => !meta.test(f)).map(f => [f, f])
  const base = modsPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  const strip = (prefix: string) => {
    if (list.length && list.every(([, to]) => to.toLowerCase().startsWith(prefix.toLowerCase() + '/'))) list = list.map(([from, to]) => [from, to.slice(prefix.length + 1)])
  }
  if (layout === 'flat') { strip(base); strip(base.split('/').pop()!) }
  else if (list[0]?.[1].includes('/')) strip(list[0][1].split('/')[0])
  const root = layout === 'flat' ? base : `${base}/${safeName(mod, 'mod')}`
  return list.map(([from, to]) => {
    const rel = `${root}/${to}`
    if (!safeJoin('/app', rel)) throw new Error(`The mod has a file with an unsafe name ("${to}"), so it was not installed.`)
    return [from, rel]
  })
}

interface Deps {
  dir: string; fs: typeof nodeFs; files: Files; headers: Record<string, string>
  need: (key: unknown) => Entry
  idle: (entry: Entry) => void // throws while the app runs or downloads
  lock: (key: string) => () => void
  changed: () => void
  extract: (archive: string, to: string) => Promise<string | null>
  fetcher?: typeof fetch
}

const str = (v: unknown) => typeof v === 'string' && v ? v : undefined
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : undefined
const web = (v: unknown) => typeof v === 'string' && /^https:\/\//.test(v) ? v : undefined
const time = (v: unknown) => typeof v === 'string' ? Date.parse(v) || undefined : num(v) && (v as number) * 1000

export function createMods(d: Deps) {
  const { fs } = d
  const lstat = (p: string) => { try { return fs.lstatSync(p) } catch { return null } }
  const at = (root: string, rel: string) => path.join(root, ...rel.split('/'))
  const recordFile = (key: string) => path.join(d.dir, 'mods', `${key}.json`)
  const offDir = (key: string, id: string) => path.join(d.dir, 'mods-off', key, id.replace(':', '-'))
  const read = (key: string): Record<string, Record_> => { try { return JSON.parse(fs.readFileSync(recordFile(key), 'utf8')) } catch { return {} } }
  function write(key: string, data: Record<string, Record_>) {
    fs.mkdirSync(path.dirname(recordFile(key)), { recursive: true })
    fs.writeFileSync(recordFile(key) + '.tmp', JSON.stringify(data))
    fs.renameSync(recordFile(key) + '.tmp', recordFile(key))
  }
  const hash = async (file: string, algo = 'sha256') => {
    const h = createHash(algo)
    for await (const chunk of fs.createReadStream(file)) h.update(chunk)
    return h.digest('hex')
  }
  const unchanged = async (file: string, was: FileInfo) => {
    const s = lstat(file)
    return !!s?.isFile() && s.size === was.size && await hash(file) === was.hash
  }
  // The app folder and the mods records may be on different drives.
  function move(from: string, to: string) {
    fs.mkdirSync(path.dirname(to), { recursive: true })
    try { fs.renameSync(from, to) } catch (e: any) {
      if (e.code !== 'EXDEV') throw e
      fs.copyFileSync(from, to)
      fs.rmSync(from)
    }
  }
  // Empties folders left behind. In the app's folder never a top-level one: it may have shipped its mods folder empty.
  function tidy(root: string, rels: string[], all = false) {
    const dirs = new Set<string>()
    for (const rel of rels) for (let p = path.posix.dirname(rel); p !== '.'; p = path.posix.dirname(p)) dirs.add(p)
    for (const dir of [...dirs].filter(x => all || x.includes('/')).sort((a, b) => b.length - a.length)) if (lstat(at(root, dir))?.isDirectory()) try { fs.rmdirSync(at(root, dir)) } catch {}
    if (all) try { fs.rmdirSync(root) } catch {}
  }
  function noLinks(root: string, rel: string) {
    const parts = rel.split('/')
    for (let i = 1; i <= parts.length; i++) if (lstat(at(root, parts.slice(0, i).join('/')))?.isSymbolicLink()) throw new Error(`"${rel}" goes through a link in the app's folder, so nothing was changed.`)
  }

  // One change at a time for each app, so the records never cross.
  const queues = new Map<string, Promise<unknown>>()
  function queued<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const next = (queues.get(key) ?? Promise.resolve()).then(fn)
    queues.set(key, next.catch(() => {}))
    return next
  }

  async function json(url: string): Promise<any> {
    const res = await (d.fetcher ?? fetch)(url, { headers: { 'User-Agent': d.headers['User-Agent'] }, signal: AbortSignal.timeout(30_000) })
    const host = new URL(url).hostname
    if (!res.ok) throw new Error(`${host} answered ${res.status}.`)
    return res.json()
  }

  const launcherOf = (entry: Entry) => d.files.manifest(entry.key)?.launcher ?? entry.app?.launcher
  function sourceOf(entry: Entry, provider: unknown, id: unknown) {
    const sources = parseSources(launcherOf(entry))
    if ((provider !== 'thunderstore' && provider !== 'gamebanana') || !sources[provider]) throw new Error("This app doesn't use that mod site.")
    if (typeof id !== 'string' || !ID[provider].test(id)) throw new Error("That isn't a mod.")
    return { sources, provider: provider as Provider, id }
  }

  const gbIcon = (m: any) => { const i = m?._aPreviewMedia?._aImages?.[0]; return i ? web(`${i._sBaseUrl}/${i._sFile100 ?? i._sFile}`) : undefined }
  const gbItem = (m: any): ModItem => ({
    id: String(m._idRow), provider: 'gamebanana', name: str(m._sName) ?? String(m._idRow), author: str(m._aSubmitter?._sName), summary: str(m._sDescription), icon: gbIcon(m),
    version: str(m._sVersion), updatedAt: time(m._tsDateUpdated ?? m._tsDateModified), downloads: num(m._nDownloadCount), likes: num(m._nLikeCount),
    nsfw: !!m._bHasContentRatings || (!!m._sInitialVisibility && m._sInitialVisibility !== 'show') || undefined,
    web: `https://gamebanana.com/mods/${Number(m._idRow)}`, categories: [m._aRootCategory?._sName ?? m._aCategory?._sName].filter(str) as string[],
  })

  async function list(provider: Provider, sources: Sources, q: ModQuery): Promise<{ items: ModItem[]; more: boolean }> {
    const page = Number.isInteger(q.page) && q.page! > 0 ? q.page! : 1
    const sort = q.sort && q.sort in TS_SORT ? q.sort : 'popular'
    const text = typeof q.text === 'string' ? q.text.trim().slice(0, 100) : ''
    if (provider === 'thunderstore') {
      const c = sources.thunderstore!
      const p = new URLSearchParams({ page: String(page), ordering: TS_SORT[sort], q: text, deprecated: 'false', nsfw: String(q.nsfw === true) })
      const data = await json(`${TS}/api/cyberstorm/listing/${c}/?${p}`)
      return {
        more: !!data.next,
        items: (data.results ?? []).filter((m: any) => (q.nsfw === true || !m.is_nsfw) && !LOADER.test(`${m.namespace}-${m.name}`)).map((m: any): ModItem => ({
          id: `${m.namespace}-${m.name}`, provider, name: String(m.name).replace(/_/g, ' '), author: str(m.namespace), summary: str(m.description), icon: web(m.icon_url),
          version: /-(\d+\.\d+\.\d+)\.png$/.exec(m.icon_url ?? '')?.[1], updatedAt: time(m.last_updated), downloads: num(m.download_count), likes: num(m.rating_count),
          nsfw: m.is_nsfw || undefined, web: `${TS}/c/${c}/p/${m.namespace}/${m.name}/`, categories: (m.categories ?? []).map((k: any) => k.name).filter(str),
        })),
      }
    }
    const p = new URLSearchParams({ _nPage: String(page), _nPerpage: '20', '_aFilters[Generic_Game]': String(sources.gamebanana), _sSort: GB_SORT[sort] })
    if (text.length > 1) p.set('_aFilters[Generic_Name]', `contains,${text}`)
    const data = await json(`${GB}/Mod/Index?${p}`)
    return { more: data._aMetadata?._bIsComplete === false, items: (data._aRecords ?? []).map(gbItem).filter((m: ModItem) => q.nsfw === true || !m.nsfw) }
  }

  // Everything about one mod: its page, its files, what it needs.
  async function detail(sources: Sources, provider: Provider, id: string) {
    if (provider === 'gamebanana') {
      const m = await json(`${GB}/Mod/${id}/ProfilePage`)
      if (m._aGame?._idRow !== sources.gamebanana) throw new Error('That mod is for another game.')
      const usable: any[] = (m._aFiles ?? []).filter((f: any) => !f._bIsArchived && /^https:\/\/gamebanana\.com\//.test(f._sDownloadUrl) && !(f._sAvState === 'done' && f._sAvResult !== 'clean'))
      const picks: Picked[] = usable.map(f => ({ version: str(m._sVersion) ?? new Date(f._tsDateAdded * 1000).toISOString().slice(0, 10), url: f._sDownloadUrl, size: num(f._nFilesize), md5: str(f._sMd5Checksum), name: safeName(f._sFile, 'mod'), fileId: String(f._idRow), note: str(f._sDescription) }))
      return {
        item: gbItem(m), picks, deps: [] as string[], needs: (m._aRequirements ?? []).map((r: any) => String(r?.[0] ?? '')).filter(Boolean) as string[],
        body: str(m._sText) ?? '', images: (m._aPreviewMedia?._aImages ?? []).map((i: any) => web(`${i._sBaseUrl}/${i._sFile}`)).filter(Boolean) as string[],
      }
    }
    const [ns, name] = id.split('-')
    const info = await json(`${TS}/api/experimental/package/${ns}/${name}/`)
    const v = info.latest
    if (!/^\d+\.\d+\.\d+$/.test(v?.version_number) || !String(v.download_url).startsWith(`${TS}/`)) throw new Error('Thunderstore sent a version this app could not read.')
    const listing = await json(`${TS}/api/cyberstorm/listing/${sources.thunderstore}/${ns}/${name}/`).catch(() => null) // for the size; a mod listed elsewhere only has none
    const deps: string[] = (v.dependencies ?? []).map((x: string) => x.split('-').slice(0, 2).join('-')).filter((x: string) => ID.thunderstore.test(x) && !LOADER.test(x))
    const item: ModItem = {
      id, provider, name: name.replace(/_/g, ' '), author: ns, summary: str(v.description), icon: web(v.icon), version: v.version_number, updatedAt: time(info.date_updated),
      downloads: num(listing?.download_count), likes: num(info.rating_score), nsfw: listing?.is_nsfw || undefined, web: `${TS}/c/${sources.thunderstore}/p/${ns}/${name}/`,
    }
    const picks: Picked[] = [{ version: v.version_number, url: v.download_url, size: listing?.latest_version_number === v.version_number ? num(listing.size) : undefined, name: `${id}.zip` }]
    return { item, picks, deps, needs: deps, body: '', images: [] as string[] }
  }

  // The file of the same kind as last time: GameBanana adds random endings and version numbers to names.
  const stem = (n: string) => n.toLowerCase().replace(/_[0-9a-f]{5}(?=\.\w+$)/, '').replace(/v?\d+([._-]\d+)*/g, '#')
  function pick(picks: Picked[], fileId: unknown, old?: Record_, have?: InstalledMod) {
    if (fileId !== undefined && fileId !== null) return picks.find(p => p.fileId === fileId)
    if (picks.length === 1) return picks[0]
    const same = picks.filter(p => p.fileId === have?.fileId)
    if (same.length) return same[0]
    const alike = old?.file ? picks.filter(p => stem(p.name) === stem(old.file!) || (!!old.note && p.note === old.note)) : []
    return alike.length === 1 ? alike[0] : undefined
  }

  async function unpack(picked: Picked, stage: string) {
    const archive = path.join(stage, picked.name)
    await download(picked.url, archive, { headers: { 'User-Agent': d.headers['User-Agent'] }, size: picked.size, fetcher: d.fetcher })
    if (picked.md5 && await hash(archive, 'md5') !== picked.md5.toLowerCase()) throw new Error("The downloaded file doesn't match its recorded checksum, so it was not installed.")
    let out = path.join(stage, 'files')
    fs.mkdirSync(out)
    if (!ARCHIVE.test(picked.name)) fs.renameSync(archive, path.join(out, picked.name))
    else if (await d.extract(archive, out)) throw new Error("Couldn't unpack the mod. It's damaged, password protected or packed in a way the launcher can't read.")
    let { files, dirs } = d.files.tree(out)
    // tar.gz and friends unpack to one more archive.
    for (let i = 0; i < 2 && files.length === 1 && ARCHIVE.test(files[0]); i++) {
      const next = path.join(stage, `files${i}`)
      fs.mkdirSync(next)
      if (await d.extract(at(out, files[0]), next)) throw new Error("Couldn't unpack the mod. It's damaged or packed in a way the launcher can't read.")
      out = next
      ;({ files, dirs } = d.files.tree(out))
    }
    if ([...files, ...dirs].some(f => lstat(at(out, f))!.isSymbolicLink())) throw new Error('The mod contains a link, so it was not installed.')
    if (!files.length) throw new Error('The download is empty.')
    return { out, files }
  }

  async function place(entry: Entry, id: string, picked: Picked, name: string) {
    const stage = path.join(d.dir, 'mods', 'stage', randomUUID())
    fs.mkdirSync(stage, { recursive: true })
    try {
      const { out, files } = await unpack(picked, stage)
      const dir = entry.installed!.dir
      const launcher = launcherOf(entry)
      const modsPath = launcher?.mods?.path || 'mods'
      if (!safeJoin(dir, modsPath)) throw new Error("The catalog's mods folder for this app is not safe to use.")
      const plan = layoutFiles(files, launcher?.mods?.layout === 'folderPerMod' ? 'folderPerMod' : 'flat', modsPath, name, id.split(':')[0] as Provider)
      if (!plan.length) throw new Error('The mod holds no files to install.')

      d.idle(entry)
      const unlock = d.lock(entry.key)
      try {
        const records = read(entry.key)
        const old = records[id]
        const low = (s: string) => process.platform === 'win32' ? s.toLowerCase() : s
        const mine = new Map(Object.entries(old?.files ?? {}).map(([k, v]) => [low(k), v]))
        const off = offDir(entry.key, id)
        const app = new Set(Object.keys(d.files.manifest(entry.key)?.files ?? {}).map(low))
        const others = new Set(Object.entries(records).filter(([k, r]) => k !== id && !r.removed).flatMap(([, r]) => Object.keys(r.files).map(low)))
        const keep = new Map<string, string>() // settings of this mod the user changed -> where that copy is now
        for (const [, rel] of plan) {
          noLinks(dir, rel)
          if (app.has(low(rel))) throw new Error(`"${rel}" belongs to the app itself, so the mod was not installed.`)
          if (others.has(low(rel))) throw new Error(`"${rel}" belongs to another mod, so this one was not installed.`)
          const was = mine.get(low(rel))
          const here = !!lstat(at(dir, rel))
          // While switched off, only an untouched file in the app's folder can be ours (a switch that was cut off).
          if (here && (!was || old!.off && !await unchanged(at(dir, rel), was))) throw new Error(`"${rel}" is already there and isn't this mod's, so nothing was changed.`)
          const copy = here ? at(dir, rel) : at(off, rel)
          if (was && SETTINGS.test(rel) && lstat(copy) && !await unchanged(copy, was)) keep.set(low(rel), copy)
        }
        const next: Record_ = { dir, files: {}, file: picked.name, note: picked.note }
        for (const [from, rel] of plan) next.files[rel] = keep.has(low(rel)) ? mine.get(low(rel))! : { size: fs.statSync(at(out, from)).size, hash: await hash(at(out, from)) }
        const incoming = new Set(plan.map(([, rel]) => low(rel)))
        const backup = path.join(stage, 'old')
        const moved: string[] = [], added: string[] = []
        try {
          for (const [rel, was] of Object.entries(old?.files ?? {})) {
            if (keep.get(low(rel)) === at(dir, rel) || !lstat(at(dir, rel))) continue
            // A changed file the new version drops stays where it is; while off, only untouched ones are ours.
            if ((old!.off || !incoming.has(low(rel))) && !await unchanged(at(dir, rel), was)) continue
            noLinks(dir, rel)
            move(at(dir, rel), at(backup, rel))
            moved.push(rel)
          }
          for (const [from, rel] of plan) {
            const mineNow = keep.get(low(rel))
            if (mineNow === at(dir, rel)) continue
            // Copied, so a failure below never loses the only copy.
            if (mineNow) { fs.mkdirSync(path.dirname(at(dir, rel)), { recursive: true }); fs.copyFileSync(mineNow, at(dir, rel)) }
            else move(at(out, from), at(dir, rel))
            added.push(rel)
          }
          records[id] = next
          write(entry.key, records)
        } catch (e) {
          for (const rel of added) fs.rmSync(at(dir, rel), { force: true })
          for (const rel of moved) move(at(backup, rel), at(dir, rel))
          tidy(dir, added)
          throw e
        }
        tidy(dir, moved)
        // The old switched-off copies: changed files the new version doesn't bring stay.
        const gone: string[] = []
        for (const [rel, was] of Object.entries(old?.files ?? {})) {
          if (lstat(at(off, rel)) && (keep.has(low(rel)) || incoming.has(low(rel)) || await unchanged(at(off, rel), was))) { fs.rmSync(at(off, rel)); gone.push(rel) }
        }
        tidy(off, gone, true)
      } finally { unlock() }
    } finally {
      fs.rmSync(stage, { recursive: true, force: true })
    }
  }

  async function install(entry: Entry, sources: Sources, provider: Provider, id: string, fileId: unknown, seen: Set<string>): Promise<ModInstallResult> {
    seen.add(id)
    const info = await detail(sources, provider, id)
    const full = `${provider}:${id}`
    const old = read(entry.key)[full]
    const have = entry.mods?.find(m => m.provider === provider && m.id === id)
    if (!info.picks.length) throw new Error('This mod has no file that can be installed.')
    const picked = pick(info.picks, fileId, old?.removed ? undefined : old, have)
    if (!picked) {
      if (fileId !== undefined && fileId !== null) throw new Error("That file isn't offered any more.")
      return { ok: false, reason: 'choose', files: info.picks.map(p => ({ id: p.fileId!, name: p.name, size: p.size, note: p.note })) }
    }
    for (const dep of info.deps) {
      if (seen.has(dep) || seen.size > 30 || entry.mods?.some(m => m.provider === provider && m.id === dep)) continue
      const r = await install(entry, sources, provider, dep, undefined, seen)
      if (!r.ok) return r
    }
    await place(entry, full, picked, provider === 'thunderstore' ? id : info.item.name)
    const mod: InstalledMod = { id, provider, name: info.item.name, version: picked.version, icon: info.item.icon, web: info.item.web, fileId: picked.fileId, needs: info.deps.length ? info.deps : undefined, enabled: true }
    entry.mods = [...(entry.mods ?? []).filter(m => !(m.provider === provider && m.id === id)), mod]
    if (old?.off && !old.removed) switchMod(entry, full, false)
    d.changed()
    return { ok: true }
  }

  function switchMod(entry: Entry, full: string, on: boolean) {
    d.idle(entry)
    const records = read(entry.key)
    const r = records[full]
    const mod = entry.mods?.find(m => `${m.provider}:${m.id}` === full)
    if (!r || !mod) throw new Error("That mod isn't installed.")
    if (!on === !!r.off) return
    const dir = entry.installed?.dir
    if (!dir) throw new Error('Install the app first.')
    const off = offDir(entry.key, full)
    const from = on ? off : dir, to = on ? dir : off
    const rels = Object.keys(r.files).filter(rel => lstat(at(from, rel)))
    // Some may be over already, when an earlier switch was cut off.
    if (!rels.length && !Object.keys(r.files).some(rel => lstat(at(to, rel)))) throw new Error("This mod's files are gone. Install it again.")
    for (const rel of rels) {
      noLinks(dir, rel) // a junction put in the mods folder must not lead the move elsewhere
      if (on && lstat(at(dir, rel))) throw new Error(`"${rel}" is in the way, so the mod stays off.`)
    }
    const done: string[] = []
    try { for (const rel of rels) { move(at(from, rel), at(to, rel)); done.push(rel) } }
    catch (e) { for (const rel of done) move(at(to, rel), at(from, rel)); throw e }
    tidy(from, rels, on)
    r.off = !on || undefined
    r.dir = dir
    write(entry.key, records)
    mod.enabled = on
    d.changed()
  }

  const methods: { [K in 'mods' | 'modInfo' | 'installMod' | 'removeMod' | 'toggleMod' | 'checkMods']: (...args: any[]) => ReturnType<RecompsApi[K]> } = {
    async mods(key, q) {
      const entry = d.need(key)
      const query: ModQuery = q && typeof q === 'object' ? q : {}
      const sources = parseSources(launcherOf(entry))
      const wanted = (['thunderstore', 'gamebanana'] as Provider[]).filter(p => sources[p] && (!query.provider || query.provider === p))
      const got = await Promise.allSettled(wanted.map(p => list(p, sources, query)))
      const ok = got.flatMap(r => r.status === 'fulfilled' ? [r.value] : [])
      const failed = got.find(r => r.status === 'rejected')
      if (!ok.length && failed) throw (failed as PromiseRejectedResult).reason
      return { items: ok.flatMap(r => r.items), more: ok.some(r => r.more) }
    },
    async modInfo(key, provider, id) {
      const s = sourceOf(d.need(key), provider, id)
      const info = await detail(s.sources, s.provider, s.id)
      let body = info.body
      if (s.provider === 'thunderstore') {
        const [ns, name] = s.id.split('-')
        body = str((await json(`${TS}/api/experimental/package/${ns}/${name}/${info.item.version}/readme/`).catch(() => null))?.markdown) ?? info.item.summary ?? ''
      }
      return { item: info.item, body, images: info.images, needs: info.needs }
    },
    async installMod(key, provider, id, fileId) {
      const entry = d.need(key)
      return queued(entry.key, async (): Promise<ModInstallResult> => {
        try {
          if (!entry.installed) throw new Error('Install the app first.')
          d.idle(entry)
          const s = sourceOf(entry, provider, id)
          return await install(entry, s.sources, s.provider, s.id, fileId, new Set())
        } catch (e: any) {
          console.error('recomps mod', entry.key, provider, id, e)
          return { ok: false, reason: 'error', message: e.message }
        }
      })
    },
    async removeMod(key, provider, id) {
      const entry = d.need(key)
      return queued(entry.key, async () => {
        d.idle(entry)
        const unlock = d.lock(entry.key)
        try {
          const full = `${provider}:${id}`
          const records = read(entry.key)
          const r = Object.hasOwn(records, full) ? records[full] : undefined
          if (r) {
            const dir = entry.installed?.dir ?? r.dir
            const off = offDir(entry.key, full)
            // Both places are looked at: a switch may have been cut off. Changed files stay, and stay on record.
            const kept: Record<string, FileInfo> = {}
            const inApp: string[] = [], aside: string[] = []
            for (const [rel, was] of Object.entries(r.files)) {
              for (const [root, gone] of [[dir, inApp], [off, aside]] as const) {
                try { noLinks(root, rel) } catch { continue }
                if (!lstat(at(root, rel))) continue
                if (await unchanged(at(root, rel), was)) { fs.rmSync(at(root, rel)); gone.push(rel) }
                else if (root === off || !r.off) kept[rel] = was
              }
            }
            tidy(dir, inApp)
            tidy(off, aside, true)
            if (Object.keys(kept).length) records[full] = { ...r, dir, files: kept, removed: true }
            else delete records[full]
            write(entry.key, records)
          }
          entry.mods = entry.mods?.filter(m => `${m.provider}:${m.id}` !== full)
          d.changed()
        } finally { unlock() }
      })
    },
    async toggleMod(key, provider, id, on) {
      const entry = d.need(key)
      return queued(entry.key, async () => switchMod(entry, `${provider}:${id}`, on === true))
    },
    async checkMods(key) {
      const entry = d.need(key)
      const sources = parseSources(launcherOf(entry))
      for (const m of entry.mods ?? []) {
        if (!sources[m.provider]) continue
        try {
          const { picks } = await detail(sources, m.provider, m.id)
          const newer = picks.length && !picks.some(p => p.version === m.version && p.fileId === m.fileId)
          if (newer) m.update = picks[0].version
          else delete m.update
        } catch (e) { console.error('recomps mod check', m.id, e) }
      }
      d.changed()
      return entry.mods ?? []
    },
  }
  return { methods }
}
