import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import './ts-resolve.mjs'
const { allowed, createSaves, places, suggest } = await import('../../electron/recomps/saves.ts')

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-'))
const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); return file }
const read = file => { try { return fs.readFileSync(file, 'utf8') } catch { return null } }
const sha = data => createHash('sha256').update(data).digest('hex')

// One fake computer: its own home, app folder and backup folder.
function computer(sync = null, over = {}, limits) {
  const root = temp()
  const app = path.join(root, 'apps', 'game')
  const documents = path.join(root, 'home', 'Documents')
  fs.mkdirSync(app, { recursive: true })
  fs.mkdirSync(documents, { recursive: true })
  const ctx = {
    key: 'k', version: '1.0', os: 'windows', roots: { app, documents, home: path.join(root, 'home') },
    shared: [path.join(root, 'home'), documents, path.join(root, 'apps')], banned: [path.join(root, 'userdata')],
    locations: [{ root: 'app', path: 'saves' }], user: [], release: {}, keep: 10, syncDir: sync, ...over,
  }
  const saves = createSaves(path.join(root, 'backups'), limits)
  const save = (name, data) => write(path.join(app, 'saves', name), data)
  const got = name => read(path.join(app, 'saves', name))
  return { root, app, documents, ctx, saves, save, got }
}
const syncFolder = c => path.join(c.ctx.syncDir, 'Splurge Recomps', 'k')

test('backs up, skips unchanged, restores, keeps newer files', async () => {
  const c = computer()
  c.save('one.sav', 'first')
  c.save('deep/two.sav', 'x'.repeat(5000))
  const first = (await c.saves.backup(c.ctx, 'manual')).made
  assert.equal(first.files, 2)
  assert.equal((await c.saves.backup(c.ctx, 'played')).made, null)
  c.save('one.sav', 'changed')
  c.save('three.sav', 'new')
  const r = await c.saves.restore(c.ctx, first.id)
  assert.equal(r.replaced, 1)
  assert.match(r.warning, /1 newer file that isn't in this backup was left/)
  assert.equal(c.got('one.sav'), 'first')
  assert.equal(c.got('three.sav'), 'new')
  assert.equal(c.saves.backups(c.ctx)[0].why, 'restore')
  assert.deepEqual(fs.readdirSync(path.join(c.app, 'saves')).filter(n => n.includes('splurge')), [])
})

test('leaves out programs, secrets, release files and what is over the limits', async () => {
  const c = computer(null, { locations: [{ root: 'app', path: '' }] }, { file: 100, place: 150, count: 2 })
  for (const n of ['run.exe', 'a.DLL', 's.sh', '.ssh/id_rsa', 'wallets/w.dat']) write(path.join(c.app, n), 'x')
  write(path.join(c.app, 'noext'), '#!/bin/sh')
  write(path.join(c.app, 'data.bin'), 'shipped')
  c.ctx.release = { 'data.bin': { size: 7, hash: sha('shipped') } }
  write(path.join(c.app, 'big.sav'), 'x'.repeat(101))
  for (const n of ['s1', 's2', 's3']) write(path.join(c.app, n), n)
  const r = await c.saves.backup(c.ctx, 'manual')
  assert.equal(r.made.files, 2)
  assert.match(r.warning, /2 left out.*big\.sav \(too big\).*over the limit/)
})

test('shared folders are never a save place; a * matches names', () => {
  const c = computer(null, { locations: [{ root: 'documents', path: '' }, { root: 'app', path: 'slot*' }, { root: 'documents', path: '../..' }] })
  write(path.join(c.app, 'slot1', 'a'), '1')
  write(path.join(c.app, 'other', 'a'), '1')
  assert.deepEqual(places(c.ctx).map(p => p.label), ['app/slot1'])
  for (const p of [c.documents, c.ctx.roots.home, path.parse(c.root).root, path.join(c.root, 'userdata', 'x'), path.join(c.root, 'home', '.ssh')]) assert.equal(allowed(c.ctx, p), false, p)
  assert.equal(allowed(c.ctx, path.join(c.documents, 'Game')), true)
})

test('keeps only so many, manual ones longest, and never the only one', async () => {
  const c = computer(null, { keep: 3 })
  for (let i = 0; i < 6; i++) { c.save('a', `v${i}`); await c.saves.backup(c.ctx, i === 0 ? 'manual' : 'played') }
  assert.deepEqual(c.saves.backups(c.ctx).map(b => b.why), ['played', 'played', 'manual'])
  c.ctx.keep = 1
  c.save('a', 'last')
  await c.saves.backup(c.ctx, 'played')
  assert.equal(c.saves.backups(c.ctx).length, 1)
})

test('a tampered manifest or zip writes nothing', async () => {
  const c = computer()
  c.save('a', 'good')
  const { id } = (await c.saves.backup(c.ctx, 'manual')).made
  const dir = path.join(c.root, 'backups', 'k')
  const file = path.join(dir, `${id}.json`)
  const m = JSON.parse(read(file))
  c.save('a', 'mine')
  for (const name of ['../../x', '..\\x', '/etc/x', 'C:/x', 'a/../../x', 'con', 'x.']) {
    fs.writeFileSync(file, JSON.stringify({ ...m, files: [{ ...m.files[0], name }] }))
    await assert.rejects(c.saves.restore(c.ctx, id), /isn't there/, name)
  }
  // Another place label, a program name: refused per file.
  fs.writeFileSync(file, JSON.stringify(m))
  await assert.rejects(c.saves.restore(c.ctx, '../' + id), /isn't there/)
  const zip = path.join(dir, `${id}.zip`)
  const bytes = fs.readFileSync(zip)
  bytes[35] ^= 0xff
  fs.writeFileSync(zip, bytes)
  await assert.rejects(c.saves.restore(c.ctx, id), /damaged/)
  assert.equal(c.got('a'), 'mine')
})

test('restore only writes to places known here, and never programs', async () => {
  const sync = temp()
  const a = computer(sync, { locations: [{ root: 'app', path: 'saves' }, { root: 'app', path: 'extra' }] })
  a.save('a', 'A')
  write(path.join(a.app, 'extra', 'b'), 'B')
  await a.saves.push(a.ctx)
  const b = computer(sync)
  const [backup] = b.saves.backups(b.ctx)
  assert.equal(backup.from, 'sync')
  const r = await b.saves.restore(b.ctx, backup.id)
  // A place inside the app's folder is that folder here too.
  assert.equal(r.replaced, 2)
  assert.equal(read(path.join(b.app, 'extra', 'b')), 'B')

  const json = path.join(syncFolder(b), `${backup.id}.json`)
  const m = JSON.parse(read(json))
  // Renaming an entry breaks the zip match, so nothing at all is written.
  m.files[0].name = 'evil.exe'
  fs.writeFileSync(json, JSON.stringify(m))
  await assert.rejects(b.saves.restore(b.ctx, backup.id), /damaged/)
  assert.equal(b.got('evil.exe'), null)
})

test('a failed restore puts everything back', async t => {
  const c = computer()
  c.save('a', 'old a')
  c.save('b', 'old b')
  const { id } = (await c.saves.backup(c.ctx, 'manual')).made
  c.save('a', 'new a')
  c.save('b', 'new b')
  const rename = fs.renameSync
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (from.endsWith('.splurge-tmp') && path.basename(to) === 'b') throw Object.assign(new Error('busy'), { code: 'EBUSY' })
    return rename(from, to)
  })
  await assert.rejects(c.saves.restore(c.ctx, id), /put back/)
  assert.equal(c.got('a'), 'new a')
  assert.equal(c.got('b'), 'new b')
  assert.deepEqual(fs.readdirSync(path.join(c.app, 'saves')).sort(), ['a', 'b'])
})

test('two computers sync, and ask when both changed', async () => {
  const sync = temp()
  const a = computer(sync), b = computer(sync)
  a.save('s', 'one')
  assert.equal((await a.saves.sync(a.ctx)).sync, 'ours-newer')
  assert.equal((await a.saves.beforePlay(a.ctx)).differ, false)
  assert.equal((await a.saves.sync(a.ctx)).sync, 'same')
  // b has nothing yet: it takes a's.
  assert.equal((await b.saves.beforePlay(b.ctx)).differ, false)
  assert.equal(b.got('s'), 'one')
  b.save('s', 'two')
  await b.saves.push(b.ctx)
  assert.equal((await a.saves.sync(a.ctx)).sync, 'theirs-newer')
  await a.saves.beforePlay(a.ctx)
  assert.equal(a.got('s'), 'two')
  // Both change.
  a.save('s', 'from a')
  b.save('s', 'from b')
  await b.saves.push(b.ctx)
  assert.equal((await a.saves.sync(a.ctx)).sync, 'conflict')
  assert.equal((await a.saves.beforePlay(a.ctx)).differ, true)
  assert.equal(a.got('s'), 'from a')
  await a.saves.resolve(a.ctx, 'theirs')
  assert.equal(a.got('s'), 'from b')
  assert.ok(a.saves.backups(a.ctx).some(x => x.why === 'sync')) // the copy made when they differed
  a.save('s', 'a again')
  b.save('s', 'b again')
  await b.saves.push(b.ctx)
  assert.equal((await a.saves.sync(a.ctx)).sync, 'conflict')
  await a.saves.resolve(a.ctx, 'ours')
  assert.equal((await a.saves.sync(a.ctx)).sync, 'same')
  assert.equal((await b.saves.sync(b.ctx)).sync, 'theirs-newer')
})

test('ignores half-copied and conflicted files, keeps five, survives a missing folder', async () => {
  const sync = temp()
  const a = computer(sync), b = computer(sync)
  for (let i = 0; i < 7; i++) { a.save('s', `v${i}`); await a.saves.push(a.ctx) }
  const dir = syncFolder(a)
  assert.equal(fs.readdirSync(dir).length, 10)
  const ids = fs.readdirSync(dir).filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)).sort()
  // The newest is still being copied; a sync tool left a conflicted copy.
  fs.truncateSync(path.join(dir, `${ids[4]}.zip`), 10)
  fs.copyFileSync(path.join(dir, `${ids[3]}.json`), path.join(dir, `${ids[3]} (conflicted copy).json`))
  await b.saves.beforePlay(b.ctx)
  assert.equal(b.got('s'), 'v5')
  b.ctx.syncDir = path.join(sync, 'gone')
  assert.equal((await b.saves.sync(b.ctx)).sync, 'folder-missing')
  assert.equal((await b.saves.beforePlay(b.ctx)).differ, false)
  assert.equal(fs.existsSync(b.ctx.syncDir), false)
})

test('asks before taking saves from a newer version or another system', async () => {
  const sync = temp()
  const a = computer(sync, { version: 'v2.0', os: 'linux' }), b = computer(sync)
  a.save('s', 'A')
  await a.saves.push(a.ctx)
  const r = await b.saves.beforePlay(b.ctx)
  assert.equal(r.differ, true)
  assert.match(r.warning, /newer version.*Linux/)
  assert.equal(b.got('s'), null)
})

test('suggests folders written to while playing', () => {
  const c = computer(null, { locations: [] })
  const since = Date.now() - 1000
  write(path.join(c.documents, 'Fake Quest', 'config.dat'), '1')
  write(path.join(c.documents, 'Studio', 'slot.sav'), '1')
  write(path.join(c.documents, 'Unrelated', 'notes.txt'), '1')
  write(path.join(c.app, 'logs', 'x.sav'), '1')
  write(path.join(c.app, 'SaveData', 'x'), '1')
  const names = suggest(c.ctx, since, 'Fake Quest', [c.documents]).map(p => path.basename(p)).sort()
  assert.deepEqual(names, ['Fake Quest', 'SaveData', 'Studio'])
})

const manifests = dir => fs.readdirSync(dir).filter(n => /^\d.*\.json$/.test(n)).sort().map(n => [path.join(dir, n), JSON.parse(read(path.join(dir, n)))])

test('same-named picked folders stay apart, and a backup that reads back wrong is refused', async () => {
  const c = computer(null, { locations: [] })
  const one = path.join(c.root, 'one', 'save'), two = path.join(c.root, 'two', 'save')
  write(path.join(one, 'a'), '1'); write(path.join(two, 'a'), '2')
  c.ctx.user = [one, two]
  assert.deepEqual(places(c.ctx).map(p => p.label), ['picked/save', 'picked/save (2)'])
  const { id } = (await c.saves.backup(c.ctx, 'manual')).made
  write(path.join(one, 'a'), 'x'); write(path.join(two, 'a'), 'y')
  await c.saves.restore(c.ctx, id)
  assert.deepEqual([read(path.join(one, 'a')), read(path.join(two, 'a'))], ['1', '2'])

  const small = computer(null, {}, { file: 100, place: 1000, count: 1 }) // reads back at most 4 files
  small.ctx.locations = [1, 2, 3, 4, 5].map(n => ({ root: 'app', path: `s${n}` }))
  for (const l of small.ctx.locations) write(path.join(small.app, l.path), l.path)
  await assert.rejects(small.saves.backup(small.ctx, 'update'), /couldn't be read back/)
  assert.deepEqual(fs.readdirSync(path.join(small.root, 'backups', 'k')).filter(n => n !== 'computer.json'), [])
})

test('a damaged newest backup is not taken for a good copy', async () => {
  const c = computer()
  c.save('a', 'good')
  const { id } = (await c.saves.backup(c.ctx, 'manual')).made
  const zip = path.join(c.root, 'backups', 'k', `${id}.zip`)
  const bytes = fs.readFileSync(zip); bytes[35] ^= 0xff; fs.writeFileSync(zip, bytes)
  assert.ok((await c.saves.backup(c.ctx, 'update')).made)
})

test('an older or unrelated push is a conflict, and the copy made before taking it is pruned last', async () => {
  const sync = temp()
  const a = computer(sync), b = computer(sync, { keep: 2 })
  a.save('s', 'v1'); await a.saves.push(a.ctx)
  await b.saves.beforePlay(b.ctx)
  a.save('s', 'v2'); await a.saves.push(a.ctx)
  a.save('s', 'v3'); await a.saves.push(a.ctx)
  // Two pushes on, still a straight line.
  assert.equal((await b.saves.sync(b.ctx)).sync, 'theirs-newer')
  await b.saves.beforePlay(b.ctx)
  // The folder rolls back to v2: b has v3 and must be asked.
  const dir = syncFolder(a)
  const [newest] = manifests(dir).at(-1)
  fs.rmSync(newest)
  assert.equal((await b.saves.sync(b.ctx)).sync, 'conflict')
  // A push without history (an older version of the launcher) is asked about too.
  for (const [file, m] of manifests(dir)) fs.writeFileSync(file, JSON.stringify({ ...m, parents: undefined }))
  assert.equal((await b.saves.sync(b.ctx)).sync, 'conflict')

  await b.saves.resolve(b.ctx, 'theirs')
  for (const v of ['w1', 'w2', 'w3']) { b.save('s', v); await b.saves.backup(b.ctx, 'played') }
  const kept = b.saves.backups(b.ctx).filter(x => x.from === 'here')
  assert.deepEqual(kept.map(x => x.why).sort(), ['played', 'restore'])
})

test('a restore cut off half way is undone on the next start', async t => {
  const c = computer()
  c.save('a', 'old a'); c.save('b', 'old b')
  const { id } = (await c.saves.backup(c.ctx, 'manual')).made
  c.save('a', 'new a'); c.save('b', 'new b')
  const rename = fs.renameSync
  // Neither the second file nor the way back works, as if the process died there.
  const broken = t.mock.method(fs, 'renameSync', (from, to) => {
    if ((from.endsWith('.splurge-tmp') && path.basename(to) === 'b') || (from.endsWith('.splurge-old') && path.basename(to) === 'a')) throw new Error('gone')
    return rename(from, to)
  })
  await assert.rejects(c.saves.restore(c.ctx, id), /couldn't be put back.*backup made/)
  broken.mock.restore()
  assert.equal(c.got('a'), null)
  createSaves(path.join(c.root, 'backups')).recover()
  assert.deepEqual([c.got('a'), c.got('b')], ['new a', 'new b'])
  assert.deepEqual(fs.readdirSync(path.join(c.app, 'saves')).sort(), ['a', 'b'])
})

test('private files and startup folders are never a save place', () => {
  const c = computer()
  for (const p of ['.netrc', '.git-credentials', '.config/gh', '.kube', '.bashrc', 'discord/x', '.config/autostart', 'AppData/Roaming/Microsoft/Windows/Start Menu/Programs/Startup'])
    assert.equal(allowed(c.ctx, path.join(c.root, 'home', p)), false, p)
})

test('a port keeps saves in its own folder inside the launcher data', async () => {
  const c = computer(null, { locations: [] })
  const own = path.join(c.root, 'userdata', 'portdata', 'k')
  c.ctx.own = own
  assert.deepEqual(places(c.ctx), [])
  write(path.join(own, 'slot.sav'), '1')
  assert.deepEqual(places(c.ctx).map(p => p.label), ['port'])
  const { id } = (await c.saves.backup(c.ctx, 'manual')).made
  write(path.join(own, 'slot.sav'), '2')
  await c.saves.restore(c.ctx, id)
  assert.equal(read(path.join(own, 'slot.sav')), '1')
  assert.equal(allowed(c.ctx, path.join(c.root, 'userdata', 'portdata', 'other')), false)
})

test('sources sync under their address; programs of your own say sync is off', async () => {
  const sync = temp()
  const a = computer(sync, { key: 'repo-1', syncKey: 'src-x' }), b = computer(sync, { key: 'repo-2', syncKey: 'src-x' })
  a.save('s', 'A'); await a.saves.push(a.ctx)
  await b.saves.beforePlay(b.ctx)
  assert.equal(b.got('s'), 'A')
  const mine = computer(sync, { syncKey: null })
  mine.save('s', 'B')
  const r = await mine.saves.sync(mine.ctx)
  assert.equal(r.sync, 'off')
  assert.match(r.warning, /Sync is off/)
})

test('a shared manifest dated far ahead is ignored, and pushes stay visible', async () => {
  const sync = temp()
  const a = computer(sync), b = computer(sync)
  a.save('s', 'A'); await a.saves.push(a.ctx)
  const dir = syncFolder(a)
  const [[file, m]] = manifests(dir)
  for (const at of [9999999999999, 1e13]) {
    const id = `${at}-${m.computer}`.slice(0, 22)
    fs.copyFileSync(file.replace(/json$/, 'zip'), path.join(dir, `${id}.zip`))
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ ...m, id, at }))
  }
  b.save('s', 'B'); await b.saves.push(b.ctx)
  const [newest] = b.saves.backups(a.ctx).filter(x => x.from === 'here')
  assert.ok(newest.at < Date.now() + 1000)
  assert.equal((await a.saves.sync(a.ctx)).theirs.computer, b.saves.computer())
})

test('a synced place this computer has none for is named, and taken once a folder is picked', async () => {
  const sync = temp()
  const a = computer(sync)
  const far = path.join(a.documents, 'Game', 'slot')
  write(path.join(far, 's'), 'S')
  a.ctx.user = [far]
  await a.saves.push(a.ctx)
  const b = computer(sync)
  const s = await b.saves.sync(b.ctx)
  assert.equal(s.sync, 'theirs-newer') // no saves here, so never "both changed"
  assert.deepEqual(s.unknown, ['documents/Game/slot'])
  assert.match(s.warning, /"Game\/slot" in Documents/)
  await assert.rejects(b.saves.resolve(b.ctx, 'theirs'), /pick the folder/)

  const picked = path.join(b.documents, 'elsewhere')
  fs.mkdirSync(picked)
  b.ctx.user = [picked]
  b.ctx.labels = { [picked]: 'documents/Game/slot' }
  assert.deepEqual((await b.saves.beforePlay(b.ctx)).differ, false)
  assert.equal(read(path.join(picked, 's')), 'S')
  assert.equal((await b.saves.sync(b.ctx)).sync, 'same')
})
