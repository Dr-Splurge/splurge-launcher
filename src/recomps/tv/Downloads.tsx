// The download queue on the TV: the same jobs, updates and notes as the desktop page, a block each.
import { type ReactNode } from 'react'
import { install, play } from '../actions'
import { bytes, jobFraction, portName } from '../format'
import { StopButton } from '../components/ui'
import { Button, Empty, Spinner } from '../../ui'
import { PortDownloadRow } from '../../panels/ports/PortDownloadRow'
import { Markdown } from '../../panels/ports/Markdown'
import { usePortDownloads, useReleaseNotes } from '../../core/ports/downloads'
import type { Entry, Job } from '../types'

const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) =>
  <section><div className="tv-dl-head"><h2 className="tv-h2">{title}</h2>{action}</div><ul>{children}</ul></section>

function WhatsNew({ entry }: { entry: Entry }) {
  const { notes } = useReleaseNotes(entry)
  return <div className="tv-notes">{notes === undefined ? <Spinner /> : notes ? <Markdown text={notes} /> : <p>No notes for this version.</p>}</div>
}

export function DownloadsPage() {
  const { jobs, opened, setOpened, busy, active, queued, failed, finished, updates, entryOf, updateAll, progress, moveJob, cancel, retry, clear } = usePortDownloads()
  const row = (j: Job, note: string, children?: ReactNode, bar?: number) => {
    const e = entryOf(j)
    return <PortDownloadRow key={j.id} entry={e} art={j.art} name={e ? portName(e) : j.name} note={`${j.version} · ${note}`} bar={bar}>{children}</PortDownloadRow>
  }
  return (
    <div className="tv-reuse tv-scroll tv-dl">
      <div className="tv-dl-head !justify-end">
        <Button onClick={() => clear()} disabled={!finished.length && !failed.length}>Clear finished</Button>
      </div>
      {!jobs.length && !updates.length && <Empty title="Nothing downloading"><p>Downloads and waiting updates show up here.</p></Empty>}
      <div data-tv-main>
        {active.length > 0 && <Section title="Active">
          {active.map(j => {
            const at = queued.indexOf(j)
            return row(j, progress(j), <>
              {at >= 0 && queued.length > 1 && <>
                <Button aria-label="Move earlier in the queue" aria-disabled={!at} onClick={() => moveJob(j.id, -1)}>↑</Button>
                <Button aria-label="Move later in the queue" aria-disabled={at === queued.length - 1} onClick={() => moveJob(j.id, 1)}>↓</Button>
              </>}
              <Button onClick={() => cancel(j.id)}>Cancel</Button>
            </>, jobFraction(j))
          })}
        </Section>}
        {updates.length > 0 && <Section title="Updates waiting" action={<Button kind="main" disabled={busy} onClick={updateAll}>Update all</Button>}>
          {updates.map(e => (
            <PortDownloadRow key={e.key} entry={e} name={portName(e)} note={`${e.installed!.version} to ${e.update!.version}`} under={opened === e.key && <WhatsNew entry={e} />}>
              <Button aria-expanded={opened === e.key} onClick={() => setOpened(opened === e.key ? '' : e.key)}>What's new</Button>
              <Button kind="main" onClick={() => install(e.app?.slug ?? e.key, { releaseId: e.update!.releaseId })}>Update</Button>
            </PortDownloadRow>
          ))}
        </Section>}
        {failed.length > 0 && <Section title="Failed">
          {failed.map(j => row(j, j.error ?? 'Failed', <Button kind="main" onClick={() => retry(j.id)}>Retry</Button>))}
        </Section>}
        {finished.length > 0 && <Section title="Finished">
          {finished.map(j => {
            const e = entryOf(j)
            return row(j, j.state === 'done' ? `${j.kind === 'update' ? 'Updated' : 'Installed'}${j.total ? ` · ${bytes(j.total)}` : ''}` : 'Cancelled',
              j.state === 'cancelled' ? <Button onClick={() => retry(j.id)}>Retry</Button>
                : e?.installed && (e.running ? <StopButton appKey={e.key} /> : <Button kind="main" onClick={() => play(e.key)}>Play</Button>))
          })}
        </Section>}
      </div>
    </div>
  )
}
