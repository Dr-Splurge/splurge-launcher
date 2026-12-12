import path from 'path'
import fs from 'original-fs' // plain fs treats a game's .asar files as folders and can't delete them
import os from 'os'
import { execFile } from 'child_process'
import { app } from 'electron'
import { Database } from './database'
import { extract } from './installer'
import { isLinux } from './launch'

export interface ModInfo {
  id: string // Thunderstore "Owner-Name", Nexus "domain/123"
  name: string
  author: string
  description: string
  version: string
  page_url: string
  thumbnail: string | null
  downloads: number
  rating: number // Thunderstore likes / Nexus endorsements
  created: string
  updated: string
  categories: string[]
  source: 'thunderstore' | 'nexus'
  installable: boolean
}

export type ModSort = 'downloads' | 'rated' | 'trending' | 'newest' | 'updated'
export interface ModQuery { query?: string; sort?: ModSort; category?: string; page?: number }

// Thunderstore has no "trending", so that falls back to top rated there.
const TS_ORDER: Record<ModSort, string> = { downloads: 'most-downloaded', rated: 'top-rated', trending: 'top-rated', newest: 'newest', updated: 'last-updated' }
const NX_LISTS: Record<ModSort, string[]> = { downloads: ['trending', 'latest_added', 'latest_updated'], rated: ['trending', 'latest_added', 'latest_updated'], trending: ['trending'], newest: ['latest_added'], updated: ['latest_updated'] }
const SORT_BY: Record<ModSort, (m: ModInfo) => number> = {
  downloads: m => m.downloads, rated: m => m.rating, trending: m => m.rating,
  newest: m => Date.parse(m.created) || 0, updated: m => Date.parse(m.updated) || 0,
}

export interface ModEntry {
  id: string
  name: string
  author: string
  version: string
  file: string // folder name of this version in the mod cache
  source: 'thunderstore' | 'nexus'
  enabled: boolean
  framework: boolean // BepInEx / MelonLoader: always first, can't be switched off
  auto: boolean // installed because another mod needs it
  deps: string[]
  configs: string[] // settings files it added, removed with it
  categories: string[]
  page_url?: string
  description?: string
  installed_at: string
  updated_at: string
}

interface GameState {
  active: string
  profiles: Record<string, ModEntry[]>
  deployed: string[] // every file the app has written into the game folder
  backups: string[] // game files a mod replaced, kept in .splurge-backup
  clashes: string[]
}

type Loader = 'bepinex' | 'melon' | 'root'

const UA = { 'User-Agent': 'SplurgeLauncher/1.0' }
const TS = 'https://thunderstore.io'
const NX = 'https://api.nexusmods.com/v1'
const BACKUP = '.splurge-backup'
const CONFIG_DIRS = ['BepInEx/config', 'UserData']
const META = /^(manifest\.json|icon\.png|readme\.md|changelog\.md)$/i
const BETHESDA = new Set(['skyrim', 'skyrimspecialedition', 'fallout3', 'fallout4', 'newvegas', 'oblivion', 'morrowind', 'starfield'])
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const slash = (p: string) => p.split(path.sep).join('/')

async function getJson(url: string, headers: Record<string, string> = {}) {
  const r = await fetch(url, { headers: { ...UA, ...headers } })
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`)
  return r.json()
}

// Scraped titles carry extras ("Lethal Company v72 Build 123"), so the longest name the title starts with wins.
function bestMatch<T>(title: string, list: T[], name: (x: T) => string): T | null {
  const t = norm(title)
  let best: T | null = null
  for (const x of list) {
    const n = norm(name(x))
    if (n.length > 2 && t.startsWith(n) && (!best || n.length > norm(name(best)).length)) best = x
  }
  return best
}

const walk = (dir: string, base = dir): string[] => fs.existsSync(dir)
  ? fs.readdirSync(dir).flatMap(f => {
    const p = path.join(dir, f)
    return fs.statSync(p).isDirectory() ? walk(p, base) : [slash(path.relative(base, p))]
  })
  : []

const findDir = (dir: string, name: string) =>
  fs.readdirSync(dir).find(f => f.toLowerCase() === name.toLowerCase() && fs.statSync(path.join(dir, f)).isDirectory())

// Linux folders care about upper/lower case and Windows ones don't, so reuse whatever spelling the game already has.
function fixCase(dir: string, rel: string) {
  let cur = dir
  const out: string[] = []
  for (const seg of rel.split('/')) {
    let name = seg
    if (!fs.existsSync(path.join(cur, seg)) && fs.existsSync(cur)) {
      name = fs.readdirSync(cur).find(f => f.toLowerCase() === seg.toLowerCase()) ?? seg
    }
    out.push(name)
    cur = path.join(cur, name)
  }
  return out.join('/')
}

function removeFile(dir: string, rel: string) {
  let p = path.resolve(dir, rel)
  if (!p.startsWith(path.resolve(dir) + path.sep)) return
  fs.rmSync(p, { force: true })
  // Tidy up folders left empty, but never the game folder itself.
  while ((p = path.dirname(p)) !== path.resolve(dir) && fs.existsSync(p) && !fs.readdirSync(p).length) fs.rmdirSync(p)
}

function moveFile(from: string, to: string) {
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.renameSync(from, to)
}

type Community = {
  identifier: string; name: string; cover_image_url: string | null; wiki_url: string | null; discord_url: string | null
  total_download_count: number; total_package_count: number; is_listed: boolean
}
let tsCommunities: Promise<Community[]> | null = null
// Every Thunderstore game in one list, with cover art and mod / download totals.
function communities() {
  return tsCommunities ??= getJson(`${TS}/api/cyberstorm/community/`)
    .then((d: any) => d.results as Community[])
    .catch(e => { tsCommunities = null; throw e })
}

type NexusGame = { name: string; domain_name: string; categories?: { category_id: number; name: string }[] }
let nexusGames: Promise<NexusGame[]> | null = null

export class ModManager {
  private file: string
  private cache: string
  private profilesDir: string
  private games: Record<string, GameState> = {}

  constructor(private db: Database, userData: string) {
    this.file = path.join(userData, 'installed-mods.json')
    this.cache = path.join(userData, 'mod-cache')
    this.profilesDir = path.join(userData, 'mod-profiles')
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      if (!Array.isArray(data)) this.games = data
    } catch {}
  }

  private save() { fs.writeFileSync(this.file, JSON.stringify(this.games, null, 2)) }

  private st(gameId: string) {
    return this.games[gameId] ??= { active: 'Default', profiles: { Default: [] }, deployed: [], backups: [], clashes: [] }
  }

  private list(gameId: string) {
    const s = this.st(gameId)
    return s.profiles[s.active] ??= []
  }

  private gameDir(gameId: string) {
    const g = this.db.getGame(gameId)
    // Mod loaders must sit next to the game's .exe, which can be in a subfolder of the install.
    const dir = g?.exe_path ? path.dirname(g.exe_path) : g?.install_path
    if (!dir || !fs.existsSync(dir)) throw new Error('Install the game first.')
    return dir
  }

  private cacheDir(m: { id: string; file: string }) { return path.join(this.cache, m.id, m.file) }

  state(gameId: string, unused: ModEntry[] = []) {
    const s = this.st(gameId)
    return { mods: this.list(gameId), profile: s.active, profiles: Object.keys(s.profiles), clashes: s.clashes, unused }
  }

  // ─── Finding mods ───

  communities() { return communities().then(l => l.map(c => ({ identifier: c.identifier, name: c.name }))) }

  // For the Mods page: the library split into modded / ready-to-mod, plus the most-modded games around.
  async overview() {
    const all = await communities().catch(() => [] as Community[])
    const key = this.db.getSettings().nexus_api_key || ''
    const mine = await Promise.all(this.db.getAllGames().filter(g => g.install_path).map(async g => {
      const s = this.games[g.id]
      const list = s ? s.profiles[s.active] ?? [] : []
      const mods = list.filter(m => !m.framework)
      return {
        id: g.id, title: g.title, cover_url: g.cover_url,
        community: await this.community(g.title).catch(() => null),
        nexus: key ? await this.nexusDomain(g.title, key).catch(() => null) : null,
        mods: mods.length, on: mods.filter(m => m.enabled).length,
        profile: s?.active ?? 'Default', profiles: s ? Object.keys(s.profiles).length : 1,
      }
    }))
    const owned = new Map(mine.filter(m => m.community).map(m => [m.community, m.id]))
    const popular = all.filter(c => c.is_listed !== false)
      .sort((a, b) => (b.total_download_count || 0) - (a.total_download_count || 0))
      .map(c => ({
        id: c.identifier, name: c.name, cover: c.cover_image_url, mods: c.total_package_count || 0, downloads: c.total_download_count || 0,
        wiki: c.wiki_url, discord: c.discord_url, page: `${TS}/c/${c.identifier}/`, owned: owned.get(c.identifier) ?? null,
      }))
    return { mine, popular }
  }

  setCommunity(title: string, id: string) { this.db.setSetting(`mods_ts_${norm(title)}`, id) }

  async community(title: string) {
    const override = this.db.getSettings()[`mods_ts_${norm(title)}`]
    if (override) return override
    return bestMatch(title, await communities(), c => c.name)?.identifier ?? null
  }

  private async nexusGame(title: string, apikey: string) {
    nexusGames ??= getJson(`${NX}/games.json`, { apikey }).catch(e => { nexusGames = null; throw e })
    return bestMatch(title, await nexusGames, g => g.name)
  }

  private async nexusDomain(title: string, apikey: string) {
    return (await this.nexusGame(title, apikey))?.domain_name ?? null
  }

  // Both sites' categories under one list; the same name on both sites is one entry.
  private cats = new Map<string, Promise<Map<string, { name: string; ts?: string; nx: number[] }>>>()
  private catMap(title: string) {
    const key = this.db.getSettings().nexus_api_key || ''
    const id = `${title}|${!!key}|${this.db.getSettings()[`mods_ts_${norm(title)}`] || ''}`
    let p = this.cats.get(id)
    if (!p) {
      p = (async () => {
        const out = new Map<string, { name: string; ts?: string; nx: number[] }>()
        const c = await this.community(title).catch(() => null)
        const f: any = c ? await getJson(`${TS}/api/cyberstorm/community/${c}/filters/`).catch(() => null) : null
        for (const k of f?.package_categories || []) out.set(k.name.toLowerCase(), { name: k.name, ts: k.id, nx: [] })
        const g = key ? await this.nexusGame(title, key).catch(() => null) : null
        for (const k of g?.categories || []) {
          const e = out.get(k.name.toLowerCase()) ?? { name: k.name, nx: [] }
          e.nx.push(k.category_id)
          out.set(k.name.toLowerCase(), e)
        }
        return out
      })()
      p.catch(() => this.cats.delete(id))
      this.cats.set(id, p)
    }
    return p
  }

  async categories(title: string) {
    return [...(await this.catMap(title)).values()].map(c => c.name).sort((a, b) => a.localeCompare(b))
  }

  async search(title: string, opts: ModQuery = {}) {
    const key = this.db.getSettings().nexus_api_key || ''
    const sort = opts.sort && opts.sort in TS_ORDER ? opts.sort : 'downloads'
    const page = Math.max(1, Number(opts.page) || 1)
    const cat = opts.category ? (await this.catMap(title).catch(() => null))?.get(opts.category.toLowerCase()) : undefined
    const notes: string[] = []
    const community = await this.community(title).catch(() => null)
    const [ts, nx] = await Promise.all([
      opts.category && !cat?.ts ? { mods: [], more: false }
        : this.searchThunderstore(community, opts.query || '', sort, cat?.ts, page).catch(e => { notes.push(`Thunderstore: ${e.message}`); return { mods: [], more: false } }),
      // Nexus only gives short lists, so it all comes on the first page.
      key && page === 1 && (!opts.category || cat?.nx.length)
        ? this.searchNexus(title, opts.query || '', sort, cat?.nx ?? [], key).catch(e => { notes.push(`Nexus: ${e.message}`); return [] }) : [],
    ])
    const by = SORT_BY[sort]
    return { mods: [...ts.mods, ...nx].sort((a, b) => by(b) - by(a)), more: ts.more, note: notes.join(' · ') || null, community }
  }

  private async searchThunderstore(c: string | null, query: string, sort: ModSort, category: string | undefined, page: number) {
    if (!c) return { mods: [] as ModInfo[], more: false }
    const q = new URLSearchParams({ q: query, ordering: TS_ORDER[sort], page: String(page) })
    if (category) q.set('included_categories', category)
    const data: any = await getJson(`${TS}/api/cyberstorm/listing/${c}/?${q}`)
    const mods: ModInfo[] = data.results
      // Other mod managers (r2modman, Gale) are listed as packages too, but they are apps, not mods.
      .filter((p: any) => !p.is_nsfw && !p.is_deprecated && !/r2modman|ModManager$/i.test(`${p.namespace}-${p.name}`))
      .map((p: any) => ({
        id: `${p.namespace}-${p.name}`,
        name: p.name.replace(/_/g, ' '),
        author: p.namespace,
        description: p.description || '',
        version: /-(\d+\.\d+\.\d+)\.png$/.exec(p.icon_url || '')?.[1] || '',
        page_url: `${TS}/c/${c}/p/${p.namespace}/${p.name}/`,
        thumbnail: p.icon_url || null,
        downloads: p.download_count || 0,
        rating: p.rating_count || 0,
        created: p.datetime_created || '',
        updated: p.last_updated || '',
        categories: (p.categories || []).map((k: any) => k.name),
        source: 'thunderstore' as const,
        installable: true,
      }))
    return { mods, more: !!data.next }
  }

  private async searchNexus(title: string, query: string, sort: ModSort, categories: number[], apikey: string): Promise<ModInfo[]> {
    const g = await this.nexusGame(title, apikey)
    if (!g) return []
    const d = g.domain_name
    const catName = new Map((g.categories || []).map(k => [k.category_id, k.name]))
    // The v1 API has no search or paging, so this filters its trending / new / updated lists.
    const lists = await Promise.all(NX_LISTS[sort].map(l =>
      getJson(`${NX}/games/${d}/mods/${l}.json`, { apikey }).catch(() => [])))
    const seen = new Set<number>()
    const q = query.toLowerCase()
    return lists.flat()
      .filter((m: any) => m.available && !m.contains_adult_content && !seen.has(m.mod_id) && seen.add(m.mod_id))
      .filter((m: any) => !q || `${m.name} ${m.author}`.toLowerCase().includes(q))
      .filter((m: any) => !categories.length || categories.includes(m.category_id))
      .map((m: any) => ({
        id: `${d}/${m.mod_id}`,
        name: m.name,
        author: m.author || m.uploaded_by || '',
        description: m.summary || '',
        version: m.version || '',
        page_url: `https://www.nexusmods.com/${d}/mods/${m.mod_id}?tab=files`,
        thumbnail: m.picture_url || null,
        downloads: m.mod_downloads || 0,
        rating: m.endorsement_count || 0,
        created: m.created_time || '',
        updated: m.updated_time || '',
        categories: catName.has(m.category_id) ? [catName.get(m.category_id)!] : [],
        source: 'nexus' as const,
        // Free Nexus accounts download through the site's "Mod Manager Download" button (an nxm:// link).
        installable: false,
      }))
  }

  // ─── Installing ───

  private loader(gameId: string, dir: string): Loader {
    const fw = this.list(gameId).find(m => m.framework)
    if (fw) return /melon/i.test(fw.id) ? 'melon' : 'bepinex'
    if (fs.existsSync(path.join(dir, 'BepInEx'))) return 'bepinex'
    if (fs.existsSync(path.join(dir, 'MelonLoader'))) return 'melon'
    return 'root'
  }

  // Unpacks an archive into the cache, already laid out the way the game folder needs it.
  private async toCache(target: string, archive: string, id: string, loader: Loader | 'bepinex-pack' | 'melon-pack', nexusDomain?: string) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'splurge-mod-'))
    try {
      const out = path.join(tmp, 'out')
      if (await extract(archive, out, '') !== 0) throw new Error('Could not unpack the mod.')
      fs.rmSync(target, { recursive: true, force: true })
      const put = (from: string, rel: string) => fs.cpSync(from, path.join(target, rel), { recursive: true })
      const top = fs.readdirSync(out).filter(f => nexusDomain || !META.test(f))

      if (loader === 'bepinex-pack') {
        const inner = top.find(f => /^BepInExPack/i.test(f) && fs.statSync(path.join(out, f)).isDirectory())
        const src = inner ? path.join(out, inner) : out
        for (const f of fs.readdirSync(src).filter(f => !META.test(f))) put(path.join(src, f), f)
      } else if (loader === 'melon-pack') {
        for (const f of top) put(path.join(out, f), f)
      } else if (loader === 'bepinex') {
        // Zips hold BepInEx/plugins|patchers|config folders, the same folders at the top, or loose .dll files.
        const bep = findDir(out, 'BepInEx')
        const root = bep ? path.join(out, bep) : out
        for (const f of fs.readdirSync(root).filter(f => !META.test(f))) {
          const src = path.join(root, f)
          const kind = fs.statSync(src).isDirectory() ? f.toLowerCase() : ''
          if (kind === 'config') put(src, 'BepInEx/config')
          else if (kind === 'patchers') put(src, `BepInEx/patchers/${id}`)
          else if (kind === 'plugins') put(src, `BepInEx/plugins/${id}`)
          else put(src, `BepInEx/plugins/${id}/${f}`)
        }
      } else if (loader === 'melon') {
        // MelonLoader only reads .dll files sitting directly in Mods/ and Plugins/.
        for (const f of top) {
          const src = path.join(out, f)
          const known = ['mods', 'plugins', 'userlibs', 'userdata'].includes(f.toLowerCase()) && fs.statSync(src).isDirectory()
          put(src, known ? f : `Mods/${f}`)
        }
      } else {
        let base = out
        let files = top
        // A zip that is just one folder with the mod inside: use what's inside.
        if (files.length === 1 && fs.statSync(path.join(out, files[0])).isDirectory() && !/^(data|mods)$/i.test(files[0]) && nexusDomain !== 'stardewvalley') {
          base = path.join(out, files[0])
          files = fs.readdirSync(base)
        }
        let prefix = ''
        if (nexusDomain && BETHESDA.has(nexusDomain) && !files.some(f => /^data$/i.test(f))) prefix = 'Data/'
        if (nexusDomain === 'stardewvalley' && !files.some(f => /^mods$/i.test(f))) prefix = files.includes('manifest.json') ? `Mods/${id}/` : 'Mods/'
        for (const f of files) put(path.join(base, f), prefix + f)
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  }

  private async download(url: string, to: string, headers: Record<string, string> = {}) {
    const r = await fetch(url, { headers: { ...UA, ...headers } })
    if (!r.ok) throw new Error(`Download failed (${r.status})`)
    fs.writeFileSync(to, Buffer.from(await r.arrayBuffer()))
  }

  // Puts a Thunderstore package (newest version) into the cache, and, first, every package it needs.
  private async fetchThunderstore(gameId: string, dir: string, fullName: string, status: (m: string) => void, auto: boolean, seen = new Set<string>()) {
    // These become folder names, so nothing but plain names.
    if (!/^\w+-\w+$/.test(fullName)) throw new Error('Unknown mod.')
    if (seen.has(fullName)) return
    seen.add(fullName)
    const [ns, pkg] = fullName.split('-')
    const info: any = await getJson(`${TS}/api/experimental/package/${ns}/${pkg}/`)
    const v = info.latest
    if (!/^\d+\.\d+\.\d+$/.test(v.version_number)) throw new Error('Unknown mod version.')
    const categories = [...new Set<string>((info.community_listings || []).flatMap((l: any) => l.categories || []))]
    const now = new Date().toISOString()
    const deps = (v.dependencies as string[]).map(d => d.split('-').slice(0, 2).join('-'))
    if (this.db.getSettings().mods_auto_deps !== '0') {
      for (const d of deps) await this.fetchThunderstore(gameId, dir, d, status, true, seen)
    }
    const list = this.list(gameId)
    const have = list.find(m => m.id === fullName)
    if (have?.version === v.version_number) return
    const kind = /BepInExPack/i.test(fullName) ? 'bepinex-pack' : /^LavaGang-MelonLoader$/i.test(fullName) ? 'melon-pack' : this.loader(gameId, dir)
    const community = (info.community_listings?.[0]?.community) || ''
    const entry: ModEntry = {
      id: fullName, name: v.name.replace(/_/g, ' '), author: v.namespace, version: v.version_number, file: v.version_number,
      source: 'thunderstore', enabled: true, framework: kind.endsWith('-pack'), auto, deps, configs: [], categories,
      page_url: community ? `${TS}/c/${community}/p/${v.namespace}/${pkg}/` : undefined,
      description: (info.description || v.description || '') as string,
      installed_at: now, updated_at: now,
    }
    if (!fs.existsSync(this.cacheDir(entry))) {
      status(`Downloading ${entry.name} ${entry.version}…`)
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'splurge-dl-'))
      try {
        await this.download(v.download_url, path.join(tmp, 'mod.zip'))
        await this.toCache(this.cacheDir(entry), path.join(tmp, 'mod.zip'), fullName, kind)
      } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
    }
    if (have) Object.assign(have, { version: entry.version, file: entry.file, deps, categories, page_url: entry.page_url, description: entry.description, updated_at: now })
    else list.push(entry)
  }

  async install(gameId: string, fullName: string, status: (m: string) => void) {
    const dir = this.gameDir(gameId)
    await this.fetchThunderstore(gameId, dir, fullName, status, false)
    const mine = this.list(gameId).find(m => m.id === fullName)
    if (mine) mine.auto = false
    status('Copying mods into the game…')
    this.deploy(gameId)
    status(`${mine?.name ?? fullName} installed.`)
    return this.state(gameId)
  }

  // ─── Putting the active profile's files into the game ───

  // Mods lower in the list are copied later, so they win when two change the same file.
  private deploy(gameId: string) {
    const dir = this.gameDir(gameId)
    const s = this.st(gameId)
    for (const f of s.deployed) removeFile(dir, f)
    for (const b of s.backups) {
      const from = path.join(dir, BACKUP, b)
      if (fs.existsSync(from)) moveFile(from, path.join(dir, b))
    }
    s.backups = []
    if (fs.existsSync(path.join(dir, BACKUP)) && !walk(path.join(dir, BACKUP)).length) fs.rmSync(path.join(dir, BACKUP), { recursive: true })
    const owner = new Map<string, ModEntry>()
    const clashes = new Map<string, number>()
    const on = this.list(gameId).filter(m => m.enabled)
    for (const m of [...on.filter(m => m.framework), ...on.filter(m => !m.framework)]) {
      const src = this.cacheDir(m)
      for (const rel0 of walk(src)) {
        const rel = fixCase(dir, rel0)
        const to = path.join(dir, rel)
        if (CONFIG_DIRS.some(c => rel.toLowerCase().startsWith(c.toLowerCase() + '/'))) {
          // Settings files: only add missing ones, so the player's own changes stay.
          if (!fs.existsSync(to)) {
            fs.mkdirSync(path.dirname(to), { recursive: true })
            fs.copyFileSync(path.join(src, rel0), to)
            if (!m.configs.includes(rel)) m.configs.push(rel)
          }
          continue
        }
        const prev = owner.get(rel)
        if (prev) clashes.set(`${m.name} replaces files from ${prev.name}`, (clashes.get(`${m.name} replaces files from ${prev.name}`) ?? 0) + 1)
        else if (fs.existsSync(to)) {
          moveFile(to, path.join(dir, BACKUP, rel)) // a game file: put back when the mod goes
          s.backups.push(rel)
        }
        fs.mkdirSync(path.dirname(to), { recursive: true })
        fs.copyFileSync(path.join(src, rel0), to)
        owner.set(rel, m)
      }
    }
    s.deployed = [...owner.keys()]
    s.clashes = [...clashes].map(([k, n]) => `${k} (${n})`)
    if (isLinux) this.protonOverride(gameId, on)
    this.save()
  }

  // Under Proton, a mod loader's stand-in .dll is ignored unless Wine is told to load it.
  private protonOverride(gameId: string, on: ModEntry[]) {
    const dlls = [...new Set(on.filter(m => m.framework).map(m => /melon/i.test(m.id) ? 'version' : 'winhttp'))]
    const opts = this.db.getGame(gameId)?.launch_options || ''
    const cur = /WINEDLLOVERRIDES=(\S*)/.exec(opts)?.[1]
    if (cur && !/^((winhttp|version),?)+=n,b$/.test(cur)) return // the player's own value: leave it
    const rest = opts.replace(/WINEDLLOVERRIDES=\S*\s*/, '')
    const next = (dlls.length ? `WINEDLLOVERRIDES=${dlls.join(',')}=n,b ${rest}` : rest).trim()
    if (next !== opts.trim()) this.db.updateGame(gameId, { launch_options: next })
  }

  // ─── Managing ───

  toggle(gameId: string, id: string) {
    const m = this.list(gameId).find(x => x.id === id)
    if (m && !m.framework) { m.enabled = !m.enabled; this.deploy(gameId) }
    return this.state(gameId)
  }

  move(gameId: string, id: string, by: number) {
    const list = this.list(gameId)
    const i = list.findIndex(x => x.id === id)
    const j = i + by
    if (i < 0 || j < 0 || j >= list.length || list[j].framework || list[i].framework) return this.state(gameId)
    ;[list[i], list[j]] = [list[j], list[i]]
    this.deploy(gameId)
    return this.state(gameId)
  }

  remove(gameId: string, ids: string[]) {
    const s = this.st(gameId)
    const dir = this.gameDir(gameId)
    const gone = this.list(gameId).filter(m => ids.includes(m.id))
    // Without its mod loader nothing else can run, so removing BepInEx / MelonLoader removes everything.
    const all = gone.some(m => m.framework)
    const left = all ? [] : this.list(gameId).filter(m => !ids.includes(m.id))
    for (const m of all ? this.list(gameId) : gone) for (const c of m.configs) removeFile(dir, c)
    s.profiles[s.active] = left
    this.deploy(gameId)
    const unused = left.filter(m => m.auto && !left.some(o => o.deps.includes(m.id)))
    return this.state(gameId, unused)
  }

  async checkUpdates(gameId: string) {
    const out: Record<string, string> = {}
    await Promise.all(this.list(gameId).filter(m => m.source === 'thunderstore').map(async m => {
      const [ns, pkg] = m.id.split('-')
      const v = await getJson(`${TS}/api/experimental/package/${ns}/${pkg}/`).catch(() => null)
      if (v && v.latest.version_number !== m.version) out[m.id] = v.latest.version_number
    }))
    return out
  }

  async update(gameId: string, ids: string[], status: (m: string) => void) {
    const dir = this.gameDir(gameId)
    for (const id of ids) {
      const m = this.list(gameId).find(x => x.id === id)
      if (m) await this.fetchThunderstore(gameId, dir, id, status, m.auto)
    }
    status('Copying mods into the game…')
    this.deploy(gameId)
    status('Updated.')
    return this.state(gameId)
  }

  // ─── Profiles: each one is its own mod list and its own settings files ───

  createProfile(gameId: string, name: string) {
    const s = this.st(gameId)
    name = name.trim().slice(0, 40)
    if (name && !s.profiles[name]) {
      s.profiles[name] = JSON.parse(JSON.stringify(this.list(gameId)))
      // A copy starts with the current settings files too.
      const dir = this.gameDir(gameId)
      for (const c of CONFIG_DIRS) {
        const live = path.join(dir, fixCase(dir, c))
        if (fs.existsSync(live)) fs.cpSync(live, path.join(this.store(gameId, name), c), { recursive: true })
      }
    }
    this.save()
    return this.switchProfile(gameId, name)
  }

  private store(gameId: string, profile: string) { return path.join(this.profilesDir, gameId, Buffer.from(profile).toString('hex')) }

  switchProfile(gameId: string, name: string) {
    const s = this.st(gameId)
    if (!s.profiles[name] || name === s.active) return this.state(gameId)
    const dir = this.gameDir(gameId)
    const store = (p: string) => this.store(gameId, p)
    for (const c of CONFIG_DIRS) {
      const live = path.join(dir, fixCase(dir, c))
      const keep = path.join(store(s.active), c)
      fs.rmSync(keep, { recursive: true, force: true })
      if (fs.existsSync(live)) { fs.cpSync(live, keep, { recursive: true }); fs.rmSync(live, { recursive: true, force: true }) }
      const back = path.join(store(name), c)
      if (fs.existsSync(back)) fs.cpSync(back, live, { recursive: true })
    }
    s.active = name
    this.deploy(gameId)
    return this.state(gameId)
  }

  deleteProfile(gameId: string, name: string) {
    const s = this.st(gameId)
    if (name !== s.active && s.profiles[name]) {
      delete s.profiles[name]
      fs.rmSync(this.store(gameId, name), { recursive: true, force: true })
      this.save()
    }
    return this.state(gameId)
  }

  // Where a Proton game keeps its Windows-side files (AppData, Documents), for mods that go there.
  prefixDir(gameId: string) {
    const p = path.join(app.getPath('userData'), 'prefixes', gameId, 'pfx', 'drive_c', 'users', 'steamuser')
    return fs.existsSync(p) ? p : null
  }

  // ─── "Mod Manager Download" links from the Thunderstore and Nexus websites ───

  setLinks(on: boolean) {
    const args = process.defaultApp ? [path.resolve(process.argv[1])] : []
    for (const scheme of ['nxm', 'ror2mm']) {
      if (on) app.setAsDefaultProtocolClient(scheme, process.execPath, args)
      else app.removeAsDefaultProtocolClient(scheme, process.execPath, args)
      if (on && isLinux) execFile('xdg-mime', ['default', 'splurge-launcher.desktop', `x-scheme-handler/${scheme}`], () => {})
    }
  }

  async handleLink(url: string, status: (gameId: string | null, m: string) => void, ask: (mod: string, game: string) => Promise<boolean>) {
    const games = this.db.getAllGames().filter(g => g.install_path)
    const ts = /^ror2mm:\/\/v1\/install\/thunderstore\.io\/(\w+)\/(\w+)\//i.exec(url)
    if (ts) {
      const id = `${ts[1]}-${ts[2]}`
      const info: any = await getJson(`${TS}/api/experimental/package/${ts[1]}/${ts[2]}/`)
      const wanted = new Set((info.community_listings || []).map((l: any) => l.community))
      const game = await this.firstMatch(games, async g => wanted.has(await this.community(g.title)))
      if (!game) return status(null, `None of your installed games uses ${info.name}.`)
      if (!await ask(info.name, game.title)) return
      await this.install(game.id, id, m => status(game.id, m))
      return status(game.id, `${info.name} installed for ${game.title}.`)
    }
    const nx = /^nxm:\/\/([a-z0-9]+)\/mods\/(\d+)\/files\/(\d+)\?(.*)$/i.exec(url)
    if (!nx) return
    const apikey = this.db.getSettings().nexus_api_key || ''
    if (!apikey) return status(null, 'Add your Nexus Mods API key in Settings first.')
    const [, domain, modId, fileId, query] = nx
    const game = await this.firstMatch(games, async g => (await this.nexusDomain(g.title, apikey)) === domain.toLowerCase())
    if (!game) return status(null, `None of your installed games matches ${domain} on Nexus.`)
    // Free accounts get a one-time key in the link; Premium links have none and don't need it.
    const q = new URLSearchParams(query)
    const once = q.get('key') ? `?${new URLSearchParams({ key: q.get('key')!, expires: q.get('expires') || '' })}` : ''
    const h = { apikey }
    const [mod, file, links]: any[] = await Promise.all([
      getJson(`${NX}/games/${domain}/mods/${modId}.json`, h),
      getJson(`${NX}/games/${domain}/mods/${modId}/files/${fileId}.json`, h),
      getJson(`${NX}/games/${domain}/mods/${modId}/files/${fileId}/download_link.json${once}`, h),
    ])
    if (!await ask(mod.name, game.title)) return
    const dir = this.gameDir(game.id)
    const cat = (await this.nexusGame(game.title, apikey))?.categories?.find(k => k.category_id === mod.category_id)?.name
    const now = new Date().toISOString()
    const entry: ModEntry = {
      id: `nexus-${domain}-${modId}`, name: mod.name, author: mod.author || '', version: file.version || mod.version || '', file: fileId,
      source: 'nexus', enabled: true, framework: false, auto: false, deps: [], configs: [], categories: cat ? [cat] : [],
      page_url: `https://www.nexusmods.com/${domain}/mods/${modId}`,
      description: (mod.summary || '') as string,
      installed_at: now, updated_at: now,
    }
    status(game.id, `Downloading ${entry.name}…`)
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'splurge-dl-'))
    try {
      const archive = path.join(tmp, path.basename(file.file_name || 'mod.zip'))
      await this.download(links[0].URI, archive)
      const loader = this.loader(game.id, dir)
      await this.toCache(this.cacheDir(entry), archive, entry.id, loader, loader === 'root' ? domain.toLowerCase() : undefined)
    } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
    const list = this.list(game.id)
    const have = list.findIndex(m => m.id === entry.id)
    if (have >= 0) list[have] = entry
    else list.push(entry)
    this.deploy(game.id)
    status(game.id, `${entry.name} installed for ${game.title}.`)
  }

  private async firstMatch<T>(list: T[], test: (x: T) => Promise<boolean>) {
    for (const x of list) if (await test(x).catch(() => false)) return x
    return null
  }
}
