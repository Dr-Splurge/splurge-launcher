// The app page's "Setup" part: the user's game files, and the port's own setup step.
import { useEffect, useState } from 'react'
import { errorText, recomps } from '../../recomps/api'
import { run } from '../../recomps/actions'
import { gameFiles } from './GameFiles'
import { Button, Badge } from '../../ui'
import type { Entry, SetupStatus } from '../../recomps/types'

const chips = { ready: ['Ready', 'good'], missing: ['Missing', 'warn'], skipped: ['Skipped', 'info'] } as const

// Easy setup off: the files still missing are offered beside Play, and can be put away.
export function SetupChips({ entry }: { entry: Entry }) {
  const [status, setStatus] = useState<SetupStatus>()
  const [easy, setEasy] = useState(true)
  useEffect(() => {
    if (entry.kind !== 'catalog') return
    recomps.setup(entry.key).then(setStatus, () => {})
    recomps.settings().then(s => setEasy(s.easySetup), () => {})
  }, [entry.key, entry.kind, entry.setup, entry.setupOff, !!entry.installed]) // eslint-disable-line react-hooks/exhaustive-deps
  if (easy && !status?.off) return null
  return <>{status?.slots.filter(s => s.state === 'missing').map(s => (
    <span key={s.id} className="p-setup ui-row !flex-nowrap !gap-0 text-xs">
      <button type="button" className="ui-link py-1.5 pl-3 pr-2" onClick={() => gameFiles(entry.key, s.id)}>Choose {s.label}</button>
      <button className="rounded-full py-1.5 pl-1 pr-3 ui-row-note" aria-label={`Dismiss ${s.label}`} onClick={() => run(recomps.setupSkip(entry.key, s.id, true))}>✕</button>
    </span>
  ))}</>
}

export function Setup({ entry }: { entry: Entry }) {
  const [status, setStatus] = useState<SetupStatus>()
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const installed = !!entry.installed
  useEffect(() => {
    if (entry.kind !== 'catalog') return
    recomps.setup(entry.key).then(setStatus, e => setError(errorText(e)))
  }, [entry.key, entry.kind, entry.setup, entry.setupOff, installed])
  if (!status || (!status.slots.length && !status.step)) return error ? <p className="mt-3"><Badge tone="warn" className="!inline !whitespace-normal">{error}</Badge></p> : null
  const step = async () => { setRunning(true); await run(recomps.runSetupStep(entry.key)); setRunning(false) }

  return (
    <section className="p-setup ui-row !block mt-3 p-4 text-sm">
      <div className="flex items-center gap-3">
        <h2 className="flex-1 font-bold">Setup</h2>
        {status.slots.length > 0 && <Button kind="quiet" className="!py-1 !text-xs" onClick={() => run(recomps.setSetupOff(entry.key, !status.off))}>{status.off ? 'Turn easy setup on' : 'Turn easy setup off'}</Button>}
      </div>
      {status.off ? <p className="ui-row-note">Easy setup is off for this app: Play starts it without asking for files.</p> : status.slots.map(s => (
        <div key={s.id} className="mt-2 flex flex-wrap items-center gap-3">
          <Badge tone={chips[s.state][1]}>{chips[s.state][0]}</Badge>
          <div className="min-w-0 flex-1">
            <p>{s.label}{!s.required && <span className="ui-row-note"> · optional</span>}</p>
            {s.using && <p className="break-all text-xs ui-row-note">{s.using}</p>}
          </div>
          <Button data-autofocus className="!py-1 !text-xs" onClick={() => gameFiles(entry.key, s.id)}>{s.state === 'ready' ? 'Change…' : 'Choose…'}</Button>
        </div>
      ))}
      {status.step && (
        <div className="mt-3 border-t pt-3">
          <p>This app has its own setup step. It runs this, only when you press the button:</p>
          <pre tabIndex={0} className="ui-row !block my-2 whitespace-pre-wrap break-all p-3 text-xs">{status.step.command}</pre>
          <Button kind="main" disabled={running} onClick={step}>{running ? 'Running…' : status.step.label}</Button>
        </div>
      )}
    </section>
  )
}
