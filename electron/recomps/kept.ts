// Kept downloads: files that matched their checksum, in <appsDir>/.kept named by SHA-256, so
// reinstalling works without a connection. Hashed again before every use.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { RecompsSettings } from '../../src/recomps/types'

type Settings = Pick<RecompsSettings, 'appsDir' | 'keepDownloads' | 'keepDownloadsGb'>

export function createKept(settings: Settings) {
  const dir = () => path.join(settings.appsDir, '.kept')
  // Oldest first. Only files this made.
  function files() {
    try {
      return fs.readdirSync(dir()).filter(f => /^[0-9a-f]{64}$/.test(f))
        .map(f => { const file = path.join(dir(), f); const s = fs.lstatSync(file); return { file, size: s.size, time: s.mtimeMs, ok: s.isFile() } })
        .filter(f => f.ok).sort((a, b) => a.time - b.time)
    } catch { return [] }
  }
  function prune() {
    const all = files()
    let total = all.reduce((n, f) => n + f.size, 0)
    for (const f of all) {
      if (total <= settings.keepDownloadsGb * 1024 ** 3) break
      fs.rmSync(f.file, { force: true })
      total -= f.size
    }
  }

  return {
    prune,
    // Keeps a checked download. A hard link where the drive allows it, so it takes no extra space meanwhile.
    async keep(file: string, sha256: string) {
      if (!settings.keepDownloads) return
      try {
        const to = path.join(dir(), sha256)
        fs.mkdirSync(dir(), { recursive: true })
        if (!fs.existsSync(to)) {
          await fs.promises.link(file, to).catch(async () => {
            await fs.promises.copyFile(file, to + '.tmp')
            await fs.promises.rename(to + '.tmp', to)
          })
        }
        prune()
      } catch (e) {
        console.error('recomps keep download', e)
        try { fs.rmSync(path.join(dir(), sha256 + '.tmp'), { force: true }) } catch {} // a cut-off copy
      }
    },
    // Copies the kept file to `to` and returns its size; null when there is no good copy.
    async take(sha256: string, to: string): Promise<number | null> {
      const from = path.join(dir(), sha256)
      try {
        if (!fs.lstatSync(from).isFile()) return null
        await fs.promises.copyFile(from, to)
        const hash = createHash('sha256')
        let size = 0
        for await (const chunk of fs.createReadStream(to)) { hash.update(chunk); size += chunk.length }
        if (hash.digest('hex') === sha256) {
          fs.utimesSync(from, new Date(), new Date()) // used again: now the newest
          return size
        }
        fs.rmSync(from, { force: true })
      } catch (e: any) {
        if (e.code !== 'ENOENT') console.error('recomps kept download', e)
      }
      fs.rmSync(to, { force: true })
      return null
    },
    info() {
      const all = files()
      return { bytes: all.reduce((n, f) => n + f.size, 0), files: all.length }
    },
    clear() {
      for (const f of files()) fs.rmSync(f.file, { force: true })
      try { fs.rmdirSync(dir()) } catch {}
    },
  }
}
export type Kept = ReturnType<typeof createKept>
