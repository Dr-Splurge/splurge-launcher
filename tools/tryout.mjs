// Makes release-new-ui/: the unpacked app, a starter and instructions. Run: node tools/tryout.mjs
// A second run replaces app/ and keeps data/. Downloads nothing.
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'release-new-ui')
const boot = path.join(root, 'dist-electron', 'tryout-boot.cjs')
const lock = path.join(root, '.build-lock')
const NAME = 'Splurge TRY-OUT'
// A dead proxy: anything electron-builder is missing fails instead of being fetched.
const env = { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false', ELECTRON_GET_USE_PROXY: '1', HTTP_PROXY: 'http://127.0.0.1:9', HTTPS_PROXY: 'http://127.0.0.1:9' }
const run = cmd => execSync(cmd, { cwd: root, stdio: 'inherit', env })

if (!fs.existsSync(path.join(root, 'seed'))) throw new Error('seed/ is missing (node scripts/make-seed.js).')
fs.mkdirSync(lock)
try {
  run('npx vite build')
  fs.copyFileSync(path.join(root, 'tools', 'tryout-boot.cjs'), boot)
  fs.rmSync(path.join(out, '.build'), { recursive: true, force: true })
  run(['npx electron-builder --win dir --x64 --publish never',
    '-c.directories.output=release-new-ui/.build', '-c.electronDist=node_modules/electron/dist', '-c.npmRebuild=false',
    '-c.publish=null', '-c.appId=com.urgetosplurge.tryout', `"-c.productName=${NAME}"`,
    '-c.extraMetadata.name=splurge-tryout', '-c.extraMetadata.main=dist-electron/tryout-boot.cjs'].join(' '))
  const built = path.join(out, '.build', 'win-unpacked')
  if (fs.existsSync(path.join(built, 'resources', 'app-update.yml'))) throw new Error('The build has an update address; not using it.')
  // Fails here if the try-out copy is still open.
  fs.rmSync(path.join(out, 'app'), { recursive: true, force: true })
  fs.renameSync(built, path.join(out, 'app'))
  fs.rmSync(path.join(out, '.build'), { recursive: true, force: true })
} finally {
  fs.rmSync(boot, { force: true })
  fs.rmdirSync(lock)
}

const text = lines => lines.join('\r\n') + '\r\n'
fs.writeFileSync(path.join(out, 'Try the new look.cmd'), text(['@echo off', `start "" "%~dp0app\\${NAME}.exe" %*`]))
fs.writeFileSync(path.join(out, 'READ ME.txt'), text([
  'TRY THE NEW LOOK',
  '',
  '1. Double-click "Try the new look" (in this folder).',
  '2. A separate copy of the launcher opens. On the taskbar it is called "TRY-OUT - new look".',
  '3. Change whatever you like. It is remembered for next time.',
  '4. Close it with the X button.',
  '',
  'Your real launcher is not changed, and you can have both open at once.',
  'The try-out starts empty: your own games and settings are not in it.',
  'It will not install apps that need an installer, and only opens files from this folder.',
  '',
  'Take care: links open in your normal web browser, and a game you download and start',
  'from here may still save things elsewhere on your PC.',
  '',
  'To remove it, close it and delete this folder.',
]))
console.log('Ready: ' + out)
