import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { readLook } from '../src/looks/saved.ts'

const script = fs.readFileSync(new URL('../public/first-paint.js', import.meta.url), 'utf8')
const paint = (saved, mode) => {
  const dataset = {}
  vm.runInNewContext(script, { document: { documentElement: { dataset } }, localStorage: { getItem: k => (k === 'mode' ? mode : saved) ?? null } })
  return dataset
}

test('the first paint reads the saved look like the app does', () => {
  for (const raw of [null, '', '{', 'null', '7', '[]', '{"look":"neon","theme":1}', '{"look":"hattrick","theme":"neon"}', '{"look":"daylight","theme":"light"}'])
    assert.deepEqual(paint(raw), readLook(raw), String(raw))
  assert.equal(paint(null, 'recomps').side, 'ports')
})

test('no storage is not an error', () => vm.runInNewContext(script, {}))
