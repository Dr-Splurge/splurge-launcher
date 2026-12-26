import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import './ts-resolve.mjs'

const E = await import('../../electron/recomps/elevate.ts')
const I = await import('../../electron/recomps/installer-run.ts')
const L = await import('../../electron/recomps/logic.ts')
const P = await import('../../electron/recomps/portsettings.ts')
const { createBrowse } = await import('../../electron/recomps/browse.ts')
const { createCache } = await import('../../electron/recomps/net.ts')
const { createMusic } = await import('../../electron/recomps/media.ts')
const { createStore } = await import('../../electron/recomps/store.ts')
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-'))
const write = (file, data = 'x') => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); return file }
const windows = { skip: process.platform !== 'win32' }

test('command lines: quoting, and what a .bat cannot be given', () => {
  assert.equal(E.winArg('-a'), '-a')
  assert.equal(E.winArg('a b'), '"a b"')
  assert.equal(E.winArg('a"b'), '"a\\"b"')
  assert.equal(E.winArg('C:\\x y\\'), '"C:\\x y\\\\"')
  assert.throws(() => E.winArg('a\nb'))
  assert.equal(E.batchLine('C:\\A & B\\run.bat', ['a b']), '""C:\\A & B\\run.bat" "a b""')
  for (const bad of ['%PATH%', 'a"&calc', 'a&calc', 'a|b', '>x', '!x!', 'a\r\nb']) assert.throws(() => E.batchLine('C:\\r.bat', [bad]), /safely/, bad)
  assert.throws(() => E.batchLine('C:\\100%\\r.bat', []), /safely/)
  // Nothing from the program or its options is part of the script.
  const c = E.elevation("C:\\x'; calc\\g.exe", ["'; calc; '"])
  assert.ok(!c.args.join(' ').includes('calc') && c.args.join(' ').includes("Verb = 'RunAs'"))
})

test('a .bat runs with its options as they are', windows, () => {
  const file = write(path.join(temp(), 'A & (B)', 'run.bat'), '@echo off\r\necho %1 %2\r\n')
  const c = E.batchCommand(file, ['one two', 'x'])
  const r = spawnSync(c.command, c.args, { windowsVerbatimArguments: true, encoding: 'utf8' })
  assert.equal(r.stdout.trim(), '"one two" "x"')
})

// The elevation script itself, without asking for rights.
test('the start script passes a program and its options through unchanged', windows, () => {
  const dir = path.join(temp(), '[a] b')
  const out = path.join(dir, 'out.json')
  const script = write(path.join(dir, 'args.js'), `require('fs').writeFileSync(${JSON.stringify(out)}, JSON.stringify(process.argv.slice(2)))`)
  const args = [script, 'a b', 'q"uote', '$(calc)', "';x", 'end\\']
  const c = E.elevation(process.execPath, args, true)
  const r = spawnSync(c.command, [...c.args.slice(0, -1), E.ELEVATE.replace("Verb = 'RunAs'; ", '')], { env: { ...process.env, ...c.env }, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(JSON.parse(fs.readFileSync(out, 'utf8')), args.slice(1))
})

const REG = `
HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Old
    DisplayName    REG_SZ    Old Thing

HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Hidden
    DisplayName    REG_SZ    Part
    SystemComponent    REG_DWORD    0x1

HKEY_CURRENT_USER\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Game_is1
    DisplayName    REG_SZ    My Game
    InstallLocation    REG_SZ    C:\\Games\\My Game\\
    DisplayIcon    REG_SZ    "C:\\Games\\My Game\\game.exe",0
`

test('the list of installed programs, read', () => {
  const all = I.parseUninstall(REG.replaceAll('\n', '\r\n'))
  assert.deepEqual(all.map(a => a.name), ['Old Thing', 'My Game'])
  assert.equal(all[1].location, 'C:\\Games\\My Game\\')
  assert.equal(I.programOf(all[1].icon), 'C:\\Games\\My Game\\game.exe')
  assert.equal(I.programOf('C:\\G\\unins000.exe'), undefined)
  assert.equal(I.programOf('relative.exe'), undefined)
})

test('installer: held, run only when asked, and only a suggested program is accepted', windows, async () => {
  const appsDir = temp(), installed = path.join(temp(), 'PF', 'My Game')
  const program = write(path.join(installed, 'game.exe'))
  write(path.join(installed, 'unins000.exe'))
  const entry = { key: 'k', kind: 'catalog', name: 'My Game', addedAt: 0 }
  let ran = 0, listed = []
  const setups = I.createInstallerRun({ fs, need: () => entry, idle: () => {}, picked: () => false, openPath: async () => '', changed: () => {},
    query: async () => listed, run: async () => { ran++; listed = [{ id: 'new', name: 'My Game', location: installed }]; return 'done' } })
  const from = path.join(temp(), 'files')
  write(path.join(from, 'setup.exe'), 'installer')
  const info = { version: '1', releaseId: 'r', releasedAt: 1, assetName: 'setup.exe', checked: true }
  await setups.hold(entry, from, 'setup.exe', appsDir, info)
  assert.equal(ran, 0)
  assert.equal(entry.installer.dir, path.join(appsDir, '.installers', 'k'))
  await assert.rejects(setups.methods.finishInstaller('k', program), /Choose/)
  const got = await setups.methods.runInstaller('k')
  assert.deepEqual(got.programs.map(p => p.path), [program])
  await setups.methods.finishInstaller('k', program)
  assert.deepEqual([entry.program, entry.installed.exe, entry.installed.version, entry.installer], [program, 'game.exe', '1', undefined])
  assert.ok(!fs.existsSync(path.join(appsDir, '.installers', 'k')))
  // Never for an update, and never a file that changed.
  write(path.join(from, 'setup.exe'), 'installer')
  await setups.hold(entry, from, 'setup.exe', appsDir, info)
  await assert.rejects(setups.methods.runInstaller('k'), /never run for an update/)
  delete entry.installed
  fs.writeFileSync(path.join(entry.installer.dir, 'setup.exe'), 'other')
  await assert.rejects(setups.methods.runInstaller('k'), /changed/)
  assert.equal(ran, 1)
})

test('the file kind chosen before is kept', () => {
  const asset = filename => ({ id: filename, filename, os: 'linux', architecture: 'x64', size: 1, url: 'https://x/' + filename, format: '' })
  const computer = { os: 'linux', arch: 'x64' }
  const release = { assets: [asset('a.tar.gz'), asset('a.AppImage')] }
  assert.equal(L.pickAsset(release, undefined, computer).asset.filename, 'a.tar.gz')
  assert.equal(L.pickAsset(release, undefined, computer, undefined, 'appimage').asset.filename, 'a.AppImage')
  assert.deepEqual([L.assetKind('a.AppImage'), L.assetKind('a.tar.xz'), L.assetKind('a.exe')], ['appimage', 'archive', 'other'])
})

test('scripts come after programs, and a lone program needs no question', () => {
  const { programs } = L.rankPrograms(['run.bat', 'bin/game.exe'])
  assert.deepEqual(programs, ['bin/game.exe', 'run.bat'])
  assert.equal(L.soleProgram(programs), 'bin/game.exe')
  assert.equal(L.soleProgram(['run.cmd']), 'run.cmd')
  assert.equal(L.soleProgram(['a.exe', 'b.exe']), null)
})

test('which setting skips a port\'s own launcher window', () => {
  const item = (label, ...choices) => ({ id: 'x', label, choices: choices.map(c => ({ label: c, set: {}, args: [] })) })
  assert.deepEqual(P.launcherChoice(item("Game's Own Launcher", 'Off', 'On')), { skip: false, show: true })
  assert.deepEqual(P.launcherChoice(item('Start screen', 'Show', 'Skip')), { skip: 'Skip', show: 'Show' })
  assert.deepEqual(P.launcherChoice(item('Start with', 'Game', 'Native launcher')), { skip: 'Game', show: 'Native launcher' })
  assert.equal(P.launcherChoice(item('Skip intro', 'Off', 'On')), undefined)
})

test('a setup file cannot write into another program\'s settings', async () => {
  const install = temp(), config = temp()
  const gitconfig = write(path.join(config, 'git', 'config'), '[core]\n')
  const file = (names, at) => JSON.stringify({ format: 1, name: names, config: [{ id: 'main', format: 'ini', file: [{ path: at }] }],
    settings: [{ id: 's', label: 'S', defaults: { 'core/pager': 'less' }, choices: [{ label: 'A', set: { 'core/pager': 'calc' } }, { label: 'B', set: { 'core/pager': 'less' } }] }] })
  const e = { key: 'k', kind: 'catalog', app: { slug: 'a' }, installed: { dir: install } }
  for (const [at, names] of [['{config}/git/config', ['Digital Dreams']], ['{config}/git/x.ini', ['Digital Dreams']], ['{config}/Digital Dreams/run.fish', ['Digital Dreams']]]) {
    const ports = P.createPortSettings({ need: () => e, idle: () => {}, setupText: async () => file('git', at), dirs: () => ({ install, data: temp(), config, local: temp() }), names: () => names, changed: () => {} })
    await assert.rejects(ports.methods.setPortSetting('k', 's', 'A'), /may write/, at)
  }
  assert.equal(fs.readFileSync(gitconfig, 'utf8'), '[core]\n')
})

test('comments in an empty object stay; a TOML table is not made twice', () => {
  const text = '{\n  // keep me\n}\n'
  assert.match(P.writeValue(text, 'json', 'a', '1'), /"a": 1[\s\S]*keep me/)
  assert.throws(() => P.writeValue('a.b = 1\n', 'toml', 'a/c', '2'))
  assert.throws(() => P.writeValue('[[a]]\nb = 1\n', 'toml', 'a/c', '2'))
})

test('the folder browser never takes a network path', () => {
  const browse = createBrowse({ existsSync: () => { throw new Error('touched') } }, { win: true, home: 'C:\\' })
  assert.throws(() => browse.pick('\\\\server\\share\\x.exe'), /can't be found/)
})

test('a saved copy can be shown before the fresh one', async () => {
  let n = 0
  const cache = createCache(temp(), {}, async () => new Response(JSON.stringify({ n: ++n })))
  await cache('https://x/a', 0)
  await new Promise(r => setTimeout(r, 5))
  assert.deepEqual(await cache('https://x/a', 0, true), { data: { n: 1 }, stale: false, old: true })
  assert.deepEqual(await cache('https://x/a', 0), { data: { n: 2 }, stale: false })
})

test('music folders are playlists; new settings start off', async () => {
  const dir = temp()
  write(path.join(dir, 'a.mp3'))
  write(path.join(dir, 'Calm', 'b.mp3'))
  assert.deepEqual((await createMusic(() => dir).list()).map(t => [t.name, t.folder]).sort(), [['a', undefined], ['b', 'Calm']])
  const s = createStore(temp(), 'x').settings
  assert.deepEqual([s.consoleFolders, s.ignoredOrphans], ['off', []])
})

test('a cropped picture: only PNG or JPEG data, within the limit', async () => {
  const { pictureData } = await import('../../electron/recomps/checks.ts')
  assert.equal(pictureData('data:image/png;base64,aGk=', 10).toString(), 'hi')
  for (const bad of ['data:image/svg+xml;base64,aGk=', 'https://x/a.png', 'data:image/jpeg;base64,a b']) assert.throws(() => pictureData(bad, 100), /can't be used/, bad)
  assert.throws(() => pictureData('data:image/png;base64,' + 'A'.repeat(40), 20), /too big/)
})
