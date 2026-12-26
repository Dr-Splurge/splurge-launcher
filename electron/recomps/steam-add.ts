// Library apps as non-Steam games (shortcuts.vdf). Steam rewrites that file when it closes, so a request is kept in
// the recomps data and written only while Steam isn't running. Our entries carry their own tag (not the one the
// games list uses, so syncSteam leaves them alone); every other entry is left exactly as it was.
import fs from 'node:fs'
import path from 'node:path'
import { field, parseVdf, shortcutId, writeVdf, type VMap } from '../steam'
import type { Entry } from '../../src/recomps/types'

export const RECOMP_TAG = 'Splurge Recomps'
export type Slot = 'cover' | 'header' | 'hero' | 'logo' | 'icon'
export type Pictures = Partial<Record<Slot, { ext: 'png' | 'jpg'; data: Buffer }>>
export interface Command { exe: string; args: string[] }
type Request = { remove: true } | { remove?: false; name: string; exe: string; dir: string; options: string }

const GRID: Record<Slot, string> = { cover: 'p', header: '', hero: '_hero', logo: '_logo', icon: '_icon' }
const mark = (key: string) => `splurge-recomp:${key}`

// The accounts to write: the one Steam marks as most recently signed in.
export function recentAccounts(root: string): string[] {
  const userdata = path.join(root, 'userdata')
  let all: string[] = []
  try { all = fs.readdirSync(userdata).filter(u => /^\d+$/.test(u) && u !== '0') } catch {}
  let recent: string[] = []
  try {
    const vdf = fs.readFileSync(path.join(root, 'config', 'loginusers.vdf'), 'utf8')
    recent = [...vdf.matchAll(/"(\d{17})"\s*\{([^}]*)\}/g)].filter(m => /"mostrecent"\s+"1"/i.test(m[2]))
      .map(m => String(BigInt(m[1]) - 76561197960265728n)).filter(id => all.includes(id))
  } catch {}
  if (!recent.length) {
    const used = (id: string) => { try { return fs.statSync(path.join(userdata, id, 'config', 'localconfig.vdf')).mtimeMs } catch { return 0 } }
    recent = all.sort((a, b) => used(b) - used(a)).slice(0, 1)
  }
  return recent.map(id => path.join(userdata, id, 'config'))
}

const set = (s: VMap, name: string, value: string | number) => { s[Object.keys(s).find(k => k.toLowerCase() === name.toLowerCase()) ?? name] = value }

// The shortcuts file with our requests applied, or null when nothing changes. Throws on a file we can't write back exactly.
export function applyShortcuts(before: Buffer | null, requests: Record<string, Request>, iconFor: (key: string, appid: number) => string) {
  let data: VMap = { shortcuts: {} }
  if (before?.length) {
    try { data = parseVdf(before) } catch { data = {} }
    if (!writeVdf(data).equals(before)) throw new Error("Steam's list of added games is in a shape Splurge can't rewrite without losing something, so it wasn't touched.")
  }
  const name = Object.keys(data).find(k => k.toLowerCase() === 'shortcuts') ?? 'shortcuts'
  const list = Object.values((data[name] as VMap) ?? {}) as VMap[]
  const ids: Record<string, number> = {}, removed: Record<string, number> = {}
  for (const [key, r] of Object.entries(requests)) {
    let i = list.findIndex(s => field(s, 'DevkitGameID') === mark(key))
    if (r.remove) {
      if (i >= 0) { removed[key] = Number(field(list[i], 'appid')) >>> 0; list.splice(i, 1) }
      continue
    }
    if (i < 0) {
      const taken = new Set(list.map(s => Number(field(s, 'appid')) >>> 0))
      let id = shortcutId(r.exe, r.name)
      if (taken.has(id)) id = shortcutId(r.exe, r.name + key)
      i = list.push({
        appid: id | 0, AppName: r.name, Exe: '', StartDir: '', icon: '', ShortcutPath: '', LaunchOptions: '', IsHidden: 0, AllowDesktopConfig: 1, AllowOverlay: 1,
        OpenVR: 0, Devkit: 0, DevkitGameID: mark(key), DevkitOverrideAppID: 0, LastPlayTime: 0, FlatpakAppID: '', tags: { 0: RECOMP_TAG },
      }) - 1
    }
    const s = list[i]
    const id = ids[key] = Number(field(s, 'appid')) >>> 0
    set(s, 'AppName', r.name)
    set(s, 'Exe', `"${r.exe}"`)
    set(s, 'StartDir', `"${r.dir}"`)
    set(s, 'LaunchOptions', r.options)
    set(s, 'icon', iconFor(key, id))
  }
  const after = writeVdf({ ...data, [name]: Object.fromEntries(list.map((s, i) => [String(i), s])) })
  return { after: before && after.equals(before) ? null : after, ids, removed }
}

// Linux Steam runs the options through a shell, so only single quotes keep a path as it is.
export const quote = (a: string, linux: boolean) => linux ? (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replace(/'/g, `'\\''`)}'`)
  : /[\s"]/.test(a) || !a ? `"${a.replace(/"/g, '')}"` : a

interface Deps {
  dir: string; linux: boolean
  steamDir: () => string | null
  running: () => Promise<boolean>
  command: (key: string) => Command // starts Splurge with --recomp <key>
  pictures: (entry: Entry) => Promise<Pictures>
  need: (key: unknown) => Entry
  program: (entry: Entry) => string // its program's full path; throws when none is chosen
  launchArgs: (entry: Entry) => { env: Record<string, string>; args: string[] } | Promise<{ env: Record<string, string>; args: string[] }>
  changed: () => void
  retryMs?: number
}

export function createSteamAdd(d: Deps) {
  const queueFile = path.join(d.dir, 'steam-queue.json')
  const artDir = (key: string) => path.join(d.dir, 'steam-art', key)
  const read = (): Record<string, Request> => { try { return JSON.parse(fs.readFileSync(queueFile, 'utf8')) } catch { return {} } }
  function write(q: Record<string, Request>) {
    fs.mkdirSync(d.dir, { recursive: true })
    fs.writeFileSync(queueFile + '.tmp', JSON.stringify(q))
    fs.renameSync(queueFile + '.tmp', queueFile)
  }

  async function request(entry: Entry, how: 'launcher' | 'direct'): Promise<Request> {
    if (!entry.installed) throw new Error(`Install ${entry.name} first.`)
    const name = entry.name.replace(/[\r\n\0"]/g, ' ').trim()
    if (how === 'launcher') {
      const c = d.command(entry.key)
      // Through env on Linux: syncSteam takes an entry that starts Splurge's own script for Splurge itself.
      const [exe, args] = d.linux ? ['/usr/bin/env', [c.exe, ...c.args]] : [c.exe, c.args]
      return { name, exe, dir: path.dirname(c.exe), options: args.map(a => quote(a, d.linux)).join(' ') }
    }
    const exe = d.program(entry)
    if (d.linux && /\.exe$/i.test(exe)) throw new Error(`${entry.name} is a Windows program: add it "through the launcher" so it runs with Proton or Wine.`)
    // Steam puts the program's path in double quotes, where a shell still reads these.
    if (d.linux && /[$`"\\]/.test(exe)) throw new Error(`${entry.name}'s program has characters in its path that Steam can't start: add it "through the launcher".`)
    const { env, args } = await d.launchArgs(entry)
    const own = args.map(a => quote(a, d.linux)).join(' ')
    const vars = Object.entries(env).map(([k, v]) => `${k}=${quote(v, d.linux)}`)
    return { name, exe, dir: path.dirname(exe), options: d.linux && vars.length ? [...vars, '%command%', own].join(' ').trim() : own }
  }

  async function writeNow(): Promise<void> {
    const q = read()
    const root = d.steamDir()
    if (!root) throw new Error("Steam wasn't found on this computer.")
    const accounts = recentAccounts(root)
    if (!accounts.length) throw new Error('Sign in to Steam once first, then try again.')
    // Removals reach every account: it may have been added while another one was signed in.
    const removals = Object.fromEntries(Object.entries(q).filter(([, r]) => r.remove))
    let others: string[] = []
    if (Object.keys(removals).length) try { others = fs.readdirSync(path.join(root, 'userdata')).filter(u => /^\d+$/.test(u)).map(u => path.join(root, 'userdata', u, 'config')).filter(c => !accounts.includes(c)) } catch {}
    for (const config of [...accounts, ...others]) {
      const requests = accounts.includes(config) ? q : removals
      const file = path.join(config, 'shortcuts.vdf')
      const before = fs.existsSync(file) ? fs.readFileSync(file) : null
      // Another account's list is only touched when it names one of these; an odd one then doesn't hold up the rest.
      if (!accounts.includes(config) && !Object.keys(removals).some(key => before?.includes(mark(key)))) continue
      const grid = path.join(config, 'grid')
      const picture = (key: string, slot: Slot) => ['png', 'jpg'].map(ext => ({ ext, file: path.join(artDir(key), `${slot}.${ext}`) })).find(p => fs.existsSync(p.file))
      const gridName = (id: number, slot: Slot, ext: string) => path.join(grid, `${id}${GRID[slot]}.${ext}`)
      const { after, ids, removed } = applyShortcuts(before, requests, (key, id) => { const p = picture(key, 'icon'); return p ? gridName(id, 'icon', p.ext) : '' })
      if (after) {
        fs.mkdirSync(config, { recursive: true })
        if (before) {
          const backups = path.join(d.dir, 'backups', 'steam')
          fs.mkdirSync(backups, { recursive: true })
          const account = path.basename(path.dirname(config))
          fs.writeFileSync(path.join(backups, `${account}-${Date.now()}.vdf`), before)
          for (const old of fs.readdirSync(backups).filter(f => f.startsWith(`${account}-`)).sort().slice(0, -10)) fs.rmSync(path.join(backups, old))
        }
        fs.writeFileSync(file + '.splurge-tmp', after)
        fs.renameSync(file + '.splurge-tmp', file)
      }
      for (const [key, id] of Object.entries(ids)) for (const slot of Object.keys(GRID) as Slot[]) {
        const p = picture(key, slot)
        if (!p) continue
        fs.mkdirSync(grid, { recursive: true })
        for (const ext of ['png', 'jpg']) fs.rmSync(gridName(id, slot, ext), { force: true })
        fs.copyFileSync(p.file, gridName(id, slot, p.ext))
      }
      for (const id of Object.values(removed)) for (const slot of Object.keys(GRID) as Slot[]) for (const ext of ['png', 'jpg']) fs.rmSync(gridName(id, slot, ext), { force: true })
    }
    for (const key of Object.keys(q)) fs.rmSync(artDir(key), { recursive: true, force: true })
    write({})
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  let chain: Promise<unknown> = Promise.resolve()
  // false: Steam is running; it is tried again until it has closed.
  function flush(): Promise<boolean> {
    const next = chain.then(async () => {
      clearTimeout(timer)
      if (!Object.keys(read()).length) return true
      if (await d.running()) {
        timer = setTimeout(() => flush().catch(e => console.error('recomps steam', e)), d.retryMs ?? 15_000)
        timer.unref?.()
        return false
      }
      await writeNow()
      return true
    })
    chain = next.catch(() => {})
    return next
  }

  return {
    flush,
    methods: {
      async steamAdd(keys: string[], how: 'launcher' | 'direct') {
        if (!Array.isArray(keys) || keys.length > 500 || (how !== 'launcher' && how !== 'direct')) throw new Error('Pick apps to add.')
        if (!d.steamDir()) throw new Error("Steam wasn't found on this computer.")
        const entries = keys.map(d.need)
        const done: [Entry, Request][] = [], problems: string[] = []
        for (const entry of entries) {
          try {
            done.push([entry, await request(entry, how)])
            const art = await d.pictures(entry)
            fs.rmSync(artDir(entry.key), { recursive: true, force: true })
            fs.mkdirSync(artDir(entry.key), { recursive: true })
            for (const [slot, p] of Object.entries(art)) fs.writeFileSync(path.join(artDir(entry.key), `${slot}.${p.ext}`), p.data)
          } catch (e: any) { problems.push(e.message) }
        }
        if (!done.length) return { added: 0, waiting: false, message: problems.join(' ') || undefined }
        write({ ...read(), ...Object.fromEntries(done.map(([e, r]) => [e.key, r])) })
        const written = await flush()
        for (const [entry] of done) entry.inSteam = how
        d.changed()
        return { added: done.length, waiting: !written, message: problems.join(' ') || undefined }
      },
      async steamRemove(keys: string[]) {
        if (!Array.isArray(keys) || keys.length > 500) throw new Error('Pick apps to remove.')
        const entries = keys.map(d.need)
        write({ ...read(), ...Object.fromEntries(entries.map(e => [e.key, { remove: true as const }])) })
        await flush()
        for (const e of entries) delete e.inSteam
        d.changed()
      },
    },
  }
}
