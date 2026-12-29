import { useEffect, useState, type AnchorHTMLAttributes } from 'react'
import { recomps } from '../recomps/api'
import { Button } from './controls'
import { Icon } from './icon'

// Controller button hint. Its colour comes from data-k.
export const Glyph = ({ k }: { k: string }) => <span data-k={k} data-round={k.length === 1 || undefined} className="ui-glyph">{k}</span>

export function WindowButtons() {
  if (window.api?.deck) return <div className="ui-window"><Button kind="quiet" size="small" onClick={() => window.api.close()}>Exit</Button></div>
  return (
    <div className="ui-window">
      {([['Minimize', 'windowMin', 'minimize'], ['Maximize', 'windowMax', 'maximize'], ['Close', 'windowClose', 'close']] as const).map(([label, icon, call]) => (
        <button key={call} type="button" tabIndex={-1} title={label} aria-label={label} data-call={call} onClick={() => window.api[call]()}><Icon name={icon} /></button>
      ))}
    </div>
  )
}

export function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t) }, [])
  return <span className="ui-clock">{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
}

export function Link({ url, className = '', children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { url: string }) {
  return (
    <a {...rest} href={url} className={`ui-link ${className}`} onClick={e => { e.preventDefault(); void recomps.openLink(url) }}>
      {children ?? url}
    </a>
  )
}
