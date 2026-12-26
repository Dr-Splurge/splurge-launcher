import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buttonName, consoleTabs, letterJump, padStyle, tvScale } from '../../src/recomps/tv/logic.ts'
import { createBrowse } from '../../electron/recomps/browse.ts'

test('size follows the screen, a chosen percent works on top of that', () => {
  assert.deepEqual([tvScale(1280, 800), tvScale(1920, 1080), tvScale(3840, 2160), tvScale(800, 500)], [100, 135, 270, 80])
  assert.equal(tvScale(1280, 800, 140), 140)
  assert.equal(tvScale(1280, 800, 500), 160)
})

test('glyphs follow the controller, and A and B swapped', () => {
  assert.equal(padStyle('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'xbox')
  assert.equal(padStyle('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)'), 'playstation')
  assert.equal(padStyle('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'nintendo')
  assert.equal(padStyle(undefined), 'xbox')
  assert.equal(buttonName('A', 'nintendo'), 'B')
  assert.equal(buttonName('A', 'xbox', true), 'B')
  assert.equal(buttonName('X', 'playstation', true), '□')
  assert.equal(buttonName('LT', 'nintendo'), 'ZL')
})

test('console tabs keep the chosen order, and jumps go by first letter', () => {
  const all = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }, { id: 'c', name: 'Gamma' }]
  assert.deepEqual(consoleTabs(all, { order: ['c'], off: ['b'] }).map(c => c.id), ['c', 'a'])
  const names = ['Ant', 'The Axe', 'Bee', 'Bat', 'Cow']
  assert.deepEqual([letterJump(names, 0, 1), letterJump(names, 2, 1), letterJump(names, 4, 1), letterJump(names, 4, -1), letterJump(names, 3, -1)], [2, 4, 4, 2, 0])
})

test('browse lists names, skips hidden and system folders, and hands a pick on once', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'browse-'))
  for (const d of ['b', 'a', '.hidden', '$RECYCLE.BIN', 'System Volume Information']) fs.mkdirSync(path.join(home, d))
  for (const f of ['game.z64', 'note.txt', '.secret']) fs.writeFileSync(path.join(home, f), 'x')
  const b = createBrowse(fs, { win: process.platform === 'win32', home })
  const list = b.browse(home)
  assert.deepEqual([list.dirs, list.files, list.parent], [['a', 'b'], ['game.z64', 'note.txt'], path.dirname(home)])
  assert.deepEqual(b.browse(home, ['.z64']).files, ['game.z64'])
  assert.equal(b.browse(null).dirs[0], home)
  assert.throws(() => b.browse('relative'), /can't be opened/)
  assert.throws(() => b.browse(path.join(home, 'nope')), /can't be opened/)
  assert.equal(b.taken('file'), undefined)
  b.pick(path.join(home, 'game.z64'))
  assert.deepEqual(b.taken('file'), { canceled: false, filePaths: [path.join(home, 'game.z64')] })
  assert.equal(b.taken('file'), undefined)
  b.pick(home)
  assert.equal(b.taken('file').canceled, true)
  assert.throws(() => b.pick(path.join(home, 'nope')))
  fs.rmSync(home, { recursive: true, force: true })
})
