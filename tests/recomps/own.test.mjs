import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import './ts-resolve.mjs'
const { createFiles } = await import('../../electron/recomps/files.ts')
const { openInstaller, soleInstaller } = await import('../../electron/recomps/installers.ts')
const { pickAsset, sourceReasons } = await import('../../electron/recomps/logic.ts')
const { createOwn } = await import('../../electron/recomps/own.ts')
const { exitNotice } = await import('../../electron/recomps/portfile.ts')
const { createSetupWire } = await import('../../electron/recomps/setup-wire.ts')
const { createStore } = await import('../../electron/recomps/store.ts')

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-'))
const write = (file, data = 'x') => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); return file }
const computer = { os: 'windows', arch: 'x64' }

function world(choose = async () => null) {
  const dir = temp(), apps = temp(), other = temp()
  const store = createStore(dir, apps)
  store.settings.extraAppsDirs = [other]
  const files = createFiles(fs, path.join(dir, 'manifests'), () => false)
  const need = key => store.get(key)
  const own = createOwn({
    fs, store, files, computer, choose, need, changed() {}, view: e => e, isRunning: () => false,
    installer: { busy: () => false, lock: () => () => {}, choices: () => ({ pre: false }), install: async () => {} },
  })
  return { dir, apps, other, store, files, own, m: own.methods }
}

test('a source needs a yes unless it was confirmed and the host gives a checksum', () => {
  const checked = { checksum: 'sha256:' + 'a'.repeat(64) }
  assert.equal(sourceReasons(false, checked).length, 1)
  assert.equal(sourceReasons(true, checked).length, 0)
  assert.equal(sourceReasons(true, {}).length, 2)
})

test('exit notices', () => {
  assert.equal(exitNotice('A', 0, 10, {}), null)
  assert.match(exitNotice('A', 5, 10, {}), /stopped right after starting \(code 5\)/)
  assert.equal(exitNotice('A', 5, 60_000, {}), null)
  assert.equal(exitNotice('A', 5, 60_000, { 5: 'Update your driver.' }), 'Update your driver.')
  assert.equal(exitNotice('A', 1, 10, { 1: 'ok' }), null)
})

test('installers: a plain build is preferred, and only a real program is accepted', async () => {
  const asset = filename => ({ id: filename, filename, os: 'windows', architecture: 'x64', size: 1, url: 'https://x/' + filename, format: '' })
  const release = { assets: [asset('a-setup.exe'), asset('a.zip')] }
  assert.equal(pickAsset(release, undefined, computer).asset.filename, 'a.zip')
  assert.equal(pickAsset({ assets: [asset('a.msi')] }, undefined, computer).asset.filename, 'a.msi')
  assert.equal(soleInstaller(['readme.txt', 'Game-Setup.exe']), 'Game-Setup.exe')
  assert.equal(soleInstaller(['game.exe', 'setup.exe']), null)
  const run = async (made, ok = true) => {
    const out = temp(), target = path.join(temp(), 't')
    write(path.join(out, 'x.msi'))
    const tree = d => ({ files: fs.readdirSync(d, { recursive: true }).filter(f => fs.statSync(path.join(d, f)).isFile()).map(f => f.replaceAll('\\', '/')) })
    return openInstaller({ fs, tree, unpack: async () => null, msi: async (_, to) => { for (const f of made) write(path.join(to, f)); return ok } }, out, target, true, 'https://p')
  }
  assert.ok((await run(['PFiles/App/app.exe', 'x.msi'])).endsWith('App'))
  await assert.rejects(run(['unins000.exe']), /only comes as an installer.*https:\/\/p/)
  await assert.rejects(run(['app.exe'], false), /installer/)
})

test('programs and folders of the user; orphans; moving between apps folders', async () => {
  const mine = write(path.join(temp(), 'tool.exe'))
  const w = world(async () => mine)
  await assert.rejects(w.m.addProgram(mine, 'Tool'), /Choose/)
  const local = await w.m.addProgram(await w.m.pickProgram(), 'Tool')
  assert.deepEqual([local.kind, local.installed.exe, w.own.missing(local)], ['local', 'tool.exe', false])
  await assert.rejects(w.m.moveApp(local.key, w.other), /can't be moved/)

  const folder = await w.m.addFolder('My Game')
  write(path.join(folder.folder, 'sub', 'game.exe'))
  write(path.join(w.apps, 'Stray', 'a.exe'))
  assert.deepEqual((await w.m.orphans()).map(o => o.name), ['Stray'])
  await assert.rejects(w.m.adoptOrphan(path.join(w.apps, 'nope'), 'N'))
  await w.m.adoptOrphan(path.join(w.apps, 'Stray'), 'Stray')

  await assert.rejects(w.m.moveApp(folder.key, temp()), /apps folders/)
  const from = folder.folder
  await w.m.moveApp(folder.key, w.other)
  const moved = w.store.get(folder.key)
  assert.equal(moved.installed.dir, path.join(w.other, 'My Game'))
  assert.ok(fs.existsSync(path.join(moved.folder, 'sub', 'game.exe')) && !fs.existsSync(from))
  fs.rmSync(moved.folder, { recursive: true })
  assert.ok(w.own.missing(moved))
})

test('easy setup: needs a file, takes a found copy, markers and several games', async () => {
  const w = world()
  const rom = randomBytes(64)
  const roms = temp(), appDir = path.join(w.apps, 'Q')
  write(path.join(roms, 'Quest.bin'), rom)
  write(path.join(roms, 'Wrong.bin'), 'no')
  write(path.join(appDir, 'q.exe'))
  w.store.settings.romFolders = [{ path: roms }]
  w.store.entries.push({
    key: 'q', kind: 'catalog', name: 'Quest', addedAt: 0, installed: { dir: appDir, exe: 'q.exe', version: '1', os: 'windows', installedAt: 0, checked: true },
    app: { slug: 'q', games: [{ title: 'Alpha' }, { title: 'Beta Story' }], launcher: { filesToAdd: ['portable.txt'], setupFiles: [{ id: 'r', label: 'Quest ROM', destination: 'base.bin', accepted: [{ algo: 'sha1', value: createHash('sha1').update(rom).digest('hex') }] }] } },
  })
  const entry = w.store.get('q')
  const wire = createSetupWire({
    fs, dir: w.dir, store: w.store, files: w.files, api: { setupFile: async () => ({ data: '{"format":1,"start":{"args":["--dir","{install}"]}}' }) },
    roots: { data: temp(), config: temp(), localData: temp() }, usual: [], need: () => entry, changed() {}, isRunning: () => false,
    programs: () => ['alpha.exe', 'beta_story.exe'],
  })
  assert.equal(await wire.launch(entry), null)
  assert.match((await wire.methods.setupUse('q', 'r', path.join(roms, 'Wrong.bin'))).message, /Wrong version/)
  const [found] = await wire.methods.setupFind('q', 'r')
  assert.equal((await wire.methods.setupUse('q', 'r', found.path)).ok, true)
  assert.deepEqual(fs.readFileSync(path.join(appDir, 'base.bin')), rom)
  assert.deepEqual((await wire.launch(entry)).args, ['--dir', appDir])

  await wire.methods.setMarkers('q', ['portable.txt'])
  assert.equal(fs.readFileSync(path.join(appDir, 'portable.txt'), 'utf8'), '')
  wire.removeMarkers(entry)
  assert.ok(!fs.existsSync(path.join(appDir, 'portable.txt')))

  await wire.installed(entry, null)
  assert.deepEqual(entry.games.map(g => g.name), ['Alpha', 'Beta Story'])
  assert.equal(entry.installed.exe, null)
})
