// The building blocks of a Settings page, shared by its sections.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Toggle } from './menus'
import { Button } from '../../ui'

export const Search = createContext('')
export const Only = createContext('')

// A setting; hidden when the search doesn't match its title or note.
export function Row({ title, note, children, below }: { title: string; note?: string; children?: ReactNode; below?: ReactNode }) {
  const q = useContext(Search)
  if (q && !`${title} ${note ?? ''}`.toLowerCase().includes(q)) return null
  return (
    <div data-row className="p-setting ui-row !block p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[12rem] flex-1">
          <p className="font-semibold">{title}</p>
          {note && <p className="break-words text-xs ui-row-note">{note}</p>}
        </div>
        {children}
      </div>
      {below}
    </div>
  )
}
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const only = useContext(Only)
  if (only && only !== title) return null
  return <section className="space-y-2 [&:not(:has([data-row]))]:hidden"><h2 className="ui-row-title pt-3 text-sm">{title}</h2>{children}</section>
}

export const Switch = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) =>
  <Toggle on={on} aria-label={label} onClick={() => set(!on)}>{on ? 'On' : 'Off'}</Toggle>

export const Item = ({ label, children }: { label: string; children: ReactNode }) =>
  <div className="ui-row mt-2 flex flex-wrap items-center gap-2 px-3 py-2"><span className="min-w-0 flex-1 break-all text-sm">{label}</span>{children}</div>

export function Slider({ label, value, min, max, step, unit = '%', set }: { label: string; value: number; min: number; max: number; step: number; unit?: string; set: (v: number) => void }) {
  // Set on release: changing the interface size under the pointer would move the slider away from it.
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const to = (v: number) => set(Math.min(max, Math.max(min, v)))
  return (
    <div className="flex items-center gap-2">
      <Button className="!px-3 !py-1" aria-label={`${label}: lower`} onClick={() => to(value - step)}>−</Button>
      <span className="ui-slider w-36"><input type="range" min={min} max={max} step={step} value={draft} aria-label={label} className="w-full"
        onChange={e => setDraft(+e.target.value)} onPointerUp={() => to(draft)}
        onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); to(value + (e.key === 'ArrowRight' ? step : -step)) } }} /></span>
      <Button className="!px-3 !py-1" aria-label={`${label}: higher`} onClick={() => to(value + step)}>+</Button>
      <span className="w-12 text-right text-sm tabular-nums">{draft}{unit}</span>
    </div>
  )
}
