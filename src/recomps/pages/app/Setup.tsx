// The app page's "Setup" part: the user's game files, and the port's own setup step.
import { useEffect, useState } from 'react'
import { errorText, recomps } from '../../api'
import { run } from '../../actions'
import { gameFiles } from '../../components/GameFiles'
import { Button } from '../../components/ui'
import type { Entry, SetupStatus } from '../../types'

const chips = { ready: ['Ready', 'bg-emerald-500/20 text-emerald-300'], missing: ['Missing', 'bg-amber-400/20 text-amber-200'], skipped: ['Skipped', 'bg-white/10 text-gray-300'] }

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
    <span key={s.id} className="flex items-center rounded-full border border-amber-300/40 bg-black/50 text-xs">
      <button className="rounded-full py-1.5 pl-3 pr-2 hover:text-amber-200" onClick={() => gameFiles(entry.key, s.id)}>Choose {s.label}</button>
      <button className="rounded-full py-1.5 pl-1 pr-3 text-muted hover:text-white" aria-label={`Dismiss ${s.label}`} onClick={() => run(recomps.setupSkip(entry.key, s.id, true))}>✕</button>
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
  if (!status || (!status.slots.length && !status.step)) return error ? <p className="mt-3 text-sm text-amber-200">{error}</p> : null
  const step = async () => { setRunning(true); await run(recomps.runSetupStep(entry.key)); setRunning(false) }

  return (
    <section className="mt-3 rounded-2xl border border-white/10 bg-surface/70 p-4 text-sm">
      <div className="flex items-center gap-3">
        <h2 className="flex-1 font-bold">Setup</h2>
        {status.slots.length > 0 && <Button kind="quiet" className="!py-1 !text-xs" onClick={() => run(recomps.setSetupOff(entry.key, !status.off))}>{status.off ? 'Turn easy setup on' : 'Turn easy setup off'}</Button>}
      </div>
      {status.off ? <p className="text-muted">Easy setup is off for this app: Play starts it without asking for files.</p> : status.slots.map(s => (
        <div key={s.id} className="mt-2 flex flex-wrap items-center gap-3">
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${chips[s.state][1]}`}>{chips[s.state][0]}</span>
          <div className="min-w-0 flex-1">
            <p>{s.label}{!s.required && <span className="text-muted"> · optional</span>}</p>
            {s.using && <p className="break-all text-xs text-muted">{s.using}</p>}
          </div>
          <Button data-autofocus className="!py-1 !text-xs" onClick={() => gameFiles(entry.key, s.id)}>{s.state === 'ready' ? 'Change…' : 'Choose…'}</Button>
        </div>
      ))}
      {status.step && (
        <div className="mt-3 border-t border-white/10 pt-3">
          <p>This app has its own setup step. It runs this, only when you press the button:</p>
          <pre tabIndex={0} className="my-2 whitespace-pre-wrap break-all rounded-lg bg-black/40 p-3 text-xs">{status.step.command}</pre>
          <Button kind="primary" disabled={running} onClick={step}>{running ? 'Running…' : status.step.label}</Button>
        </div>
      )}
    </section>
  )
}
