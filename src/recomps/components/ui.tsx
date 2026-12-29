import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { recomps } from '../api'
import { Badge, Button as UiButton } from '../../ui'

const kinds = {
  plain: 'bg-white/10 hover:bg-white/15 text-white',
  primary: 'bg-accent hover:bg-accent-hover text-white',
  go: 'bg-go hover:bg-go-hover text-white',
  danger: 'bg-red-600/80 hover:bg-red-600 text-white',
  quiet: 'text-gray-300 hover:text-white hover:bg-white/5',
}
export function Button({ kind = 'plain', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof kinds }) {
  return <button {...props} className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none ${kinds[kind]} ${className}`} />
}

// Ending a running app loses anything it hasn't saved, so it takes a second press.
export function StopButton({ appKey, className = '' }: { appKey: string; className?: string }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <UiButton kind={armed ? 'danger' : 'plain'} className={className} title="Running. Stops the app." onBlur={() => setArmed(false)}
      onClick={() => { if (!armed) return setArmed(true); setArmed(false); recomps.stopApp(appKey).catch(e => console.error(e)) }}>
      {armed ? 'Press again' : 'Stop'}
    </UiButton>
  )
}

// Tries each picture in turn, then shows the name on a plain tile. The parent sets the size, so nothing jumps.
export function Art({ sources, name, className = '' }: { sources: (string | undefined)[]; name: string; className?: string }) {
  const list = sources.filter((s): s is string => !!s && /^(https:|data:image\/)/.test(s))
  const [failed, setFailed] = useState<string[]>([])
  const src = list.find(s => !failed.includes(s))
  if (!src) return <div className={`flex items-center justify-center overflow-hidden bg-gradient-to-br from-surface-light to-surface p-3 text-center text-sm font-bold text-white/80 ${className}`}>{name}</div>
  return <img src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(f => [...f, src])} className={`object-cover bg-surface-light/60 ${className}`} />
}

export const Spinner = () => <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-accent" /></div>

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-surface/60 px-6 py-14 text-center">
      <p className="text-lg font-bold">{title}</p>
      <div className="mt-2 flex flex-col items-center gap-3 text-sm text-muted">{children}</div>
    </div>
  )
}
export const Failed = ({ message, retry }: { message: string; retry: () => void }) => (
  <Empty title="Could not load this"><p>{message}</p><Button kind="primary" onClick={retry}>Retry</Button></Empty>
)
export const field = 'rounded-lg border border-white/10 bg-surface-dark px-3 py-2 text-sm text-white focus:border-accent'
export const Offline = () => <p className="mb-3"><Badge tone="warn">The catalog could not be reached. Showing saved copies.</Badge></p>

export const Chip = ({ children, className = '' }: { children: ReactNode; className?: string }) =>
  <span className={`rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-gray-200 whitespace-nowrap ${className}`}>{children}</span>

export const Progress = ({ value }: { value: number }) => (
  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40"><div className="h-full bg-accent transition-all" style={{ width: `${value * 100}%` }} /></div>
)

export const Link = ({ url, children }: { url: string; children: ReactNode }) =>
  <button onClick={() => recomps.openLink(url).catch(() => {})} className="rounded text-left text-accent hover:text-accent-hover hover:underline">{children}</button>

export const Credit = () => (
  <p className="mt-10 text-center text-xs text-muted">
    <Link url="https://quiverlauncher.com">Catalog by Quiver</Link> · Not affiliated with Quiver
  </p>
)
