import { useEffect, useState, type ReactNode } from 'react'
import { recomps } from '../../api'
import { chooseProgram, pick, remove, rename, run, uninstall } from '../../actions'
import { date, portName } from '../../format'
import { hasUpdate } from '../../store'
import { Button } from '../../components/ui'
import type { Entry } from '../../types'

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-3 border-b border-white/10 py-3 text-sm">
    <span className="w-32 shrink-0 text-muted">{label}</span>
    {children}
  </div>
)
const field = 'rounded-lg border border-white/10 bg-surface-dark px-3 py-2 text-sm text-white focus:border-accent'

export function Manage({ entry }: { entry: Entry }) {
  const i = entry.installed
  const [options, setOptions] = useState(entry.launchOptions ?? '')
  useEffect(() => setOptions(entry.launchOptions ?? ''), [entry.launchOptions])
  const saveOptions = () => { if (options !== (entry.launchOptions ?? '')) run(recomps.setEntry(entry.key, { launchOptions: options })) }

  const move = async () => {
    const s = await recomps.settings()
    const dirs = [...new Set([s.appsDir, ...s.extraAppsDirs])]
    const dir = await pick('Move to which apps folder?', dirs.map(d => ({ id: d, label: d })), '')
    if (dir) await run(recomps.moveApp(entry.key, dir))
  }
  const pre = entry.prereleases === undefined ? '' : String(entry.prereleases)

  return (
    <div>
      <Row label="Name"><span className="min-w-0 flex-1 break-words">{portName(entry)}</span><Button onClick={() => rename(entry)}>Rename</Button></Row>
      {i && <>
        <Row label="Folder"><span className="min-w-0 flex-1 break-all">{i.dir}</span><Button onClick={() => run(recomps.openFolder(entry.key))}>Open folder</Button>
          {entry.kind !== 'local' && <Button onClick={move}>Move…</Button>}</Row>
        <Row label="Version">
          <span className="flex-1">{i.version} · installed {date(i.installedAt)}<br />
            <span className={i.checked ? 'text-emerald-400' : 'text-amber-300'}>{i.checked ? 'Download matched its checksum' : 'Download was not checked'}</span></span>
          {hasUpdate(entry) && <Button onClick={() => run(recomps.setEntry(entry.key, { skipVersion: entry.update!.version }))}>Skip {entry.update!.version}</Button>}
        </Row>
        <Row label="Updates">
          <select value={entry.updateMode ?? ''} onChange={e => run(recomps.setEntry(entry.key, { updateMode: (e.target.value || undefined) as Entry['updateMode'] }))} aria-label="Update method" className={field}>
            <option value="">Follow the setting</option>
            <option value="ask">Ask me</option>
            <option value="auto">Automatically</option>
            <option value="pinned">Keep this version</option>
          </select>
        </Row>
        <Row label="Update timing">
          <select value={entry.timing ?? ''} onChange={e => run(recomps.setMeta(entry.key, { timing: (e.target.value || undefined) as Entry['timing'] }))} aria-label="Update timing" className={field}>
            <option value="">Follow the setting</option>
            <option value="wait">Wait for the 48 hour check</option>
            <option value="early">Get updates right away</option>
          </select>
          <span className="min-w-[14rem] flex-1 text-xs text-muted">{entry.timing === 'early' ? 'Takes a new version before the catalog has finished checking it.' : entry.timing === 'wait' ? 'Only takes versions the catalog has checked, about two days after release.' : ''}</span>
        </Row>
        <Row label="Pre-releases">
          <select value={pre} onChange={e => run(recomps.setMeta(entry.key, { prereleases: e.target.value ? e.target.value === 'true' : undefined }))} aria-label="Pre-releases" className={field}>
            <option value="">Follow the setting</option><option value="true">Include test versions</option><option value="false">Finished versions only</option>
          </select>
        </Row>
        <Row label="Program"><span className="min-w-0 flex-1 break-all">{i.exe || 'Asked on next Play'}</span><Button onClick={() => chooseProgram(entry.key)}>Change program</Button></Row>
      </>}
      <Row label="Launch options">
        <input value={options} onChange={e => setOptions(e.target.value)} onBlur={saveOptions} onKeyDown={e => { if (e.key === 'Enter') saveOptions() }}
          placeholder="VAR=1 -flag" aria-label="Launch options" className={`${field} min-w-0 flex-1`} />
      </Row>
      <div className="mt-4 flex flex-wrap gap-2">
        {i ? <Button kind="danger" disabled={entry.running} onClick={() => uninstall(entry)}>Uninstall</Button>
          : <Button kind="danger" onClick={() => remove(entry)}>Remove from library</Button>}
      </div>
    </div>
  )
}
