import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useReleaseNotes, usePortDownloads } from '../../core/ports/downloads'
import { usePortModsOverview } from '../../core/ports/mods'
import { usePortSettings } from '../../core/ports/settings'
import { useRemembered } from '../../hooks/usePageMemory'
import { SettingsRows } from '../../panels/games'
import { Markdown } from '../../panels/ports/Markdown'
import { PortDownloadRow } from '../../panels/ports/PortDownloadRow'
import { PortSettingsRows } from '../../panels/ports/PortSettingsRows'
import { thisOs } from '../../recomps/format'
import { install, play } from '../../recomps/actions'
import { Credit, StopButton } from '../../recomps/components/ui'
import { bytes, jobFraction, portName } from '../../recomps/format'
import type { Entry, Job } from '../../recomps/types'
import { Button, Empty, IconButton, Spinner } from '../../ui'
import { Head, Sect } from './common'

function WhatsNew({ entry }: { entry: Entry }) {
  const { notes } = useReleaseNotes(entry)
  return <div className="dp-panel dp-notes">{notes === undefined ? <Spinner /> : notes ? <Markdown text={notes} /> : <p className="dl-note">No notes for this version.</p>}</div>
}

export function PortsDownloads() {
  const navigate = useNavigate()
  const { jobs, opened, setOpened, busy, active, queued, failed, finished, updates, entryOf, updateAll, progress, moveJob, cancel, retry, clear } = usePortDownloads()
  const row = (j: Job, note: string, children?: ReactNode, bar?: number) => {
    const e = entryOf(j)
    return <PortDownloadRow key={j.id} entry={e} art={j.art} name={e ? portName(e) : j.name} note={`${j.version} · ${note}`} bar={bar}>{children}</PortDownloadRow>
  }
  const group = (title: string, children: ReactNode, action?: ReactNode) =>
    <section className="dl-group"><Sect title={title}>{action}</Sect><ul className="dl-rows">{children}</ul></section>
  return (
    <div className="dl-page">
      <Head title="Downloads"><Button size="small" disabled={!finished.length && !failed.length} onClick={() => clear()}>Clear finished</Button></Head>
      {!jobs.length && !updates.length && <Empty title="Nothing downloading">Downloads and waiting updates show up here.<br /><Button onClick={() => navigate('/recomps/discover')}>Go to Discover</Button></Empty>}
      {active.length > 0 && group('Now', active.map(j => {
        const at = queued.indexOf(j)
        return row(j, progress(j), <>
          {at >= 0 && queued.length > 1 && <>
            <IconButton icon="chevronUp" label="Move earlier in the queue" aria-disabled={!at} onClick={() => moveJob(j.id, -1)} />
            <IconButton icon="chevronDown" label="Move later in the queue" aria-disabled={at === queued.length - 1} onClick={() => moveJob(j.id, 1)} />
          </>}
          <Button onClick={() => cancel(j.id)}>Cancel</Button>
        </>, jobFraction(j))
      }))}
      {updates.length > 0 && group('Updates waiting', updates.map(e => (
        <PortDownloadRow key={e.key} entry={e} name={portName(e)} note={`${e.installed!.version} to ${e.update!.version}`} under={opened === e.key && <WhatsNew entry={e} />}>
          <Button aria-expanded={opened === e.key} onClick={() => setOpened(opened === e.key ? '' : e.key)}>What's new</Button>
          <Button onClick={() => install(e.app?.slug ?? e.key, { releaseId: e.update!.releaseId })}>Update</Button>
        </PortDownloadRow>
      )), <Button size="small" disabled={busy} onClick={updateAll}>Update all</Button>)}
      {failed.length + finished.length > 0 && group('Failed and finished', [
        ...failed.map(j => row(j, j.error ?? 'Failed', <Button kind="main" onClick={() => retry(j.id)}>Retry</Button>)),
        ...finished.map(j => {
          const e = entryOf(j)
          return row(j, j.state === 'done' ? `${j.kind === 'update' ? 'Updated' : 'Installed'}${j.total ? ` · ${bytes(j.total)}` : ''}` : 'Cancelled',
            j.state === 'cancelled' ? <Button onClick={() => retry(j.id)}>Retry</Button>
              : e?.installed && (e.running ? <StopButton appKey={e.key} /> : <Button onClick={() => play(e.key)}>Play</Button>))
        }),
      ])}
    </div>
  )
}

export function PortsMods() {
  const navigate = useNavigate()
  const rows = usePortModsOverview()
  return (
    <div className="dl-page">
      <Head title="Mods" />
      {!rows.length && <Empty title="No mods">No app in your library has mods.</Empty>}
      <div className="dl-rows">
        {rows.map(({ entry, installed }) => (
          <button key={entry.key} type="button" className="dl-line" onClick={() => navigate(`/recomps/app/${entry.app?.slug ?? entry.key}`)}>
            <span className="dl-what"><b>{portName(entry)}</b><span>{installed} installed</span></span>
          </button>
        ))}
      </div>
    </div>
  )
}

// Look first; the other names are the section titles PortSettingsRows shows one at a time.
const SECTIONS = ['Look', 'Updates and downloads', 'Game files', 'Folders', 'Discover', 'Other sources', 'Saves', 'Kept downloads', 'Sound', 'Controller', 'Windows apps', 'Setup', 'Start over']

export function PortsSettings() {
  const { search, setSearch, input } = usePortSettings()
  const [at, set] = useRemembered('portSettings', 'Look')
  return (
    <div className="dl-cross">
      <nav data-pad-side aria-label="Settings sections">
        <h1>Settings</h1>
        <span className="ui-field"><input ref={input} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search (Ctrl+F)" aria-label="Search settings" /></span>
        {SECTIONS.filter(s => s !== 'Windows apps' || thisOs() === 'linux').map(s => <button key={s} type="button" className="dl-pick" aria-current={(!search && at === s) || undefined} onClick={() => { setSearch(''); set(s) }}>{s}</button>)}
      </nav>
      <div className="dl-cross-pane"><div className="dl-inner">
        {!search && at === 'Look' && <SettingsRows section="look" />}
        <PortSettingsRows key={search ? '' : at} section={search ? '' : at === 'Look' ? 'Look (Recomps and Ports only)' : at} search={search} />
        <Credit />
      </div></div>
    </div>
  )
}
