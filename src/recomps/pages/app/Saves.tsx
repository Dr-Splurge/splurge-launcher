// The app page's Saves tab: where they are, the backups, and the sync folder.
import { useCallback, useEffect, useState } from 'react'
import { errorText, recomps } from '../../api'
import { confirm, run, showError, showToast } from '../../actions'
import { bytes, computerName } from '../../format'
import { Button, Failed, Spinner } from '../../components/ui'
import { Toggle } from '../../components/menus'
import type { Entry, SaveBackup, SaveState } from '../../types'

const from = { catalog: 'Listed in the catalog', found: 'Found while playing, approved by you', user: 'Added by you' }
const why = { played: 'After playing', update: 'Before an update', uninstall: 'Before uninstalling', restore: 'Before a restore', manual: 'By you', sync: 'For sync' }
const syncText = {
  off: 'Not synced.', same: 'In step with the sync folder.', 'ours-newer': 'The saves here are newer. They are copied over after you play, or when you press Back up now.',
  'theirs-newer': 'The sync folder has newer saves. They are taken when you press Play.', conflict: 'Both changed. Play asks which to keep.',
  'folder-missing': "The sync folder can't be found, so nothing is synced.",
}
const when = (at: number) => new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

export function Saves({ entry }: { entry: Entry }) {
  const [state, setState] = useState<SaveState>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => recomps.saves(entry.key).then(s => { setState(s); setError('') }, e => setError(errorText(e))), [entry.key])
  useEffect(() => { load() }, [load, entry]) // a new entry object means something changed, saves included

  const work = async (job: () => Promise<unknown>) => {
    setBusy(true)
    await run(job())
    await load()
    setBusy(false)
  }
  const restore = async (b: SaveBackup) => {
    const yes = await confirm('Restore these saves?', <>
      <p>The saves in these places are replaced with the ones from {when(b.at)}:</p>
      <ul className="max-h-40 overflow-y-auto rounded-lg bg-black/30 px-3 py-2 text-xs">{state!.places.map(p => <li key={p.path} className="break-all">{p.path}</li>)}</ul>
      <p>Your current saves are backed up first.</p>
    </>, 'Restore')
    if (yes) await work(async () => {
      const { replaced } = await recomps.restoreBackup(entry.key, b.id)
      showToast({ text: `Restored ${replaced} file${replaced === 1 ? '' : 's'}` })
    })
  }
  const remove = async (b: SaveBackup) => {
    if (await confirm('Delete this backup?', <p>The backup from {when(b.at)} is deleted for good. Your saves are not touched.</p>, 'Delete', true)) await work(() => recomps.deleteBackup(entry.key, b.id))
  }
  const now = () => work(async () => { if (!await recomps.backupNow(entry.key)) await showError('Nothing to back up: nothing has changed since the last backup, or there are no saves yet.', 'No new backup') })

  if (error) return <Failed message={error} retry={load} />
  if (!state) return <Spinner />
  return (
    <div className="space-y-5 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-gray-300">{entry.savesOff ? 'Backups and sync are off for this app.' : state.asks ? 'The sync folder has saves from another computer. Play asks before taking them.' : syncText[state.sync]}</p>
        <span className="text-muted">Back up and sync this app</span>
        <Toggle on={!entry.savesOff} aria-label="Back up and sync this app" onClick={() => work(() => recomps.setSavesOff(entry.key, !entry.savesOff))}>{entry.savesOff ? 'Off' : 'On'}</Toggle>
      </div>
      {state.warning && <p role="alert" className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-amber-200">{state.warning}</p>}

      {!entry.savesOff && state.unknown?.map(u => <Button key={u.label} disabled={busy} onClick={() => work(() => recomps.pickSyncPlace(entry.key, u.label))}>Pick the folder for {u.name}…</Button>)}

      <section>
        <h2 className="mb-1 font-bold">Where the saves are</h2>
        {!state.known && <p className="text-muted">Not known yet. Play the app and folders it writes to are suggested here, or add the folder yourself.</p>}
        {state.places.map(p => (
          <div key={p.path} className="mt-1 flex items-center gap-3 rounded-lg bg-black/25 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="break-all">{p.path}</p>
              <p className="text-xs text-muted">{from[p.from]}{!p.exists && ' · nothing there yet'}</p>
            </div>
            {p.from !== 'catalog' && <Button className="!py-1 !text-xs" disabled={busy} onClick={() => work(() => recomps.removeSavePlace(entry.key, p.path))}>Remove</Button>}
          </div>
        ))}
        {state.suggestions.map(s => (
          <div key={s} className="mt-1 flex items-center gap-3 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="break-all">{s}</p>
              <p className="text-xs text-muted">The app wrote here while you played. Are these its saves?</p>
            </div>
            <Button kind="primary" className="!py-1 !text-xs" disabled={busy} onClick={() => work(() => recomps.approveSavePlace(entry.key, s))}>Use this folder</Button>
          </div>
        ))}
        <Button className="mt-2" disabled={busy} onClick={() => work(() => recomps.pickSavePlace(entry.key))}>Add folder…</Button>
      </section>

      <section>
        <div className="mb-1 flex items-center gap-3">
          <h2 className="flex-1 font-bold">Backups</h2>
          <Button kind="primary" disabled={busy || !state.known || entry.savesOff} onClick={now}>{busy ? 'Working…' : 'Back up now'}</Button>
        </div>
        {!state.backups.length && <p className="text-muted">No backups yet.</p>}
        {state.backups.map(b => (
          <div key={`${b.from}-${b.id}`} className="mt-1 flex flex-wrap items-center gap-3 rounded-lg bg-black/25 px-3 py-2">
            <div className="min-w-[12rem] flex-1">
              <p className="font-semibold">{when(b.at)}</p>
              <p className="text-xs text-muted">{[why[b.why], bytes(b.bytes), `${b.files} file${b.files === 1 ? '' : 's'}`, b.version && `version ${b.version}`, computerName(b)].filter(Boolean).join(' · ')}</p>
            </div>
            <Button className="!py-1 !text-xs" disabled={busy || entry.running} onClick={() => restore(b)}>Restore</Button>
            {b.from === 'here' && <Button kind="quiet" className="!py-1 !text-xs" disabled={busy} onClick={() => remove(b)}>Delete</Button>}
          </div>
        ))}
      </section>
    </div>
  )
}
