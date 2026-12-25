import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import './ts-resolve.mjs'
const { systemFolders } = await import('../../electron/recomps/folders.ts')
const { parsePortFile } = await import('../../electron/recomps/portfile.ts')

const machine = { linux: true, home: '/h', documents: '/h/Documents', appData: '/h/.config', userData: '/h/u', env: {} }

test('Windows builds on Linux get the folders inside their prefix', () => {
  const inside = p => path.join(p, 'pfx/drive_c/users/steamuser/AppData/Roaming')
  const of = e => systemFolders(machine, { key: 'k', ...e })
  assert.equal(of({ installed: { assetOs: 'windows' } }).roots.data, inside(path.join('/h/u', 'prefixes', 'recomps-k')))
  assert.equal(of({ program: '/x/tool.exe', installed: { exe: 'tool.exe' } }).os, 'windows')
  assert.equal(of({ installed: { assetOs: 'windows' }, prefix: '/my' }).roots.config, inside('/my'))
  assert.equal(of({ installed: { assetOs: 'linux', exe: 'game' } }).roots.data, path.join('/h', '.local/share'))
})

test('a port file cannot set names that run code, and shows what its setup step sets', () => {
  const env = { BASH_ENV: '$(x)', ENV: 'x', SHELL: 'x', PROTON_LOG: '1', WINEDLLOVERRIDES: 'x', STEAM_COMPAT_DATA_PATH: 'x', OK: '{data}' }
  const port = parsePortFile(JSON.stringify({ format: 1, start: { env }, prepare: { program: ['a.sh'], env } }))
  assert.deepEqual(Object.keys(port.env), ['OK'])
  assert.match(port.setupStep.description, /It sets: OK=\{data\}/)
})

test('setup never places a file into a startup folder', async () => {
  const fs = (await import('node:fs')).default, os = (await import('node:os')).default
  const { applySetup } = await import('../../electron/recomps/setup.ts')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recomps-'))
  fs.writeFileSync(path.join(dir, 'x.desktop'), 'x')
  const launcher = { setupFiles: [{ id: 'f', label: 'F', root: 'config', destination: 'autostart/x.desktop', accepted: [] }] }
  const r = await applySetup(launcher, { f: { path: path.join(dir, 'x.desktop') } }, { roots: { app: dir, data: dir, config: dir, localData: dir } })
  assert.match(r.problems[0].message, /isn't allowed/)
  assert.ok(!fs.existsSync(path.join(dir, 'autostart')))
})
