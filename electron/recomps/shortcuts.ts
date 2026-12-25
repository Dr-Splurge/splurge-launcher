// A desktop shortcut that starts Splurge with `--recomp <key>`: a .lnk on Windows, .desktop files on Linux.
import fs from 'node:fs'
import path from 'node:path'
import type { Entry } from '../../src/recomps/types'
import { safeName } from './logic'
import type { Command } from './steam-add'

export const KEY = /^[\w.{}-]{1,100}$/

// The key after `--recomp` on a command line.
export function recompArg(argv: string[]) {
  const i = argv.indexOf('--recomp')
  return i > -1 && KEY.test(argv[i + 1] ?? '') ? argv[i + 1] : null
}

// One .ico holding one 256x256 PNG.
export function ico(png: Buffer) {
  const head = Buffer.alloc(22) // ICONDIR and one entry; width and height 0 mean 256
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(1, 4)
  head.writeUInt16LE(1, 10)
  head.writeUInt16LE(32, 12)
  head.writeUInt32LE(png.length, 14)
  head.writeUInt32LE(22, 18)
  return Buffer.concat([head, png])
}

// Exec= quoting from the Desktop Entry specification.
const execArg = (a: string) => `"${a.replace(/[\\"`$]/g, '\\$&').replace(/\\/g, '\\\\').replace(/%/g, '%%')}"`
export const desktopFile = (name: string, c: Command, icon: string) =>
  `[Desktop Entry]\nType=Application\nName=${name.replace(/[\r\n]+/g, ' ')}\nExec=${[c.exe, ...c.args].map(execArg).join(' ')}\n${icon ? `Icon=${icon}\n` : ''}Terminal=false\nCategories=Game;\n`

export const linkArgs = (args: string[]) => args.map(a => /[\s"]/.test(a) ? `"${a.replace(/"/g, '')}"` : a).join(' ')

interface Deps {
  dir: string; linux: boolean
  desktop: () => string
  applications: () => string // Linux's app menu folder
  command: (key: string) => Command
  icon: (entry: Entry) => Promise<Buffer | null> // a 256x256 PNG
  writeLink: (file: string, options: { target: string; args: string; cwd: string; description: string; icon?: string; iconIndex?: number }) => boolean
  readLink: (file: string) => { args?: string } | null
}

export function createShortcuts(d: Deps) {
  return async function make(entry: Entry): Promise<string> {
    if (!KEY.test(entry.key)) throw new Error("A shortcut can't be made for this app.")
    const c = d.command(entry.key)
    const name = safeName(entry.name)
    const png = await d.icon(entry).catch(e => { console.error('recomps icon', e); return null })
    let icon = ''
    if (png) {
      icon = path.join(d.dir, 'icons', `${entry.key}.${d.linux ? 'png' : 'ico'}`)
      fs.mkdirSync(path.dirname(icon), { recursive: true })
      fs.writeFileSync(icon, d.linux ? png : ico(png))
    }
    const marker = new RegExp(`--recomp"? "?${entry.key.replace(/[.{}]/g, '\\$&')}("|\\s|$)`, 'm')
    const isOurs = (file: string) => {
      try { return marker.test(d.linux ? fs.readFileSync(file, 'utf8') : d.readLink(file)?.args ?? '') } catch { return false }
    }
    // Never over someone else's shortcut with the same name.
    const free = (folder: string) => {
      for (let i = 1; i < 50; i++) {
        const file = path.join(folder, `${name}${i > 1 ? ` (${i})` : ''}${d.linux ? '.desktop' : '.lnk'}`)
        if (!fs.existsSync(file) || isOurs(file)) return file
      }
      throw new Error('There are too many shortcuts with this name.')
    }
    const desktop = d.desktop()
    fs.mkdirSync(desktop, { recursive: true })
    const file = free(desktop)
    if (d.linux) {
      const apps = d.applications()
      fs.mkdirSync(apps, { recursive: true })
      for (const f of [file, free(apps)]) fs.writeFileSync(f, desktopFile(entry.name, c, icon), { mode: 0o755 })
    } else if (!d.writeLink(file, { target: c.exe, args: linkArgs(c.args), cwd: path.dirname(c.exe), description: name, ...(icon ? { icon, iconIndex: 0 } : {}) })) {
      throw new Error("Windows wouldn't make the shortcut.")
    }
    return file
  }
}
