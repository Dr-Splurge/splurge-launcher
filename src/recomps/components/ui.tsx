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

export const Offline = () => <p className="mb-3"><Badge tone="warn">The catalog could not be reached. Showing saved copies.</Badge></p>

const Link = ({ url, children }: { url: string; children: ReactNode }) =>
  <button onClick={() => recomps.openLink(url).catch(() => {})} className="rounded text-left text-accent hover:text-accent-hover hover:underline">{children}</button>

export const Credit = () => (
  <p className="mt-10 text-center text-xs text-muted">
    <Link url="https://quiverlauncher.com">Catalog by Quiver</Link> · Not affiliated with Quiver
  </p>
)
