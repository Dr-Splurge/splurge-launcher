import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createFiles } from '../../electron/recomps/files.ts'
import { createStore } from '../../electron/recomps/store.ts'
import { inSaveLocation, looksLikeUserData } from '../../electron/recomps/logic.ts'

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-'))
function write(dir, files) {
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), text)
  }
  return dir
}
const read = (dir, rel) => { try { return fs.readFileSync(path.join(dir, rel), 'utf8') } catch { return null } }

async function installed(fsImpl = fs) {
  const root = temp()
  const app = path.join(root, 'app')
  const files = createFiles(fsImpl, path.join(root, 'manifests'), looksLikeUserData)
  await files.place('k', write(path.join(root, 's1'), { 'game.exe': 'v1', 'config.ini': 'default', 'old.dll': 'old', 'data/a.bin': 'a' }), app, path.join(root, 'b1'))
  return { root, app, files }
}

test('update replaces release files and keeps the user\'s', async () => {
  const { root, app, files } = await installed()
  write(app, { 'config.ini': 'mine', 'save.sav': 'progress', 'new.dll': 'my own' })
  await files.place('k', write(path.join(root, 's2'), { 'game.exe': 'v2', 'config.ini': 'default2', 'new.dll': 'shipped' }), app, path.join(root, 'b2'))
  assert.deepEqual(['game.exe', 'config.ini', 'save.sav', 'new.dll', 'old.dll', 'data/a.bin'].map(f => read(app, f)), ['v2', 'mine', 'progress', 'my own', null, null])
  assert.ok(!fs.existsSync(path.join(app, 'data')))

  const plan = await files.plan('k')
  assert.deepEqual(plan.remove, ['game.exe'])
  assert.deepEqual(plan.keep.sort(), ['config.ini', 'new.dll', 'save.sav'])
  await files.uninstall('k')
  assert.equal(read(app, 'game.exe'), null)
  assert.equal(read(app, 'save.sav'), 'progress')
  assert.equal(files.manifest('k').dir, app)
})

test('uninstall with nothing left removes the folder', async () => {
  const { app, files } = await installed()
  await files.uninstall('k')
  assert.ok(!fs.existsSync(app))
  assert.equal(files.manifest('k'), null)
})

test('a failed update rolls back to the old version', async () => {
  let breakOn = ''
  const flaky = { ...fs, renameSync: (a, b) => { if (breakOn && a.endsWith(breakOn)) { breakOn = ''; throw Object.assign(new Error('locked'), { code: 'EBUSY' }) } fs.renameSync(a, b) } }
  const { root, app, files } = await installed(flaky)
  const before = files.manifest('k')
  breakOn = path.join('s2', 'zz.dll')
  await assert.rejects(files.place('k', write(path.join(root, 's2'), { 'game.exe': 'v2', 'zz.dll': 'z' }), app, path.join(root, 'b2')), /Close the app/)
  assert.deepEqual(['game.exe', 'old.dll', 'data/a.bin', 'zz.dll'].map(f => read(app, f)), ['v1', 'old', 'a', null])
  assert.deepEqual(files.manifest('k'), before)
  assert.deepEqual(files.backups(), [])
})

test('recover() undoes an update that was cut off', async () => {
  const { root, app, files } = await installed()
  const backup = path.join(root, 'b2')
  write(backup, { 'game.exe': 'v1' })
  write(app, { 'game.exe': 'v2', 'extra.dll': 'x' })
  fs.writeFileSync(path.join(root, 'manifests', 'k.journal'), JSON.stringify({ dir: app, backup, old: files.manifest('k'), added: ['extra.dll'], moved: ['game.exe'] }))
  files.recover()
  assert.equal(read(app, 'game.exe'), 'v1')
  assert.equal(read(app, 'extra.dll'), null)
  assert.deepEqual(files.backups(), [])
})

test('links that lead outside the download are refused', t => {
  const root = temp()
  fs.mkdirSync(path.join(root, 'in'))
  fs.mkdirSync(path.join(root, 'out'))
  try { fs.symlinkSync(path.join(root, 'out'), path.join(root, 'in', 'link'), 'junction') } catch { return t.skip('cannot make links here') }
  assert.throws(() => createFiles(fs, path.join(root, 'm'), looksLikeUserData).tree(path.join(root, 'in')), /outside/)
})

test('library survives a damaged file', () => {
  const dir = temp()
  const a = createStore(dir, '/apps')
  a.entries.push({ key: 'one', kind: 'catalog', name: 'One', addedAt: 1, running: true })
  a.save()
  a.save()
  fs.writeFileSync(path.join(dir, 'library.json'), '{broken')
  const b = createStore(dir, '/apps')
  assert.equal(b.get('one').name, 'One')
  assert.equal(b.get('one').running, undefined)
  b.save()
  assert.ok(createStore(dir, '/apps').get('one'))
  assert.equal(b.settings.maxDownloads, 3)
})

const keeps = (rel, launcher) => looksLikeUserData(rel) || inSaveLocation(rel, launcher)
const link = (target, at) => fs.symlinkSync(target, at, 'junction')

test('a new folder is never shared, and an unreadable apps folder gives up', () => {
  const root = temp()
  const files = createFiles(fs, path.join(root, 'm'), keeps)
  write(root, { 'Game-2/x': '1' })
  assert.equal(files.freeFolder(root, 'Game', [path.join(root, 'Game')]), path.join(root, 'Game-3'))
  const denied = createFiles({ ...fs, readdirSync: () => { throw Object.assign(new Error('no'), { code: 'EACCES' }) } }, path.join(root, 'm'), keeps)
  assert.throws(() => denied.freeFolder(root, 'Game', []), /can't be read/)
  assert.throws(() => files.freeFolder(root, 'Game', Array.from({ length: 100 }, (_, i) => path.join(root, i ? `Game-${i + 1}` : 'Game'))), /No free folder/)
})

test('saves the catalog names are kept on update and uninstall', async () => {
  const root = temp(), app = path.join(root, 'app')
  const files = createFiles(fs, path.join(root, 'm'), keeps)
  const launcher = { saves: { locations: [{ root: 'app', path: 'card' }] } }
  await files.place('k', write(path.join(root, 's1'), { 'card/a.bin': 'empty' }), app, path.join(root, 'b1'), launcher)
  write(app, { 'card/a.bin': 'progress' })
  await files.place('k', write(path.join(root, 's2'), { 'card/a.bin': 'empty2' }), app, path.join(root, 'b2'), launcher)
  assert.equal(read(app, 'card/a.bin'), 'progress')
  await files.uninstall('k')
  assert.equal(read(app, 'card/a.bin'), 'progress')
})

function cutOff(root, app, files) {
  const backup = path.join(root, 'bk')
  write(backup, { 'game.exe': 'v1' })
  write(app, { 'game.exe': 'v2', 'extra.dll': 'x' })
  fs.writeFileSync(path.join(root, 'manifests', 'k.journal'), JSON.stringify({ dir: app, backup, old: files.manifest('k'), added: ['extra.dll'], moved: ['game.exe'] }))
  return backup
}

test('recovery never throws, keeps its backup, and blocks a new update until done', async () => {
  let stuck = true
  const flaky = { ...fs, rmSync: (p, o) => { if (stuck && p.endsWith('extra.dll')) throw Object.assign(new Error('running'), { code: 'EPERM' }); fs.rmSync(p, o) } }
  const { root, app, files } = await installed(flaky)
  const backup = cutOff(root, app, files)
  files.recover()
  assert.deepEqual(files.backups(), [backup])
  await assert.rejects(files.place('k', write(path.join(root, 's2'), { 'game.exe': 'v3' }), app, path.join(root, 'b2')), /couldn't be undone/)
  await assert.rejects(files.uninstall('k'), /couldn't be undone/)
  stuck = false
  await files.place('k', path.join(root, 's2'), app, path.join(root, 'b3'))
  assert.equal(read(app, 'game.exe'), 'v3')
  assert.deepEqual(files.backups(), [])
})

test('recovery waits while the drive is missing', async () => {
  const { root, app, files } = await installed()
  const gone = path.join(root, 'unplugged', 'app')
  const backup = path.join(root, 'unplugged', '.staging')
  fs.writeFileSync(path.join(root, 'manifests', 'k.journal'), JSON.stringify({ dir: gone, backup, old: files.manifest('k'), added: [], moved: ['game.exe'] }))
  files.recover()
  assert.deepEqual(files.backups(), [backup])
  assert.equal(read(app, 'game.exe'), 'v1')
})

test('links: listed, never followed, never removed through', async () => {
  const { root, app, files } = await installed()
  const outside = write(path.join(root, 'outside'), { 'a.bin': 'a' })
  fs.rmSync(path.join(app, 'data'), { recursive: true })
  link(outside, path.join(app, 'data')) // the user moved a shipped folder elsewhere
  link(path.join(root, 'nowhere'), path.join(app, 'broken'))
  assert.throws(() => files.tree(app))
  assert.deepEqual(files.tree(app, true).outside.sort(), ['broken', 'data'])
  assert.ok((await files.plan('k')).keep.includes('data'))
  await files.place('k', write(path.join(root, 's2'), { 'game.exe': 'v2' }), app, path.join(root, 'b2'))
  assert.equal(read(outside, 'a.bin'), 'a')
  await files.uninstall('k')
  assert.equal(read(outside, 'a.bin'), 'a')
  assert.ok(fs.lstatSync(path.join(app, 'data')).isSymbolicLink())
})

test('unchanged release files and links make way for a new layout', async () => {
  const { root, app, files } = await installed()
  // data/a.bin: the folder "data" becomes a file. old.dll: a file becomes a folder.
  await files.place('k', write(path.join(root, 's2'), { 'game.exe': 'v2', data: 'now a file', 'old.dll/x': 'x' }), app, path.join(root, 'b2'))
  assert.deepEqual([read(app, 'data'), read(app, 'old.dll/x')], ['now a file', 'x'])
  // a shipped directory link becomes a real folder
  link(path.join(app, 'old.dll'), path.join(app, 'lib'))
  const manifest = files.manifest('k')
  const { createHash } = await import('node:crypto')
  manifest.files.lib = { size: fs.lstatSync(path.join(app, 'lib')).size, hash: createHash('sha256').update(fs.readlinkSync(path.join(app, 'lib'))).digest('hex') }
  fs.writeFileSync(path.join(root, 'manifests', 'k.json'), JSON.stringify(manifest))
  await files.place('k', write(path.join(root, 's3'), { 'lib/y': 'y', 'old.dll/x': 'x' }), app, path.join(root, 'b3'))
  assert.ok(!fs.lstatSync(path.join(app, 'lib')).isSymbolicLink())
  assert.deepEqual([read(app, 'lib/y'), read(app, 'old.dll/x')], ['y', 'x'])
})

test('a changed or user file still blocks the new layout', async () => {
  const { root, app, files } = await installed()
  write(app, { 'data/mine.txt': 'mine' })
  await assert.rejects(files.place('k', write(path.join(root, 's2'), { data: 'file' }), app, path.join(root, 'b2')), /in the way/)
  assert.equal(read(app, 'data/mine.txt'), 'mine')
})

test('keys that differ only in case are spotted', () => {
  const store = createStore(temp(), '/apps')
  store.entries.push({ key: 'qcat_AB', kind: 'catalog', name: 'A', addedAt: 1 })
  assert.ok(store.clash('qcat_ab') && !store.clash('qcat_AB'))
})

test('uninstall plan reads only files whose size or time differ from the install', async () => {
  const { app, files } = await installed()
  const ini = path.join(app, 'config.ini')
  const { mtime } = files.manifest('k').files['config.ini']
  const stamp = fs.statSync(ini).mtime
  fs.writeFileSync(ini, 'DEFAULT') // same size
  assert.ok((await files.plan('k')).keep.includes('config.ini'))
  fs.utimesSync(ini, stamp, stamp)
  assert.equal(typeof mtime, 'number')
  fs.writeFileSync(ini, 'default') // as installed, but newer: read and found unchanged
  assert.ok((await files.plan('k')).remove.includes('config.ini'))
})
