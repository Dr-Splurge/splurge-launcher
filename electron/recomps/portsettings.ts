// The switches, choices and sliders a port offers in its own setup file, read from and written to
// the port's settings files. Only the one value changes: comments, order and line endings stay.
import fs from 'node:fs'
import path from 'node:path'
import type { Entry, PortSetting } from '../../src/recomps/types'
import { safeJoin } from './logic'

export type Format = 'json' | 'toml' | 'ini'
type Values = Record<string, string> // key ("Section/Key", "nested/keys") -> the text as the file has it
interface Config { id: string; format: Format; files: { path: string; if?: string }[]; fresh: Values; ensure: Values; always: Values }
interface Item {
  id: string; label: string; help?: string; group?: string; advanced: boolean; in: string
  choices?: { label: string; set: Values; args: string[] }[]
  slider?: { key: string; min: number; max: number; step: number; format: string; args: string[] }
  defaults: Values; when: Values
}
export interface PortConfig { configs: Config[]; items: Item[]; names: string[] } // names: what the port calls itself

const obj = (v: unknown): Record<string, any> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, any> : {}
const list = (v: unknown, max = 200): any[] => Array.isArray(v) ? v.slice(0, max) : []
const str = (v: unknown, max = 500) => typeof v === 'string' && v.length <= max && !v.includes('\0') ? v : undefined
const strings = (v: unknown) => list(v, 32).filter(x => str(x) !== undefined) as string[]
function values(v: unknown): Values {
  const out: Values = {}
  for (const [k, raw] of Object.entries(obj(v)).slice(0, 32)) if (/^[^\r\n=[\]\0]{1,200}$/.test(k) && str(raw) !== undefined && !/[\r\n]/.test(raw as string)) out[k] = raw as string
  return out
}

// Untrusted: anything that isn't the right shape is left out.
export function parsePortSettings(source: string): PortConfig {
  let file: Record<string, any> = {}
  try { if (source.length <= 500_000) file = obj(JSON.parse(source.replace(/^\uFEFF/, ''))) } catch {}
  if (file.format !== 1) return { configs: [], items: [], names: [] }
  const configs = list(file.config, 32).flatMap((c): Config[] => {
    const format = c?.format
    const files = list(c?.file, 16).flatMap(f => str(f?.path) ? [{ path: f.path as string, ...(str(f.if) ? { if: f.if as string } : {}) }] : [])
    return ['json', 'toml', 'ini'].includes(format) && files.length ? [{ id: str(c.id) ?? 'main', format, files, fresh: values(c.new), ensure: values(c.ensure), always: values(c.always) }] : []
  })
  const hidden = new Set(list(file.groups).filter(g => g?.advanced === true).map(g => g.id))
  const items = list(file.settings).flatMap((s): Item[] => {
    const id = str(s?.id, 100), label = str(s?.label, 200)
    if (!id || !label) return []
    const choices = list(s.choices, 64).flatMap(c => str(c?.label, 200) ? [{ label: c.label as string, set: values(c.set), args: strings(c.args) }] : [])
    const sl = s.slider
    const slider = sl && Number.isFinite(sl.min) && Number.isFinite(sl.max) && sl.max > sl.min
      ? { key: str(sl.key, 200) ?? '', min: sl.min as number, max: sl.max as number, step: sl.step > 0 ? sl.step as number : (sl.max - sl.min) / 100, format: str(sl.format, 40) ?? '%g', args: strings(sl.args ?? s.args) }
      : undefined
    if (!slider && choices.length < 2) return [] // key bindings aren't offered
    const where = str(s.in, 100) ?? 'main'
    if (where !== 'args' && (!configs.some(c => c.id === where) || (slider && !Object.keys(values({ [slider.key]: '' })).length))) return []
    return [{
      id, label, help: str(s.help, 2000), group: str(s.group, 100), advanced: s.advanced === true || hidden.has(s.group), in: where,
      ...(slider ? { slider } : { choices }), defaults: values(s.defaults), when: values(s.when),
    }]
  })
  const names = [str(file.name), str(file.repo)?.split('/').pop(), ...strings(obj(file.start).program).map(p => path.posix.basename(p).replace(/\.[^.]*$/, ''))]
  return { configs, items, names: names.filter(Boolean) as string[] }
}

// ---- Finding and replacing values in the three formats ----

interface Json { start: number; end: number; members?: { key: string; at: number; value: Json }[] }
const badFile = () => new Error("This port's settings file is laid out in a way that can't be edited, so nothing in it changed.")

function scanJson(text: string): Json {
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0
  const skip = () => { const m = /(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/y; m.lastIndex = i; m.exec(text); i = m.lastIndex }
  const string = () => {
    const m = /"(?:[^"\\\n]|\\.)*"/y
    m.lastIndex = i
    const found = m.exec(text)
    if (!found) throw badFile()
    i = m.lastIndex
    return JSON.parse(found[0]) as string
  }
  function value(depth: number): Json {
    skip()
    if (depth > 50) throw badFile()
    const start = i, open = text[i]
    if (open === '{' || open === '[') {
      const close = open === '{' ? '}' : ']'
      const members: NonNullable<Json['members']> = []
      i++
      for (;;) {
        skip()
        if (text[i] === close) return { start, end: ++i, ...(open === '{' ? { members } : {}) }
        if (open === '{') {
          const at = i, key = string()
          skip()
          if (text[i++] !== ':') throw badFile()
          members.push({ key, at, value: value(depth + 1) })
        } else value(depth + 1)
        skip()
        if (text[i] === ',') i++
        else if (text[i] !== close) throw badFile()
      }
    }
    if (open === '"') string()
    else {
      const m = /[^,\]}\s/]+/y
      m.lastIndex = i
      if (!m.exec(text)) throw badFile()
      i = m.lastIndex
    }
    return { start, end: i }
  }
  return value(0)
}

// Where a TOML value that starts at `i` ends (strings, arrays and inline tables may span lines).
function tomlEnd(text: string, i: number) {
  let depth = 0, end = i
  while (i < text.length) {
    const quote = text.startsWith('"""', i) ? '"""' : text.startsWith("'''", i) ? "'''" : text[i] === '"' || text[i] === "'" ? text[i] : ''
    if (quote) {
      let j = i + quote.length
      while (j < text.length && !text.startsWith(quote, j)) j += quote[0] === '"' && text[j] === '\\' ? 2 : 1
      if (j >= text.length) throw badFile()
      end = i = j + quote.length
      continue
    }
    const c = text[i]
    if (c === '#') {
      if (!depth) break
      while (i < text.length && text[i] !== '\n') i++
      continue
    }
    if (c === '\n' && !depth) break
    if (c === '[' || c === '{') depth++
    else if (c === ']' || c === '}') depth--
    i++
    if (!/\s/.test(c)) end = i
  }
  return end
}

const unquoteKey = (k: string) => k.trim().replace(/^(["'])(.*)\1$/, '$2')

// Sections and `key = value` lines of TOML and INI files, with where everything is.
function scanLines(text: string, format: 'toml' | 'ini') {
  const entries: { path: string; start: number; end: number }[] = []
  const tables = new Map<string, number>([['', -1]]) // name -> where a new key would go
  const lineAfter = (i: number) => { const n = text.indexOf('\n', i); return n < 0 ? text.length : n + 1 }
  const arrays = new Set<string>()
  let table: string | null = '', spaced = true
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length;) {
    const next = lineAfter(i)
    const line = text.slice(i, next).replace(/\r?\n$/, '')
    const first = line.trimStart()[0]
    if (!first || first === '#' || (first === ';' && format === 'ini')) { i = next; continue }
    if (first === '[') {
      const name = /^\s*\[([^\]]*)\]/.exec(line)?.[1]
      // [[lists of tables]] are left alone.
      table = name === undefined || line.trimStart().startsWith('[[') ? null : format === 'toml' ? name.split('.').map(unquoteKey).join('/') : name.trim()
      const listed = /^\s*\[\[([^\]]*)\]/.exec(line)?.[1]
      if (listed !== undefined) arrays.add(listed.split('.').map(unquoteKey).join('/'))
      if (table !== null) tables.set(table, next)
      i = next
      continue
    }
    const eq = line.indexOf('=')
    if (eq < 0) { i = next; continue }
    let start = i + eq + 1
    while (text[start] === ' ' || text[start] === '\t') start++
    const end = format === 'toml' ? tomlEnd(text, start) : Math.max(start, i + line.trimEnd().length)
    const after = lineAfter(end)
    if (table !== null) {
      const key = format === 'toml' ? line.slice(0, eq).split('.').map(unquoteKey).join('/') : line.slice(0, eq).trim()
      entries.push({ path: table ? `${table}/${key}` : key, start, end })
      tables.set(table, after)
      spaced = line[eq - 1] === ' '
    }
    i = after
  }
  return { entries, tables, spaced, arrays }
}

const same = (format: Format, a: string, b: string) => format === 'ini' ? a.toLowerCase() === b.toLowerCase() : a === b

// The value's text as the file has it; undefined when the file doesn't have the key.
export function readValue(text: string, format: Format, key: string): string | undefined {
  if (format === 'json') {
    let node: Json | undefined = scanJson(text)
    for (const part of key.split('/')) node = node?.members?.filter(m => m.key === part).at(-1)?.value
    return node && text.slice(node.start, node.end)
  }
  const found = scanLines(text, format).entries.filter(e => same(format, e.path, key)).at(-1)
  return found && text.slice(found.start, found.end)
}

export function writeValue(text: string, format: Format, key: string, raw: string): string {
  const unfit = () => new Error("That setting doesn't fit the port's settings file, so nothing was changed.")
  if (/[\r\n]/.test(raw)) throw unfit()
  if (format === 'json') try { JSON.parse(raw) } catch { throw unfit() }
  if (format === 'toml' && (!raw || tomlEnd(raw, 0) !== raw.length)) throw unfit()
  const nl = text.includes('\r\n') ? '\r\n' : '\n'
  const put = (start: number, end: number, what: string) => text.slice(0, start) + what + text.slice(end)

  if (format === 'json') {
    let node = scanJson(text)
    if (!node.members) throw unfit()
    const parts = key.split('/')
    let i = 0
    for (; i < parts.length; i++) {
      const found: Json | undefined = node.members!.filter(m => m.key === parts[i]).at(-1)?.value
      if (!found) break
      if (i === parts.length - 1) return put(found.start, found.end, raw)
      if (!found.members) throw unfit()
      node = found
    }
    const value = parts.slice(i + 1).reduceRight((v, k) => `{ ${JSON.stringify(k)}: ${v} }`, raw)
    const member = `${JSON.stringify(parts[i])}: ${value}`
    const last = node.members!.at(-1)
    // Inserted, not replacing: an object holding only comments keeps them.
    if (!last) return node.end - node.start === 2 ? put(node.start + 1, node.start + 1, `${nl}  ${member}${nl}`)
      : put(node.start + 1, node.start + 1, text.slice(node.start, node.end).includes('\n') ? `${nl}  ${member}` : ` ${member} `)
    const indent = /(?:^|\n)([ \t]*)$/.exec(text.slice(0, last.at))?.[1]
    return put(last.value.end, last.value.end, indent === undefined ? `, ${member}` : `,${nl}${indent}${member}`)
  }

  const { entries, tables, spaced, arrays } = scanLines(text, format)
  const found = entries.filter(e => same(format, e.path, key)).at(-1)
  if (found) return put(found.start, found.end, raw)
  // The key is inside an inline table or array, where a new line would break the file.
  if (entries.some(e => key.startsWith(e.path + '/'))) throw unfit()
  const cut = key.lastIndexOf('/')
  const section = cut < 0 ? '' : key.slice(0, cut)
  const line = `${key.slice(cut + 1)}${spaced ? ' = ' : '='}${raw}${nl}`
  const table = [...tables.keys()].find(t => same(format, t, section))
  // TOML: a table already made by a dotted key or an [[array]] can't be opened again.
  if (table === undefined && format === 'toml' && section && (entries.some(e => e.path.startsWith(section + '/')) || arrays.has(section))) throw unfit()
  if (table === undefined) return `${text}${text && !text.endsWith('\n') ? nl : ''}[${format === 'toml' ? section.replaceAll('/', '.') : section}]${nl}${line}`
  let at = tables.get(table)!
  if (at < 0) { // no root keys yet: before the first section
    const header = /^[ \t]*\[/m.exec(text)
    at = header ? header.index : text.length
  }
  return put(at, at, (at && text[at - 1] !== '\n' && text[at - 1] !== '\uFEFF' ? nl : '') + line)
}

// ---- What the window sees ----

const plain = (raw: string) => raw.trim().replace(/^(["'])(.*)\1$/s, '$2')
const equal = (a: string, b: string) => plain(a) === plain(b) || (plain(a) !== '' && Number(plain(a)) === Number(plain(b)))

// A number the way the port wants it written (printf %d, %.2f, %g).
export const formatNumber = (format: string, n: number) => format.replace(/%(?:\.(\d))?([dfg])/, (_, digits: string | undefined, kind: string) =>
  kind === 'd' ? String(Math.round(n)) : kind === 'f' ? n.toFixed(digits === undefined ? 6 : Number(digits)) : String(Number(n.toPrecision(Number(digits) || 6))))

const OFF_ON = [['off', 'on'], ['no', 'yes'], ['disabled', 'enabled']]
// [index of off, index of on] when two choices are just off and on.
function switchOf(item: Item) {
  if (item.choices?.length !== 2) return
  const labels = item.choices.map(c => c.label.toLowerCase())
  for (const [off, on] of OFF_ON) if (labels.includes(off) && labels.includes(on)) return [labels.indexOf(off), labels.indexOf(on)]
}

const sliderValue = (raw: string | undefined) => raw !== undefined && plain(raw) !== '' && Number.isFinite(Number(plain(raw))) ? Number(plain(raw)) : null

// `get`: the raw text of a key, from the file or the port's defaults. `chosen`: what was picked for a command line setting.
export function describe(item: Item, get: (key: string) => string | undefined, chosen?: string): PortSetting {
  const base = { id: item.id, label: item.label, help: item.help, group: item.group, advanced: item.advanced || undefined }
  const s = item.slider
  if (s) {
    const current = item.in === 'args' ? chosen : get(s.key)
    return { ...base, kind: 'slider', min: s.min, max: s.max, step: s.step, value: sliderValue(current), initial: sliderValue(item.defaults[s.key]) }
  }
  const pick = (read: (key: string) => string | undefined) => item.choices!.findIndex(c => Object.keys(c.set).length > 0 && Object.entries(c.set).every(([k, v]) => { const raw = read(k); return raw !== undefined && equal(raw, v) }))
  const now = item.in === 'args' ? item.choices!.findIndex(c => c.label === chosen) : pick(get)
  const first = pick(k => item.defaults[k])
  const sw = switchOf(item)
  const out = (i: number) => i < 0 ? null : sw ? i === sw[1] : item.choices![i].label
  return { ...base, kind: sw ? 'switch' : 'choice', ...(sw ? {} : { options: item.choices!.map(c => ({ value: c.label, label: c.label })) }), value: out(now), initial: out(first) }
}

// The choice or number the window asked for, or an error.
export function accept(item: Item, value: unknown): { set: Values; chosen: string } {
  const no = new Error("This setting doesn't offer that choice.")
  const s = item.slider
  if (s) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < s.min || value > s.max) throw no
    const raw = formatNumber(s.format, value)
    return { set: { [s.key]: raw }, chosen: raw }
  }
  const sw = switchOf(item)
  const choice = sw ? (typeof value === 'boolean' ? item.choices![sw[value ? 1 : 0]] : undefined) : item.choices!.find(c => c.label === value)
  if (!choice) throw no
  return { set: choice.set, chosen: choice.label }
}

// A setting that says whether the port shows its own launcher window first: which value skips it.
export function launcherChoice(item: Item): { skip: unknown; show: unknown } | undefined {
  if (item.choices?.length !== 2 || ![item.id, item.label].some(t => /own.?launcher|launcher window|start.?screen|^start(s)? with$|^launcher$|^startup$/i.test(t))) return
  const i = item.choices.findIndex(c => /^(skip|off|game|no)$/i.test(c.label))
  const other = item.choices[1 - i]
  if (i < 0 || !/^(show|on|yes)$|launcher/i.test(other.label)) return
  const sw = switchOf(item)
  const value = (n: number) => sw ? n === sw[1] : item.choices![n].label
  return { skip: value(i), show: value(1 - i) }
}

// ---- The files ----

const NOT_A_PORTS = /^(microsoft|windows|temp|programs|packages|google|mozilla|autostart|systemd|applications)$/i
const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export interface PortDirs { install: string; data: string; config: string; local: string }

// The same name, or one starting with the other (four letters at least): never just a few letters found inside.
const alike = (a: string, b: string) => a.length >= 3 && (a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))))
const SETTINGS_FILE = /\.(ini|toml|json|cfg|conf|txt)$/i

// A port file's place as a real path: under the app's folder, its portdata, or a folder of config/local
// that carries the port's own name. Anything else is null.
export function portPath(template: string, dirs: PortDirs, names: string[]): string | null {
  const m = /^\{(install|data|config|local)\}\/(.+)$/.exec(template)
  if (!m) return null
  const base = dirs[m[1] as keyof PortDirs]
  const file = safeJoin(base, m[2])
  if (!file) return null
  if (m[1] === 'config' || m[1] === 'local') {
    const [folder, ...rest] = m[2].split(/[\\/]/)
    const own = flat(folder)
    if (!rest.length || own.length < 3 || NOT_A_PORTS.test(folder) || !names.map(flat).some(n => alike(n, own))) return null
  }
  return file
}

const lstat = (p: string) => { try { return fs.lstatSync(p) } catch { return null } }
// No part below the base may be a link, so nothing outside is read or written.
function noLinks(file: string, dirs: PortDirs) {
  const base = Object.values(dirs).find(d => !path.relative(d, file).startsWith('..') && !path.isAbsolute(path.relative(d, file)))
  if (!base) return false
  let at = base
  for (const part of path.relative(base, file).split(path.sep)) if (lstat(at = path.join(at, part))?.isSymbolicLink()) return false
  return true
}

function load(file: string) {
  const s = lstat(file)
  if (!s) return undefined
  if (!s.isFile() || s.size > 1024 * 1024) throw badFile()
  const buf = fs.readFileSync(file)
  const text = buf.toString('utf8')
  if (!Buffer.from(text, 'utf8').equals(buf)) throw badFile() // not UTF-8: rewriting would damage it
  return text
}

function save(file: string, text: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  // The first original is kept. (".orig.bak": some ports write a .bak of their own.)
  const mode = lstat(file)?.mode
  if (mode !== undefined && !lstat(file + '.orig.bak')) fs.copyFileSync(file, file + '.orig.bak', fs.constants.COPYFILE_EXCL)
  fs.rmSync(file + '.tmp', { force: true })
  fs.writeFileSync(file + '.tmp', text, { flag: 'wx', mode })
  fs.renameSync(file + '.tmp', file)
}

interface Deps {
  need: (key: unknown) => Entry
  idle: (entry: Entry) => void // throws while the app runs or is being changed
  setupText: (slug: string) => Promise<string>
  dirs: (e: Entry) => PortDirs
  names: (e: Entry) => string[] // what the catalog calls the app
  changed: () => void
}

export function createPortSettings(d: Deps) {
  async function read(e: Entry): Promise<PortConfig> {
    if (e.kind !== 'catalog' || !e.app || !e.installed) return parsePortSettings('')
    try { return parsePortSettings(await d.setupText(e.app.slug)) } catch (err: any) {
      if (err.status === 404) return parsePortSettings('')
      throw err
    }
  }

  // The first of the config's places whose condition holds.
  function fileOf(e: Entry, port: PortConfig, config: Config) {
    const dirs = d.dirs(e)
    // Only the catalog's names count: the setup file's own names are as untrusted as its paths.
    const names = d.names(e)
    for (const f of config.files) {
      if (f.if) {
        const must = portPath(f.if, dirs, names)
        if (!must || !fs.existsSync(must)) continue
      }
      const file = portPath(f.path, dirs, names)
      return file && SETTINGS_FILE.test(file) && noLinks(file, dirs) ? file : null
    }
    return null
  }

  // The file's text, or a new one with the port's own starting values.
  function textOf(file: string, config: Config) {
    const text = load(file)
    if (text?.trim()) return text
    return Object.entries(config.fresh).reduce((t, [k, v]) => writeValue(t, config.format, k, v), config.format === 'json' ? '{}\n' : '')
  }

  async function launcherItem(e: Entry) {
    const port = await read(e)
    for (const item of port.items) {
      const choice = launcherChoice(item)
      if (choice) return { item, ...choice }
    }
  }

  const methods = {
      async launcherSkip(key: string): Promise<boolean | null> {
        const found = await launcherItem(d.need(key))
        if (!found) return null
        const shown = (await methods.portSettings(key)).find(x => x.id === found.item.id)
        if (!shown) return null
        // Never chosen: a command line setting adds nothing, as its choice without arguments.
        const value = shown.value ?? (found.item.in === 'args' ? found.item.choices!.find(c => !c.args.length)?.label : undefined)
        return value === found.skip
      },
      async setLauncherSkip(key: string, skip: boolean): Promise<void> {
        const found = await launcherItem(d.need(key))
        if (!found) throw new Error("This app's launcher window can't be skipped.")
        await methods.setPortSetting(key, found.item.id, (skip === true ? found.skip : found.show) as string | boolean)
      },
      async portSettings(key: string): Promise<PortSetting[]> {
        const e = d.need(key)
        const port = await read(e)
        const texts = new Map<string, { format: Format; text: string } | null>()
        for (const c of port.configs) {
          const file = fileOf(e, port, c)
          try { texts.set(c.id, file ? { format: c.format, text: load(file) ?? '' } : null) } catch (err) { console.error('recomps port settings', file, err); texts.set(c.id, null) }
        }
        return port.items.flatMap(item => {
          if (item.in === 'args') return [describe(item, () => undefined, e.portArgs?.[item.id])]
          const at = texts.get(item.in)
          if (!at) return []
          try {
            const get = (k: string) => (at.text.trim() ? readValue(at.text, at.format, k) : undefined) ?? item.defaults[k]
            // A `when` key this setting has no default for is looked up in the other settings' defaults.
            const met = Object.entries(item.when).every(([k, v]) => { const raw = get(k) ?? port.items.find(x => x.in === item.in && k in x.defaults)?.defaults[k]; return raw !== undefined && equal(raw, v) })
            return [{ ...describe(item, get), ...(met ? {} : { disabled: true }) }]
          } catch (err) {
            console.error('recomps port settings', item.id, err)
            return []
          }
        })
      },
      async setPortSetting(key: string, id: string, value: string | number | boolean) {
        const e = d.need(key)
        d.idle(e)
        const port = await read(e)
        const item = port.items.find(x => x.id === id)
        if (!item) throw new Error("This app doesn't have that setting.")
        const { set, chosen } = accept(item, value)
        d.idle(e) // it may have started while the setup file was fetched
        if (item.in === 'args') {
          e.portArgs = { ...e.portArgs, [item.id]: chosen }
          return d.changed()
        }
        const config = port.configs.find(c => c.id === item.in)!
        const file = fileOf(e, port, config)
        if (!file) throw new Error("The port's settings file isn't somewhere this app may write.")
        let text = textOf(file, config)
        for (const [k, v] of Object.entries(set)) text = writeValue(text, config.format, k, v)
        save(file, text)
      },
  }

  return {
    // Before a start: what the port file sets every time ("always"), or when missing or empty ("ensure").
    async prepare(e: Entry) {
      const port = await read(e)
      for (const config of port.configs) {
        const set = [...Object.entries(config.ensure).map(x => [...x, false] as const), ...Object.entries(config.always).map(x => [...x, true] as const)]
        if (!set.length) continue
        try {
          const file = fileOf(e, port, config)
          if (!file) continue
          let text = textOf(file, config)
          for (const [k, v, always] of set) {
            const now = text.trim() ? readValue(text, config.format, k) : undefined
            if (always ? now !== v : now === undefined || ['', 'null'].includes(plain(now))) text = writeValue(text, config.format, k, v)
          }
          if (text !== load(file)) save(file, text)
        } catch (err) { console.error('recomps port settings', config.id, err) }
      }
    },
    methods,
    // The command line settings the user changed, for starting the app.
    async args(e: Entry): Promise<string[]> {
      if (!e.portArgs) return []
      const port = await read(e).catch(() => parsePortSettings(''))
      return port.items.filter(x => x.in === 'args').flatMap(x => {
        const chosen = e.portArgs![x.id]
        if (chosen === undefined) return []
        return x.slider ? x.slider.args.map(a => a.replaceAll('{value}', chosen)) : x.choices!.find(c => c.label === chosen)?.args ?? []
      })
    },
  }
}
