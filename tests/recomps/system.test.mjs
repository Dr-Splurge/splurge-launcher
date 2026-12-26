// Mods, Steam entries and desktop shortcuts, on made-up files in temp folders.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { registerHooks } from 'node:module'
import './ts-resolve.mjs'

// syncSteam is Linux only, and steam.ts's imports reach Electron.
registerHooks({ resolve: (s, c, next) => s === 'electron' ? { url: 'data:text/javascript,export const app={getPath:()=>process.env.HOME};export const shell={};export const BrowserWindow={};export const session={};export const net={};export default{}', shortCircuit: true } : next(s, c) })
const platform = process.platform
Object.defineProperty(process, 'platform', { value: 'linux' })
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-home-'))
process.env.HOME = process.env.USERPROFILE = home
const { syncSteam, writeVdf, parseVdf } = await import('../../electron/steam.ts')
Object.defineProperty(process, 'platform', { value: platform })
const { createSteamAdd, applyShortcuts, recentAccounts, quote, RECOMP_TAG } = await import('../../electron/recomps/steam-add.ts')
const { createShortcuts, desktopFile, ico, recompArg } = await import('../../electron/recomps/shortcuts.ts')
const { createMods, layoutFiles, parseSources } = await import('../../electron/recomps/mods.ts')
const { createFiles } = await import('../../electron/recomps/files.ts')
const { createTracker, waitForHandover, writeHandover } = await import('../../electron/recomps/handover.ts')
const { createSaves } = await import('../../electron/recomps/saves.ts')
const { pickRunner } = await import('../../electron/recomps/logic.ts')

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-'))
const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); return file }
const theirs = { appid: -5, appname: 'Mine', Exe: '"/usr/bin/x"', LaunchOptions: '-a', tags: { 0: 'Favorites' } }
const old = { appid: -6, AppName: 'Gone', Exe: '"/games/gone"', tags: { 0: 'Splurge Launcher' } }
const vdf = list => writeVdf({ shortcuts: Object.fromEntries(list.map((s, i) => [String(i), s])) })

test('adds and removes our Steam entry, leaving the rest byte for byte; syncSteam leaves ours alone', async () => {
  const root = path.join(home, '.local/share/Steam')
  const config = path.join(root, 'userdata', '111', 'config')
  const file = write(path.join(config, 'shortcuts.vdf'), vdf([theirs]))
  write(path.join(root, 'userdata', '222', 'config', 'shortcuts.vdf'), 'other account')
  write(path.join(root, 'config', 'loginusers.vdf'), `"users" { "${76561197960265728n + 111n}" { "MostRecent" "1" } "${76561197960265728n + 222n}" { "MostRecent" "0" } }`)
  assert.deepEqual(recentAccounts(root), [config])

  const entry = { key: 'qcat_1', name: 'A Port', installed: {} }
  let running = true
  const dir = temp()
  const steam = createSteamAdd({
    dir, linux: true, steamDir: () => root, running: async () => running, need: () => entry, changed() {}, program: () => '', launchArgs: () => ({ env: {}, args: [] }),
    command: key => ({ exe: '/opt/s/splurge-launcher', args: ['--recomp', key] }), pictures: async () => ({ cover: { ext: 'png', data: Buffer.from('c') } }), retryMs: 1e6,
  })
  assert.deepEqual(await steam.methods.steamAdd([entry.key], 'launcher'), { added: 1, waiting: true, message: undefined })
  assert.deepEqual(fs.readFileSync(file), vdf([theirs])) // nothing written while Steam runs
  running = false
  await steam.flush()
  const list = Object.values(parseVdf(fs.readFileSync(file)).shortcuts)
  assert.deepEqual(writeVdf(list[0]), writeVdf(theirs))
  assert.equal(list[1].Exe, '"/usr/bin/env"')
  assert.equal(list[1].LaunchOptions, '/opt/s/splurge-launcher --recomp qcat_1')
  assert.equal(list[1].tags[0], RECOMP_TAG)
  assert.ok(fs.existsSync(path.join(config, 'grid', `${list[1].appid >>> 0}p.png`)))
  assert.equal(entry.inSteam, 'launcher')

  // The games sync rewrites the file (it drops its own stale entry) and keeps ours.
  fs.writeFileSync(file, vdf([...list, old]))
  Object.defineProperty(process, 'platform', { value: 'linux' })
  assert.equal(await syncSteam([]), true)
  Object.defineProperty(process, 'platform', { value: platform })
  assert.deepEqual(fs.readFileSync(file), vdf(list))

  await steam.methods.steamRemove([entry.key])
  assert.deepEqual(fs.readFileSync(file), vdf([theirs]))
  assert.ok(!fs.existsSync(path.join(config, 'grid', `${list[1].appid >>> 0}p.png`)))
})

test('never rewrites a shortcut file it cannot reproduce', () => {
  for (const bad of [Buffer.from('not a vdf file'), vdf([theirs]).subarray(0, 30)]) {
    assert.throws(() => applyShortcuts(bad, { a: { name: 'A', exe: '/a', dir: '/', options: '' } }, () => ''), /wasn.t touched/)
  }
})

test('desktop shortcuts carry --recomp and never replace another one', async () => {
  assert.equal(recompArg(['x', '--recomp', 'qcat_1-2']), 'qcat_1-2')
  assert.equal(recompArg(['x', '--recomp', '../evil']), null)
  assert.match(desktopFile('A\nB', { exe: '/o/s p', args: ['--recomp', 'k'] }, ''), /^Name=A B\nExec="\/o\/s p" "--recomp" "k"$/m)
  const icon = ico(Buffer.from('png'))
  assert.deepEqual([icon.readUInt16LE(2), icon.readUInt32LE(14), icon.readUInt32LE(18), icon.subarray(22).toString()], [1, 3, 22, 'png'])

  const desktop = temp(), links = new Map()
  const make = createShortcuts({
    dir: temp(), linux: false, desktop: () => desktop, applications: () => '', command: key => ({ exe: 'C:\\s.exe', args: ['--recomp', key] }), icon: async () => null,
    writeLink: (file, o) => { links.set(file, o); fs.writeFileSync(file, ''); return true }, readLink: file => links.get(file) ?? null,
  })
  const first = await make({ key: 'qcat_1', name: 'A: Port' })
  assert.equal(path.basename(first), 'A Port.lnk')
  assert.equal(links.get(first).args, '--recomp qcat_1')
  assert.equal(await make({ key: 'qcat_1', name: 'A: Port' }), first)
  assert.equal(path.basename(await make({ key: 'qcat_2', name: 'A Port' })), 'A Port (2).lnk')
})

test('reads mod site links and lays files out', () => {
  assert.deepEqual(parseSources({ mods: { sources: [{ sourceUrl: 'https://thunderstore.io/c/ship-of-harkinian/' }] }, modSources: [{ url: 'https://gamebanana.com/mods/games/16121' }, { url: 'http://gamebanana.com/games/1' }] }),
    { thunderstore: 'ship-of-harkinian', gamebanana: 16121 })
  assert.deepEqual(layoutFiles(['manifest.json', 'mods/a.o2r'], 'flat', 'mods', 'M', 'thunderstore'), [['mods/a.o2r', 'mods/a.o2r']])
  assert.deepEqual(layoutFiles(['Cool/a.txt', 'Cool/b/c.bin'], 'folderPerMod', 'mods', 'My Mod', 'gamebanana'), [['Cool/a.txt', 'mods/My Mod/a.txt'], ['Cool/b/c.bin', 'mods/My Mod/b/c.bin']])
  assert.throws(() => layoutFiles(['../x'], 'flat', 'mods', 'M', 'gamebanana'), /unsafe/)
})

test('installs, switches and removes a mod, touching only its own files', async () => {
  const app = temp(), dir = temp()
  write(path.join(app, 'mods', 'mine.o2r'), 'the user\'s own')
  let version = 'v1'
  const bytes = () => Buffer.from(version)
  const fetcher = async url => String(url).includes('/dl/') ? new Response(bytes()) : Response.json({
    _idRow: 7, _sName: 'Mod', _aGame: { _idRow: 5 }, _sVersion: version,
    _aFiles: ['hd', 'sd'].map((n, i) => ({ _idRow: `${i}${version}`, _sFile: `${n}_${version}.o2r`, _nFilesize: bytes().length, _sDownloadUrl: 'https://gamebanana.com/dl/1', _sMd5Checksum: createHash('md5').update(bytes()).digest('hex') })),
  })
  const entry = { key: 'k', name: 'App', installed: { dir: app }, app: { launcher: { mods: { path: 'mods' }, modSources: [{ url: 'https://gamebanana.com/games/5' }] } } }
  const { methods } = createMods({ dir, fs, files: createFiles(fs, path.join(dir, 'manifests'), () => false), headers: {}, need: () => entry, idle() {}, lock: () => () => {}, changed() {}, extract: async () => 'no', fetcher })
  const there = name => fs.existsSync(path.join(app, 'mods', name))

  const asked = await methods.installMod('k', 'gamebanana', '7')
  assert.equal(asked.reason, 'choose')
  assert.deepEqual(await methods.installMod('k', 'gamebanana', '7', '0v1'), { ok: true })
  assert.ok(there('hd_v1.o2r'))
  await methods.toggleMod('k', 'gamebanana', '7', false)
  assert.ok(!there('hd_v1.o2r') && there('mine.o2r'))
  await methods.toggleMod('k', 'gamebanana', '7', true)
  version = 'v2'
  assert.equal((await methods.checkMods('k'))[0].update, 'v2')
  assert.deepEqual(await methods.installMod('k', 'gamebanana', '7'), { ok: true }) // the same choice again
  assert.ok(there('hd_v2.o2r') && !there('hd_v1.o2r'))
  write(path.join(app, 'mods', 'hd_v2.o2r'), 'changed by the user')
  await methods.removeMod('k', 'gamebanana', '7')
  assert.ok(there('hd_v2.o2r') && there('mine.o2r'))
  assert.deepEqual(entry.mods, [])

  write(path.join(app, 'mods', 'sd_v2.o2r'), 'taken')
  assert.match((await methods.installMod('k', 'gamebanana', '7', '1v2')).message, /already there/)
})

// One mod on a fake GameBanana; "extract" unpacks an archive into what `inside` says it holds.
function modApp({ name = 'm.zip', files = { 'mods/cfg.ini': 'default', 'mods/sub/a.bin': 'v' }, inside } = {}) {
  const dir = temp(), entry = { key: 'k', name: 'App', installed: { dir: temp() }, app: { launcher: { mods: { path: 'mods' }, modSources: [{ url: 'https://gamebanana.com/games/5' }] } } }
  let version = 'v1', running = false, locked = 0
  const fetcher = async url => String(url).includes('/dl/') ? new Response('zip') : Response.json({
    _idRow: 7, _sName: 'Mod', _aGame: { _idRow: 5 }, _sVersion: version, _aFiles: [{ _idRow: 1, _sFile: name, _nFilesize: 3, _sDownloadUrl: 'https://gamebanana.com/dl/1' }],
  })
  const extract = async (archive, to) => {
    for (const [rel, data] of Object.entries(inside?.(path.basename(archive)) ?? files)) write(path.join(to, rel), data === 'v' ? version : data)
    return null
  }
  const { methods } = createMods({ dir, fs, files: createFiles(fs, path.join(dir, 'manifests'), () => false), headers: {}, need: () => entry, changed() {}, extract, fetcher,
    idle() { if (running) throw new Error('Close the app first.') }, lock: () => { locked++; return () => { locked-- } } })
  const file = rel => path.join(entry.installed.dir, rel)
  const read = rel => { try { return fs.readFileSync(file(rel), 'utf8') } catch { return null } }
  const install = async () => assert.deepEqual(await methods.installMod('k', 'gamebanana', '7'), { ok: true })
  const toggle = on => methods.toggleMod('k', 'gamebanana', '7', on)
  const remove = () => methods.removeMod('k', 'gamebanana', '7')
  return { dir, entry, file, read, install, toggle, remove, newer: () => { version = 'v2' }, lockedNow: () => locked }
}

test('updating a switched-off mod keeps the settings the user changed', async () => {
  const m = modApp()
  await m.install()
  write(m.file('mods/cfg.ini'), 'mine')
  await m.toggle(false)
  m.newer()
  await m.install()
  assert.equal(m.read('mods/sub/a.bin'), null)
  await m.toggle(true)
  assert.deepEqual([m.read('mods/cfg.ini'), m.read('mods/sub/a.bin')], ['mine', 'v2'])
})

test('a moved app: update and removal work in the new folder', async () => {
  const m = modApp()
  await m.install()
  const to = path.join(temp(), 'moved')
  fs.renameSync(m.entry.installed.dir, to)
  m.entry.installed.dir = to
  m.newer()
  await m.install()
  assert.equal(m.read('mods/sub/a.bin'), 'v2')
  await m.remove()
  assert.equal(m.read('mods/sub/a.bin'), null)
  assert.equal(m.lockedNow(), 0)
})

test('removal keeps changed files, on or off, and a reinstall takes them back', async () => {
  for (const off of [false, true]) {
    const m = modApp()
    await m.install()
    write(m.file('mods/cfg.ini'), 'mine')
    if (off) await m.toggle(false)
    await m.remove()
    assert.deepEqual(m.entry.mods, [])
    assert.equal(m.read('mods/sub/a.bin'), null)
    await m.install()
    assert.deepEqual([m.read('mods/cfg.ini'), m.read('mods/sub/a.bin')], ['mine', 'v1'])
  }
})

test('a cut-off switch-off loses nothing on the next one', async () => {
  const m = modApp()
  await m.install()
  const aside = path.join(m.dir, 'mods-off', 'k', 'gamebanana-7', 'mods', 'cfg.ini')
  write(aside, 'default')
  fs.rmSync(m.file('mods/cfg.ini'))
  await m.toggle(false)
  assert.equal(fs.readFileSync(aside, 'utf8'), 'default')
  await m.toggle(true)
  assert.equal(m.read('mods/cfg.ini'), 'default')
})

test('switching off never follows a junction out of the app', async () => {
  const m = modApp()
  await m.install()
  const outside = temp()
  write(path.join(outside, 'a.bin'), 'not ours')
  fs.rmSync(m.file('mods/sub'), { recursive: true })
  fs.symlinkSync(outside, m.file('mods/sub'), 'junction')
  await assert.rejects(m.toggle(false), /goes through a link/)
  assert.equal(fs.readFileSync(path.join(outside, 'a.bin'), 'utf8'), 'not ours')
})

test('unpacks a .tar inside a .tar.gz mod', async () => {
  const m = modApp({ name: 'm.tar.gz', inside: archive => archive === 'm.tar.gz' ? { 'm.tar': 'tar' } : { 'x.o2r': 'data' } })
  await m.install()
  assert.deepEqual([m.read('mods/x.o2r'), m.read('mods/m.tar')], ['data', null])
})

test('Steam removal reaches other accounts, and backups are pruned per account', async () => {
  const root = temp(), dir = temp()
  const file = id => path.join(root, 'userdata', id, 'config', 'shortcuts.vdf')
  const login = id => write(path.join(root, 'config', 'loginusers.vdf'), `"users" { "${76561197960265728n + BigInt(id)}" { "MostRecent" "1" } }`)
  write(file('999'), vdf([theirs]))
  write(file('111'), 'not readable, and nothing of ours')
  const backups = path.join(dir, 'backups', 'steam')
  for (let i = 0; i < 10; i++) write(path.join(backups, `111-${i}.vdf`), 'x')
  const entry = { key: 'k1', name: 'A', installed: {} }
  const steam = createSteamAdd({ dir, linux: false, steamDir: () => root, running: async () => false, need: () => entry, changed() {}, program: () => '', launchArgs: () => ({ env: {}, args: [] }), command: () => ({ exe: 'C:\\s.exe', args: [] }), pictures: async () => ({}) })
  login('999')
  await steam.methods.steamAdd(['k1'], 'launcher')
  assert.equal(fs.readdirSync(backups).filter(f => f.startsWith('999-')).length, 1) // not pruned away by the other account's
  write(path.join(root, 'userdata', '222', 'config', 'shortcuts.vdf'), vdf([theirs]))
  login('222')
  await steam.methods.steamRemove(['k1'])
  assert.deepEqual(fs.readFileSync(file('999')), vdf([theirs]))
})

test('Linux launch options are single-quoted', () => {
  assert.equal(quote('/a/b-1.AppImage', true), '/a/b-1.AppImage')
  assert.equal(quote("/My (x) & $HOME;/o'k", true), `'/My (x) & $HOME;/o'\\''k'`)
  assert.equal(quote('C:\\a b', false), '"C:\\a b"')
})

test('a restore that cannot be undone yet stays pending', () => {
  const dir = temp(), saves = createSaves(dir), gone = path.join(temp(), 'gone', 'save')
  assert.equal(saves.settle('k'), true)
  const journal = write(path.join(dir, 'k', 'restore.journal'), JSON.stringify({ target: gone, tmp: gone + '.tmp', old: gone + '.old', sha256: '' }) + '\n')
  assert.equal(saves.settle('k'), false)
  fs.mkdirSync(path.dirname(gone))
  assert.equal(saves.settle('k'), true)
  assert.ok(!fs.existsSync(journal))
})

test('a windowless copy waits for everything, and the second copy until the app closed', async () => {
  const opens = createTracker()
  let done = 0, later
  opens.add(new Promise(r => setTimeout(r, 10)).then(() => { done++; later = opens.add(new Promise(r => setTimeout(r, 10)).then(() => done++)) }))
  await opens.idle()
  assert.equal(done, 2)

  const dir = temp(), file = path.join(dir, '1-2')
  writeHandover(dir, '../x', 1)
  assert.deepEqual(fs.readdirSync(dir), [])
  writeHandover(dir, '1-2', process.pid)
  let over = false
  const waiting = waitForHandover(file, 1000, 5).then(() => { over = true })
  await new Promise(r => setTimeout(r, 30))
  assert.equal(over, false)
  writeHandover(dir, '1-2', 0)
  await waiting
  await waitForHandover(path.join(dir, '3-4'), 20, 5) // never answered
})

test('the default Proton or Wine applies when an app has none', () => {
  const all = [{ path: 'a' }, { path: 'b' }, { path: 'c' }]
  assert.deepEqual([pickRunner(all), pickRunner(all, 'c', 'b'), pickRunner(all, undefined, 'b'), pickRunner(all, 'gone', null)], ['a', 'c', 'b', 'a'])
})
