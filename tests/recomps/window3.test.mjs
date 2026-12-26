import test from 'node:test'
import assert from 'node:assert/strict'
import { cropRect, rebind, releaseShown, remapButtons, visibleTags } from '../../src/recomps/pure.ts'

const pad = 'ABXYlrLRsS'.split('')

test('rebinding swaps the two buttons, and binding back clears it', () => {
  const binds = rebind({}, 0, 2) // Select on X
  const out = remapButtons(pad, binds, false)
  assert.equal(out[0], 'X')
  assert.equal(out[2], 'A')
  assert.deepEqual(rebind(binds, 0, 0), {})
})

test('rebinding with A and B swapped still gives the action the pressed button', () => {
  assert.equal(remapButtons(pad, rebind({}, 0, 3, true), true)[0], 'Y')
  assert.equal(remapButtons(pad, {}, true)[0], 'B')
})

test('the installed release shows whatever the switches say', () => {
  const show = { unverified: false, blocked: false }
  assert.equal(releaseShown({ state: 'blocked', version: '1' }, show, '1'), true)
  assert.equal(releaseShown({ state: 'unverified', version: '2' }, show, '1'), false)
})

test('hidden and new tags drop out, console tags stay', () => {
  const prefs = { hidden: ['n64', 'zelda'], per: { a: ['mod support'] }, known: ['zelda', 'mod support', 'recomp'] }
  assert.deepEqual(visibleTags(['n64', 'zelda', 'mod support', 'recomp', 'brand new'], ['N64'], prefs, 'a'), ['n64', 'recomp'])
})

test('the crop stays inside the picture', () => {
  assert.deepEqual(cropRect(400, 200, 1, 1, 0.5, 0.5), { x: 100, y: 0, width: 200, height: 200 })
  assert.deepEqual(cropRect(400, 200, 2, 2, 1, 1), { x: 200, y: 100, width: 200, height: 100 })
})
