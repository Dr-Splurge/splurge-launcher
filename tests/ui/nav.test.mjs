import test from 'node:test'
import assert from 'node:assert/strict'
import '../recomps/ts-resolve.mjs'

const { across, links, placeFor, places, stepPlace, tabIndexFor } = await import('../../src/core/nav.ts')

test('tabs and places', () => {
  assert.equal(tabIndexFor('/category/action'), 0)
  assert.equal(links[tabIndexFor('/all')].label, 'All Games')
  assert.equal(places('ports').length, 5)
  assert.equal(placeFor('games', '/unified/x').id, 'browse')
  assert.equal(placeFor('games', '/').id, 'home')
  assert.equal(placeFor('ports', '/recomps/mods').id, 'mods')
})

test('crossing to a side nav takes the nearest in height on that side', () => {
  const box = (left, top) => ({ left, right: left + 100, top, bottom: top + 30 })
  const side = [box(0, 0), box(0, 40), box(0, 80)]
  assert.equal(across(box(300, 500), 'left', side), 2)
  assert.equal(across(box(300, 35), 'left', side), 1)
  assert.equal(across(box(300, 35), 'right', side), -1)
  assert.equal(across(side[0], 'right', [box(300, 400), box(600, 200)]), 1)
})

test('LB and RB walk the places of the side you are on, wrapping', () => {
  assert.equal(stepPlace('/', 1), '/library')
  assert.equal(stepPlace('/', -1), '/settings')
  assert.equal(stepPlace('/category/action', 1), '/mods')
  assert.equal(stepPlace('/recomps/app/x', 1), '/recomps/discover')
  assert.equal(stepPlace('/recomps/settings', 1), '/recomps/library')
  assert.equal(stepPlace('/nowhere', 1), '/library')
})
