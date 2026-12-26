import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import './ts-resolve.mjs'

const P = await import('../../electron/recomps/portsettings.ts')
const { createKept } = await import('../../electron/recomps/kept.ts')
const { createMusic, parseRange } = await import('../../electron/recomps/media.ts')
const { appFromLink } = await import('../../electron/recomps/logic.ts')
const { createStore } = await import('../../electron/recomps/store.ts')
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-'))

test('JSON: one value changes, the rest stays', () => {
  const text = '\uFEFF{\r\n\t"a": { "b": 1 },\r\n\t"mode": "Off" // why\r\n}\r\n'
  assert.equal(P.readValue(text, 'json', 'a/b'), '1')
  assert.equal(P.writeValue(text, 'json', 'mode', '"On"'), text.replace('"Off"', '"On"'))
  assert.equal(P.writeValue(text, 'json', 'new', '5'), text.replace('"Off"', '"Off",\r\n\t"new": 5'))
  assert.equal(P.writeValue('{}\n', 'json', 'x/y', '2'), '{\n  "x": { "y": 2 }\n}\n')
  assert.throws(() => P.writeValue(text, 'json', 'mode', 'nope'))
  assert.throws(() => P.writeValue('not json', 'json', 'a', '1'))
})

test('TOML and INI: sections, comments, order and line endings stay', () => {
  const toml = '# top\ntitle = "a # b"\n\n[video]\nsize = [\n  1, # one\n]\nvsync = true  # keep\n\n[[list]]\nvsync = 9\n'
  assert.equal(P.readValue(toml, 'toml', 'video/vsync'), 'true')
  assert.equal(P.writeValue(toml, 'toml', 'video/vsync', 'false'), toml.replace('true  # keep', 'false  # keep'))
  assert.equal(P.writeValue(toml, 'toml', 'title', '"c"'), toml.replace('"a # b"', '"c"'))
  assert.equal(P.writeValue(toml, 'toml', 'video/fps', '60'), toml.replace('# keep\n', '# keep\nfps = 60\n'))
  assert.equal(P.writeValue(toml, 'toml', 'audio/volume', '1'), toml + '[audio]\nvolume = 1\n')
  assert.throws(() => P.writeValue('video = { vsync = true }\n', 'toml', 'video/vsync', 'false'))
  const ini = '; c\r\n[Video]\r\nFullScreen=0\r\n'
  assert.equal(P.writeValue(ini, 'ini', 'video/fullscreen', '1'), '; c\r\n[Video]\r\nFullScreen=1\r\n')
  assert.equal(P.writeValue(ini, 'ini', 'Video/VSync', '1'), ini + 'VSync=1\r\n')
  assert.equal(P.writeValue('[A]\nx=1\n', 'ini', 'root', '2'), 'root=2\n[A]\nx=1\n')
})

const port = P.parsePortSettings(JSON.stringify({
  format: 1, name: 'My Port', start: { program: ['MyPort.exe'] }, groups: [{ id: 'G', advanced: true }],
  config: [{ format: 'json', file: [{ path: '{install}/c.json' }] }],
  settings: [
    { id: 'sw', label: 'S', group: 'G', choices: [{ label: 'Off', set: { k: '"Off"' } }, { label: 'On', set: { k: '"On"' } }], defaults: { k: '"On"' } },
    { id: 'sl', label: 'L', slider: { key: 'v', min: 0, max: 10, format: '%d' } },
    { id: 'bind', label: 'B', bindings: {} },
  ],
}))

test('port settings: kinds, current values and checks', () => {
  assert.deepEqual(port.items.map(i => i.id), ['sw', 'sl'])
  const [sw, sl] = port.items
  const s = P.describe(sw, () => '"Off"')
  assert.deepEqual([s.kind, s.value, s.initial, s.advanced], ['switch', false, true, true])
  assert.equal(P.describe(sl, () => '7').value, 7)
  assert.deepEqual(P.accept(sw, true).set, { k: '"On"' })
  assert.deepEqual(P.accept(sl, 3.4).set, { v: '3' })
  assert.throws(() => P.accept(sl, 11))
  assert.throws(() => P.accept(sw, 'On'))
  assert.equal(P.formatNumber('"%.2f"', 1), '"1.00"')
})

test('port settings files stay inside the app, its data, or its own folder', () => {
  const dirs = { install: path.resolve('/i'), data: path.resolve('/d'), config: path.resolve('/c'), local: path.resolve('/l') }
  const at = t => P.portPath(t, dirs, ['My Port', 'MyPort'])
  assert.equal(at('{local}/MyPort/g.json'), path.join(dirs.local, 'MyPort', 'g.json'))
  assert.ok(at('{install}/g.json'))
  for (const bad of ['{local}/g.json', '{config}/Discord/g.json', '{config}/Microsoft/g.json', '{install}/../g.json', '{local}/MyPort/../x', 'C:/g.json']) assert.equal(at(bad), null, bad)
})

test('setPortSetting writes the file and keeps the first original', async () => {
  const install = temp(), file = path.join(install, 'c.json')
  fs.writeFileSync(file, '{ "k": "On", "other": 1 }')
  const e = { key: 'k', kind: 'catalog', app: { slug: 's' }, installed: {} }
  const text = JSON.stringify({ format: 1, config: [{ format: 'json', file: [{ path: '{install}/c.json' }] }], settings: [{ id: 'sw', label: 'S', choices: [{ label: 'Off', set: { k: '"Off"' } }, { label: 'On', set: { k: '"On"' } }] }] })
  let running = false
  const ports = P.createPortSettings({ need: () => e, idle: () => { if (running) throw new Error('Close the app first.') }, setupText: async () => text, dirs: () => ({ install, data: temp(), config: temp(), local: temp() }), names: () => [], changed: () => {} })
  await ports.methods.setPortSetting('k', 'sw', false)
  await ports.methods.setPortSetting('k', 'sw', true)
  await ports.methods.setPortSetting('k', 'sw', false)
  assert.equal(fs.readFileSync(file, 'utf8'), '{ "k": "Off", "other": 1 }')
  assert.equal(fs.readFileSync(file + '.orig.bak', 'utf8'), '{ "k": "On", "other": 1 }')
  assert.equal((await ports.methods.portSettings('k'))[0].value, false)
  running = true
  await assert.rejects(ports.methods.setPortSetting('k', 'sw', true), /Close/)
})

test('kept downloads: taken only when the hash still matches, oldest go first', async () => {
  const appsDir = temp(), settings = { appsDir, keepDownloads: true, keepDownloadsGb: 50 }
  const kept = createKept(settings)
  const file = path.join(temp(), 'a'), sha = createHash('sha256').update('hello').digest('hex')
  fs.writeFileSync(file, 'hello')
  await kept.keep(file, sha)
  fs.rmSync(file)
  assert.equal(await kept.take(sha, file), 5)
  assert.deepEqual(kept.info(), { bytes: 5, files: 1 })
  fs.writeFileSync(path.join(appsDir, '.kept', sha), 'spoiled')
  assert.equal(await kept.take(sha, file), null)
  assert.ok(!fs.existsSync(file))
  assert.equal(kept.info().files, 0)
  fs.writeFileSync(file, 'hello')
  await kept.keep(file, sha)
  settings.keepDownloadsGb = 0
  kept.prune()
  assert.equal(kept.info().files, 0)
})

test('music: opaque ids, ranges, two folders deep', async () => {
  const dir = temp()
  fs.mkdirSync(path.join(dir, 'a/b/c'), { recursive: true })
  for (const f of ['x.wav', 'a/b/y.mp3', 'a/b/c/z.mp3', 'n.txt']) fs.writeFileSync(path.join(dir, f), '0123456789')
  const music = createMusic(() => dir)
  const found = await music.list()
  assert.deepEqual(found.map(f => f.name), ['y', 'x'])
  assert.ok(!found[0].url.includes('mp3'))
  const res = await music.serve(new Request(found[1].url, { headers: { range: 'bytes=2-4' } }))
  assert.deepEqual([res.status, res.headers.get('content-range'), await res.text()], [206, 'bytes 2-4/10', '234'])
  assert.equal((await music.serve(new Request('recomps-media://music/nope'))).status, 404)
  assert.deepEqual(parseRange('bytes=-3', 10), { start: 7, end: 9 })
  assert.equal(parseRange('bytes=20-', 10), undefined)
  assert.equal(parseRange(null, 10), null)
})

test('a pasted app address', () => {
  assert.equal(appFromLink(' https://quiverlauncher.com/apps/paper-mario-recompiled/?x=1 '), 'paper-mario-recompiled')
  assert.equal(appFromLink('https://evil.com/apps/x'), null)
  assert.equal(appFromLink('https://quiverlauncher.com/apps/../x'), null)
})

test('reset keeps folders; a damaged library says so', () => {
  const dir = temp(), store = createStore(dir, '/apps')
  assert.equal(store.recovered, null)
  Object.assign(store.settings, { appsDir: '/mine', musicDir: '/m', keepDownloads: true, keepBackups: 30, updateMode: 'auto' })
  store.reset()
  const s = store.settings
  assert.deepEqual([s.appsDir, s.musicDir, s.keepDownloads, s.keepBackups, s.updateMode], ['/mine', '/m', false, 30, 'ask'])
  store.entries.push({ key: 'a', kind: 'catalog', name: 'a', addedAt: 1 })
  store.save(); store.save()
  fs.writeFileSync(path.join(dir, 'library.json'), '{')
  assert.match(createStore(dir, '/apps').recovered, /backup/)
})

test('a port file\'s always and ensure values are set before a start', async () => {
  const install = temp()
  const file = path.join(install, 'general.ini')
  fs.writeFileSync(file, 'keep=1\nfirst=mine\nempty=\nevery=old\n')
  const text = JSON.stringify({ format: 1, config: [{ format: 'ini', file: [{ path: '{install}/general.ini' }], ensure: { first: 'x', empty: 'x', gone: 'x' }, always: { every: 'new' } }, { id: 'out', format: 'ini', file: [{ path: '{install}/../out.ini' }], always: { a: 'b' } }] })
  const ports = P.createPortSettings({ setupText: async () => text, dirs: () => ({ install, data: temp(), config: temp(), local: temp() }), names: () => [] })
  await ports.prepare({ kind: 'catalog', app: { slug: 's' }, installed: { dir: install } })
  assert.equal(fs.readFileSync(file, 'utf8'), 'keep=1\nfirst=mine\nempty=x\nevery=new\ngone=x\n')
  assert.ok(!fs.existsSync(path.join(install, '..', 'out.ini')))
})
