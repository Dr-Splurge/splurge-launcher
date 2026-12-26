// `--recomp` handed to a copy that is already running. Steam watches the second copy, so it stays (no window, writing
// nothing) until the first one says the app has closed, in a small file holding the first copy's process id (0: over).
import fs from 'node:fs'
import path from 'node:path'

export const TOKEN = /^\d+-\d+$/

export function writeHandover(dir: string, token: unknown, pid: number) {
  if (typeof token !== 'string' || !TOKEN.test(token)) return
  try {
    const file = path.join(dir, token)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(file + '.tmp', String(pid))
    fs.renameSync(file + '.tmp', file)
  } catch (e) { console.error('recomps handover', e) }
}

const running = (pid: number) => { try { process.kill(pid, 0); return true } catch (e: any) { return e.code === 'EPERM' } }

export async function waitForHandover(file: string, appearMs = 30_000, pollMs = 1000) {
  let seen = false
  for (let waited = 0; ; waited += pollMs) {
    let pid: number | undefined
    try { pid = Number(fs.readFileSync(file, 'utf8')) } catch {}
    if (pid === undefined) { if (seen || waited >= appearMs) return }
    else if (!pid || !running(pid)) return
    else seen = true
    await new Promise(done => setTimeout(done, pollMs))
  }
}

// Everything a windowless copy still has to wait for: more may be added while it waits.
export function createTracker() {
  const pending = new Set<Promise<unknown>>()
  return {
    add(work: Promise<unknown>) {
      const done: Promise<unknown> = work.catch(e => console.error('recomps open', e)).finally(() => pending.delete(done))
      pending.add(done)
    },
    async idle() { while (pending.size) await Promise.all(pending) },
  }
}
