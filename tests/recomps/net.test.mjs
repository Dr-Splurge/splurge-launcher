import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createCache, download } from '../../electron/recomps/net.ts'

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-'))
const serve = (body, init) => async () => new Response(body, init)

test('download checks size and SHA-256, deleting on mismatch', async () => {
  const file = path.join(temp(), 'a.part')
  const sha256 = createHash('sha256').update('hello').digest('hex')
  assert.equal((await download('https://x/a', file, { fetcher: serve('hello'), size: 5, sha256 })).sha256, sha256)
  await assert.rejects(download('https://x/a', file, { fetcher: serve('hellO'), sha256 }), /checksum/)
  assert.ok(!fs.existsSync(file))
  await assert.rejects(download('https://x/a', file, { fetcher: serve('hell'), size: 5 }), /wrong size/)
  await assert.rejects(download('https://x/a', file, { fetcher: serve('helloo'), size: 5 }), /bigger/)
  assert.ok(!fs.existsSync(file))
})

test('only https, redirects included', async () => {
  const file = path.join(temp(), 'a.part')
  await assert.rejects(download('http://x/a', file, { fetcher: serve('x') }), /https/)
  await assert.rejects(download('https://x/a', file, { fetcher: serve(null, { status: 302, headers: { location: 'http://x/b' } }) }), /https/)
})

test('cache: fresh copy, then stale when offline, waits on Retry-After', async t => {
  let calls = 0, reply = () => new Response('{"n":1}', { headers: { etag: 'e' } })
  const get = createCache(temp(), {}, async () => { calls++; return reply() })
  const [a, b] = await Promise.all([get('https://x/a'), get('https://x/a')])
  assert.deepEqual([a.data, b.stale, calls], [{ n: 1 }, false, 1])
  await get('https://x/a')
  assert.equal(calls, 1)

  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 6 * 60_000 })
  reply = () => { throw new TypeError('offline') }
  assert.deepEqual(await get('https://x/a'), { data: { n: 1 }, stale: true })
  await assert.rejects(get('https://x/other'), /reach the catalog/)
  reply = () => new Response('', { status: 429, headers: { 'retry-after': '120' } })
  assert.equal((await get('https://x/a')).stale, true)
  const before = calls
  assert.equal((await get('https://x/a')).stale, true)
  assert.equal(calls, before)
})
