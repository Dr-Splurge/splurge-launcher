// The download queue, waiting updates and their notes.
import { useEffect, useRef, useState } from 'react'
import { errorText, recomps } from '../../recomps/api'
import { run, showError } from '../../recomps/actions'
import { bytes, jobLabel } from '../../recomps/format'
import { hasUpdate, isActive, useStore } from '../../recomps/store'
import type { Entry, Job } from '../../recomps/types'

// Bytes per second of each running download, from the last two updates at least half a second apart.
function useSpeeds(jobs: Job[]) {
  const seen = useRef(new Map<string, { at: number; received: number; speed: number }>())
  const now = Date.now()
  for (const j of jobs) {
    if (j.state !== 'downloading') { seen.current.delete(j.id); continue }
    const last = seen.current.get(j.id)
    if (!last) seen.current.set(j.id, { at: now, received: j.received, speed: 0 })
    else if (now - last.at >= 500) seen.current.set(j.id, { at: now, received: j.received, speed: Math.max(0, ((j.received - last.received) / (now - last.at)) * 1000) })
  }
  return (id: string) => seen.current.get(id)?.speed ?? 0
}

export function useReleaseNotes(entry: Entry) {
  const [notes, setNotes] = useState<string>()
  useEffect(() => {
    recomps.releases(entry.app?.slug ?? entry.key).then(r => setNotes(r.data.items.find(x => x.releaseId === entry.update?.releaseId)?.notes ?? ''), e => setNotes(errorText(e)))
  }, [entry.key, entry.update?.releaseId]) // eslint-disable-line react-hooks/exhaustive-deps
  return { notes }
}

export function usePortDownloads() {
  const { jobs, library } = useStore()
  const speed = useSpeeds(jobs)
  const [opened, setOpened] = useState('')
  const [busy, setBusy] = useState(false)
  const active = jobs.filter(isActive)
  const queued = active.filter(j => j.state === 'queued')
  const failed = jobs.filter(j => j.state === 'error')
  const finished = jobs.filter(j => j.state === 'done' || j.state === 'cancelled')
  const updates = library.filter(e => hasUpdate(e) && (e.app || e.source) && !active.some(j => j.key === e.key))
  const entryOf = (j: Job) => library.find(x => x.key === j.key)
  const updateAll = async () => {
    setBusy(true)
    try {
      const started = await recomps.updateAll()
      if (started < updates.length) await showError(`${updates.length - started} update${updates.length - started > 1 ? 's need' : ' needs'} your OK. Press Update on each.`, 'Some updates are waiting')
    } catch (e) { await showError(errorText(e)) }
    setBusy(false)
  }
  const progress = (j: Job) => {
    if (j.state !== 'downloading') return jobLabel(j)
    const s = speed(j.id)
    return `${bytes(j.received)}${j.total ? ` of ${bytes(j.total)}` : ''}${s ? ` · ${bytes(s)}/s` : ''}`
  }

  const moveJob = (id: string, by: -1 | 1) => run(recomps.moveJob(id, by))
  const cancel = (id: string) => run(recomps.cancelJob(id))
  const retry = (id: string) => run(recomps.retryJob(id))
  const clear = () => run(recomps.clearJobs())
  return { jobs, opened, setOpened, busy, active, queued, failed, finished, updates, entryOf, updateAll, progress, moveJob, cancel, retry, clear }
}
