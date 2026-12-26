// Fake game files only: random bytes with matching fingerprints.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { crc32 } from 'node:zlib'
import './ts-resolve.mjs'
const { checkFile, createHashCache, findRoms } = await import('../../electron/recomps/roms.ts')
const { applySetup, setupStatus } = await import('../../electron/recomps/setup.ts')
const { createTokens } = await import('../../electron/recomps/tokens.ts')
const { exitMessage, fillPlaceholders, parsePortFile } = await import('../../electron/recomps/portfile.ts')

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-'))
const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); return file }
const sha1 = b => createHash('sha1').update(b).digest('hex')
// A fake N64 image, and the same one in the other byte orders.
const z64 = Buffer.concat([Buffer.from('80371240', 'hex'), randomBytes(4092)])
const v64 = Buffer.from(z64).swap16()
const n64 = Buffer.from(z64).swap32()
const spec = { id: 'rom', label: 'Fake Quest ROM', extensions: ['z64'], destination: 'baserom.z64', accepted: [{ algo: 'sha1', value: sha1(z64), label: 'USA 1.0' }] }

test('finds the right copy in any byte order and ranks the retail name', async () => {
  const dir = temp()
  write(path.join(dir, 'n64', 'Fake Quest (USA).v64'), v64)
  write(path.join(dir, 'n64', 'deep', 'Fake Quest (USA).n64'), n64)
  write(path.join(dir, 'Fake Quest 2 (USA).z64'), Buffer.concat([z64, z64]))
  const cache = createHashCache(path.join(temp(), 'h.json'))
  const found = await findRoms(spec, [{ path: dir }], { title: 'Fake Quest', cache })
  assert.deepEqual(found.map(c => [path.extname(c.path), c.match, c.label]), [['.v64', 'exact', 'USA 1.0'], ['.n64', 'exact', 'USA 1.0']])
  const loose = await findRoms({ ...spec, accepted: [] }, [{ path: dir }], { title: 'Fake Quest' })
  assert.ok(!loose.some(c => c.path.includes('Quest 2')))
  await assert.rejects(findRoms(spec, [{ path: dir }], { signal: AbortSignal.abort() }))
})

test('says why a file is wrong; crc32 confirms but never refuses', async () => {
  const dir = temp()
  const other = Buffer.from(z64); other[100] ^= 1
  const eu = write(path.join(dir, 'Fake Quest (Europe).z64'), other)
  const us = write(path.join(dir, 'Fake Quest (USA).z64'), other)
  assert.match((await checkFile(spec, eu)).message, /Wrong region/)
  assert.match((await checkFile(spec, us)).message, /Wrong version/)
  assert.match((await checkFile(spec, write(path.join(dir, 'a.iso'), 'x'))).message, /Wrong type/)
  assert.match((await checkFile(spec, write(path.join(dir, 'junk.z64'), 'junkjunk'))).message, /N64/)
  const crc = { ...spec, accepted: [], crc32: [{ value: crc32(z64).toString(16).padStart(8, '0') }] }
  assert.equal((await checkFile(crc, write(path.join(dir, 'ok.z64'), z64))).match, 'exact')
  assert.equal((await checkFile(crc, us)).match, 'likely')
})

test('folders by contents, zipped copies through the unpacker', async () => {
  const dir = temp()
  write(path.join(dir, 'Disc Game', 'data', 'default.xbe'), 'x')
  const folder = { id: 'f', label: 'Disc Game', kind: 'folder', contains: ['Data/default.xbe'], accepted: [] }
  assert.equal((await findRoms(folder, [{ path: dir }]))[0].path, path.join(dir, 'Disc Game'))
  assert.match((await checkFile(folder, dir)).message, /missing/)
  const zip = write(path.join(dir, 'Fake Quest.zip'), 'pretend')
  const unpack = async (_, to) => { write(path.join(to, 'inner.v64'), v64); return null }
  assert.equal((await checkFile(spec, zip, { unpack, tmp: temp() })).match, 'exact')
})

test('places copies safely and builds the start options', async () => {
  const mine = temp(), app = temp(), data = temp()
  const original = write(path.join(mine, 'quest.v64'), v64)
  const disk = write(path.join(mine, 'disk.bin'), 'disk')
  write(path.join(app, 'baserom.z64'), 'older')
  const launcher = { setupFiles: [
    spec,
    { id: 'disk', label: 'Disk', destination: 'sub/disk.bin', root: 'data', flag: '--disc=', accepted: [] },
    { id: 'pos', label: 'P', positional: true, env: 'GAME_FILE', accepted: [] },
    { id: 'out', label: 'O', destination: '../x', accepted: [] },
    { id: 'env', label: 'E', env: 'LD_PRELOAD', accepted: [] },
  ] }
  const chosen = { rom: { path: original }, disk: { path: disk }, pos: { path: disk }, out: { path: disk }, env: { path: disk } }
  const roots = { app, data, config: temp(), localData: temp() }
  const r = await applySetup(launcher, chosen, { roots, replace: '*' })
  assert.deepEqual(fs.readFileSync(path.join(app, 'baserom.z64')), z64)
  assert.equal(fs.readFileSync(path.join(app, 'baserom.z64.bak'), 'utf8'), 'older')
  assert.deepEqual(fs.readFileSync(original), v64)
  assert.deepEqual(r.args, [disk, `--disc=${path.join(data, 'sub', 'disk.bin')}`])
  assert.deepEqual([r.env, r.problems.map(p => p.id)], [{ GAME_FILE: disk }, ['out', 'env']])
  write(path.join(app, 'baserom.z64'), 'changed by the app')
  await applySetup(launcher, chosen, { roots })
  assert.equal(fs.readFileSync(path.join(app, 'baserom.z64'), 'utf8'), 'changed by the app')
  await applySetup(launcher, { disk: chosen.disk }, { roots, replace: 'disk' })
  assert.ok(fs.statSync(path.join(data, 'sub', 'disk.bin')).ino !== fs.statSync(disk).ino)
  assert.ok(!fs.existsSync(path.join(app, 'baserom.z64.bak1')))
  assert.ok(!fs.existsSync(path.join(data, 'sub', 'disk.bin.bak')))
  assert.deepEqual(setupStatus(launcher, { rom: { skipped: true } }).slots.slice(0, 2).map(s => s.state), ['skipped', 'missing'])
})

test('tokens are stored encrypted and refused without a keyring', () => {
  const file = path.join(temp(), 'recomps', 'tokens.json')
  const safe = { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'kwallet', encryptString: s => Buffer.from(s).reverse(), decryptString: b => Buffer.from(b).reverse().toString() }
  const t = createTokens(file, safe, 'linux')
  t.set('GitHub.com', 'ghp_abc')
  assert.deepEqual([t.hosts(), t.get('github.com')], [['github.com'], 'ghp_abc'])
  assert.ok(!fs.readFileSync(file, 'utf8').includes('ghp_abc'))
  t.set('github.com', null)
  assert.deepEqual(t.hosts(), [])
  const weak = createTokens(file, { ...safe, getSelectedStorageBackend: () => 'basic_text' }, 'linux')
  assert.throws(() => weak.set('github.com', 'x'), /keyring/)
})

test('port setup file: data only, strict, unknown fields ignored', () => {
  const p = parsePortFile(JSON.stringify({
    format: 1, extra: true,
    start: { program: ['Game.exe'], args: ['--rom', '{input:game}', '{data}/x'], env: { A: '1', PATH: 'no' } },
    exit_codes: { 3: 'Update your graphics driver.', 1: 'ok' },
    inputs: [{ id: 'game', label: 'Disc', formats: [{ type: 'file', extensions: ['.iso'] }] }],
    prepare: { program: ['tools/build.exe'], args: ['{input:game}'] },
  }))
  assert.deepEqual([p.env, exitMessage(p, 3), exitMessage(p, 1), exitMessage(p, 2), p.inputs[0].extensions], [{ A: '1' }, 'Update your graphics driver.', null, undefined, ['iso']])
  assert.match(p.setupStep.description, /tools\/build\.exe/)
  assert.deepEqual(fillPlaceholders(p.args, {}, { game: 'G' }), ['--rom', 'G'])
  for (const bad of ['{', '{"format":2}', '{"format":1,"start":{"program":["../a"]}}', '{"format":1,"start":{"args":[1]}}']) assert.throws(() => parsePortFile(bad), /isn't valid/)
})
