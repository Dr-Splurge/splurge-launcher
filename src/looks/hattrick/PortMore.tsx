// Port downloads, port mods and port settings, in the same big blocks as the Games screens.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { bytes, jobFraction, portName } from '../../recomps/format'
import { install, play } from '../../recomps/actions'
import type { Entry, Job } from '../../recomps/types'
import { usePortDownloads, useReleaseNotes } from '../../core/ports/downloads'
import { usePortModsOverview } from '../../core/ports/mods'
import { usePortSettings } from '../../core/ports/settings'
import { Markdown } from '../../panels/ports/Markdown'
import { PortDownloadRow } from '../../panels/ports/PortDownloadRow'
import { PortSettingsRows } from '../../panels/ports/PortSettingsRows'
import { LookRows } from '../../panels/shared/LookRows'
import { Credit, StopButton } from '../../recomps/components/ui'
import { Button, Empty, Icon, Spinner } from '../../ui'
import { ground } from './common'

// An update's release notes, asked for only when "What's new" is open.
function WhatsNew({ entry }: { entry: Entry }) {
  const { notes } = useReleaseNotes(entry)
  return notes === undefined ? <Spinner /> : notes ? <Markdown text={notes} /> : <p>No notes for this version.</p>
}

export function PortDownloads() {
  const { jobs, opened, setOpened, busy, active, queued, failed, finished, updates, entryOf, updateAll, progress, moveJob, cancel, retry, clear } = usePortDownloads()
  const row = (j: Job, note: string, children?: ReactNode, bar?: number) => {
    const e = entryOf(j)
    return <PortDownloadRow key={j.id} entry={e} art={j.art} name={e ? portName(e) : j.name} note={`${j.version} · ${note}`} bar={bar}>{children}</PortDownloadRow>
  }
  const section = (title: string, rows: ReactNode, action?: ReactNode) => (
    <section aria-label={title}>
      <div className="ht-head"><h2 className="ht-grow">{title}</h2>{action}</div>
      <ul>{rows}</ul>
    </section>
  )
  return (
    <div className="ht-screen ht-ports ht-pdl ht-downloads">
      <div className="ht-head">
        <h1 className="ht-grow">Port downloads</h1>
        <Button disabled={!finished.length && !failed.length} onClick={() => clear()}>Clear finished</Button>
      </div>
      {!jobs.length && !updates.length && <Empty title="Nothing downloading"><p>Downloads and waiting updates show up here.</p></Empty>}
      {active.length > 0 && section('Active', active.map(j => {
        const at = queued.indexOf(j)
        return row(j, progress(j), <>
          {at >= 0 && queued.length > 1 && <>
            <Button aria-label="Move earlier in the queue" aria-disabled={!at} onClick={() => moveJob(j.id, -1)}>↑</Button>
            <Button aria-label="Move later in the queue" aria-disabled={at === queued.length - 1} onClick={() => moveJob(j.id, 1)}>↓</Button>
          </>}
          <Button onClick={() => cancel(j.id)}>Cancel</Button>
        </>, jobFraction(j))
      }))}
      {updates.length > 0 && section('Updates waiting', updates.map(e => (
        <PortDownloadRow key={e.key} entry={e} name={portName(e)} note={`${e.installed!.version} to ${e.update!.version}`} under={opened === e.key && <WhatsNew entry={e} />}>
          <Button aria-expanded={opened === e.key} onClick={() => setOpened(opened === e.key ? '' : e.key)}>What's new</Button>
          <Button kind="main" onClick={() => install(e.app?.slug ?? e.key, { releaseId: e.update!.releaseId })}>Update</Button>
        </PortDownloadRow>
      )), <Button kind="main" disabled={busy} onClick={updateAll}>Update all</Button>)}
      {failed.length > 0 && section('Failed', failed.map(j => row(j, j.error ?? 'Failed', <Button kind="main" onClick={() => retry(j.id)}>Retry</Button>)))}
      {finished.length > 0 && section('Finished', finished.map(j => {
        const e = entryOf(j)
        return row(j, j.state === 'done' ? `${j.kind === 'update' ? 'Updated' : 'Installed'}${j.total ? ` · ${bytes(j.total)}` : ''}` : 'Cancelled',
          j.state === 'cancelled' ? <Button onClick={() => retry(j.id)}>Retry</Button>
            : e?.installed && (e.running ? <StopButton appKey={e.key} /> : <Button kind="main" onClick={() => play(e.key)}>Play</Button>))
      }))}
    </div>
  )
}

export function PortMods() {
  const rows = usePortModsOverview()
  return (
    <div className="ht-screen ht-ports ht-pmods">
      <h1>Port mods</h1>
      {!rows.length ? <Empty title="No mods yet"><p>No app in your library has mods.</p></Empty> : (
        <div className="ht-moddoors" data-list>
          {rows.map(({ entry, installed }) => (
            <Link key={entry.key} to={`/recomps/app/${entry.app?.slug ?? entry.key}`} data-focus-id={entry.key} style={ground(entry.name)}>
              <Icon name="mods" /><strong>{portName(entry)}</strong><span>{installed} installed</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export function PortSettings() {
  const { search, setSearch, input } = usePortSettings()
  return (
    <div className="ht-screen ht-ports ht-psettings ht-settings">
      <div className="ht-head">
      <h1 className="ht-grow">Port settings</h1>
      <label className="ht-search"><Icon name="search" /><input ref={input} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search settings (Ctrl+F)" aria-label="Search settings" /></label>
      </div>
      {!search.trim() && <section><LookRows /></section>}
      <PortSettingsRows search={search} />
      <Credit />
    </div>
  )
}
