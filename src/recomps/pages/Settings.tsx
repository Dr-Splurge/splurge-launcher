import { useEffect, useState, type ReactNode } from 'react'
import { errorText, recomps } from '../api'
import { run, showError } from '../actions'
import { Button, Credit, Failed, Spinner } from '../components/ui'
import type { RecompsSettings } from '../types'

const Row = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface/80 p-4">
    <div className="min-w-[12rem] flex-1">
      <p className="font-semibold">{title}</p>
      {note && <p className="break-all text-xs text-muted">{note}</p>}
    </div>
    {children}
  </div>
)
const field = 'rounded-lg border border-white/10 bg-surface-dark px-3 py-2 text-sm text-white focus:border-accent'

export function Settings() {
  const [settings, setSettings] = useState<RecompsSettings>()
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const load = () => { setError(''); recomps.settings().then(setSettings, e => setError(errorText(e))) }
  useEffect(load, [])

  const save = (patch: Partial<RecompsSettings>) => recomps.setSettings(patch).then(setSettings, e => showError(errorText(e)))
  const changeFolder = async () => {
    const dir = await recomps.pickFolder()
    if (dir) await save({ appsDir: dir })
  }

  if (error) return <Failed message={error} retry={load} />
  if (!settings) return <Spinner />
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-2xl font-black">Settings</h1>
      <Row title="Apps folder" note={settings.appsDir}><Button onClick={changeFolder}>Change</Button></Row>
      <Row title="Updates" note="Can be set differently for each app under Manage.">
        <select value={settings.updateMode} onChange={e => save({ updateMode: e.target.value as RecompsSettings['updateMode'] })} aria-label="Updates" className={field}>
          <option value="ask">Ask me</option>
          <option value="auto">Automatically</option>
        </select>
      </Row>
      <Row title="Downloads at once">
        <select value={settings.maxDownloads} onChange={e => save({ maxDownloads: Number(e.target.value) })} aria-label="Downloads at once" className={field}>
          {[1, 2, 3, 4, 5, 10].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </Row>
      <Row title="Check for updates">
        <Button disabled={checking} onClick={async () => { setChecking(true); await run(recomps.checkUpdates()); setChecking(false) }}>{checking ? 'Checking...' : 'Check now'}</Button>
      </Row>
      <Credit />
    </div>
  )
}
