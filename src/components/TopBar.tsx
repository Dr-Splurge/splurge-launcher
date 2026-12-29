import { useEffect, useState } from 'react'
import logoImg from '../assets/logo.png'

export const noDrag = { WebkitAppRegion: 'no-drag' } as React.CSSProperties

function Clock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(t)
  }, [])
  return <span className="text-sm text-gray-300 tabular-nums whitespace-nowrap">{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
}

export const barClass = 'relative z-20 flex items-center h-11 px-4 gap-3 select-none overflow-visible bg-gradient-to-b from-black/50 to-transparent'
export const barStyle = { WebkitAppRegion: 'drag' } as React.CSSProperties

export function Brand({ top, bottom }: { top: string; bottom: string }) {
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <img src={logoImg} alt="" className="h-7 w-7 object-contain" draggable={false} />
      <span className="font-black tracking-wider text-[0.6rem] leading-tight text-white/90 whitespace-nowrap">
        {top}<br /><span className="text-accent">{bottom}</span>
      </span>
    </div>
  )
}

// Clock and window buttons.
export function BarEnd() {
  return (
    <div className="flex items-center gap-3 shrink-0 justify-end" style={noDrag}>
      <Clock />
      {window.api?.deck ? (
        // Steam Deck: always full screen, so a plain Exit (reachable with the controller) replaces the window buttons.
        <button onClick={() => window.api.close()}
          className="px-2.5 py-1 rounded-md text-xs font-semibold text-gray-300 hover:text-white hover:bg-red-500/70 transition-colors">
          Exit
        </button>
      ) : (
      <div className="flex -mr-3">
        {[
          { on: () => window.api.minimize(), icon: <rect y="4.5" width="10" height="1" fill="currentColor" />, hover: 'hover:bg-white/10', name: 'Minimize' },
          { on: () => window.api.maximize(), icon: <rect x=".5" y=".5" width="9" height="9" fill="none" stroke="currentColor" />, hover: 'hover:bg-white/10', name: 'Maximize' },
          { on: () => window.api.close(), icon: <path d="M0 0l10 10M10 0L0 10" stroke="currentColor" strokeWidth="1.2" />, hover: 'hover:bg-red-500/80', name: 'Close' },
        ].map(b => (
          <button key={b.name} tabIndex={-1} title={b.name} onClick={b.on}
            className={`w-10 h-9 flex items-center justify-center rounded text-gray-300 transition-colors ${b.hover}`}>
            <svg width="10" height="10" viewBox="0 0 10 10">{b.icon}</svg>
          </button>
        ))}
      </div>
      )}
    </div>
  )
}
