import test from 'node:test'
import assert from 'node:assert/strict'
import './ts-resolve.mjs'

const { matches, members, sortEntries, groupEntries, stackByGame, bestPort, portName, releaseTime } = await import('../../src/recomps/match.ts')
const { matchesFilter } = await import('../../src/recomps/rules.ts')
const { createMeta } = await import('../../electron/recomps/meta.ts')

const app = (projectName, more = {}) => ({ slug: projectName, name: 'Game', projectName, ...more })
const entry = (key, more = {}) => ({ key, kind: 'catalog', name: 'Game', addedAt: 1, app: app(key), ...more })

test('the window filters like the main process', () => {
  const entries = [
    entry('a', { tags: ['Fun'], installed: {}, app: app('Alpha', { consoles: ['n64'], genres: ['rpg'], projectType: 'port', supportedOS: ['linux'], releaseFormats: ['zip'], reviewCount: 4, reportBroken: 3 }) }),
    entry('b', { kind: 'local', app: undefined, name: 'Beta' }),
    entry('c', { app: app('Gamma', { reviewCount: 9, reportIssues: 4 }) }),
  ]
  const filters = [{}, { text: 'alp' }, { consoles: ['N64'] }, { types: ['port'] }, { genres: ['rpg'] }, { formats: ['zip'] }, { verdicts: ['broken'] }, { verdicts: ['minor'] },
    { verdicts: ['unrated'] }, { platforms: ['linux'] }, { tags: ['fun'] }, { installed: true }, { installed: false }, { managed: 'catalog' }, { managed: 'user' }]
  for (const f of filters) for (const e of entries) assert.equal(matches(e, f), matchesFilter(e, f), JSON.stringify([f, e.key]))
})

test('the big name is the port unless renamed', () => {
  assert.equal(portName(entry('Ship')), 'Ship')
  assert.equal(portName(entry('Ship', { name: 'Mine' })), 'Mine')
})

test('sorting ignores articles, puts unknown last and can be reversed', () => {
  const list = [entry('x', { app: app('The Zed') }), entry('y', { app: app('An Apple'), lastPlayed: 5 }), entry('z', { app: app('Mango'), lastPlayed: 9 })]
  const keys = (sort, reverse) => sortEntries(list, sort, reverse).map(e => e.key).join('')
  assert.equal(keys('name', false), 'yzx')
  assert.equal(keys('name', true), 'xzy')
  assert.equal(keys('played', false), 'zyx')
  assert.equal(keys('played', true), 'yzx')
  assert.equal(releaseTime({ year: 1998 }), Date.UTC(1998, 0))
  assert.equal(releaseTime({ releaseDate: 100 }), 100000)
})

test('playlists, groups and stacks', () => {
  const game = { games: [{ id: 'g', title: 'G' }] }
  const list = [entry('a', { app: app('a', game) }), entry('b', { app: app('b', game), installed: {} }), entry('c', { tags: ['t'] })]
  assert.deepEqual(members({ kind: 'manual', keys: ['c', 'a', 'gone'] }, list).map(e => e.key), ['c', 'a'])
  assert.deepEqual(members({ kind: 'smart', keys: ['a'], filter: { tags: ['t'] } }, list).map(e => e.key), ['a', 'c'])
  const stacks = stackByGame(list)
  assert.deepEqual(stacks.map(s => s.length), [2, 1])
  assert.equal(bestPort(stacks[0]).key, 'b')
  const groups = groupEntries(['n1', 'x', 's1', 'n2'], v => (v === 'x' ? undefined : v[0]), id => id, 's')
  assert.deepEqual(groups.map(g => [g.label, g.items.length]), [['s', 1], ['n', 2], ['Other', 1]])
})

test('update all leaves an app set up by its installer for the user', async () => {
  const entry = (key, more) => ({ key, app: { slug: key }, installed: {}, update: { version: '2', releaseId: 'r' }, ...more })
  const asked = []
  const meta = createMeta({ store: { entries: [entry('zip'), entry('set-up', { program: 'C:/x.exe' })] }, isRunning: () => false, installer: { busy: () => false, install: async slug => { asked.push(slug); return { ok: true } } } })
  assert.equal(await meta.updateAll(), 1)
  assert.deepEqual(asked, ['zip'])
})
