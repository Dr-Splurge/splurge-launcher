import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, MouseEvent } from 'react'
import { Icon, type IconName } from './icon'
import { Spinner } from './feedback'

export type ButtonKind = 'main' | 'quiet' | 'danger' | 'plain'
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ButtonKind; size?: 'small' | 'big'; icon?: IconName; busy?: boolean }

// Busy keeps the button focusable (the pad would lose its place on a disabled one) but drops clicks.
const guard = (busy: boolean | undefined, onClick?: (e: MouseEvent<HTMLButtonElement>) => void) =>
  busy ? (e: MouseEvent) => e.preventDefault() : onClick

export function Button({ kind = 'plain', size, icon, busy, className = '', children, onClick, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} {...rest} data-kind={kind} data-size={size} aria-busy={busy || undefined}
      onClick={guard(busy, onClick)} className={`ui-button ${className}`}>
      {busy ? <Spinner /> : icon && <Icon name={icon} />}
      {children}
    </button>
  )
}

export function IconButton({ icon, label, busy, className = '', onClick, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; busy?: boolean }) {
  return (
    <button type={type} title={label} aria-label={label} {...rest} aria-busy={busy || undefined}
      onClick={guard(busy, onClick)} className={`ui-icon-button ${className}`}>
      {busy ? <Spinner /> : <Icon name={icon} />}
    </button>
  )
}

export function Switch({ on, set, label, busy, className = '', ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { on: boolean; set: (on: boolean) => void; label: string; busy?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} {...rest} aria-busy={busy || undefined}
      onClick={guard(busy, () => set(!on))} className={`ui-switch ${className}`}>
      <span className="ui-switch-label">{label}</span>
      {busy && <Spinner />}
      <span className="ui-switch-track" aria-hidden="true"><span className="ui-switch-knob" /></span>
    </button>
  )
}

type Common = { disabled?: boolean; busy?: boolean; className?: string; 'data-state'?: string }

// A native select, so A on the controller still cycles it.
export function Choice<V extends string>({ label, value, options, set, disabled, busy, className = '', ...rest }: Common & { label: string; value: V; options: [V, string][]; set: (v: V) => void }) {
  return (
    <label className={`ui-choice ${className}`} aria-busy={busy || undefined}>
      <span className="ui-label">{label}</span>
      {busy && <Spinner />}
      <select {...rest} value={value} disabled={disabled} aria-busy={busy || undefined} onChange={e => { if (!busy) set(e.target.value as V) }}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  )
}

export function Slider({ label, value, min, max, step, unit = '', set, disabled, busy, className = '', ...rest }: Common & { label: string; value: number; min: number; max: number; step: number; unit?: string; set: (v: number) => void }) {
  return (
    <label className={`ui-slider ${className}`} aria-busy={busy || undefined}>
      <span className="ui-label">{label}</span>
      {busy && <Spinner />}
      <input {...rest} type="range" value={value} min={min} max={max} step={step} disabled={disabled} aria-busy={busy || undefined}
        aria-valuetext={`${value}${unit}`} onChange={e => { if (!busy) set(Number(e.target.value)) }} />
      <output>{value}{unit}</output>
    </label>
  )
}

export function Field({ icon, busy, className = '', 'data-state': state, ...rest }: InputHTMLAttributes<HTMLInputElement> & { icon?: IconName; busy?: boolean; 'data-state'?: string }) {
  return (
    <span className={`ui-field ${className}`} data-state={state} data-disabled={rest.disabled || undefined} aria-busy={busy || undefined}>
      {icon && <Icon name={icon} />}
      <input type="text" {...rest} />
      {busy && <Spinner />}
    </span>
  )
}

export type Item<T extends string = string> = { id: T; label: ReactNode; disabled?: boolean; busy?: boolean; 'data-state'?: string }
type Picker<T extends string> = { items: Item<T>[]; at: T; set: (id: T) => void; className?: string }

function picker<T extends string>(base: 'ui-tabs' | 'ui-segmented', { items, at, set, className = '' }: Picker<T>) {
  const tabs = base === 'ui-tabs'
  return (
    <div role={tabs ? 'tablist' : 'group'} className={`${base} ${className}`}>
      {items.map(({ id, label, busy, ...rest }) => (
        <button key={id} type="button" {...rest} role={tabs ? 'tab' : undefined} data-tab={tabs ? id : undefined}
          aria-selected={tabs ? id === at : undefined} aria-pressed={tabs ? undefined : id === at}
          aria-busy={busy || undefined} onClick={guard(busy, () => set(id))}>
          {busy && <Spinner />}
          {label}
        </button>
      ))}
    </div>
  )
}
export const Tabs = <T extends string>(props: Picker<T>) => picker('ui-tabs', props)
export const Segmented = <T extends string>(props: Picker<T>) => picker('ui-segmented', props)

export function Chip({ on, onClick, busy, className = '', children, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { on?: boolean; onClick?: () => void; busy?: boolean }) {
  if (!onClick) return <span className={`ui-chip ${className}`}>{children}</span>
  return (
    <button type="button" {...rest} aria-pressed={on} aria-busy={busy || undefined} onClick={guard(busy, onClick)} className={`ui-chip ${className}`}>
      {busy && <Spinner />}
      {children}
    </button>
  )
}
