import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeShare, encodeShare, fetchImage, imageSize, isPublicAddress, listSlug } from '../../electron/recomps/checks.ts'
import { matchesFilter } from '../../src/recomps/rules.ts'

test('list links and short names only', () => {
  assert.equal(listSlug('https://quiverlauncher.com/lists/my-list/'), 'my-list')
  assert.equal(listSlug(' my-list '), 'my-list')
  for (const bad of ['https://evil.com/lists/a', 'http://quiverlauncher.com/lists/a', 'https://quiverlauncher.com/apps/a', '../a', '', 5]) assert.equal(listSlug(bad), null)
})

test('share codes round trip and are checked', () => {
  const p = { name: 'Mine', apps: ['a', 'b-2'], repos: [{ provider: 'github', repository: 'o/r', name: 'R' }] }
  assert.deepEqual(decodeShare(encodeShare(p)), p)
  const code = d => 'SPL1.' + Buffer.from(JSON.stringify(d)).toString('base64url')
  for (const bad of ['', 'SPL1.!!', 'SPL1.abc', code({ n: '', a: [], r: [] }), code({ n: 'x', a: ['../a'], r: [] }),
    code({ n: 'x', a: [], r: [['ftp', 'o/r', 'R']] }), code({ n: 'x', a: Array(201).fill('a'), r: [] })]) assert.throws(() => decodeShare(bad), /playlist code/)
})

test('smart filter: every field must match, any value in a list', () => {
  const e = { kind: 'catalog', name: 'Zed', tags: ['fun'], app: { consoles: ['n64', 'snes'], reviewCount: 4, reportBroken: 3 } }
  assert.ok(matchesFilter(e, { consoles: ['gc', 'n64'], tags: ['Fun'], verdicts: ['broken'], managed: 'catalog', installed: false, text: 'ze' }))
  assert.ok(!matchesFilter(e, { consoles: ['n64'], installed: true }))
  assert.ok(!matchesFilter(e, { verdicts: ['runs'] }))
})

test('picture sizes are read from the header', () => {
  const png = Buffer.alloc(32)
  png.write('\x89PNG\r\n\x1a\n', 'latin1')
  png.writeUInt32BE(20, 16)
  png.writeUInt32BE(10, 20)
  assert.deepEqual(imageSize(png), { type: 'png', width: 20, height: 10 })
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 10, 0, 20]), Buffer.alloc(20)])
  assert.deepEqual(imageSize(jpg), { type: 'jpg', height: 10, width: 20 })
  assert.equal(imageSize(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null)
})

test('pictures never come from this computer or the local network', async () => {
  for (const a of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '169.254.1.1', '172.20.0.1', '0.0.0.0', '::1', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '2002:7f00:1::', 'x']) assert.ok(!isPublicAddress(a), a)
  for (const a of ['8.8.8.8', '2606:4700::1111']) assert.ok(isPublicAddress(a), a)
  for (const url of ['http://example.com/a.png', 'https://127.0.0.1/a.png', 'https://[::1]/a.png', 'https://localhost/a.png']) await assert.rejects(fetchImage(url, 100), /public https/, url)
})
