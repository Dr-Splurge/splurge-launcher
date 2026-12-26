import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import './ts-resolve.mjs'
const { checkSource, createSources, describeFile, guardedFetch, parseAddress } = await import('../../electron/recomps/sources.ts')

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-'))
const json = (body, init) => new Response(JSON.stringify(body), init)
function sources(routes, token) {
  const calls = []
  const s = createSources({
    cacheDir: temp(), token: token && (host => token[host]),
    fetcher: async (url, init) => {
      calls.push({ url, headers: init.headers })
      const hit = routes[url]
      return hit ? hit(init) : new Response('', { status: 404 })
    },
  })
  return { s, calls }
}
const hex = 'a'.repeat(64)

test('file names give system, processor and format', () => {
  assert.deepEqual(describeFile('Game-v1-windows-x64.zip'), { os: 'windows', architecture: 'x64', format: 'zip' })
  assert.deepEqual(describeFile('game-darwin-arm64.tar.gz'), { os: 'macos', architecture: 'arm64', format: 'gz' })
  assert.deepEqual(describeFile('Game-Linux-X86_64.AppImage'), { os: 'linux', architecture: 'x64', format: 'appimage' })
  assert.deepEqual(describeFile('data.7z'), { os: 'unknown', architecture: 'unknown', format: '7z' })
})

test('addresses: https and public only', () => {
  for (const bad of ['http://github.com/a/b', 'https://127.0.0.1/a/b', 'https://[::1]/a/b', 'https://u:p@github.com/a/b', 'localhost/a/b']) assert.throws(() => parseAddress(bad))
  assert.equal(parseAddress('github.com/a/b').host, 'github.com')
  assert.equal(checkSource({ provider: 'github', host: 'github.com', repository: 'a/b', web: 'x' }).web, 'https://github.com/a/b')
  assert.throws(() => checkSource({ provider: 'github', host: 'github.com', repository: '../..' }))
})

test('a name that resolves to a private address is refused when connecting', async () => {
  await assert.rejects(guardedFetch('https://localhost.localdomain.localhost/x'))
  await assert.rejects(guardedFetch('https://10.0.0.1/x'), /public/)
})

const ghRelease = { tag_name: 'v2', published_at: '2026-01-02T00:00:00Z', body: 'n', prerelease: false, assets: [{ id: 7, name: 'g-win64.zip', size: 3, digest: `sha256:${hex}`, url: 'https://api.github.com/repos/o/r/releases/assets/7', browser_download_url: 'https://github.com/o/r/releases/download/v2/g-win64.zip' }] }

test('GitHub: digest becomes the checksum, never verified, cached', async () => {
  const { s, calls } = sources({
    'https://api.github.com/repos/o/r': () => json({ name: 'r', full_name: 'o/r', description: 'd' }),
    'https://api.github.com/repos/o/r/releases?per_page=50': () => json([ghRelease, { ...ghRelease, draft: true, tag_name: 'v3' }]),
  })
  const found = await s.probe('https://github.com/o/r/releases')
  assert.deepEqual([found.source.provider, found.name, found.files], ['github', 'r', ['g-win64.zip']])
  const [r, ...rest] = await s.releases(found.source)
  assert.equal(rest.length, 0)
  assert.deepEqual([r.state, r.releasedAt, r.assets[0].checksum, r.assets[0].os], ['unverified', Date.parse('2026-01-02'), `sha256:${hex}`, 'windows'])
  assert.equal(r.assets[0].url, 'https://github.com/o/r/releases/download/v2/g-win64.zip')
  assert.equal(calls.length, 2)
})

test('token: its own host only, API asset address, never in errors', async () => {
  const { s, calls } = sources({
    'https://api.github.com/repos/o/r/releases?per_page=50': () => new Response(null, { status: 302, headers: { location: 'https://elsewhere.example/x' } }),
    'https://elsewhere.example/x': () => json([ghRelease]),
  }, { 'github.com': 'SECRET' })
  const source = checkSource({ provider: 'github', host: 'github.com', repository: 'o/r' })
  const [r] = await s.releases(source)
  assert.equal(r.assets[0].url, 'https://api.github.com/repos/o/r/releases/assets/7')
  assert.equal(calls[0].headers.Authorization, 'Bearer SECRET')
  assert.equal(calls[1].headers.Authorization, undefined)
  const get = s.fetcher(source)
  await get(r.assets[0].url, { headers: {} })
  await get('https://objects.example/file', { headers: {} })
  assert.deepEqual([calls[2].headers.Accept, calls[2].headers.Authorization, calls[3].headers.Authorization], ['application/octet-stream', 'Bearer SECRET', undefined])
  await assert.rejects(s.releases(checkSource({ provider: 'github', host: 'github.com', repository: 'o/gone' })), e => !e.message.includes('SECRET') && /nothing/.test(e.message))
})

test('rate limit: clear message and no more requests; old copy used', async t => {
  let limited = false
  const url = 'https://api.github.com/repos/o/r/releases?per_page=50'
  const { s, calls } = sources({
    [url]: () => limited ? new Response('', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 600) } }) : json([ghRelease], { headers: { etag: 'E' } }),
  })
  const source = checkSource({ provider: 'github', host: 'github.com', repository: 'o/r' })
  await s.releases(source)
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 11 * 60_000 })
  limited = true
  assert.equal((await s.releases(source)).length, 1)
  assert.equal(calls[1].headers['If-None-Match'], 'E')
  await assert.rejects(s.releases(checkSource({ provider: 'github', host: 'github.com', repository: 'o/other' })), /limit is used up.*token/)
  assert.equal(calls.length, 2)
})

test('unknown host is asked: Gitea by /api/v1/version', async () => {
  const { s } = sources({
    'https://git.example.org/api/v1/version': () => json({ version: '1.21' }),
    'https://git.example.org/api/v1/repos/o/r': () => json({ name: 'r', full_name: 'o/r' }),
    'https://git.example.org/api/v1/repos/o/r/releases?limit=50': () => json([{ tag_name: '1.0', published_at: '2026-01-01T00:00:00Z', assets: [{ id: 1, name: 'a.zip', size: 1, browser_download_url: 'https://git.example.org/a.zip' }] }]),
  })
  assert.equal((await s.probe('git.example.org/o/r')).source.provider, 'gitea')
})

test('GitLab and Bitbucket lists', async () => {
  const { s } = sources({
    'https://gitlab.com/api/v4/projects/g%2Fsub%2Fp/releases?per_page=50': () => json([{ tag_name: 'v1-rc1', released_at: '2026-01-01T00:00:00Z', assets: { links: [{ id: 1, name: 'Linux build', url: 'https://cdn.example/p-linux.tar.gz' }] } }]),
    'https://api.bitbucket.org/2.0/repositories/o/r/downloads?pagelen=100': () => json({ values: ['app-1.0-win.zip', 'app-1.0-linux.zip', 'app-1.1-win.zip'].map((name, i) => ({ name, size: 1, created_on: `2026-01-0${i + 1}T00:00:00Z`, links: { self: { href: `https://api.bitbucket.org/d/${name}` } } })) }),
  })
  const [gl] = await s.releases(checkSource({ provider: 'gitlab', host: 'gitlab.com', repository: 'g/sub/p' }))
  assert.deepEqual([gl.prerelease, gl.assets[0].filename], [true, 'p-linux.tar.gz'])
  const bb = await s.releases(checkSource({ provider: 'bitbucket', host: 'bitbucket.org', repository: 'o/r', assetFilter: 'win' }))
  assert.deepEqual(bb.map(r => [r.version, r.assets.length, r.otherAssets.length]), [['1.1', 1, 0], ['1.0', 1, 1]])
})

test('feed: ISO or unix times, sha256, only https files', async () => {
  const { s } = sources({
    'https://dl.example.org/feed.json': () => json({ releases: [
      { version: '1', releasedAt: 1700000000, assets: [{ name: 'a.zip', url: 'https://dl.example.org/a.zip', size: 2, sha256: hex }, { name: 'b.zip', url: 'http://dl.example.org/b.zip' }] },
      { version: '2', releasedAt: '2026-01-01T00:00:00Z', prerelease: true, assets: [] },
    ] }),
  })
  const { source } = await s.probe('https://dl.example.org/feed.json')
  const [two, one] = await s.releases(source)
  assert.deepEqual([two.prerelease, one.releasedAt, one.assets.length, one.assets[0].checksum], [true, 1700000000000, 1, `sha256:${hex}`])
})

test('a status Response cannot hold is an error, not a crash', async t => {
  const https = (await import('node:https')).default
  t.mock.method(https, 'get', (url, options, done) => { setImmediate(done, { statusCode: 999, headers: {}, resume() {}, destroy() {}, on() {}, pipe() {}, once() {}, readableEnded: false }); return { on() {} } })
  await assert.rejects(guardedFetch('https://example.com/x'))
})

test('the host number and owner of a project are kept', async () => {
  const { s } = sources({
    'https://api.github.com/repos/o/r': () => json({ id: 5, owner: { id: 9 }, name: 'r', full_name: 'o/r' }),
    'https://api.github.com/repos/o/r/releases?per_page=50': () => json([ghRelease]),
  })
  const { source } = await s.probe('https://github.com/o/r')
  assert.equal(source.identity, '5:9')
  assert.equal(checkSource(source).identity, '5:9')
  assert.equal(await s.identity(source), '5:9')
})
