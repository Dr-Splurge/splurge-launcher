import type { CSSProperties } from 'react'
import { Link, useLocation } from 'react-router-dom'
import logo from '../../assets/logo.png'
import { useCollections } from '../../hooks/useCollections'
import { MusicControls } from '../../panels/ports/MusicControls'
import { addPlaylist } from '../../panels/ports/Playlists'
import { askText } from '../../recomps/actions'
import { useStore } from '../../recomps/store'
import { Badge, Button, Clock, Icon, Progress, WindowButtons, type IconName } from '../../ui'
import { Hints, useActivity, useFrame, useTools } from '../frame'
import { setLook, useLook } from '../look'

const placeIcons: Record<string, IconName> = { home: 'home', library: 'library', browse: 'browse', discover: 'browse', mods: 'mods', downloads: 'downloads', settings: 'settings' }

function Lists() {
  const { navigate, pathname } = useFrame()
  const { collections, create } = useCollections()
  const add = async () => {
    const name = await askText('New collection', 'Collection name')
    if (name) navigate(`/collections?id=${create(name)}`)
  }
  const picked = new URLSearchParams(useLocation().search).get('id')
  return (
    <div className="dl-lists">
      <h3>Your lists</h3>
      <Link to="/favorites" className="dl-link" aria-current={pathname === '/favorites' ? 'page' : undefined}><Icon name="heart" /><span>Favorites</span></Link>
      {collections.map(c => (
        <Link key={c.id} to={`/collections?id=${c.id}`} className="dl-link" aria-current={pathname === '/collections' && picked === c.id ? 'page' : undefined}>
          <span className="dl-dot" style={{ '--dot': c.color } as CSSProperties} /><span>{c.name}</span>
        </Link>
      ))}
      <button type="button" className="dl-link" onClick={add}><Icon name="plus" /><span>New collection</span></button>
    </div>
  )
}

function Side() {
  const { side, places, here, navigate } = useFrame()
  const { count, active } = useActivity(side)
  const { tools, labels, counts, tv } = useTools()
  const libraryCount = useStore(s => s.library.filter(e => !e.hidden).length)
  const { theme } = useLook()
  const ports = side === 'ports'
  const link = (p: (typeof places)[number]) => (
    <Link key={p.id} to={p.to} className="dl-link" aria-current={here === p.id ? 'page' : undefined}>
      <Icon name={placeIcons[p.id]} /><span>{p.label}</span>
      {p.id === 'downloads' && count > 0 && <Badge tone="info">{count}</Badge>}
      {ports && p.id === 'library' && <small>{libraryCount}</small>}
      {ports && p.id === 'discover' && !!counts[1] && <small>{counts[1]}</small>}
    </Link>
  )
  return (
    <nav data-pad-side className="dl-side">
      <div className="dl-brand"><img src={logo} alt="" /><span>Splurge Launcher</span></div>
      <div className="dl-mode">
        <button type="button" aria-pressed={!ports} onClick={() => ports && navigate('/')}>Games</button>
        <button type="button" aria-pressed={ports} onClick={() => !ports && navigate('/recomps/library')}>Recomps and Ports</button>
      </div>
      {places.filter(p => p.id !== 'settings').map(link)}
      {ports ? (
        <div className="dl-lists"><h3>Your lists</h3><button type="button" className="dl-link" onClick={addPlaylist}><Icon name="plus" /><span>New playlist</span></button></div>
      ) : <Lists />}
      <div className="dl-foot">
        {active && (
          <Link to={ports ? '/recomps/downloads' : '/downloads'} className="dl-download">
            <span><span>{active.title}</span><b>{active.percent}%</b></span>
            <Progress value={active.percent / 100} label={active.title} />
          </Link>
        )}
        {ports && <MusicControls />}
        {ports && tools.map(t => (
          labels ? <button key={t.id} type="button" className="dl-link" onClick={t.act}><Icon name={t.icon} /><span>{t.label}</span></button> : null
        ))}
        {ports && !labels && <div className="dl-icons">{tools.map(t => <Button key={t.id} icon={t.icon} title={t.label} aria-label={t.label} onClick={t.act} />)}</div>}
        {places.filter(p => p.id === 'settings').map(link)}
        <div className="dl-tools">
          <Button icon={theme === 'dark' ? 'sun' : 'moon'} onClick={() => setLook({ theme: theme === 'dark' ? 'light' : 'dark' })}>{theme === 'dark' ? 'Light' : 'Dark'}</Button>
          {ports && <Button icon="tv" title="TV mode (F11)" onClick={tv}>TV</Button>}
        </div>
      </div>
    </nav>
  )
}

export function Frame({ at }: { at: 'before' | 'after' }) {
  if (at === 'after') return <footer className="dl-hints"><Hints className="dl-hint-row" /></footer>
  return (
    <>
      <Side />
      <div className="dl-bar"><Clock /><WindowButtons /></div>
    </>
  )
}
