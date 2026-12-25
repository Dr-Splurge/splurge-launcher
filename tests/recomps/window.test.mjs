import test from 'node:test'
import assert from 'node:assert/strict'
import { groupByGame, orderShelves, reportTiers, shelves, visible } from '../../src/recomps/discover.ts'

test('shelves follow the saved order, new ones at the end', () => {
  const ids = orderShelves(['new', 'gone', 'runs']).map(s => s.id)
  assert.deepEqual(ids.slice(0, 2), ['new', 'runs'])
  assert.equal(ids.length, shelves.length)
})

test('hidden apps, hidden developers and owned apps drop out', () => {
  const apps = [{ slug: 'a' }, { slug: 'b', developer: { key: 'd' } }, { slug: 'c' }, { slug: 'e' }]
  const ui = { hiddenApps: [{ slug: 'a' }], hiddenDevs: [{ key: 'd' }], hideOwned: true }
  assert.deepEqual(visible(apps, ui, a => a.slug === 'c').map(a => a.slug), ['e'])
})

test('ports group by game', () => {
  const g = n => [{ slug: n }]
  const out = groupByGame([{ slug: '1', games: g('x') }, { slug: '2' }, { slug: '3', games: g('x') }])
  assert.deepEqual(out.map(l => l.map(a => a.slug)), [['1', '3'], ['2']])
})

test('report tiers add up', () => {
  assert.deepEqual(reportTiers({ reviewCount: 10, reportIssues: 4, reportMinor: 3, reportBroken: 1 }), { total: 10, runs: 5, minor: 3, major: 1, broken: 1 })
})
