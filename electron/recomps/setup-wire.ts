// Easy setup, wired to the library: the user's copies, the port's own setup file, marker files and
// downloads with several games. Electron's parts are passed in, so tests can load this.
import { spawn, type ChildProcess } from 'node:child_process'
import path from 'node:path'
import type { Entry, LauncherInfo, RecompsApi, SetupStatus } from '../../src/recomps/types'
import type { Api } from './api'
import type { Files } from './files'
import { rankPrograms, safeJoin } from './logic'
import { fillPlaceholders, outputTail, ownLibrariesOff, parsePortFile, type PortFile } from './portfile'
import { checkFile, createHashCache, findRoms, scoreName } from './roms'
import { applySetup, setupStatus, withPortInputs, type Root } from './setup'
import type { Store } from './store'

export interface SetupDeps {
  fs: typeof import('node:fs') // original-fs in the app
  dir: string // <userData>/recomps
  api: Api; store: Store; files: Files
  roots: (e: Entry) => Record<Exclude<Root, 'app'>, string>
  runWindows?: (e: Entry, program: string, args: string[], env: Record<string, string>) => ChildProcess // Linux: for .exe
  usual: string[] // places to look after the user's ROM folders
  unpack: (archive: string, dir: string) => Promise<string | null>
  choose: (kind: 'file' | 'folder') => Promise<string | null>
  need: (key: unknown) => Entry
  isRunning: (key: string) => boolean
  lock: (key: string) => () => void
  changing: (key: string) => boolean
  programs: (dir: string) => string[]
  changed: () => void
}

export function createSetupWire(d: SetupDeps) {
  const { fs } = d
  const allowed = new Set<string>() // paths the finder or chooser offered
  const cache = createHashCache(path.join(d.dir, 'cache', 'rom-hashes.json'))
  const tmp = path.join(d.dir, 'cache', 'tmp')
  const tools = { fs, tmp, unpack: d.unpack, cache }

  const listedBy = (e: Entry): LauncherInfo | undefined => d.files.manifest(e.key)?.launcher ?? e.app?.launcher
  const launcherOf = async (e: Entry) => withPortInputs(listedBy(e), (await portFile(e))?.inputs)
  const dirs = (e: Entry) => ({ install: e.installed!.dir, data: path.join(d.dir, 'portdata', e.key), config: d.roots(e).config, local: d.roots(e).localData })
  const roots = (e: Entry) => ({ ...d.roots(e), app: e.installed!.dir })

  async function portFile(e: Entry): Promise<PortFile | undefined> {
    if (e.kind !== 'catalog' || !e.app) return
    try {
      const text = (await d.api.setupFile(e.app.slug)).data
      return text ? parsePortFile(text) : undefined
    } catch (err: any) {
      if (err.status !== 404) console.error('recomps setup file', e.app.slug, err.message)
    }
  }

  async function slot(key: unknown, id: unknown) {
    const entry = d.need(key)
    const spec = (await launcherOf(entry))?.setupFiles?.find(f => f.id === id)
    if (!spec) throw new Error("This app doesn't ask for that file.")
    return { entry, spec }
  }

  // Empty marker files such as portable.txt, beside the program.
  function markers(e: Entry, remove = false) {
    if (!e.installed || e.kind === 'local' || e.program || !fs.existsSync(e.installed.dir)) return
    const listed = listedBy(e)?.filesToAdd ?? []
    const want = new Set(remove ? [] : e.markers ?? (d.store.settings.portableMarkers ? listed : []))
    const exe = e.installed.exe
    const base = exe && exe.includes('/') ? path.join(e.installed.dir, ...exe.split('/').slice(0, -1)) : e.installed.dir
    const shipped = d.files.manifest(e.key)?.files ?? {}
    for (const name of listed) {
      const file = safeJoin(base, name)
      if (!file) continue
      try {
        if (want.has(name)) {
          fs.mkdirSync(path.dirname(file), { recursive: true })
          fs.writeFileSync(file, '', { flag: 'wx' })
        } else if (!shipped[path.relative(e.installed.dir, file).split(path.sep).join('/')]) {
          const s = fs.lstatSync(file)
          if (s.isFile() && s.size === 0) fs.rmSync(file)
        }
      } catch (err: any) {
        if (err.code !== 'EEXIST' && err.code !== 'ENOENT') console.error('recomps marker', name, err.message)
      }
    }
  }

  // Several games in one download: Play asks which.
  function games(e: Entry) {
    const names = e.app?.games?.map(g => g.title) ?? []
    const programs = names.length < 2 ? [] : rankPrograms(d.programs(e.installed!.dir)).programs
      .filter(p => !/config|settings|launcher|editor|server|tool|\.(bat|cmd)$/i.test(path.posix.basename(p))).slice(0, 8)
    if (programs.length < 2) return void delete e.games
    e.games = programs.map(exe => {
      const stem = path.posix.basename(exe).replace(/\.[^.]+$/, '')
      const best = names.map(n => ({ n, score: scoreName(`${stem}.x`, n) })).sort((a, b) => b.score - a.score)[0]
      return { exe, name: best.score >= 50 ? best.n : stem }
    })
  }

  // After an install or update. `previous`: the program chosen before.
  async function installed(e: Entry, previous?: string | null) {
    try {
      games(e)
      if (e.games && e.installed!.exe !== previous) e.installed!.exe = null
      markers(e)
      // A first install takes the copies chosen beforehand, replacing what the download put there.
      if (previous === undefined && e.setup) await applySetup(await launcherOf(e), e.setup, { ...tools, roots: roots(e), replace: '*' })
    } catch (err) { console.error('recomps after install', e.key, err) }
  }

  // What starting the app needs: null when a required file is still to be chosen.
  async function launch(e: Entry) {
    const launcher = await launcherOf(e)
    if (d.store.settings.easySetup && !e.setupOff && setupStatus(launcher, e.setup).slots.some(s => s.required && s.state === 'missing')) return null
    const applied = await applySetup(launcher, e.setup, { ...tools, roots: roots(e) })
    const required = new Set(setupStatus(launcher).slots.filter(s => s.required).map(s => s.id))
    const problem = applied.problems.find(p => required.has(p.id))
    if (problem) throw new Error(problem.message)
    const port = await portFile(e)
    const where = dirs(e)
    // Catalog fields win over the port's own file.
    const flags = (launcher?.setupFiles ?? []).flatMap(f => f.flag && e.setup?.[f.id]?.path ? [f.flag.replace(/=$/, '')] : [])
    const portArgs: string[] = []
    const raw = port?.args ?? []
    for (let i = 0; i < raw.length; i++) {
      if (flags.includes(raw[i])) { if (raw[i + 1] && !raw[i + 1].startsWith('-')) i++; continue }
      if (!flags.some(f => raw[i].startsWith(f + '='))) portArgs.push(...fillPlaceholders([raw[i]], where, applied.inputs))
    }
    const portEnv = Object.fromEntries(Object.entries(port?.env ?? {}).flatMap(([k, v]) => fillPlaceholders([v], where, applied.inputs).map(x => [k, x])))
    if (port) fs.mkdirSync(where.data, { recursive: true })
    return { args: [...applied.args, ...portArgs], env: { ...portEnv, ...applied.env }, exits: port?.exits ?? {} }
  }

  // The port's own setup program. Only ever from the user's explicit click.
  async function runSetupStep(key: string) {
    const e = d.need(key)
    if (!e.installed) throw new Error('Install the app first.')
    if (d.isRunning(e.key) || d.changing(e.key)) throw new Error('Close the app first.')
    const step = (await portFile(e))?.setupStep
    if (!step) throw new Error('This app has no setup step.')
    const inside = fs.realpathSync(e.installed.dir)
    const program = step.program.map(p => safeJoin(e.installed!.dir, p)).find(p => {
      try { return !!p && fs.statSync(p).isFile() && !path.relative(inside, fs.realpathSync(p)).startsWith('..') && !path.isAbsolute(path.relative(inside, fs.realpathSync(p))) } catch { return false }
    })
    if (!program) throw new Error("The setup program isn't in the app's folder.")
    const unlock = d.lock(e.key)
    try {
      const applied = await applySetup(await launcherOf(e), e.setup, { ...tools, roots: roots(e) })
      const where = dirs(e)
      const args = fillPlaceholders(step.args, where, applied.inputs)
      if (args.length !== step.args.length) throw new Error('Choose the files it asks for first.')
      const env = { ...ownLibrariesOff(), ...Object.fromEntries(Object.entries(step.env).flatMap(([k, v]) => fillPlaceholders([v], where, applied.inputs).map(x => [k, x]))) }
      fs.mkdirSync(where.data, { recursive: true })
      const log = path.join(d.dir, 'logs', `${e.key}-setup.log`)
      fs.mkdirSync(path.dirname(log), { recursive: true })
      const fd = fs.openSync(log, 'w')
      let code: number | null
      try {
        code = await new Promise((ok, no) => {
          const child = d.runWindows && /\.exe$/i.test(program) ? d.runWindows(e, program, args, env)
            : spawn(program, args, { cwd: path.dirname(program), stdio: ['ignore', fd, fd], env: { ...process.env, ...env }, windowsHide: true })
          child.on('error', no)
          child.on('exit', ok)
        })
      } finally {
        fs.closeSync(fd)
      }
      if (code !== 0) throw new Error(`The setup step failed (code ${code}).\n${outputTail(fs, log)}`)
    } finally {
      unlock()
    }
  }

  const methods = {
    async setup(key: string): Promise<SetupStatus> {
      const e = d.need(key)
      const status = setupStatus(await launcherOf(e), e.setup, !!e.setupOff)
      const step = e.installed ? (await portFile(e))?.setupStep : undefined
      return step ? { ...status, step: { label: step.label ?? 'Run setup', command: step.description } } : status
    },
    async setupFind(key: string, slotId: string) {
      const { entry, spec } = await slot(key, slotId)
      const found = await findRoms(spec, d.store.settings.romFolders, { ...tools, title: entry.app?.games?.[0]?.title ?? entry.name, consoles: entry.app?.consoles, usual: d.usual })
      for (const c of found) allowed.add(c.path)
      return found
    },
    async setupPick(key: string, slotId: string) {
      const file = await d.choose((await slot(key, slotId)).spec.kind === 'folder' ? 'folder' : 'file')
      if (file) allowed.add(file)
      return file
    },
    async setupUse(key: string, slotId: string, file: string) {
      const { entry, spec } = await slot(key, slotId)
      const inRomFolder = () => d.store.settings.romFolders.some(f => { const r = path.relative(f.path, file); return !r.startsWith('..') && !path.isAbsolute(r) })
      if (typeof file !== 'string' || !path.isAbsolute(file) || !(allowed.has(file) || inRomFolder())) return { ok: false as const, message: 'Choose the file first.' }
      const check = await checkFile(spec, file, tools)
      cache.save()
      if (!check.ok) return { ok: false as const, message: check.message }
      const setup = { ...entry.setup, [spec.id]: { path: file } }
      if (entry.installed) {
        if (d.isRunning(entry.key) || d.changing(entry.key)) return { ok: false as const, message: 'Close the app first.' }
        const applied = await applySetup(await launcherOf(entry), setup, { ...tools, roots: roots(entry), replace: spec.id })
        const problem = applied.problems.find(p => p.id === spec.id)
        if (problem) return { ok: false as const, message: problem.message }
      }
      entry.setup = setup
      d.changed()
      return { ok: true as const, label: check.label }
    },
    async setupSkip(key: string, slotId: string, skipped: boolean) {
      const { entry, spec } = await slot(key, slotId)
      entry.setup = { ...entry.setup, [spec.id]: skipped === true ? { skipped: true } : {} }
      d.changed()
    },
    async setSetupOff(key: string, off: boolean) {
      d.need(key).setupOff = off === true
      d.changed()
    },
    async setMarkers(key: string, names: string[]) {
      const e = d.need(key)
      const listed = listedBy(e)?.filesToAdd ?? []
      if (!Array.isArray(names) || !names.every(n => listed.includes(n))) throw new Error("The catalog doesn't list that file for this app.")
      e.markers = names
      markers(e)
      d.changed()
    },
    runSetupStep,
  } satisfies Partial<Record<keyof RecompsApi, unknown>>

  return { methods, launch, installed, removeMarkers: (e: Entry) => markers(e, true) }
}
export type SetupWire = ReturnType<typeof createSetupWire>
