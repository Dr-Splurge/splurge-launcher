// The user's own music, handed to the window as `recomps-media:` addresses. The window gets random-looking
// ids, never paths, and an id only works for a file this listed.
import { createHmac, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'

export const SCHEME = 'recomps-media'
const TYPES: Record<string, string> = { '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.opus': 'audio/ogg' }
const MAX = 2000

// Must run before the app is ready. Only this scheme is registered.
export const registerMediaScheme = (protocol: { registerSchemesAsPrivileged(schemes: { scheme: string; privileges: Record<string, boolean> }[]): void }) =>
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, stream: true } }])

// The wanted bytes of a Range header: null when there's none (send it all), undefined when it can't be met.
export function parseRange(header: string | null, size: number): { start: number; end: number } | null | undefined {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '')
  if (!m || (!m[1] && !m[2])) return null
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
  return start <= end && start < size ? { start, end } : undefined
}

export function createMusic(folder: () => string | null) {
  const salt = randomBytes(32)
  const files = new Map<string, string>() // id -> path

  async function list() {
    files.clear()
    const root = folder()
    const found: { name: string; url: string; folder?: string }[] = []
    // The folder and two levels below it (artist/album). Links are not followed.
    async function walk(dir: string, depth: number) {
      let entries: fs.Dirent[]
      try { entries = await fs.promises.readdir(dir, { withFileTypes: true }) } catch { return }
      for (const e of entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
        if (found.length >= MAX) return
        const full = path.join(dir, e.name)
        if (e.isDirectory() && depth < 2) await walk(full, depth + 1)
        else if (e.isFile() && TYPES[path.extname(e.name).toLowerCase()]) {
          const id = createHmac('sha256', salt).update(full).digest('hex').slice(0, 32)
          files.set(id, full)
          // A folder inside the music folder works as a playlist.
          const top = path.relative(root!, full).split(path.sep)
          found.push({ name: path.parse(e.name).name, url: `${SCHEME}://music/${id}`, ...(top.length > 1 ? { folder: top[0] } : {}) })
        }
      }
    }
    if (root) await walk(root, 0)
    return found
  }

  async function serve(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const file = url.host === 'music' ? files.get(url.pathname.slice(1)) : undefined
    let stat: fs.Stats
    try {
      if (!file) throw new Error('unknown')
      stat = await fs.promises.lstat(file)
      if (!stat.isFile()) throw new Error('not a file')
    } catch {
      return new Response(null, { status: 404 })
    }
    const range = parseRange(request.headers.get('range'), stat.size)
    if (range === undefined) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } })
    const { start, end } = range ?? { start: 0, end: stat.size - 1 }
    const headers: Record<string, string> = { 'Content-Type': TYPES[path.extname(file!).toLowerCase()], 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1) }
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`
    const body = stat.size ? Readable.toWeb(fs.createReadStream(file!, { start, end })) as ReadableStream : null
    return new Response(body, { status: range ? 206 : 200, headers })
  }

  return { list, serve, forget: () => files.clear() }
}
