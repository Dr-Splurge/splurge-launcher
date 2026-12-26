// The building blocks of a Settings page, shared by its sections.
import { createContext, useContext, type ReactNode } from 'react'
import { Toggle } from '../components/menus'

export const Search = createContext('')

// A setting; hidden when the search doesn't match its title or note.
export function Row({ title, note, children, below }: { title: string; note?: string; children?: ReactNode; below?: ReactNode }) {
  const q = useContext(Search)
  if (q && !`${title} ${note ?? ''}`.toLowerCase().includes(q)) return null
  return (
    <div data-row className="rounded-xl bg-surface/80 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[12rem] flex-1">
          <p className="font-semibold">{title}</p>
          {note && <p className="break-words text-xs text-muted">{note}</p>}
        </div>
        {children}
      </div>
      {below}
    </div>
  )
}
export const Section = ({ title, children }: { title: string; children: ReactNode }) =>
  <section className="space-y-2 [&:not(:has([data-row]))]:hidden"><h2 className="pt-3 text-sm font-bold text-accent">{title}</h2>{children}</section>

export const Switch = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) =>
  <Toggle on={on} aria-label={label} onClick={() => set(!on)}>{on ? 'On' : 'Off'}</Toggle>

export const Item = ({ label, children }: { label: string; children: ReactNode }) =>
  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-black/25 px-3 py-2"><span className="min-w-0 flex-1 break-all text-sm">{label}</span>{children}</div>
