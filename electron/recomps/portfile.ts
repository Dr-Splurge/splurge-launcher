// The port's own setup file (format 1). Data only: nothing in it is ever run from here.
import path from 'path'
import { BLOCKED_ENV, safeJoin } from './logic'

export interface PortInput {
  id: string; label: string; help?: string; optional: boolean; kind: 'file' | 'folder' | 'any'
  extensions: string[]; contains: string[]; destination?: string; sha256?: string
}
export interface PortCommand { program: string[]; args: string[]; env: Record<string, string>; label?: string; description: string }
export interface PortFile {
  name?: string
  programs: string[] // relative to the app folder, most preferred first
  args: string[]; env: Record<string, string> // may hold {install} {data} {config} {local} {input:id}
  exits: Record<string, string> // exit code -> message, or "ok" for a normal quit
  inputs: PortInput[]
  setupStep?: PortCommand // needs the user's click before anything runs it
}

const bad = (what: string) => new Error(`The port's setup file isn't valid (${what}).`)
function object(v: unknown, what: string): Record<string, unknown> {
  if (v === undefined) return {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw bad(what)
  return v as Record<string, unknown>
}
function text(v: unknown, what: string, max = 1000): string {
  if (typeof v !== 'string' || v.length > max || /\x00/.test(v)) throw bad(what)
  return v
}
const optional = (v: unknown, what: string) => v === undefined ? undefined : text(v, what)
function list(v: unknown, what: string, max = 64): unknown[] {
  if (v === undefined) return []
  if (!Array.isArray(v) || v.length > max) throw bad(what)
  return v
}
const texts = (v: unknown, what: string) => list(v, what).map(x => text(x, what))
function relative(v: unknown, what: string) {
  const p = text(v, what, 300)
  if (!safeJoin('/x', p)) throw bad(what)
  return p
}
function env(v: unknown, what: string) {
  const out: Record<string, string> = {}
  for (const [k, value] of Object.entries(object(v, what))) {
    if (!/^[A-Za-z_]\w{0,63}$/.test(k)) throw bad(what)
    // System and loader names are dropped.
    if (BLOCKED_ENV.test(k)) continue
    out[k] = text(value, what)
  }
  return out
}

function input(v: unknown): PortInput {
  const i = object(v, 'inputs')
  const id = text(i.id, 'input id', 64)
  if (!/^[\w-]+$/.test(id)) throw bad('input id')
  const formats = list(i.formats, 'input formats').map(f => object(f, 'input format'))
  const types = new Set(formats.map(f => { if (f.type !== 'file' && f.type !== 'folder') throw bad('input type'); return f.type }))
  const sha256 = optional(i.sha256, 'sha256')
  if (sha256 !== undefined && !/^[0-9a-f]{64}$/i.test(sha256)) throw bad('sha256')
  return {
    id, label: text(i.label, 'input label', 200), help: optional(i.help, 'input help'), optional: i.optional === true,
    kind: types.size === 1 ? [...types][0] : types.size ? 'any' : 'file',
    extensions: formats.flatMap(f => texts(f.extensions, 'extensions')).map(e => e.replace(/^\./, '').toLowerCase()),
    contains: [...texts(i.contains, 'contains'), ...formats.flatMap(f => texts(f.requires, 'requires'))],
    destination: i.destination === undefined ? undefined : relative(i.destination, 'destination'),
    sha256: sha256?.toLowerCase(),
  }
}

export function parsePortFile(source: string): PortFile {
  if (typeof source !== 'string' || source.length > 500_000) throw bad('size')
  let parsed: unknown
  try { parsed = JSON.parse(source.replace(/^\uFEFF/, '')) } catch { throw bad('not JSON') }
  const file = object(parsed, 'top level')
  if (file.format !== 1) throw bad('not format 1')
  const start = object(file.start, 'start')
  const exits: Record<string, string> = {}
  for (const [code, message] of Object.entries(object(file.exit_codes, 'exit_codes'))) {
    if (!/^-?\d{1,10}$/.test(code)) throw bad('exit code')
    exits[code] = text(message, 'exit message', 500)
  }
  const inputs = list(file.inputs, 'inputs', 32).map(input)
  let setupStep: PortCommand | undefined
  if (file.prepare !== undefined) {
    const p = object(file.prepare, 'prepare')
    const program = list(p.program, 'prepare program').map(x => relative(x, 'prepare program'))
    if (!program.length) throw bad('prepare program')
    const args = texts(p.args, 'prepare args')
    const vars = env(p.env, 'prepare env')
    const set = Object.entries(vars).map(([k, v]) => `${k}=${v}`).join(' ')
    setupStep = {
      program, args, env: vars, label: optional(p.label, 'prepare label'),
      description: `Runs the port's own setup program "${program.join('" or "')}" from its download${args.length ? ` with: ${args.join(' ')}` : ''}.${set ? ` It sets: ${set}` : ''}`,
    }
  }
  return {
    name: optional(file.name, 'name'),
    programs: list(start.program, 'start program').map(x => relative(x, 'start program')),
    args: texts(start.args, 'start args'), env: env(start.env, 'start env'), exits, inputs, ...(setupStep ? { setupStep } : {}),
  }
}

// The message for an exit code: null when the port says it's a normal quit, undefined when it says nothing.
export function exitMessage(port: Pick<PortFile, 'exits'>, code: number): string | null | undefined {
  const m = port.exits[String(code)]
  return m === 'ok' ? null : m
}

// The last lines an app or setup step printed.
export function outputTail(fs: typeof import('node:fs'), file: string, lines = 10) {
  try {
    const size = fs.statSync(file).size
    const buffer = Buffer.alloc(Math.min(size, 4000))
    const fd = fs.openSync(file, 'r')
    try { fs.readSync(fd, buffer, 0, buffer.length, size - buffer.length) } finally { fs.closeSync(fd) }
    return buffer.toString('utf8').trim().split(/\r?\n/).slice(-lines).join('\n')
  } catch { return '' }
}

// Linux: the launcher's start script points LD_LIBRARY_PATH at its own libraries (libvulkan and others), which are not for the apps it starts.
// Empty counts as unset.
export const ownLibrariesOff = (program = process.execPath, set = process.env.LD_LIBRARY_PATH): Record<string, string> =>
  set && set === path.dirname(program) ? { LD_LIBRARY_PATH: '' } : {}

// What to tell the user when an app closes; null for a normal close.
export function exitNotice(name: string, code: number | null, ms: number, exits: Record<string, string>, signal?: string | null) {
  // Signals that mean a crash; being asked to end (TERM, INT, HUP, KILL) is not one.
  if (code === null) return signal && /^SIG(SEGV|ABRT|ILL|BUS|FPE|TRAP|SYS)$/.test(signal) ? `${name} closed unexpectedly (${signal}).` : null
  if (code === 0) return null
  const said = exitMessage({ exits }, code)
  if (said !== undefined) return said
  return ms < 10_000 ? `${name} stopped right after starting (code ${code}).` : `${name} closed with an error (code ${code}).`
}

// Fills {install}, {data}, {config}, {local} and {input:id}. A value with a part that's unknown is left out.
export function fillPlaceholders(values: string[], dirs: Partial<Record<'install' | 'data' | 'config' | 'local', string>>, inputs: Record<string, string> = {}) {
  return values.flatMap(v => {
    let missing = false
    const out = v.replace(/\{(install|data|config|local|input:[\w-]+)\}/g, (_, k: string) => {
      const found = k.startsWith('input:') ? inputs[k.slice(6)] : dirs[k as 'install']
      if (found === undefined) missing = true
      return found ?? ''
    })
    return missing ? [] : [out]
  })
}
