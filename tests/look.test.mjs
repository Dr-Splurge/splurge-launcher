import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT, readLook } from '../src/looks/saved.ts'

test('default is daylight dark', () => {
  assert.deepEqual(DEFAULT, { look: 'daylight', theme: 'dark' })
  assert.deepEqual(readLook(null), DEFAULT)
})

test('a saved choice is read back', () => {
  for (const look of ['daylight', 'hattrick']) for (const theme of ['dark', 'light'])
    assert.deepEqual(readLook(JSON.stringify({ look, theme })), { look, theme })
})

test('bad values fall back', () => {
  for (const raw of ['', 'hattrick', '{', 'null', '7', '[]', '{}', '{"look":"neon","theme":1}'])
    assert.deepEqual(readLook(raw), DEFAULT, raw)
  assert.deepEqual(readLook('{"look":"hattrick","theme":"neon"}'), { look: 'hattrick', theme: 'dark' })
})
