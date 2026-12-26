import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseRelease, confirmReasons, formatRank, inSaveLocation, isHttpUrl, looksLikeUserData, matchPattern, offered, pickAsset, platformChange, rankPrograms, safeJoin, safeName, updateAvailable, assetRank, sniff } from '../../electron/recomps/logic.ts'

const win = { os: 'windows', arch: 'x64' }
const lin = { os: 'linux', arch: 'x64' }
const asset = (filename, os = 'windows', architecture = 'x64') => ({ id: filename, filename, os, architecture, url: 'https://x/' + filename, size: 1, format: '' })
const release = (...assets) => ({ assets })
const picked = (r, c = win, launcher, previous) => pickAsset(r, launcher, c, previous).asset?.filename

test('picks by OS, architecture, then format', () => {
  assert.equal(picked(release(asset('a.7z'), asset('a.zip'), asset('a-u.zip', 'unknown'), asset('l.zip', 'linux'))), 'a.zip')
  assert.equal(picked(release(asset('a-x86.zip', 'windows', 'x86'), asset('a-any.7z', 'windows', 'universal'), asset('a-arm.zip', 'windows', 'arm64'))), 'a-any.7z')
  assert.equal(picked(release(asset('a-x86.zip', 'windows', 'x86'))), 'a-x86.zip')
  assert.equal(picked(release(asset('w.zip'), asset('l.AppImage', 'linux')), lin), 'l.AppImage')
  assert.equal(picked(release(asset('w.zip')), lin), 'w.zip')
  assert.equal(picked(release(asset('l.tar.gz', 'linux'))), undefined)
})

test('skips checksums, symbols and debug builds; installers are not installable', () => {
  assert.equal(picked(release(asset('SHA256SUMS'), asset('a.zip.sha256'), asset('a-debug.zip'), asset('a-symbols.zip'), asset('a-source.zip'), asset('a.rar'))), 'a.rar')
  for (const name of ['a.flatpak']) assert.match(pickAsset(release(asset(name)), undefined, win).none, /installer/)
  assert.equal(formatRank('a.AppImage', win), null)
})

test('filter, override, ties', () => {
  const r = release(asset('game-gl.zip'), asset('game-VK.zip'))
  assert.equal(pickAsset(r, undefined, win).choose.length, 2)
  assert.equal(picked(r, win, { releaseAssetFilter: 'vk' }), 'game-VK.zip')
  assert.equal(picked({ ...r, installationOverride: { releaseAssetFilter: 'gl' } }, win, { releaseAssetFilter: 'vk' }), 'game-gl.zip')
  assert.equal(picked(release(asset('g-2.0-gl.zip'), asset('g-2.0-vk.zip')), win, undefined, 'g-1.9-vk.zip'), 'g-2.0-vk.zip')
})

test('patterns and program ranking', () => {
  assert.ok(matchPattern('soh*.exe', 'SoH.exe') && matchPattern('*linux*.app*', 'x-linux-1.AppImage'))
  assert.ok(!matchPattern('a.exe', 'aXexe'))
  const r = rankPrograms(['unins000.exe', 'tools/conv.exe', 'CrashHandler.exe', 'soh.exe'], [], 'Ship of Harkinian')
  assert.deepEqual(r, { programs: ['soh.exe', 'tools/conv.exe'], preferred: false })
  assert.deepEqual(rankPrograms(['a.exe', 'bin/game.exe'], ['game.exe']), { programs: ['bin/game.exe', 'a.exe'], preferred: true })
})

test('safeJoin and safeName', () => {
  assert.equal(safeJoin('/root', 'a/b.txt'), '/root/a/b.txt')
  for (const bad of ['', '/etc', '\\\\srv\\x', 'C:\\x', 'C:x', '../x', 'a/../../x', 'a/CON', 'nul.txt', 'a./b', 'b ', 'a:stream']) assert.equal(safeJoin('/root', bad), null, bad)
  assert.equal(safeName('..\\..//Ev:il. '), 'Evil')
  assert.equal(safeName('con'), '_con')
  assert.equal(safeName('...'), 'app')
})

test('updates, links and user data', () => {
  const have = { version: 'v2', releasedAt: 20 }
  assert.ok(updateAvailable(have, { version: 'v3', releasedAt: 30 }))
  assert.ok(!updateAvailable(have, { version: 'v1', releasedAt: 10 }))
  assert.ok(!updateAvailable(have, { version: 'v2', releasedAt: 30 }))
  assert.ok(updateAvailable(have, { version: 'v2', releasedAt: 30, rolling: true }))
  assert.ok(isHttpUrl('https://a.b') && !isHttpUrl('file:///c') && !isHttpUrl('javascript:1') && !isHttpUrl(5))
  assert.ok(looksLikeUserData('Save/slot1') && looksLikeUserData('soh.ini') && !looksLikeUserData('bin/game.exe'))
})

test('long names keep their extension; hostile patterns are ignored', () => {
  for (const ext of ['.zip', '.tar.gz', '.AppImage', '.exe']) {
    const n = safeName('a'.repeat(120) + ext)
    assert.ok(n.length === 80 && n.endsWith(ext), n)
  }
  const start = Date.now()
  assert.ok(!matchPattern('*a'.repeat(30) + 'b', 'a'.repeat(60)))
  assert.ok(!matchPattern('a'.repeat(101), 'a'.repeat(101)))
  assert.ok(matchPattern('a*****b', 'a-x-b'))
  assert.ok(Date.now() - start < 500)
})

test('catalog save places, platform swaps and what needs a yes', () => {
  const launcher = { saves: { locations: [{ root: 'app', path: 'slots/*.sl2' }, { root: 'app', path: 'MyData' }, { root: 'data', path: 'bin' }] } }
  for (const rel of ['slots/1.sl2', 'mydata/x.bin']) assert.ok(inSaveLocation(rel, launcher), rel)
  for (const rel of ['slots/1.bin', 'bin/game', 'other']) assert.ok(!inSaveLocation(rel, launcher), rel)
  assert.ok(platformChange('linux', 'windows') && platformChange('windows', 'linux'))
  assert.ok(!platformChange(undefined, 'windows') && !platformChange('linux', 'unknown') && !platformChange('linux', 'linux'))

  const file = { checksum: 'sha256:' + 'a'.repeat(64) }
  assert.deepEqual(confirmReasons({ state: 'verified' }, file), [])
  assert.match(confirmReasons({ state: 'verified' }, file, true)[0], /blocked since/)
  assert.equal(confirmReasons({ state: 'unverified' }, {}).length, 2)
})

test('early access and pre-release choices', () => {
  const main = { version: '1', releasedAt: 1, prerelease: false }, beta = { version: '2b', releasedAt: 2, prerelease: true }, next = { version: '3', releasedAt: 3, prerelease: false }
  const status = { verified: main, verifiedPrerelease: beta, checking: { version: '3', releasedAt: 3, earlyAccess: true } }
  const versions = (s, t, p) => offered(s, t, p).map(x => x.version)
  assert.deepEqual(versions(status, 'wait', false), ['1'])
  assert.deepEqual(versions(status, 'early', true), ['1', '2b', '3'])
  assert.deepEqual(versions({ ...status, checking: { ...status.checking, earlyAccess: false } }, 'early', false), ['1'])
  assert.equal(chooseRelease([beta, main], undefined, false), main)
  assert.equal(chooseRelease([beta, main], undefined, true), beta)
  assert.equal(chooseRelease([beta], undefined, false), beta)
  assert.equal(chooseRelease([main], next, false), next)
  assert.equal(chooseRelease([main], { ...next, prerelease: true }, false), main)
})

test('files without an extension go by the format field, unknown ones last, and then by their first bytes', () => {
  const win = { os: 'windows', arch: 'x64' }
  const a = (filename, format, os = 'windows', architecture = 'unknown') => ({ filename, format, os, architecture })
  assert.equal(assetRank(a('LADXHD.Patcher.Lite-Windows', '7z'), win), 1)
  assert.equal(assetRank(a('Game-v0.9.2-Windows-RelWithDebInfo', '2-Windows-RelWithDebInfo'), win), 7)
  for (const no of [a('x.apk', 'apk'), a('x.dmg', 'dmg'), a('install.sh', 'sh'), a('Game-Flatpak-X64', '2-Flatpak-X64'), a('x-other', 'whatever', 'unknown'), a('x.AppImage', 'AppImage')]) assert.equal(assetRank(no, win), null, no.filename)
  const pick = assets => pickAsset({ assets }, undefined, win).asset?.filename
  assert.equal(pick([a('odd-build', 'odd', 'windows', 'x64'), a('game.zip', 'zip')]), 'game.zip')
  assert.equal(pick([a('odd-build', 'odd'), a('game-linux', '2-Linux', 'linux')]), 'odd-build')
  const bytes = (text, at = 0) => Buffer.concat([Buffer.alloc(at), Buffer.from(text, 'latin1'), Buffer.alloc(8)])
  assert.deepEqual(['PK\x03\x04', '7z\xbc\xaf\x27\x1c', 'Rar!', '\x1f\x8b', '\xfd7zXZ', 'MZ', '\x7fELF', '\x7fELF\0\0\0\0AI\x02', 'hello'].map(t => sniff(bytes(t))),
    ['.zip', '.7z', '.rar', '.gz', '.xz', '.exe', '.x86_64', '.AppImage', ''])
  assert.equal(sniff(bytes('ustar', 257)), '.tar')
})
