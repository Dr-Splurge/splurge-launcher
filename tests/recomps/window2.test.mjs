import test from 'node:test'
import assert from 'node:assert/strict'
import { latestOfEach } from '../../src/recomps/discover.ts'
import { modSites } from '../../src/recomps/mods.ts'

test('mod sites: known ones are browsed, the rest are links', () => {
  const s = modSites({ mods: { sources: [{ provider: 'gamebanana', sourceUrl: 'https://gamebanana.com/games/16121' }] },
    modSources: [{ name: 'TS', url: 'https://thunderstore.io/c/ship/' }, { name: 'Other', url: 'https://example.com/mods' }] })
  assert.deepEqual(s.providers, ['thunderstore', 'gamebanana'])
  assert.deepEqual(s.links.map(l => l.name), ['Other'])
  assert.deepEqual(modSites(undefined), { providers: [], links: [] })
})

test('latest of each kind, and the installed version', () => {
  const r = (version, state = 'verified', prerelease = false) => ({ version, state, prerelease })
  const list = [r('4', 'unverified'), r('3'), r('3-rc', 'verified', true), r('2'), r('1')]
  assert.deepEqual(latestOfEach(list, '1').map(x => x.version), ['4', '3', '3-rc', '1'])
})
