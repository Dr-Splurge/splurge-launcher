import { useEffect, useRef, useState, type ReactNode } from 'react'
import { errorText, recomps } from '../api'
import { install, play, run, showError } from '../actions'
import { bytes, jobFraction, jobLabel, portName } from '../format'
import { hasUpdate, isActive, useStore } from '../store'
import { Art, Button, Empty, Progress, Spinner, StopButton } from '../components/ui'
import { Markdown } from '../components/Markdown'
import { Picture } from '../components/Picture'
import type { Entry, Job } from '../types'

function Row({ entry, art, name, note, bar, under, children }: { entry?: Entry; art?: string; name: string; note: string; bar?: number; under?: ReactNode; children?: ReactNode }) {
  return (
    <li className="rounded-xl bg-surface/80 p-3">
      <div className="flex items-center gap-4">
        {entry ? <Picture entry={entry} name="" className="h-14 w-10 shrink-0 rounded-md" /> : <Art sources={[art]} name="" className="h-14 w-10 shrink-0 rounded-md" />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{name}</p>
          <p className="text-xs text-muted break-words">{note}</p>
          {bar != null && <div className="mt-1.5"><Progress value={bar} /></div>}
        </div>
        {children}
      </div>
      {under}
    </li>
  )
}
const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) =>
  <section className="mt-6"><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-bold">{title}</h2>{action}</div><ul className="space-y-2">{children}</ul></section>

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

function WhatsNew({ entry }: { entry: Entry }) {
  const [notes, setNotes] = useState<string>()
  useEffect(() => {
    recomps.releases(entry.app?.slug ?? entry.key).then(r => setNotes(r.data.items.find(x => x.releaseId === entry.update?.releaseId)?.notes ?? ''), e => setNotes(errorText(e)))
  }, [entry.key, entry.update?.releaseId]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="mt-3 max-h-60 overflow-y-auto rounded-lg bg-black/25 p-3">{notes === undefined ? <Spinner /> : notes ? <Markdown text={notes} /> : <p className="text-sm text-muted">No notes for this version.</p>}</div>
}

export function Downloads() {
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
  const row = (j: Job, note: string, children?: ReactNode, bar?: number) => {
    const e = entryOf(j)
    return <Row key={j.id} entry={e} art={j.art} name={e ? portName(e) : j.name} note={`${j.version} · ${note}`} bar={bar}>{children}</Row>
  }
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

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">Downloads</h1>
        <Button onClick={() => run(recomps.clearJobs())} disabled={!finished.length && !failed.length}>Clear finished</Button>
      </div>
      {!jobs.length && !updates.length && <div className="mt-6"><Empty title="Nothing downloading"><p>Downloads and waiting updates show up here.</p></Empty></div>}
      {active.length > 0 && <Section title="Active">
        {active.map(j => {
          const at = queued.indexOf(j)
          return row(j, progress(j), <>
            {at >= 0 && queued.length > 1 && <>
              <Button className="!px-3" aria-label="Move earlier in the queue" aria-disabled={!at} onClick={() => run(recomps.moveJob(j.id, -1))}>↑</Button>
              <Button className="!px-3" aria-label="Move later in the queue" aria-disabled={at === queued.length - 1} onClick={() => run(recomps.moveJob(j.id, 1))}>↓</Button>
            </>}
            <Button onClick={() => run(recomps.cancelJob(j.id))}>Cancel</Button>
          </>, jobFraction(j))
        })}
      </Section>}
      {updates.length > 0 && <Section title="Updates waiting" action={<Button kind="go" disabled={busy} onClick={updateAll}>Update all</Button>}>
        {updates.map(e => (
          <Row key={e.key} entry={e} name={portName(e)} note={`${e.installed!.version} to ${e.update!.version}`} under={opened === e.key && <WhatsNew entry={e} />}>
            <Button aria-expanded={opened === e.key} onClick={() => setOpened(opened === e.key ? '' : e.key)}>What's new</Button>
            <Button kind="go" onClick={() => install(e.app?.slug ?? e.key, { releaseId: e.update!.releaseId })}>Update</Button>
          </Row>
        ))}
      </Section>}
      {failed.length > 0 && <Section title="Failed">
        {failed.map(j => row(j, j.error ?? 'Failed', <Button kind="primary" onClick={() => run(recomps.retryJob(j.id))}>Retry</Button>))}
      </Section>}
      {finished.length > 0 && <Section title="Finished">
        {finished.map(j => {
          const e = entryOf(j)
          return row(j, j.state === 'done' ? `${j.kind === 'update' ? 'Updated' : 'Installed'}${j.total ? ` · ${bytes(j.total)}` : ''}` : 'Cancelled',
            j.state === 'cancelled' ? <Button onClick={() => run(recomps.retryJob(j.id))}>Retry</Button>
              : e?.installed && (e.running ? <StopButton appKey={e.key} /> : <Button kind="primary" onClick={() => play(e.key)}>Play</Button>))
        })}
      </Section>}
    </div>
  )
}
