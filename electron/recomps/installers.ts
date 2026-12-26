// A download that is only an installer: its files are taken out of it. An installer is never run.
import path from 'node:path'
import { rankPrograms } from './logic'

export class InstallerOnly extends Error {}
export const MSI_WARNING = 'This app comes as a Windows installer package. Splurge unpacks it without installing it, but Windows may run steps from the package.'
export class MsiUnconfirmed extends InstallerOnly {}

export interface InstallerDeps {
  fs: typeof import('node:fs')
  tree: (dir: string) => { files: string[] }
  unpack: (archive: string, dir: string) => Promise<string | null>
  msi: (file: string, dir: string) => Promise<boolean> // msiexec /a: copies the files out, installs nothing
  msiOk: boolean // the user said yes to the package
}

const SETUP = /(setup|install)[^\\/]*\.exe$/i

// The installer, when it is the only program or library in the download.
export function soleInstaller(files: string[]) {
  const code = files.filter(f => /\.(exe|msi|dll)$/i.test(f))
  return code.length === 1 && (/\.msi$/i.test(code[0]) || SETUP.test(path.posix.basename(code[0]))) ? code[0] : null
}

// The folder to install from: `out` itself, or what came out of its installer (into `target`).
export async function openInstaller(d: InstallerDeps, out: string, target: string, windows: boolean, page?: string) {
  const sole = soleInstaller(d.tree(out).files)
  if (!sole) return out
  const only = () => new InstallerOnly(`This app only comes as an installer that can't be unpacked here.${page ? ` Get it from the project's page: ${page}` : ''}`)
  const file = path.join(out, ...sole.split('/'))
  d.fs.mkdirSync(target, { recursive: true })
  if (/\.msi$/i.test(file)) {
    if (!windows) throw only()
    if (!d.msiOk) throw new MsiUnconfirmed(`${MSI_WARNING} Press Install again to confirm.`)
    if (!await d.msi(file, target)) throw only()
    for (const f of d.fs.readdirSync(target)) if (/\.msi$/i.test(f)) d.fs.rmSync(path.join(target, f), { force: true })
  } else if (await d.unpack(file, target)) throw only()
  // Installer scripting leftovers ($PLUGINSDIR and friends).
  for (const f of d.fs.readdirSync(target)) if (f.startsWith('$')) d.fs.rmSync(path.join(target, f), { recursive: true, force: true })
  if (!rankPrograms(d.tree(target).files.filter(f => /\.exe$/i.test(f))).programs.length) throw only()
  let at = target
  for (;;) {
    const top = d.fs.readdirSync(at)
    if (top.length !== 1 || !d.fs.lstatSync(path.join(at, top[0])).isDirectory()) return at
    at = path.join(at, top[0])
  }
}
