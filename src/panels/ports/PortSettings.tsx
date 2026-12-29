// The app page's Port settings tab: the switches, choices and sliders the port itself offers.
import { useEffect, useState } from 'react'
import { recomps } from '../../recomps/api'
import { run } from '../../recomps/actions'
import { Toggle } from './menus'
import { Button, Field, Badge } from '../../ui'
import type { PortSetting } from '../../recomps/types'

type Value = string | number | boolean

function Control({ s, off, set }: { s: PortSetting; off: boolean; set: (v: Value) => void }) {
  const [draft, setDraft] = useState(s.value)
  useEffect(() => setDraft(s.value), [s.value])
  const commit = () => { if (draft !== null && draft !== s.value) set(draft) }
  if (s.kind === 'switch') return <Toggle on={s.value === true} disabled={off} aria-label={s.label} onClick={() => set(s.value !== true)}>{s.value === true ? 'On' : 'Off'}</Toggle>
  if (s.kind === 'choice') return (
    <span className="ui-choice"><select value={String(s.value ?? '')} disabled={off} aria-label={s.label} onChange={e => set(e.target.value)}>
      {s.value === null && <option value="">Not set</option>}
      {s.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select></span>
  )
  if (s.kind === 'slider') {
    const min = s.min ?? 0, max = s.max ?? 100, step = s.step ?? 1
    // Rounded to the step, so 0.1 steps don't drift.
    const by = (d: number) => set(Math.min(max, Math.max(min, +(Number(s.value ?? min) + d).toFixed(6))))
    return (
      <div className="flex items-center gap-2">
        <Button className="!px-3 !py-1" disabled={off} aria-label={`Lower ${s.label}`} onClick={() => by(-step)}>−</Button>
        <span className="ui-slider w-40"><input type="range" min={min} max={max} step={step} value={Number(draft ?? min)} disabled={off} aria-label={s.label} className="w-full"
          onChange={e => setDraft(+e.target.value)} onPointerUp={commit} onBlur={commit}
          onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); by(e.key === 'ArrowRight' ? step : -step) } }} /></span>
        <Button className="!px-3 !py-1" disabled={off} aria-label={`Raise ${s.label}`} onClick={() => by(step)}>+</Button>
        <span className="w-12 text-right tabular-nums">{draft === null ? '' : String(draft)}</span>
      </div>
    )
  }
  return <Field value={String(draft ?? '')} disabled={off} aria-label={s.label} onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') commit() }} className="w-56" />
}

export function PortSettings({ appKey, list, running, reload }: { appKey: string; list: PortSetting[]; running: boolean; reload: () => unknown }) {
  const [advanced, setAdvanced] = useState(false)
  const set = async (id: string, value: Value) => { await run(recomps.setPortSetting(appKey, id, value)); await reload() }
  const shown = list.filter(s => advanced || !s.advanced)
  const groups = [...new Set(shown.map(s => s.group ?? ''))]
  return (
    <div className="p-port-settings space-y-4 text-sm">
      {running && <p><Badge tone="warn" className="!inline !whitespace-normal">Close the app to change its settings.</Badge></p>}
      {groups.map(g => (
        <section key={g}>
          {g && <h2 className="mb-1 font-bold">{g}</h2>}
          {shown.filter(s => (s.group ?? '') === g).map(s => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 border-b py-2.5">
              <div className="min-w-[12rem] flex-1">
                <p>{s.label}</p>
                {s.help && <p className="text-xs ui-row-note">{s.help}</p>}
              </div>
              <Control s={s} off={running || !!s.disabled} set={v => set(s.id, v)} />
              <Button kind="quiet" className="!py-1 !text-xs" aria-label={`Reset ${s.label}`}
                disabled={running || !!s.disabled || s.initial === undefined || s.initial === null || s.value === s.initial} onClick={() => set(s.id, s.initial!)}>Reset</Button>
            </div>
          ))}
        </section>
      ))}
      {list.some(s => s.advanced) && <Toggle on={advanced} onClick={() => setAdvanced(!advanced)}>Advanced</Toggle>}
    </div>
  )
}
