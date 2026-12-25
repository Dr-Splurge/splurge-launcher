import { recomps } from '../api'
import { install, run } from '../actions'
import { bytes, jobFraction, jobLabel, portName } from '../format'
import { hasUpdate, isActive, useStore } from '../store'
import { Art, Button, Empty, Progress } from '../components/ui'
import { Picture } from '../components/Picture'
import type { Entry, Job } from '../types'

function Row({ entry, art, name, note, bar, children }: { entry?: Entry; art?: string; name: string; note: string; bar?: number; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-4 rounded-xl bg-surface/80 p-3">
      {entry ? <Picture entry={entry} name="" className="h-14 w-10 shrink-0 rounded-md" /> : <Art sources={[art]} name="" className="h-14 w-10 shrink-0 rounded-md" />}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{name}</p>
        <p className="text-xs text-muted break-words">{note}</p>
        {bar != null && <div className="mt-1.5"><Progress value={bar} /></div>}
      </div>
      {children}
    </li>
  )
}
const Section = ({ title, children }: { title: string; children: React.ReactNode }) =>
  <section className="mt-6"><h2 className="mb-2 text-sm font-bold">{title}</h2><ul className="space-y-2">{children}</ul></section>

export function Downloads() {
  const { jobs, library } = useStore()
  const active = jobs.filter(isActive)
  const failed = jobs.filter(j => j.state === 'error')
  const finished = jobs.filter(j => j.state === 'done' || j.state === 'cancelled')
  const updates = library.filter(e => hasUpdate(e) && e.app && !active.some(j => j.key === e.key))
  const nameOf = (j: Job) => { const e = library.find(x => x.key === j.key); return e ? portName(e) : j.name }
  const row = (j: Job, note: string, button?: React.ReactNode, bar?: number) =>
    <Row key={j.id} entry={library.find(x => x.key === j.key)} art={j.art} name={nameOf(j)} note={`${j.version} · ${note}`} bar={bar}>{button}</Row>

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">Downloads</h1>
        <Button onClick={() => run(recomps.clearJobs())} disabled={!finished.length && !failed.length}>Clear finished</Button>
      </div>
      {!jobs.length && !updates.length && <div className="mt-6"><Empty title="Nothing downloading"><p>Downloads and waiting updates show up here.</p></Empty></div>}
      {active.length > 0 && <Section title="Active">
        {active.map(j => row(j, `${jobLabel(j)}${j.total ? ` of ${bytes(j.total)}` : ''}`, <Button onClick={() => run(recomps.cancelJob(j.id))}>Cancel</Button>, jobFraction(j)))}
      </Section>}
      {updates.length > 0 && <Section title="Updates waiting">
        {updates.map(e => (
          <Row key={e.key} entry={e} name={portName(e)} note={`${e.installed!.version} to ${e.update!.version}`}>
            <Button kind="go" onClick={() => install(e.app!.slug, { releaseId: e.update!.releaseId })}>Update</Button>
          </Row>
        ))}
      </Section>}
      {failed.length > 0 && <Section title="Failed">
        {failed.map(j => row(j, j.error ?? 'Failed', <Button kind="primary" onClick={() => run(recomps.retryJob(j.id))}>Retry</Button>))}
      </Section>}
      {finished.length > 0 && <Section title="Finished">
        {finished.map(j => row(j, j.state === 'done' ? (j.kind === 'update' ? 'Updated' : 'Installed') : 'Cancelled'))}
      </Section>}
    </div>
  )
}
