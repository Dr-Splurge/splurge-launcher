import { app } from 'electron'
import { execFile, spawn } from 'child_process'
import crypto from 'crypto'
import fs from 'original-fs' // plain fs treats app.asar as a folder
import path from 'path'
import { Readable } from 'stream'
import { pipeline } from 'stream/promises'
import { promisify } from 'util'

// Updates on SteamOS. electron-updater only handles AppImages there, and this app is a plain folder: the new version
// is unpacked beside it, and the two folders are swapped once the app has closed.
// scripts/pack-linux.js makes the two files this reads from the release.

const RELEASES = 'https://github.com/Dr-Splurge/splurge-launcher/releases'
const PACKAGE = 'SplurgeLauncher-SteamOS.tar.gz'
const dir = path.dirname(process.execPath)
const fresh = `${dir}.new`
const archive = `${dir}.new.tar.gz`

type Send = (channel: string, data?: unknown) => void
let found: { version: string; sha512: string } | null = null
let ready = false
let busy = false

export const isNewer = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true }) > 0

const clean = () => Promise.all([fresh, archive].map(p => fs.promises.rm(p, { recursive: true, force: true })))

export async function check(send: Send) {
  if (!app.isPackaged || busy || ready) return
  await clean().catch(() => {}) // left over if the app was closed halfway through a download
  const res = await fetch(`${RELEASES}/latest/download/latest-steamos.json`)
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`)
  const latest = await res.json() as { version: string; sha512: string }
  if (!/^\d+\.\d+\.\d+$/.test(latest.version)) throw new Error('Unreadable update information')
  if (!isNewer(latest.version, app.getVersion())) return send('updater:none')
  found = latest
  send('updater:available', { version: latest.version })
}

export async function download(send: Send) {
  if (!found || busy || ready) return
  busy = true
  try {
    await clean()
    const res = await fetch(`${RELEASES}/download/v${found.version}/${PACKAGE}`)
    if (!res.ok || !res.body) throw new Error(`GitHub answered ${res.status}`)
    const total = Number(res.headers.get('content-length')) || 0
    const hash = crypto.createHash('sha512')
    let got = 0
    let shown = -1
    await pipeline(Readable.fromWeb(res.body as any), async function* (chunks: AsyncIterable<Buffer>) {
      for await (const chunk of chunks) {
        hash.update(chunk)
        got += chunk.length
        const percent = total ? Math.round((got / total) * 100) : 0
        if (percent !== shown) send('updater:progress', shown = percent)
        yield chunk
      }
    }, fs.createWriteStream(archive))
    if (hash.digest('base64') !== found.sha512) throw new Error('The download was damaged. Try again later.')
    await fs.promises.mkdir(fresh)
    await promisify(execFile)('tar', ['-xzf', archive, '-C', fresh, '--strip-components=1'])
    for (const f of ['splurge-launcher', 'splurge-launcher-bin', 'resources/app.asar']) await fs.promises.access(path.join(fresh, f))
    await fs.promises.rm(archive, { force: true })
    ready = true
    send('updater:ready')
  } catch (e) {
    await clean().catch(() => {})
    throw e
  } finally {
    busy = false
  }
}

// $1 app's process, $2 its folder, $3 "restart" to open it again. Puts the old version back if the swap fails.
export const SWAP = `
n=0
while kill -0 "$1" 2>/dev/null; do n=$((n+1)); [ $n -gt 150 ] && exit 1; sleep 0.2; done
rm -rf "$2.old"
mv "$2" "$2.old" || exit 1
mv "$2.new" "$2" || mv "$2.old" "$2"
[ -e "$2" ] && rm -rf "$2.old"
[ "$3" = restart ] && cd "$2" && exec ./splurge-launcher
exit 0`

// Runs on quitting too, so "Later" still updates when the app is closed, as on Windows.
export function swapAfterExit(restart: boolean) {
  if (!ready) return
  ready = false
  spawn('/bin/bash', ['-c', SWAP, 'splurge-update', String(process.pid), dir, restart ? 'restart' : ''],
    { detached: true, stdio: 'ignore', cwd: path.dirname(dir) }).unref()
}
