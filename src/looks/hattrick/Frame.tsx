import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import logo from '../../assets/logo.png'
import { MusicControls } from '../../panels/ports/MusicControls'
import { Badge, Clock, Icon, WindowButtons, type IconName } from '../../ui'
import { Hints, useActivity, useFrame, useTools } from '../frame'

const placeIcons: Record<string, IconName> = { home: 'home', library: 'library', browse: 'browse', discover: 'browse', mods: 'mods', downloads: 'downloads' }

function Top() {
  const { side, navigate, here } = useFrame()
  const { tools, labels, tv, prefs } = useTools()
  const ports = side === 'ports'
  // Top bar labels: on names every button, off names none; never saved keeps TV and Settings named.
  const off = ports && prefs.barLabels === false
  return (
    <header className="ht-top" data-labels={(ports && labels) || undefined}>
      <Link to={ports ? '/recomps/library' : '/'} className="ht-brand"><img src={logo} alt="" /><span>Splurge Launcher</span></Link>
      <div className="ht-flip">
        <button type="button" aria-pressed={!ports} onClick={() => ports && navigate('/')}>Games</button>
        <button type="button" aria-pressed={ports} onClick={() => !ports && navigate('/recomps')}>Recomps and Ports</button>
      </div>
      <div className="ht-tools">
        {ports && <MusicControls />}
        {ports && tools.map(t => (
          <button key={t.id} type="button" className="ht-tool" title={t.label} aria-label={t.label} onClick={t.act}><Icon name={t.icon} />{labels && <span>{t.label}</span>}</button>
        ))}
        {ports && <button type="button" className="ht-tool" title="TV mode (F11)" aria-label="TV mode (F11)" onClick={tv}><Icon name="tv" />{!off && <span>TV</span>}</button>}
        <Link to={ports ? '/recomps/settings' : '/settings'} className="ht-tool" title="Settings" aria-label="Settings" aria-current={here === 'settings' ? 'page' : undefined}><Icon name="settings" />{!off && <span>Settings</span>}</Link>
        <Clock />
        <WindowButtons />
      </div>
    </header>
  )
}

function Band() {
  const { side, places, here } = useFrame()
  const { count } = useActivity(side)
  const { ids } = useTools()
  return (
    <footer className="ht-band">
      <Hints className="ht-hints" part="left" />
      <nav>
        {places.filter(p => p.id !== 'settings' && (side !== 'ports' || p.id !== 'downloads' || ids.includes('downloads'))).map(p => (
          <Link key={p.id} to={p.to} className="ht-band-item" aria-current={here === p.id ? 'page' : undefined}>
            <Icon name={placeIcons[p.id]} /><span>{p.label}</span>
            {p.id === 'downloads' && count > 0 && <Badge tone="info">{count}</Badge>}
          </Link>
        ))}
      </nav>
      <Hints className="ht-hints" part="right" />
    </footer>
  )
}

// The stripes sweep across when the side changes (not on arriving).
function Wipe() {
  const { side } = useFrame()
  const last = useRef(side)
  const [run, setRun] = useState(0)
  useEffect(() => { if (last.current !== side) { last.current = side; setRun(n => n + 1) } }, [side])
  return run > 0 ? <div key={run} className="ht-wipe" aria-hidden="true" /> : null
}

export function Frame({ at }: { at: 'before' | 'after' }) {
  return at === 'before' ? <Top /> : <><Band /><Wipe /></>
}
