import type { HTMLAttributes, ReactNode } from 'react'
import { Button } from './controls'

export const Spinner = ({ className = '' }: { className?: string }) => <span role="status" aria-label="Working" className={`ui-spinner ${className}`} />

export function Badge({ tone, className = '', children }: { tone: 'good' | 'warn' | 'bad' | 'info'; className?: string; children: ReactNode }) {
  return <span data-tone={tone} className={`ui-badge ${className}`}>{children}</span>
}

// Without a value the length is not known yet, and the bar just moves.
export function Progress({ value, label, className = '' }: { value?: number; label?: string; className?: string }) {
  const percent = value === undefined ? undefined : Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className={`ui-progress ${className}`}>
      <span style={percent === undefined ? undefined : { width: `${percent}%` }} />
    </span>
  )
}

type RowProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & { title: ReactNode; note?: ReactNode; lead?: ReactNode; below?: ReactNode; disabled?: boolean; busy?: boolean }
export function Row({ title, note, lead, below, disabled, busy, children, className = '', ...rest }: RowProps) {
  return (
    <div {...rest} data-disabled={disabled || undefined} aria-busy={busy || undefined} className={`ui-row ${className}`}>
      {lead}
      <div className="ui-row-text">
        <div className="ui-row-title">{title}</div>
        {note && <div className="ui-row-note">{note}</div>}
      </div>
      <div className="ui-row-end">{busy && <Spinner />}{children}</div>
      {below && <div className="ui-row-below">{below}</div>}
    </div>
  )
}

export function Section({ title, action, className = '', children }: { title: ReactNode; action?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <section className={`ui-section ${className}`}>
      <div className="ui-section-head"><h2>{title}</h2>{action}</div>
      {children}
    </section>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="ui-empty">
      <div>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  )
}

export function Failed({ message, retry, busy }: { message: string; retry?: () => void; busy?: boolean }) {
  return (
    <div role="alert" className="ui-failed">
      <h2>Could not load this</h2>
      <p>{message}</p>
      {retry && <Button busy={busy} icon="refresh" onClick={retry}>Retry</Button>}
    </div>
  )
}

export function Skeleton({ shape, count = 1 }: { shape: 'row' | 'cover' | 'text'; count?: number }) {
  return (
    <div role="status" aria-label="Loading" data-shape={shape} className="ui-skeleton">
      {Array.from({ length: count }, (_, i) => <span key={i} />)}
    </div>
  )
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="ui-facts">
      {items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  )
}
