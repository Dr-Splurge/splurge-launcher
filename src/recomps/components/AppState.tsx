import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { canInstall, jobFraction, jobLabel } from '../format'
import { hasUpdate, jobFor, useStore } from '../store'
import { install, locate, play, run } from '../actions'
import { recomps } from '../api'
import { Button, Progress, StopButton } from './ui'
import type { CatalogApp, Entry } from '../types'

type Props = { app?: CatalogApp; entry?: Entry; slug: string; full?: boolean }

// The buttons for where this app is now, and why the last install failed.
export function AppState(props: Props) {
  const key = props.entry?.key ?? props.app?.catalogId
  const failed = useStore(s => s.jobs.find(j => j.key === key && j.state === 'error')?.error)
  return <><Action {...props} />{failed && <p role="alert" title={failed} className={`order-last basis-full text-red-300 ${props.full ? 'text-sm' : 'line-clamp-3 text-[0.65rem]'}`}>{failed}</p>}</>
}

// Get, progress, Play, Update (with Play beside it) or Running.
function Action({ app, entry, slug, full }: Props) {
  const navigate = useNavigate()
  const busy = useRef(false) // not `disabled`: that would drop the focus before a question can give it back
  const job = useStore(s => jobFor(s.jobs, entry?.key ?? app?.catalogId))
  const size = full ? 'min-w-[11rem] py-3 text-base' : 'w-full whitespace-nowrap !px-1 !py-1.5 !text-xs'
  const once = (work: () => Promise<unknown>) => async () => {
    if (busy.current) return
    busy.current = true
    try { await work() } finally { busy.current = false }
  }

  if (job) return (
    <div className={full ? 'flex items-center gap-3' : ''}>
      <div className={full ? 'w-56' : ''}>
        {full ? <p className="mb-1 text-sm">{job.kind === 'update' ? 'Updating' : 'Installing'} · {jobLabel(job)}</p>
          : <button onClick={() => navigate(`/recomps/app/${slug}`)} className="mb-1 block w-full rounded text-left text-xs text-gray-300">{jobLabel(job)}</button>}
        <Progress value={jobFraction(job)} />
      </div>
      {full && <Button onClick={() => run(recomps.cancelJob(job.id))}>Cancel</Button>}
    </div>
  )
  if (entry?.missing) return (
    <Button className={size} title="Drive not connected. Choose where it is now." onClick={once(() => locate(entry))}>{full ? 'Drive not connected · Locate' : 'Locate'}</Button>
  )
  if (entry?.installed) {
    if (entry.running) return full
      ? <><span className="text-sm font-semibold text-emerald-400">Running</span><StopButton appKey={entry.key} className={size} /></>
      : <StopButton appKey={entry.key} className={size} />
    if (hasUpdate(entry)) {
      const both = <>
        <Button kind="go" className={size} onClick={once(() => install(slug, { releaseId: entry.update!.releaseId }))}>Update</Button>
        <Button kind="primary" className={size} onClick={once(() => play(entry.key, true))}>Play</Button>
      </>
      return full ? both : <div className="flex gap-1">{both}</div>
    }
    return <Button kind="primary" className={size} onClick={once(() => play(entry.key))}>Play</Button>
  }
  if (!canInstall(app)) return entry
    ? <Button className={size} disabled>Not for this computer</Button>
    : <Button className={size} onClick={once(() => run(recomps.add(slug)))}>Add to library</Button>
  return <Button kind={full ? 'go' : 'plain'} className={size} onClick={once(() => install(slug))}>Get</Button>
}
